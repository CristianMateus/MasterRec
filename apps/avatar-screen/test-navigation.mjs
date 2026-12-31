// Navigate the same panels as an operator. Keep the older English assertions
// independent of the language in the developer's local profile.
export async function englishStudio(page) {
  await page.addInitScript(() => {
    if (location.hostname === "127.0.0.1") localStorage.setItem("avatar-studio-language", "en");
  });
}

export async function openPanel(page, section) {
  const category = !["live", "settings"].includes(section);
  const view = category ? "customize" : section;
  await page.click(`[data-view="${view}"]`);
  if (category) await page.click(`[data-category="${section}"]`);
}

export async function simulate(page, command) {
  await openPanel(page, "transformations");
  const button = page.locator(`[data-power="${command}"]`);
  const summary = button.locator("xpath=ancestor::details[not(@open)]/summary");
  if (await summary.count()) await summary.click();
  if (command === "reset") page.once("dialog", dialog => dialog.accept());
  await button.click();
}
