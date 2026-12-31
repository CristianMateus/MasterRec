import { englishStudio, openPanel } from "./test-navigation.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const base = "http://127.0.0.1:24887";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL(".", import.meta.url), windowsHide: true,
  env: { ...process.env, AVATAR_STUDIO_PORT: "24887" }
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server unavailable"); })]);
  browser = await chromium.launch({ channel: "msedge" });
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  context.setDefaultTimeout(10000);
  await context.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  await context.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Test", "NotAllowedError"); };
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await englishStudio(page);
  await page.goto(base + "/?broadcast=1");
  await page.selectOption("#character", "route");
  await openPanel(page, "settings");
  await page.selectOption("#capture-format", "landscape");
  await openPanel(page, "character");
  await page.fill("#avatar-size", "75");
  const select = async name => { await openPanel(page, "widgets"); await page.selectOption("#scene-layer", name); };
  const flip = axis => page.click('[data-flip="flip' + axis + '"]');
  const box = () => page.locator("#scene-selection").boundingBox();
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("avatar-studio-widgets")).route);
  await openPanel(page, "widgets");
  await page.click('[aria-label="Add Cat 1"]');
  const popup = page.waitForEvent("popup");
  await page.click("#actions-window");
  const live = await popup;
  await live.click('[data-cat="cat2"]');
  await select("cat");
  await page.locator("#scene-selection").waitFor();
  const before = await box();
  await flip("X");
  assert.deepEqual(await box(), before);
  await flip("Y");
  await page.click("#widget-undo");
  assert.equal((await state()).cat.flipY, false);
  async function drag(fraction, dx, dy) {
    const b = await box();
    const x = b.x + fraction * b.width, y = b.y + fraction * b.height;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(100);
  }
  await drag(.5, 18, -22);
  assert.ok((await box()).x > before.x + 12);
  await drag(1, 14, 14);
  assert.ok((await box()).width > before.width + 8);
  await select("cat2");
  await flip("Y");
  const saved = await state();
  assert.ok(saved.cat.flipX && !saved.cat.flipY && !saved.cat2.flipX && saved.cat2.flipY);
  await openPanel(page, "accessories");
  await page.check("#piece-flipX");
  await page.fill("#preset-name", "Cats");
  await page.click("#preset-save");
  await page.reload();
  assert.deepEqual(await state(), saved);
  await select("cat2");
  await flip("Y");
  await openPanel(page, "accessories");
  await page.uncheck("#piece-flipX");
  await page.click("#preset-load");
  assert.ok(await page.isChecked("#piece-flipX"));
  assert.deepEqual((await state()).cat2, saved.cat2);
  await page.click("#close-accessories");
  await openPanel(page, "widgets");
  await page.click('[aria-label="Remove Cat 2"]');
  assert.equal((await state()).cat2.enabled, false);
  await page.click("#widget-undo");
  assert.deepEqual((await state()).cat2, saved.cat2);

  // Face each other, upright, after testing the independent vertical axis.
  await select("cat2");
  await flip("Y");
  assert.ok(!(await state()).cat2.flipY);
  for (const number of [1, 2]) {
    await page.click('[aria-label="Edit Cat ' + number + '"]');
    await page.fill("#widget-size", "135");
    await page.click("#widget-editor-close");
  }
  await select("");
  await page.waitForTimeout(150);
  if (process.env.PREVIEW_DIR) await page.locator("#stage").screenshot({ path: process.env.PREVIEW_DIR + "/cats-studio.png" });

  // Receive the real canvas via the same local signaling endpoints as Broadcast.
  const receiver = await context.newPage();
  const offer = await receiver.evaluate(async () => {
    const peer = window.peer = new RTCPeerConnection({ iceServers: [] });
    const channel = window.channel = peer.createDataChannel("avatar-controls-v1");
    channel.onopen = () => channel.send("state");
    channel.onmessage = e => window.cats = JSON.parse(e.data).cats;
    peer.addTransceiver("video", { direction: "recvonly" });
    peer.ontrack = e => {
      const video = document.createElement("video");
      video.muted = video.autoplay = true;
      video.srcObject = e.streams[0];
      document.body.append(video);
    };
    await peer.setLocalDescription(await peer.createOffer());
    if (peer.iceGatheringState !== "complete") await new Promise(resolve => {
      peer.onicegatheringstatechange = () => { if (peer.iceGatheringState === "complete") resolve(); };
    });
    return peer.localDescription.toJSON();
  });
  const headers = { "x-masterrec-link": "receiver" };
  const url = base + "/broadcast-link/";
  const { id } = await (await context.request.post(url + "offer", { headers, data: offer })).json();
  assert.ok(id);
  let answer;
  for (let i = 0; i < 60 && !answer; i++) {
    await page.waitForTimeout(100);
    answer = (await (await context.request.get(url + id, { headers })).json()).answer;
  }
  assert.ok(answer);
  await receiver.evaluate(answer => peer.setRemoteDescription(answer), answer);
  await receiver.waitForFunction(() => window.cats?.every(Boolean) && document.querySelector("video")?.readyState >= 2);
  await receiver.evaluate(() => channel.send("cat:2:0"));
  await receiver.waitForFunction(() => cats[0] && !cats[1]);
  await receiver.evaluate(() => { channel.send("cat:2:1"); channel.send("music:1"); });
  await receiver.waitForFunction(() => cats[1]);
  for (const format of ["landscape", "portrait"]) {
    await openPanel(page, "settings");
    await page.selectOption("#capture-format", format);
    await receiver.waitForFunction(wide => {
      const v = document.querySelector("video");
      return (v.videoWidth > v.videoHeight) === wide;
    }, format === "landscape");
    await receiver.waitForTimeout(500);
    assert.ok(!(await state()).cat.flipY && !(await state()).cat2.flipY);
    if (process.env.PREVIEW_DIR) await receiver.locator("video").screenshot({ path: process.env.PREVIEW_DIR + "/cats-" + format + ".png" });
  }
  assert.deepEqual(errors, []);
  console.log("Cats, flips, presets and WebRTC H/V OK");
} finally {
  await browser?.close();
  server.kill();
}
