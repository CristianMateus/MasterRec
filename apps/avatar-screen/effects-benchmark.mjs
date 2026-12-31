import { openPanel } from "./test-navigation.mjs";
import assert from "node:assert/strict";

// Change only the effects of the selected form through the same controls as the operator.
export async function setEffects(page, enabled) {
  assert.equal(await page.inputValue("#power-mode"), "form:5");
  await openPanel(page, "transformations");
  await page.click("#power-settings summary");
  for (const key of ["aura", "particles", "lightning"]) {
    await page.setChecked("#form-5-" + key, enabled);
  }
  await page.click("#power-save");
  assert.match(await page.textContent("#power-status"), /Saved/);
  await page.click("#power-settings summary");
  assert.equal(await page.textContent("#active-form"), "Azul");
}
