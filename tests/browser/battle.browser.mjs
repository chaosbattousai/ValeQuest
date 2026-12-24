// Plays the whole boss flow: see player.mjs. Usage: node tests/browser/battle.browser.mjs [file]
import assert from "node:assert/strict";
import { newGame, openMap, runScenarios, unanswered, wonGolem } from "./player.mjs";

// Answers until `until` says stop. `correct` decides each answer from the index of the question.
async function answerFight({ page, snap, scenario }, correct, until = () => false) {
  for (let turn = 0; turn < 90; turn++) {
    const state = await page.evaluate(wanted => {
      const game = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(key => /valequest\.game(?!\.)/u.test(key))));
      const attempt = game.activeExam, form = document.querySelector("#form-exam");
      if (!attempt || !form) return null;
      const terms = window.testTerms;
      const record = attempt.questions[attempt.index], good = wanted === null ? attempt.index % 2 === 0 : wanted;
      const { type, answer } = terms[record.termId].topics.find(t => t.id === record.topicId).questions.find(p => p.id === record.id);
      const tell = control => control.dispatchEvent(new Event("input", { bubbles: true }));
      if (type === "order") {
        const order = good ? answer.order : [...answer.order].reverse();
        for (const id of order) document.querySelector(`#controls-exam [data-action="exam-add-card"][data-card="${CSS.escape(id)}"]`).click();
      } else if (answer.matches) {
        for (const select of form.querySelectorAll("select")) {
          const key = select.name, values = [...select.options].map(o => o.value).filter(Boolean);
          select.value = good ? answer.matches[key] : values.find(v => v !== answer.matches[key]);
          tell(select);
        }
      } else if (type === "written") {
        const input = form.querySelector('input[type="text"]'); input.value = good ? answer.accepted[0] : "zzz"; tell(input);
      } else {
        const expected = type === "multiple_choice" ? answer.optionIds : [String(answer.optionId ?? answer.value)];
        const inputs = [...form.querySelectorAll("#controls-exam input")];
        const picked = good ? inputs.filter(i => expected.includes(i.value)) : [inputs.find(i => !expected.includes(i.value))];
        for (const input of picked) { input.checked = true; tell(input); }
      }
      form.requestSubmit();
      const after = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(key => /valequest\.game(?!\.)/u.test(key))));
      const closed = after.activeExam ? null : after.exams.at(-1).questions[attempt.index];
      return { index: attempt.index, good, marked: (after.activeExam?.questions[attempt.index] ?? closed).correct };
    }, correct);
    if (!state) return turn;
    assert.equal(state.marked, state.good, `${scenario}: question ${state.index} marked as expected`);
    await snap(`answer ${state.index} ${state.good}`);
    if (await until(state)) return turn + 1;
  }
  assert.fail(`${scenario}: the fight never ended`);
}
const scenarios = {
  "golem won": [newGame(), async ui => {
    const { page, press, snap, saved, title, text } = ui, answer = (...options) => answerFight(ui, ...options);
    await openMap(ui); await press("go-golem");
    assert.equal(await title(), "Sala de desafíos");
    await press("start-boss-chosen"); assert.equal(await text("#notice-topics-chosen"), "Elige al menos un tema.");
    await press("start-boss");
    await page.locator("#form-exam [type=submit]").click(); assert.match(await text("#notice-exam"), /Completa tu respuesta/u); await snap("empty answer");
    await answer(null, state => state.index === 5);
    await page.keyboard.press("Escape"); await snap("escape"); assert.match(await text("#lookup"), /Simulacro en pausa/u);
    await press("resume-exam"); await press("pause-exam"); await press("exam-home");
    assert.equal((await saved()).activeExam, null);
    await openMap(ui); await press("go-golem"); assert.match(await text(".challenge-resume"), /6 de \d+ respuestas/u);
    await press("resume-exam");
    const { index } = (await saved()).activeExam;
    await page.reload(); await page.locator(".scene-battle").waitFor(); await page.waitForFunction(() => !document.querySelector("#game").inert); await snap("reload");
    assert.equal((await saved()).activeExam.index, index, "a reload keeps the question");
    await answer(true, () => page.locator(".decision-fight").count());
    await press("continue-fight"); await answer(false, () => true);
    await press("finish-fight"); assert.equal(await title(), "¡Victoria!");
    const last = (await saved()).exams.at(-1); assert.ok(last.early && last.xpEarned > 0);
    await press("see-result"); assert.equal(await page.locator(".loki-result.loki-celebration").count(), 1, "Loki celebrates a new victory");
    await press("history-exams"); await press("result-exam", "0"); await press("history-exams"); await press("bosses"); await press("back-to-rpg");
  }],
  "chosen topics abandoned": [newGame(), async ui => {
    const { page, press, saved } = ui, answer = (...options) => answerFight(ui, ...options);
    await openMap(ui); await press("go-golem");
    await page.locator('[name="topic-chosen"]').first().check(); await press("start-boss-chosen");
    const { id, chosenTopics } = (await saved()).activeExam; assert.equal(chosenTopics.length, 1);
    await answer(true, () => true);
    await press("pause-exam"); await press("confirm-abandon"); await press("abandon-exam");
    assert.deepEqual((await saved()).abandonedExams, [id]);
    await page.locator('[name="topic-chosen"]').first().check(); await press("start-boss-chosen");
    await answer(true, () => page.locator(".decision-fight, .ending-fight").count());
    if (await page.locator(".decision-fight").count()) await press("finish-fight");
    await press("map-challenge");
  }],
  "golem lost": [newGame(), async ui => {
    const { press, saved, title, page } = ui, answer = (...options) => answerFight(ui, ...options);
    await openMap(ui); await press("go-golem"); await press("start-boss");
    await answer(false); assert.equal(await title(), "Descansemos un momento"); assert.ok((await saved()).exams.at(-1).fallen);
    await press("see-result"); assert.equal(await title(), "Te quedaste sin corazones");
    await press("bosses"); await press("start-boss"); await answer(false);
    await press("fight-again"); assert.equal((await saved()).activeExam.index, 0);
    await answer(false); await press("study-after-fight"); assert.equal(await page.locator("#adventure-global").isVisible(), true);
  }],
  "dragon": [newGame(), async ui => {
    const { page, press, saved, title, text } = ui, answer = (...options) => answerFight(ui, ...options);
    await openMap(ui); await press("select-term", "dragon"); await press("bosses");
    await page.locator('[name="term-exam"]:checked').uncheck(); await press("start-dragon"); assert.match(await text("#notice-selection"), /al menos un parcial/u);
    await page.locator('[name="term-exam"]').first().check(); await press("start-dragon");
    await answer(true, () => page.locator(".decision-fight").count()); await press("continue-fight"); await answer(true);
    assert.equal(await title(), "¡Victoria!"); assert.ok((await saved()).exams.at(-1).bonusGold > 0);
    await press("see-result"); await press("map-challenge"); await press("bosses"); await press("start-dragon");
    await answer(false); await press("fight-again"); assert.equal((await saved()).activeExam.type, "dragon");
  }],
  // Attempts saved by older versions: without hearts, and one left aside by another device.
  "older attempts": [newGame({ activeExam: { ...unanswered(wonGolem), id: "old", lives: undefined, questions: unanswered(wonGolem).questions.slice(0, 6) },
    otherExams: [{ ...unanswered(wonGolem), id: "other", fight: undefined, starRules: undefined, lives: undefined, type: "dragon", questions: unanswered(wonGolem).questions.slice(0, 4) }] }), async ui => {
    const { press, title, page, snap } = ui, answer = (...options) => answerFight(ui, ...options);
    await snap("restored"); assert.equal(await page.locator(".scene-battle").count(), 0);
    await answer(null); assert.equal(await title(), "Resultado del combate");
    await press("bosses"); await press("resume-alternative", "0"); await answer(true); assert.equal(await title(), "Resultado del simulacro");
    await press("history-exams");
  }]
};
await runScenarios("Battle", scenarios);
