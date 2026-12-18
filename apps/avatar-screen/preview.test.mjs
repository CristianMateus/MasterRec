import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { sceneLayerOrder } from "./scene.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const order = sceneLayerOrder(["carpet", "avatar", "text"]);
assert.equal(order[order.indexOf("avatar") - 1], "cheems");
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL(".", import.meta.url), windowsHide: true,
  env: { ...process.env, AVATAR_STUDIO_PORT: "24884" }
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server unavailable"); })]);
  browser = await chromium.launch({ channel: "msedge" });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  context.setDefaultTimeout(6000);
  const errors = [];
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
    window.sampleSecond = async () => {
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
  assert.deepEqual(await probe.evaluate(() => sampleSecond()), { renders: 30, faces: 20, hands: 10 });
  assert.deepEqual(await probe.evaluate(() => {
    document.querySelector("#live-mode").click();
    return sampleSecond();
  }), { renders: 60, faces: 30, hands: 15 });
  await probe.close();
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:24884/?broadcast=1");
  assert.equal(await page.isChecked("#live-mode"), false);
  await page.check("#live-mode");
  await page.click('[aria-label="Add Cheems"]');
  await page.selectOption("#scene-layer", "avatar");
  const selection = page.locator("#scene-selection");
  await selection.waitFor();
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
  await page.fill("#avatar-size", saved);
  await page.waitForSelector('#background-file:enabled', {state:'attached'});
  const png = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
  await page.setInputFiles('#background-file', {name:'Prueba.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.waitForFunction(() => document.querySelector('#background-choice').value);
  const background = await page.inputValue('#background-choice');
  await page.check('#keep-scene');
  await page.selectOption("#character", "robot");
  assert.equal(await size(), saved);
  assert.equal(await page.inputValue('#background-choice'), background);
  await page.reload();
  await page.waitForSelector('#background-file:enabled', {state:'attached'});
  assert.ok(await page.isChecked('#keep-scene'));
  assert.equal(await page.inputValue('#background-choice'), background);
  await page.uncheck('#keep-scene');
  assert.equal(await page.inputValue('#background-choice'), '');
  assert.equal(await size(), "100");
  await page.selectOption("#character", "route");
  await page.reload();
  assert.equal(await size(), saved);
  await page.waitForSelector('#scene-layer option[value="cheems"]', { state: "attached" });
  if (process.env.PREVIEW_DIR) await page.screenshot({ path: process.env.PREVIEW_DIR + "/studio.jpg" });
  const opening = page.waitForEvent("popup");
  await page.click("#avatar-window");
  const capture = await opening;
  const canvas = capture.locator("canvas").first();
  await canvas.dblclick();
  await capture.waitForFunction(() => document.fullscreenElement);
  for (const [format, width, height] of [["landscape", 1280, 720], ["landscape", 1024, 768], ["portrait", 405, 720]]) {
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
  const startup = page.waitForEvent('popup');
  await page.goto('http://127.0.0.1:24884/?pin-controls=1');
  const clean = await startup;
  await clean.waitForSelector('canvas');
  assert.equal(await clean.title(), 'Avatar Capture');
  assert.equal(await clean.locator('button,input,select').count(), 0);
  assert.equal(context.pages().length, 2);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
