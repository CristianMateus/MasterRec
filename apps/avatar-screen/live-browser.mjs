import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { openPanel } from "./test-navigation.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const base = "http://127.0.0.1:24984";
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL(".", import.meta.url), windowsHide: true,
  env: { ...process.env, AVATAR_STUDIO_PORT: "24984", MASTERREC_BROADCAST_PORT: "24985" }
});
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("Server unavailable"); })]);
  browser = await chromium.launch({ channel: "msedge" });
  const context = await browser.newContext();
  context.setDefaultTimeout(5500);
  const errors = [];
  context.on("page", p => p.on("pageerror", e => { errors.push(e.message); console.error(e); }));
  await context.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  await context.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Test", "NotAllowedError"); };
  });
  const page = await context.newPage();
  await page.goto(base + "/?broadcast=1&pin-controls=1");
  const language = page.locator("select[data-language]:visible").first();
  assert.equal(await language.inputValue(), "es");
  await page.selectOption("#character", "bunuelo-celestial");
  await page.selectOption("#power-mode", "form:2");
  const popup = async id => {
    const pending = page.waitForEvent("popup");
    await page.click(id);
    return pending;
  };
  const capture = await popup("#avatar-window");
  const floating = await popup("#actions-window");
  const surface = await capture.waitForSelector("canvas");
  const stage = await page.waitForSelector("#stage");
  await page.click("#more-reactions");
  assert.equal(await page.locator("#reaction-list [data-star]").count(), 12);
  await page.click('[data-star="wave"]');
  await page.click('[data-star="crash"]');
  await page.keyboard.press("Escape");
  await page.click('[data-favorite="crash"]');
  await floating.waitForSelector('[data-reaction="crash"].is-playing');
  await page.click("#stop-effect");
  await floating.waitForSelector(".live-stop:disabled");
  await page.click("#more-reactions");
  await page.locator("#reaction-list > div").first().locator("button").last().click();
  const playing = await floating.waitForSelector("[data-reaction].is-playing");
  for (const [width, height] of [[760,620], [1024,768], [1366,768], [1600,900], [1920,1080]]) {
    await page.setViewportSize({ width, height });
    for (const format of ["landscape", "portrait"]) {
      await openPanel(page, "settings");
      await page.selectOption("#capture-format", format);
      await openPanel(page, "live");
      for (const lang of ["es", "en"]) {
        await language.selectOption(lang);
        await page.waitForFunction(lang => document.documentElement.lang === lang, lang);
        assert.equal(await floating.getAttribute("html", "lang"), lang);
        assert.equal(await page.inputValue("#power-mode"), "form:2");
        assert.equal(await page.locator("[data-favorite]").count(), 6);
        assert.ok(await stage.evaluate(node => node.isConnected));
        assert.ok(await surface.evaluate(node => node.isConnected));
        assert.ok(await playing.evaluate(node => node.classList.contains("is-playing")));
        const layout = await page.evaluate(() => {
          const required = "#stage,#character,#power-mode,#like-progress,#like-count,#center,#stop-effect,#more-reactions,[data-favorite],#actions-window,#avatar-window,#fullscreen";
          const outside = [...document.querySelectorAll(required)].filter(el => {
            const b = el.getBoundingClientRect();
            return !b.width || !b.height || b.top < -1 || b.left < -1 || b.bottom > innerHeight + 1 || b.right > innerWidth + 1;
          }).map(el => el.id || el.dataset.favorite);
          return { outside, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
        });
        assert.deepEqual(layout, { outside: [], overflow: false }, JSON.stringify({width,height,format,lang,layout}));
        if (process.env.PREVIEW_DIR) await page.screenshot({ path: process.env.PREVIEW_DIR + "/" + [width,format,lang].join("-") + ".png" });
      }
    }
  }
  await page.click("#stop-effect");
  const sections = ["character", "accessories", "scene", "widgets", "transformations", "settings"];
  const problems = [];
  for (const [width, height] of [[760,620], [1024,768], [1366,768], [1600,900], [1920,1080]]) {
    await page.setViewportSize({ width, height });
    for (const format of ["landscape", "portrait"]) {
      await openPanel(page, "settings");
      await page.selectOption("#capture-format", format);
      for (const lang of ["en", "es"]) {
        await language.selectOption(lang);
        for (const section of sections) {
          await openPanel(page, section);
          const issue = await page.evaluate(() => {
            const desk = document.querySelector(".desk");
            const rect = document.querySelector("#stage").getBoundingClientRect();
            if (rect.width < 40 || rect.height < 40 || rect.left < -1 || rect.bottom > innerHeight + 1) return "preview";
            if (desk.scrollWidth > desk.clientWidth + 2 || document.documentElement.scrollWidth > innerWidth + 1)
              return "overflow " + (desk.scrollWidth - desk.clientWidth);
            const unnamed = [...desk.querySelectorAll("button,select,input,textarea")].find(node =>
              node.getClientRects().length && !((node.matches("button") && node.textContent.trim()) ||
                node.labels?.length || node.getAttribute("aria-label") || node.getAttribute("aria-labelledby")));
            if (unnamed) return "label " + unnamed.outerHTML.slice(0, 180);
          });
          if (issue) problems.push({ width, format, lang, section, issue });
          if (process.env.PREVIEW_DIR && width === 760 && format === "landscape" && lang === "es")
            await page.screenshot({ path: process.env.PREVIEW_DIR + "/" + section + ".png" });
        }
      }
    }
  }
  assert.deepEqual(problems.slice(0, 6), []);
  console.log("OK · 120 editor/settings combinations with a visible stage and named controls");
  await page.selectOption("#settings-panel [data-language]", "es");
  await page.focus('[data-view="settings"]');
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.getAttribute('[data-view="customize"]', "aria-pressed"), "true");
  await page.focus('[data-category="scene"]');
  await page.keyboard.press("ArrowRight");
  await page.fill("#widget-search", "neon");
  assert.equal(await page.locator(".widget-card:visible").count(), 2);
  await page.fill("#widget-search", "");
  assert.equal(await page.getAttribute("#widget-text", "placeholder"), "Ejemplo: Líneas abiertas");
  assert.equal(await floating.textContent('[data-reaction="wave"]'), "Saludar");
  await openPanel(page, "transformations");
  await page.click("#simulation summary");
  await page.click('[data-power="10"]');
  const before = await page.textContent("#like-count");
  page.once("dialog", async dialog => { assert.match(dialog.message(), /Reiniciar/); await dialog.dismiss(); });
  await page.click('[data-power="reset"]');
  assert.equal(await page.textContent("#like-count"), before);
  await openPanel(page, "widgets");
  await page.click('[aria-label="Añadir Neón 1"]');
  await page.fill('[data-neon=text]', "Live · Texto de prueba");
  await language.selectOption("en");
  assert.equal(await page.inputValue('[data-neon=text]'), "Live · Texto de prueba");
  await language.selectOption("es");
  await page.click("#widget-editor-close");
  await page.check("#widget-active");
  assert.equal(await page.locator(".widget-card:visible:not(.is-visible)").count(), 0);
  await page.uncheck("#widget-active");
  const saved = await page.evaluate(() => localStorage.getItem("avatar-studio-widgets"));
  assert.ok(saved.includes("Live · Texto de prueba"));
  await language.selectOption("en");
  assert.equal(await page.evaluate(() => localStorage.getItem("avatar-studio-widgets")), saved);
  await page.reload();
  assert.equal(await language.inputValue(), "en");
  assert.ok(await page.isVisible('[data-favorite="crash"]'));
  assert.deepEqual(errors, []);
  console.log("OK · 20 Live layouts, favorites, language persistence, continuous reaction, capture and floating panel");
} finally {
  await browser?.close();
  server.kill();
}
