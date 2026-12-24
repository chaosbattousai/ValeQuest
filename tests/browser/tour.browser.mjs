// Plays everything but the boss fights: see player.mjs. Usage: node tests/browser/tour.browser.mjs [file]
import assert from "node:assert/strict";
import { newGame, openMap, passedMission, runScenarios, term } from "./player.mjs";

const item = (id, name, slot, price) => ({ id, name, slot_id: slot, price, kind: "simple", icon: `${id}.png`, for_sale: true, layers: [], check: 1 });
const slots = Object.entries({ head: "Sombreros", neck: "Pañuelos", backpack: "Mochilas", medal: "Medallas", shield: "Escudos", wings: "Alas", aura: "Auras" });
const store = { schema: 1, slots: slots.map(([id, name], i) => ({ id, name, position: i + 1, check: 1 })), fits: [],
  items: [item("test-crown", "Corona de prueba", "head", 90000), item("test-hat", "Gorro de prueba", "head", 20), item("test-medal", "Medalla de prueba", "medal", 30)] };
const firstDay = () => newGame({ exams: [], history: {} });

// Fills the open exercise, right or wrong, and submits it.
async function solve({ page, snap }, good) {
  await page.evaluate(right => {
    const terms = window.testTerms;
    const id = document.querySelector("#scene").dataset.question, form = document.querySelector("#exercise");
    const { type, answer: given } = Object.values(terms).flatMap(t => t.topics).flatMap(t => t.questions).find(p => p.id === id);
    const tell = control => control.dispatchEvent(new Event("input", { bubbles: true }));
    if (type === "order") {
      for (let left; (left = form.querySelector('[data-action="remove-card"]'));) left.click();
      for (const card of right ? given.order : [...given.order].reverse()) form.querySelector(`[data-action="add-card"][data-card="${CSS.escape(card)}"]`).click();
    } else if (given.matches) for (const select of form.querySelectorAll("select")) {
      const values = [...select.options].map(o => o.value).filter(Boolean), answer = given.matches[select.name];
      select.value = right ? answer : values.find(v => v !== answer);
      tell(select);
    } else if (type === "written") {
      const input = form.querySelector('input[type="text"]'); input.value = right ? given.accepted[0] : "zzz"; tell(input);
    } else {
      const expected = type === "multiple_choice" ? given.optionIds : [String(given.optionId ?? given.value)];
      const inputs = [...form.querySelectorAll('input[name="option"], input[type="radio"]')];
      for (const input of inputs) input.checked = false;
      for (const input of right ? inputs.filter(i => expected.includes(i.value)) : [inputs.find(i => !expected.includes(i.value))]) { input.checked = true; tell(input); }
    }
    form.requestSubmit();
  }, good);
  await snap(`solve ${good}`);
}
const stageOf = async ({ saved }) => { const game = await saved(); return game.missions[game.activeTopicId].stage; };
// Goes to the summary; `good` decides each answer from its position.
async function finishMission(ui, good) {
  if (await stageOf(ui) === "lesson") await ui.press("stage-practice");
  for (let turn = 0; turn < 80 && await stageOf(ui) !== "summary"; turn++) {
    if (await ui.page.locator("#exercise").count()) await solve(ui, good(turn));
    await ui.press("next");
  }
  assert.equal(await stageOf(ui), "summary");
}
const closeDialog = async ({ page, snap }) => { await page.keyboard.press("Escape"); await snap("close dialog"); };
const openMenu = page => page.locator(".nav-more > summary").click();
const available = (page, action) => page.locator(`[data-action="${action}"]`).filter({ visible: true }).count();

