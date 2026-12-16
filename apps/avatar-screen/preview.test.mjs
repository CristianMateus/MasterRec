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
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:24884/?broadcast=1");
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
  await page.selectOption("#character", "robot");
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
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
