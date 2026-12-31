import { englishStudio, openPanel, simulate } from "./test-navigation.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { sceneLayerOrder } from "./scene.mjs";
import { setEffects } from "./effects-benchmark.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const order = sceneLayerOrder(["carpet", "avatar", "text"]);
assert.equal(order[order.indexOf("avatar") - 1], "cheems");
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL(".", import.meta.url), windowsHide: true,
  env: { ...process.env, AVATAR_STUDIO_PORT: "24884" }
});
let browser;
const sockets = [];
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server unavailable"); })]);
  browser = await chromium.launch({ channel: "msedge" });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  context.setDefaultTimeout(6000);
  const errors = [];
  await englishStudio(context);
  context.on("page", page => page.on("pageerror", error => {
    console.error(error);
    errors.push(error.message);
  }));
  await context.route("**/*", route => route.request().url().startsWith("http://127.0.0.1:24884/") ? route.continue() : route.abort());
  await context.addInitScript(() => {
    if (!navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Test", "NotAllowedError"); };
  });
  // Simulate a 60 Hz screen and a camera without loading models or devices.
  const probe = await context.newPage();
  await probe.addInitScript(() => {
    let clock = 1000;
    let frame;
    let counts;
    performance.now = () => clock;
    window.requestAnimationFrame = callback => { frame = callback; };
    navigator.mediaDevices.getUserMedia = async () => ({ getVideoTracks: () => [new EventTarget()], getTracks: () => [] });
    HTMLMediaElement.prototype.play = async () => {};
    Object.defineProperties(HTMLMediaElement.prototype, {
      srcObject: { writable: true, value: null },
      readyState: { get: () => 4 }, currentTime: { get: () => clock / 1000 }
    });
    window.createImageBitmap = async () => ({ close() {} });
    window.Worker = class {
      postMessage(data) {
        if (data.type === "frame") {
          counts.faces++;
          if (data.trackHands) counts.hands++;
        }
        const type = { init: "ready", hands: "hands-ready", frame: "frame" }[data.type];
        queueMicrotask(() => this.onmessage({ data: { ...data, type } }));
      }
    };
    window.sampleSecond = async character => {
      if (character) {
        const select = document.querySelector("#character");
        select.value = character;
        select.dispatchEvent(new Event("change"));
      }
      counts = { renders: 0, faces: 0, hands: 0 };
      const classes = document.querySelector("#stage").classList;
      classes.toggle = (...args) => {
        if (args[0] === "has-widgets") counts.renders++;
        return DOMTokenList.prototype.toggle.apply(classes, args);
      };
      for (let i = 0; i < 60; i++) {
        clock += 1000 / 60;
        frame(clock);
        await Promise.resolve();
        await Promise.resolve();
      }
      return counts;
    };
  });
  await probe.goto("http://127.0.0.1:24884/?broadcast=1", { waitUntil: "domcontentloaded", timeout: 30000 });
  await probe.waitForFunction(() => document.querySelector("#camera").textContent === "Disable camera", null, { polling: 50 });
  const stream = await probe.evaluateHandle(() => document.querySelector("#webcam").srcObject);
  for (const language of ["es", "en"]) {
    await probe.selectOption("header [data-language]", language);
    assert.ok(await probe.evaluate(previous => previous && document.querySelector("#webcam").srcObject === previous, stream));
  }
  await stream.dispose();
  assert.deepEqual(await probe.evaluate(() => sampleSecond()), { renders: 30, faces: 20, hands: 10 });
  assert.deepEqual(await probe.evaluate(() => sampleSecond("bunuelo-celestial")), { renders: 30, faces: 20, hands: 0 });
  assert.deepEqual(await probe.evaluate(() => {
    document.querySelector("#live-mode").click();
    return sampleSecond("route");
  }), { renders: 60, faces: 30, hands: 15 });
  await probe.close();
  const page = await context.newPage();
  await page.routeWebSocket("ws://localhost:21213/", socket => { sockets.push(socket); });
  await page.goto("http://127.0.0.1:24884/?broadcast=1");
  assert.equal(await page.isChecked("#live-mode"), false);
  await openPanel(page, "settings");
  await page.check("#live-mode");
  await openPanel(page, "widgets");
  await page.click('[aria-label="Add Cheems"]');
  await page.selectOption("#scene-layer", "avatar");
  const selection = page.locator("#scene-selection");
  await selection.waitFor();
  await page.locator("#stage").scrollIntoViewIfNeeded();
  const before = await selection.boundingBox();
  await page.mouse.move(before.x + before.width, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width * .875, before.y + before.height * .125, { steps: 5 });
  await page.mouse.up();
  const size = () => page.inputValue("#avatar-size");
  assert.ok(Math.abs(Number(await size()) - 75) <= 1);
  const saved = await size();
  await page.click("#widget-undo");
  assert.equal(await size(), "100");
  await openPanel(page, "character");
  await page.fill("#avatar-size", saved);
  await page.waitForSelector('#background-file:enabled', {state:'attached'});
  // Model the decoder dropping to HAVE_METADATA during a loop or clip change.
  const videoColors = await page.evaluate(async () => {
    const { renderAvatarWindow } = await import("./scene.mjs");
    const { neutral } = await import("./motion.mjs");
    const output = document.createElement("canvas");
    output.width = output.height = 64;
    const ctx = output.getContext("2d");
    function clip(color) {
      const media = document.createElement("canvas");
      media.width = media.height = 16;
      const pixels = media.getContext("2d");
      pixels.fillStyle = color;
      pixels.fillRect(0, 0, 16, 16);
      Object.assign(media, { videoWidth: 16, videoHeight: 16, readyState: 2, seeking: false });
      return { kind: "video", media, x: 0, y: 0, zoom: 1 };
    }
    const first = clip("#f00000");
    const second = clip("#0000f0");
    function sample(background, now, transition) {
      renderAvatarWindow(ctx, neutral, [], "route", now, background, undefined, { transition });
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }
    const samples = [sample(first, 0)];
    first.media.readyState = 1;
    samples.push(sample(first, 200));
    second.media.seeking = true;
    samples.push(sample(second, 900, { from: first, startedAt: null, duration: 650 }));
    second.media.seeking = false;
    samples.push(sample(second, 1225, { from: first, startedAt: 900, duration: 650 }));
    second.media.readyState = 1;
    samples.push(sample(second, 1550));
    Object.assign(second.media, { readyState: 2, loop: true, paused: false, duration: 2, currentTime: 1.98 });
    samples.push(sample(second, 2000));
    const pixels = second.media.getContext("2d");
    pixels.fillStyle = "#f00000";
    pixels.fillRect(0, 0, 16, 16);
    second.media.currentTime = 0;
    samples.push(sample(second, 2100));
    second.media.currentTime = .25;
    samples.push(sample(second, 2350));
    second.media.currentTime = .5;
    samples.push(sample(second, 2600));
    return samples;
  });
  assert.deepEqual(videoColors, [
    [240, 0, 0], [240, 0, 0], [240, 0, 0], [120, 0, 120], [0, 0, 240],
    [0, 0, 240], [0, 0, 240], [120, 0, 120], [240, 0, 0]
  ]);
  const png = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
  await page.setInputFiles('#background-file', {name:'Prueba.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.waitForFunction(() => document.querySelector('#background-choice').value);
  const background = await page.inputValue('#background-choice');
  await page.check('#keep-scene');
  await openPanel(page, "live");
  await page.selectOption("#character", "robot");
  assert.equal(await size(), saved);
  assert.equal(await page.inputValue('#background-choice'), background);
  await page.reload();
  await page.waitForSelector('#background-file:enabled', {state:'attached'});
  assert.ok(await page.isChecked('#keep-scene'));
  assert.equal(await page.inputValue('#background-choice'), background);
  await openPanel(page, "character");
  await page.uncheck('#keep-scene');
  assert.equal(await page.inputValue('#background-choice'), '');
  assert.equal(await size(), "100");
  await openPanel(page, "live");
  await page.selectOption("#character", "route");
  await page.reload();
  assert.equal(await size(), saved);
  await page.waitForSelector('#scene-layer option[value="cheems"]', { state: "attached" });
  if (process.env.PREVIEW_DIR) await page.screenshot({ path: process.env.PREVIEW_DIR + "/studio.jpg" });
  const opening = page.waitForEvent("popup");
  await page.click("#avatar-window");
  const capture = await opening;
  const canvas = capture.locator("canvas").first();
  if (process.env.AVATAR_BENCHMARK) {
    await benchmarkCapture(page, capture, canvas, process.env.AVATAR_BENCHMARK);
  }
  await canvas.dblclick();
  await capture.waitForFunction(() => document.fullscreenElement);
  for (const [format, width, height] of [["landscape", 1280, 720], ["landscape", 1024, 768], ["portrait", 405, 720]]) {
    await openPanel(page, "settings");
    await page.selectOption("#capture-format", format);
    await capture.setViewportSize({ width, height });
    await capture.waitForFunction(() => {
      const [scene, fill] = document.querySelectorAll("canvas");
      const rect = scene.getBoundingClientRect();
      return Math.abs(rect.width / rect.height - scene.width / scene.height) < .001 &&
        Math.abs(rect.x * 2 + rect.width - innerWidth) < 1 && Math.abs(rect.y * 2 + rect.height - innerHeight) < 1 &&
        Math.min(rect.x, rect.y) >= -1 && Math.min(rect.x, rect.y) < 1 &&
        (Math.max(rect.x, rect.y) < 1 || fill.getBoundingClientRect().width >= innerWidth);
    });
    if (process.env.PREVIEW_DIR) await capture.screenshot({ path: process.env.PREVIEW_DIR + "/" + width + ".jpg" });
  }
  await canvas.dblclick();
  await capture.waitForFunction(() => !document.fullscreenElement);
  await page.setViewportSize({ width: 375, height: 800 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await capture.close();
  await openPanel(page, "live");
  await page.selectOption("#character", "bunuelo-celestial");
  await page.reload();
  assert.equal(await page.inputValue("#character"), "bunuelo-celestial");
  await openPanel(page, "settings");
  await page.selectOption("#capture-format", "portrait");
  await verifyCelestial(page);
  await verifyTikfinity(page);
  await openPanel(page, "character");
  await page.uncheck("#celestial-wings");
  await page.reload();
  assert.equal(await page.isChecked("#celestial-wings"), false);
  assert.equal(await page.isChecked("#celestial-halo"), true);
  await openPanel(page, "character");
  await page.check("#celestial-wings");
  await page.uncheck("#celestial-halo");
  await openPanel(page, "live");
  await page.selectOption("#character", "route");
  assert.ok(await page.isHidden("#celestial-controls"));
  await page.selectOption("#character", "bunuelo-celestial");
  assert.ok(await page.isChecked("#celestial-wings"));
  assert.equal(await page.isChecked("#celestial-halo"), false);
  await openPanel(page, "character");
  await page.check("#celestial-halo");
  await verifyForms(page);
  await openPanel(page, "live");
  await page.selectOption("#character", "route");
  await verifyAccessories(page);
  const startup = page.waitForEvent('popup');
  await page.goto('http://127.0.0.1:24884/?pin-controls=1');
  const clean = await startup;
  await clean.waitForSelector('canvas');
  assert.equal(await clean.title(), 'Avatar Capture');
  assert.equal(await clean.locator('button,input,select').count(), 0);
  assert.equal(context.pages().length, 2);
  await clean.close();
  // Reproduce an old server that still passes /healthz but lacks a new module.
  await page.route("**/likes.mjs", route => route.fulfill({ status: 404, body: "" }));
  await page.goto("http://127.0.0.1:24884/?pin-controls=1&broadcast=1");
  await page.waitForSelector("#startup-error");
  await page.unroute("**/likes.mjs");
  await page.reload();
  await page.waitForSelector("#background-file:enabled", { state: "attached" });
  assert.ok(await page.isHidden("#startup-error"));
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}

async function mockTikfinity(page) {
  sockets.length = 0;
  assert.equal(await page.isChecked("#tikfinity"), false);
  await openPanel(page, "settings");
  await page.check("#tikfinity");
  await page.waitForSelector('#tikfinity-controls[data-connected="true"]');
  return sockets;
}

async function verifyTikfinity(page) {
  await simulate(page, "reset");
  const sockets = await mockTikfinity(page);
  const send = data => sockets.at(-1).send(JSON.stringify({ event: "like", data }));
  const likes = n => page.waitForFunction(n => document.querySelector("#like-count").value.startsWith(n + " /"), n);
  send({ totalLikeCount: 99 });
  await likes(99);
  send({ msgId: "A", likeCount: 1 });
  await likes(100);
  assert.equal(await page.textContent("#active-form"), "Super Saiyajin");
  await sockets[0].close();
  await page.waitForSelector('#tikfinity-controls[data-connected="false"]');
  await page.waitForSelector('#tikfinity-controls[data-connected="true"]');
  assert.equal(sockets.length, 2);
  send({ msgId: "A", likeCount: 1 });
  send({ totalLikeCount: 100 });
  send({ msgId: "B", likeCount: 1 });
  await likes(101);
  await simulate(page, "reset");
  send({ totalLikeCount: 101 });
  send({ totalLikeCount: 102 });
  await likes(1);
  await sockets[1].close();
  await openPanel(page, "settings");
  await page.uncheck("#tikfinity");
  await simulate(page, "1");
  await likes(2);
  await page.waitForTimeout(1200);
  assert.equal(sockets.length, 2);
  await simulate(page, "reset");
}

// Compare characters on the same plain scene. Sample canvas changes, not monitor presentation.
async function benchmarkCapture(page, capture, canvas, character) {
  await openPanel(page, "settings");
  await page.selectOption("#capture-format", "portrait");
  await openPanel(page, "live");
  await page.selectOption("#character", "robot");
  await openPanel(page, "character");
  await page.check("#keep-scene");
  await openPanel(page, "live");
  await page.selectOption("#character", character);
  if (process.env.AVATAR_ACCESSORIES === "1") {
    await openPanel(page, "accessories");
    for (const key of ["glasses", "orbit", "angel", "devil"]) {
      await page.selectOption("#piece", key);
      await page.check("#piece-visible");
    }
    await page.click("#close-accessories");
  }
  if (/^[1-5]$/.test(process.env.AVATAR_POWER)) {
    await page.selectOption("#power-mode", "form:" + process.env.AVATAR_POWER);
  }
  await openPanel(page, "settings");
  await page.click("#demo");
  let stream, events = 0;
  if (process.env.AVATAR_TIKFINITY === "1") {
    const [socket] = await mockTikfinity(page);
    stream = setInterval(() => socket.send(JSON.stringify({
      event: "like", data: { totalLikeCount: Math.ceil(++events / 2) }
    })), 20);
    stream.unref();
  }
  try {
    if (process.env.AVATAR_COMPARE === "1") {
      const runs = [];
      for (const format of ["landscape", "portrait"]) {
        await openPanel(page, "settings");
        await page.selectOption("#capture-format", format);
        for (const enabled of [false, true]) {
          await setEffects(page, enabled);
          runs.push(await measureMotion(capture, canvas, format, enabled ? "on" : "off"));
        }
      }
      // Report every case before failing, including pauses in the sampling clock.
      for (const run of runs) {
        assert.ok(run.fps >= 29.5 && run.pauses === 0, run.format + " " + run.label + " cadence");
      }
    } else {
      await measureMotion(capture, canvas, "portrait", character);
    }
  } finally {
    clearInterval(stream);
  }
  if (stream) {
    await openPanel(page, "settings");
    await page.uncheck("#tikfinity");
    console.log("TikFinity messages", events);
    assert.ok(parseInt(await page.textContent("#like-count")) >= events / 2 - 10);
  }
  if (process.env.AVATAR_POWER) await simulate(page, "reset");
  if (process.env.AVATAR_ACCESSORIES === "1") {
    await openPanel(page, "accessories");
    for (const key of ["glasses", "orbit", "angel", "devil"]) {
      await page.selectOption("#piece", key);
      await page.uncheck("#piece-visible");
    }
    await page.click("#close-accessories");
  }
  await openPanel(page, "settings");
  await page.click("#demo");
  await openPanel(page, "character");
  await page.uncheck("#keep-scene");
  await openPanel(page, "live");
  await page.selectOption("#character", "route");
}

async function measureMotion(capture, canvas, format, label) {
  const wide = format === "landscape";
  await capture.setViewportSize(wide ? { width: 720, height: 405 } : { width: 405, height: 720 });
  await capture.waitForTimeout(2000);
  console.log("Start", format, label, new Date().toISOString());
  const metrics = await canvas.evaluate(async source => {
    const sample = document.createElement("canvas");
    sample.width = source.width / 12;
    sample.height = source.height / 12;
    const ctx = sample.getContext("2d", { willReadFrequently: true });
    const changes = [];
    let previous, lastTick, maxTickGap = 0;
    const start = performance.now();
    while (performance.now() - start < 60000) {
      const now = await new Promise(requestAnimationFrame);
      if (lastTick !== undefined) maxTickGap = Math.max(maxTickGap, now - lastTick);
      lastTick = now;
      ctx.drawImage(source, 0, 0, sample.width, sample.height);
      const pixels = new Uint32Array(ctx.getImageData(0, 0, sample.width, sample.height).data.buffer);
      if (!previous || pixels.some((pixel, i) => pixel !== previous[i])) changes.push(now);
      previous = pixels;
    }
    const gaps = changes.slice(1).map((t, i) => t - changes[i]).sort((a, b) => a - b);
    return {
      width: source.width, height: source.height, changes: changes.length,
      fps: gaps.length * 1000 / (changes.at(-1) - changes[0]),
      p95: gaps[Math.ceil(gaps.length * .95) - 1], max: gaps.at(-1),
      pauses: gaps.filter(gap => gap >= 100).length, maxTickGap
    };
  }, undefined, { timeout: 70000 });
  console.log("End", format, label, new Date().toISOString(), metrics);
  assert.deepEqual([metrics.width, metrics.height], wide ? [1920, 1080] : [1080, 1920]);
  assert.ok(metrics.changes > 1, "No visible motion in Avatar Capture");
  return { format, label, ...metrics };
}

async function verifyForms(page) {
  await openPanel(page, "transformations");
  await page.click("#power-settings summary");
  await page.fill("#form-1-goal", "500");
  await page.click("#power-save");
  assert.match(await page.textContent("#power-status"), /increasing/);
  for (let i = 1; i <= 5; i++) await page.fill("#form-" + i + "-goal", String(i * 25));
  await page.uncheck("#form-4-aura");
  await page.click("#power-save");
  await simulate(page, "99");
  assert.equal(await page.textContent("#active-form"), "Super Saiyajin Dios");
  await openPanel(page, "character");
  await page.uncheck("#celestial-wings");
  await simulate(page, "1");
  assert.equal(await page.textContent("#active-form"), "Super Saiyajin 4");
  assert.ok(await page.isChecked("#celestial-wings"));
  await openPanel(page, "character");
  await page.uncheck("#celestial-halo");
  await openPanel(page, "live");
  await page.selectOption("#power-mode", "form:3");
  await simulate(page, "1000");
  assert.equal(await page.textContent("#active-form"), "Super Saiyajin Dios");
  assert.ok(!await page.isChecked("#celestial-wings"));
  await openPanel(page, "live");
  await page.selectOption("#power-mode", "auto");
  assert.equal(await page.textContent("#active-form"), "Azul");
  const ids = await page.locator("#character option").evaluateAll(options => options.map(o => o.value));
  const unchanged = await page.evaluate(async ids => {
    const { renderAvatarWindow } = await import("./scene.mjs");
    const { neutral } = await import("./motion.mjs");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const failures = [];
    for (const [w, h] of [[640, 360], [360, 640]]) for (const id of ids) {
      function pixels(startedAt) {
        canvas.width = w;
        canvas.height = h;
        renderAvatarWindow(ctx, neutral, [], id, 2000, undefined, undefined,
          { celestial: { power: { form: 5, startedAt }, effects: { aura: true } } });
        return ctx.getImageData(0, 0, w, h).data;
      }
      const base = pixels(null);
      if (!pixels(0).some((value, i) => value !== base[i])) failures.push([id, w]);
    }
    return failures;
  }, ids);
  assert.deepEqual(unchanged, []);
  for (const id of ids) {
    await page.selectOption("#character", id);
    assert.ok(await page.isVisible("#like-progress"));
    assert.equal(await page.textContent("#active-form"), "Azul");
    assert.equal(await page.textContent("#like-count"), "1100 / 125 likes · Active");
  }
  await page.selectOption("#character", "bunuelo-celestial");
  await page.reload();
  await page.waitForSelector("#form-1-goal", { state: "attached" });
  assert.equal(await page.textContent("#like-count"), "0 / 25 likes");
  assert.equal(await page.inputValue("#power-mode"), "auto");
  assert.equal(await page.inputValue("#form-1-goal"), "25");
  assert.ok(!await page.isChecked("#form-4-aura"));
  assert.ok(await page.isChecked("#form-3-aura"));
  await page.selectOption("#power-mode", "form:4");
  assert.ok(!await page.isChecked("#celestial-halo"));
  await simulate(page, "reset");
  assert.ok(await page.isChecked("#celestial-halo"));
  assert.equal(await page.textContent("#like-count"), "0 / 25 likes");
}

async function verifyAccessories(page) {
  await openPanel(page, "accessories");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await openPanel(page, "character");
  await page.check("#keep-scene");
  const ids = await page.locator("#character option").evaluateAll(options => options.map(o => o.value));
  for (const [index, id] of ids.entries()) {
    await openPanel(page, "live");
    await page.selectOption("#character", id);
    await openPanel(page, "accessories");
    await page.selectOption("#piece", "glasses");
    assert.equal(await page.isChecked("#piece-visible"), false);
    await page.check("#piece-visible");
    await page.uncheck("#piece-animated");
    for (const [field, value] of Object.entries({ x: index + 3, y: -8, scale: 92, rotation: 12 })) {
      await page.fill("#piece-" + field, String(value));
    }
    await page.fill("#preset-name", "Studio");
    await page.click("#preset-save");
    await page.click("#piece-reset");
    assert.equal(await page.isChecked("#piece-visible"), false);
    await page.click("#preset-load");
    assert.equal(await page.inputValue("#piece-x"), String(index + 3));
  }
  await page.reload();
  await openPanel(page, "accessories");
  for (const [index, id] of ids.entries()) {
    await openPanel(page, "live");
    await page.selectOption("#character", id);
    await openPanel(page, "accessories");
    await page.selectOption("#piece", "glasses");
    assert.equal(await page.inputValue("#preset"), "Studio");
    assert.ok(await page.isChecked("#piece-visible"));
    assert.equal(await page.isChecked("#piece-animated"), false);
    assert.equal(await page.inputValue("#piece-x"), String(index + 3));
    assert.equal(await page.inputValue("#piece-y"), "-8");
    assert.equal(await page.inputValue("#piece-scale"), "92");
    assert.equal(await page.inputValue("#piece-rotation"), "12");
  }
  await page.selectOption("#piece-layer", "back");
  await page.click("#preset-load");
  assert.equal(await page.inputValue("#piece-layer"), "front");
  page.once("dialog", dialog => dialog.accept());
  await page.click("#preset-delete");
  assert.ok(await page.isDisabled("#preset-load"));
  await openPanel(page, "character");
  await page.uncheck("#keep-scene");
  await openPanel(page, "live");
  await page.selectOption("#character", "route");
}

async function verifyCelestial(page) {
  assert.ok(await page.isDisabled("#track-hands"));
  assert.equal(await page.inputValue("#background-choice"), "");
  // On the plain scene a vertical line through the center crosses the gold ring,
  // then the body. Their distances change independently as the character floats.
  const { poses: [low, high], combinations } = await page.evaluate(async () => {
    const { renderAvatarWindow } = await import("./scene.mjs");
    const { neutral } = await import("./motion.mjs");
    const canvas = document.createElement("canvas");
    canvas.width = 432;
    canvas.height = 768;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const poses = [1700, 5200].map(now => {
      renderAvatarWindow(ctx, neutral, [], "bunuelo-celestial", now);
      const column = ctx.getImageData(215, 0, 1, 768).data;
      const edge = (start, step) => {
        for (let y = start; y >= 0 && y < canvas.height; y += step) if (column[y * 4] > 200) return y;
        return -1;
      };
      return { halo: edge(0, 1), body: edge(767, -1), sofa: ctx.getImageData(56, 563, 1, 1).data[0] };
    });
    const combinations = [];
    const gaming = { kind: "gaming", startedAt: 0, duration: 6000, continuous: true };
    const bright = (x, y, w, h) => ctx.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 0 && v > 220);
    for (const wings of [false, true]) for (const halo of [false, true]) {
      renderAvatarWindow(ctx, neutral, [], "bunuelo-celestial", 1700, undefined, gaming, { celestial: { wings, halo } });
      combinations.push([bright(40, 300, 40, 70), bright(160, 170, 100, 75)]);
    }
    return { poses, combinations };
  });
  assert.deepEqual(combinations, [[false, false], [false, true], [true, false], [true, true]]);
  assert.ok(high.halo > 130 && low.halo < 230 && high.body > 450 && low.body < 530);
  assert.ok(low.body - high.body > 8 && low.body - high.body < 20 && low.halo - high.halo > low.body - high.body, JSON.stringify({ low, high }));
  assert.ok(low.sofa < 70 && high.sofa < 70);

  // Use a real Web Audio stream without touching a device or playing sound.
  await page.evaluate(() => {
    const audio = new AudioContext();
    const tone = audio.createOscillator();
    const output = audio.createMediaStreamDestination();
    tone.connect(output);
    tone.start();
    navigator.mediaDevices.getUserMedia = async ({ audio: enabled }) => {
      if (!enabled) throw Error("Unexpected camera request");
      await audio.resume();
      return output.stream;
    };
    window.stopTone = () => audio.close();
    window.tongueVisible = () => {
      const ctx = document.querySelector("#stage").getContext("2d");
      const pixels = ctx.getImageData(170, 340, 65, 100).data;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === 226 && pixels[i + 1] === 117 && pixels[i + 2] === 112) return true;
      }
      return false;
    };
  });
  await openPanel(page, "settings");
  await page.click("#mic-sync");
  await page.waitForFunction(() => tongueVisible());
  await page.click("#mic-sync");
  await page.evaluate(() => stopTone());
  await page.waitForFunction(() => !tongueVisible());
}