const scenarios = {
  "first day": [firstDay(), async ui => {
    const { page, press, snap, saved } = ui;
    await snap("home"); await openMap(ui); await snap("world");
    await press("enter-term"); await press("select-stop", term.topics[1].id); await press("go-board");
    await press("map-subject"); await press("enter-term"); await press("open-mission-board", term.topics[2].id);
    await press("map"); await press("go-stop"); await press("concept"); await closeDialog(ui); await press("example"); await closeDialog(ui);
    await press("stage-practice");
    await page.locator("[type=submit][form=exercise]").click(); await snap("empty answer");
    await press("hint"); await press("other-hint"); await closeDialog(ui);
    for (const help of ["concept", "tables", "example"]) if (await available(page, help)) { await press(help); await closeDialog(ui); }
    await solve(ui, false); await press("solution"); await closeDialog(ui); await solve(ui, true);
    await press("next"); await press("previous"); await press("stage-lesson");
    await press("pause"); await press("resume");
    await openMenu(page); await press("missions"); await press("change-topic", term.topics[0].id);
    await finishMission(ui, turn => turn % 3 > 0);
    for (const action of ["stage-reinforcement", "reinforce"]) if (await available(page, action)) { await press(action); break; }
    await finishMission(ui, () => true);
    if (await available(page, "continue-campaign")) await press("continue-campaign");
    await press("home"); await press("continue-subject"); await page.reload(); await page.waitForFunction(() => { const game = document.querySelector("#game"); return !game.hidden && !game.inert; }); await snap("reload");
    assert.ok((await saved()).xpIds.length > 3);
  }],
  "attempts": [firstDay(), async ui => {
    const { page, press, saved } = ui;
    await openMap(ui); await press("enter-term"); await press("go-stop");
    await finishMission(ui, () => true);
    const first = await saved(), topic = first.activeTopicId, id = first.missions[topic].id;
    await press("other"); assert.equal((await saved()).history[topic].length, 1);
    await press("pause"); await press("attempts"); await press("resume-attempt", "0"); assert.equal((await saved()).missions[topic].id, id);
    await press("map"); await press("back-to-adventure").catch(() => {});
    if (await page.locator("#map-global").isVisible()) await press("go-stop");
    assert.equal((await saved()).missions[topic].freeTraining, true, "a passed mission opens as training");
  }],
  "sheet and store": [newGame(), async ui => {
    const { page, press, snap, saved, text } = ui;
    await press("card"); await press("store"); await page.locator('[data-accessory="test-hat"]').waitFor(); await snap("catalogue");
    await page.locator("#category-store").selectOption("medal"); await snap("medals"); await page.locator("#category-store").selectOption(""); await snap("all");
    await press("try-accessory", "test-hat"); await page.locator('[name="fitting-pet"][value="loki"]').check(); await snap("try on Loki"); await closeDialog(ui);
    await press("buy-accessory", "test-hat"); await press("cancelar-purchase"); assert.deepEqual((await saved()).purchases, []);
    for (const id of ["test-hat", "test-medal"]) { await press("buy-accessory", id); await press("confirm-purchase", id); }
    assert.deepEqual((await saved()).purchases.map(c => c.accessory), ["test-hat", "test-medal"]);
    assert.match(await text("#notice-purchase-store"), /está en tu mochila/u);
    await press("back-to-store"); await press("choose-pet-equipment", "haru"); await press("toggle-accessory-store", "test-hat");
    await press("choose-pet-equipment", "loki"); await press("toggle-accessory-store", "test-hat"); await press("toggle-accessory-store", "test-hat"); await press("toggle-accessory-store", "test-hat");
    await page.locator('[data-action="display-medal"][data-key*="test-medal"]').first().click(); await page.waitForTimeout(100); await snap("show medal");
    assert.equal((await saved()).preferences.displayedMedals.length, 1);
    await press("store"); await press("backpack-from-store"); await press("back-to-rpg"); await press("store"); await press("back-to-store");
  }],
  "review": [newGame({ missions: { [term.topics[0].id]: passedMission(term.topics[0]) } }), async ui => {
    const { page, press, saved } = ui;
    await press("card"); await press("review-spaced");
    const { activeTopicId } = await saved(); assert.equal((await saved()).missions[activeTopicId].review, true);
    await finishMission(ui, () => true); assert.notEqual((await saved()).missions[activeTopicId].reviewGold, undefined);
    await press("map");
    if (await available(page, "train-topic")) await press("train-topic");
  }],
  "library and translation": [firstDay(), async ui => {
    const { page, press, snap } = ui;
    await press("library"); await page.locator('.library-link').filter({ visible: true }).nth(1).click(); await snap("second resource"); await press("back-to-rpg");
    await page.locator('[data-action="open-world"]').filter({ hasText: "Science" }).first().click(); await snap("english world");
    await press("enter-term"); await press("go-stop"); await press("toggle-translation");
    await press("library"); if (await available(page, "toggle-translation-library")) await press("toggle-translation-library"); await press("back-to-rpg");
    await press("stage-practice"); await press("hint"); await closeDialog(ui); await press("concept"); await closeDialog(ui); await press("example"); await closeDialog(ui);
    if (await available(page, "tables")) { await press("tables"); await closeDialog(ui); }
    await solve(ui, false); await press("solution"); await closeDialog(ui); await press("toggle-translation"); await solve(ui, true);
    await page.locator("#loki-control").click(); await snap("Loki folded"); await page.locator("#loki-control").click(); await snap("Loki open");
    await press("map"); const term = page.locator("#selector-term-map");
    if (await term.count()) { await term.selectOption({ index: 1 }); await snap("other term"); }
    const filter = page.locator("#filter-trainings");
    if (await filter.count()) { await filter.selectOption({ index: 1 }); await snap("training of a term"); }
  }],
  "backup": [newGame(), async ui => {
    const { page, press, snap, saved } = ui;
    await openMenu(page); await press("account-cloud");
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator('#lookup [data-action="export"]').click()]);
    assert.equal(download.suggestedFilename(), "valequest-progress.json");
    const copy = JSON.parse(await (await import("node:fs/promises")).readFile(await download.path(), "utf8"));
    await closeDialog(ui); await openMap(ui); await press("enter-term"); await press("go-stop"); await press("pause"); await press("backup");
    const choose = content => page.locator("#file-progress").setInputFiles({ name: "copy.json", mimeType: "application/json", buffer: Buffer.from(content) });
    await choose("{"); await page.waitForFunction(() => /dañada/u.test(document.querySelector("#lookup").innerText)); await snap("damaged copy");
    await choose(JSON.stringify(copy)); await page.locator('[data-action="import"]').waitFor(); await snap("valid copy"); await press("import");
    assert.equal((await saved()).exams.length, 1);
  }]
};
await runScenarios("Tour", scenarios, store);
