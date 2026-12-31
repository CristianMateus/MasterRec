import { englishStudio, openPanel, simulate } from "./test-navigation.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { forms } from "./likes.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL(".", import.meta.url), windowsHide: true,
  env: { ...process.env, AVATAR_STUDIO_PORT: "24894" }
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server unavailable"); })]);
  browser = await chromium.launch({ channel: "msedge" });
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.routeWebSocket("**/*", () => {});
  await page.route("**/*", route => route.request().url().startsWith("http://127.0.0.1:24894/") ? route.continue() : route.abort());
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Test", "NotAllowedError"); };
  });
  await englishStudio(page);
  await page.goto("http://127.0.0.1:24894/?broadcast=1");
  await openPanel(page, "settings");
  await page.check("#live-mode");
  await openPanel(page, "live");
  await page.selectOption("#character", "bunuelo-celestial");
  await openPanel(page, "transformations");
  await page.click("#power-settings summary");
  const choices = page.locator("#power-rows select");
  assert.deepEqual(await choices.evaluateAll(rows => rows.map(r => r.value)), forms.slice(1, 6));
  for (let i = 0; i < 5; i++) {
    await choices.nth(i).selectOption(forms[i + 6]);
    await page.fill("#form-" + (i + 1) + "-goal", String(i + 1));
  }
  await page.click("#power-save");
  const ids = ["potaje", "bunuelo-gangster", "bunuelo-celestial", "robot"];
  await openPanel(page, "live");
  for (const id of ids) {
    await page.selectOption("#character", id);
    await simulate(page, "reset");
    for (const name of forms.slice(6)) {
      await simulate(page, "1");
      assert.equal(await page.textContent("#active-form"), name);
    }
    await openPanel(page, "live");
    for (let i = 1; i <= 5; i++) {
      await page.selectOption("#power-mode", "form:" + i);
      assert.equal(await page.textContent("#active-form"), forms[i + 5]);
    }
    await page.selectOption("#power-mode", "auto");
  }
  await page.selectOption("#character", "bunuelo-celestial");
  await openPanel(page, "character");
  await page.uncheck("#celestial-halo");
  await page.reload();
  await page.selectOption("#power-mode", "form:5");
  assert.equal(await page.textContent("#active-form"), "Ultra Instinct");
  assert.equal(await page.isChecked("#celestial-halo"), false);
  await page.selectOption("#power-mode", "form:4");
  assert.equal(await page.isChecked("#celestial-halo"), true);

  const result = await page.evaluate(async ({ ids, forms }) => {
    const { renderAvatarWindow } = await import("./scene.mjs");
    const { neutral } = await import("./motion.mjs");
    const { normalizeSet } = await import("./accessories.mjs");
    const sheet = document.createElement("canvas");
    sheet.width = 1440;
    sheet.height = 1100;
    const out = sheet.getContext("2d");
    out.fillStyle = "#101829";
    out.fillRect(0, 0, sheet.width, sheet.height);
    out.font = "bold 26px Segoe UI";
    out.fillStyle = "#f8fbff";
    out.fillText("Avatar Studio    /    Transformaciones", 22, 38);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const all = { aura: true, particles: true, lightning: true };
    function draw(id, form, now, effects, glasses = false) {
      const celestial = { appearance: form, power: { form: 1, startedAt: 0 }, effects };
      if (glasses) celestial.layers = { back: [], front: [{ ...normalizeSet(id).glasses, key: "glasses", visible: true }] };
      renderAvatarWindow(ctx, { ...neutral, yaw: .28 * Math.sin(now / 500), jaw: .32, roll: .08 },
        [], id, now, undefined, undefined, { celestial });
    }
    for (const [col, form] of [1,6,7,8,9,10].entries()) {
      out.font = "600 19px Segoe UI";
      out.fillStyle = "#96dfff";
      out.textAlign = "center";
      out.fillText(forms[form], 120 + col * 240, 78);
      for (const [row, id] of ids.entries()) {
        canvas.width = 432;
        canvas.height = 768;
        draw(id, form, 2300, all);
        out.drawImage(canvas, 0, 114, 432, 540, 23 + col * 240, 94 + row * 250, 194, 243);
        for (const [w,h] of [[640,360],[360,640]]) {
          canvas.width = w;
          canvas.height = h;
          draw(id, 0, 2100, {}, true);
          const base = ctx.getImageData(0, 0, w, h).data;
          draw(id, form, 2100, all, true);
          const before = ctx.getImageData(0, 0, w, h).data;
          let changed = 0;
          for (let i = 0; i < base.length; i += 4) {
            if (Math.abs(base[i] - before[i]) < 10 && Math.abs(base[i+2] - before[i+2]) < 10) continue;
            changed++;
            const x = i / 4 % w, y = Math.floor(i / 4 / w);
            if (!x || !y || x === w-1 || y === h-1) throw Error("Clipped " + [id,form,w,x,y]);
          }
          if (!changed) throw Error("Missing form " + [id,form]);
          draw(id, form, 2700, all, true);
          if (!ctx.getImageData(0, 0, w, h).data.some((v,i) => v !== before[i])) throw Error("Static " + id);
        }
      }
    }
    canvas.width = 640;
    canvas.height = 360;
    const timings = {};
    for (const [name, effects] of Object.entries({ off: {}, particles: { particles: true }, all })) {
      const runs = [];
      for (let i = 0; i < 121; i++) {
        const start = performance.now();
        draw(ids[2], 6 + i % 5, 2200 + i * 33, effects);
        ctx.getImageData(320, 180, 1, 1);
        if (i) runs.push(performance.now() - start);
      }
      runs.sort((a,b) => a-b);
      timings[name] = [runs[59], runs[113]];
    }
    return { png: sheet.toDataURL(), timings };
  }, { ids, forms });
  assert.deepEqual(errors, []);
  console.log("640×360 CPU canvas, median/p95 ms", result.timings);
  await writeFile(new URL("comparativas/formas.png", import.meta.url), Buffer.from(result.png.split(",")[1], "base64"));
} finally {
  await browser?.close();
  server.kill();
}
