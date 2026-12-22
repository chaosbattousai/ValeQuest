// Plays the whole boss flow: see player.mjs. Usage: node tests/browser/battle.browser.mjs [file]
import assert from "node:assert/strict";
import { newGame, openMap, runScenarios, unanswered, wonGolem } from "./player.mjs";

// Answers until `until` says stop. `correct` decides each answer from the index of the question.
async function answerFight({ page, snap, scenario }, correct, until = () => false) {
  for (let turn = 0; turn < 90; turn++) {
    const state = await page.evaluate(wanted => {
      const game = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(key => /valequest\.perfil(?!\.)/u.test(key))));
      const attempt = game.simulacroActivo, form = document.querySelector("#formulario-examen");
      if (!attempt || !form) return null;
      const capitulos = window.testTerms;
      const record = attempt.preguntas[attempt.indice], good = wanted === null ? attempt.indice % 2 === 0 : wanted;
      const { tipo, respuesta } = capitulos[record.capituloId].temas.find(t => t.id === record.temaId).preguntas.find(p => p.id === record.id);
      const tell = control => control.dispatchEvent(new Event("input", { bubbles: true }));
      if (tipo === "ordenar") {
        const order = good ? respuesta.orden : [...respuesta.orden].reverse();
        for (const id of order) document.querySelector(`#controles-examen [data-action="examen-agregar-ficha"][data-ficha="${CSS.escape(id)}"]`).click();
      } else if (respuesta.asignaciones) {
        for (const select of form.querySelectorAll("select")) {
          const key = select.name, values = [...select.options].map(o => o.value).filter(Boolean);
          select.value = good ? respuesta.asignaciones[key] : values.find(v => v !== respuesta.asignaciones[key]);
          tell(select);
        }
      } else if (tipo === "escrita") {
        const input = form.querySelector('input[type="text"]'); input.value = good ? respuesta.aceptadas[0] : "zzz"; tell(input);
      } else {
        const expected = tipo === "seleccion-multiple" ? respuesta.opcionesIds : [String(respuesta.opcionId ?? respuesta.valor)];
        const inputs = [...form.querySelectorAll("#controles-examen input")];
        const picked = good ? inputs.filter(i => expected.includes(i.value)) : [inputs.find(i => !expected.includes(i.value))];
        for (const input of picked) { input.checked = true; tell(input); }
      }
      form.requestSubmit();
      const after = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(key => /valequest\.perfil(?!\.)/u.test(key))));
      const closed = after.simulacroActivo ? null : after.simulacros.at(-1).preguntas[attempt.indice];
      return { index: attempt.indice, good, marked: (after.simulacroActivo?.preguntas[attempt.indice] ?? closed).correcta };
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
    await openMap(ui); await press("ir-golem");
    assert.equal(await title(), "Sala de desafíos");
    await press("iniciar-jefe-elegido"); assert.equal(await text("#aviso-temas-elegidos"), "Elige al menos un tema.");
    await press("iniciar-jefe");
    await page.locator("#formulario-examen [type=submit]").click(); assert.match(await text("#aviso-examen"), /Completa tu respuesta/u); await snap("empty answer");
    await answer(null, state => state.index === 5);
    await page.keyboard.press("Escape"); await snap("escape"); assert.match(await text("#consulta"), /Simulacro en pausa/u);
    await press("reanudar-simulacro"); await press("pausar-simulacro"); await press("simulacro-inicio");
    assert.equal((await saved()).simulacroActivo, null);
    await openMap(ui); await press("ir-golem"); assert.match(await text(".desafio-reanudar"), /6 de \d+ respuestas/u);
    await press("reanudar-simulacro");
    const { indice } = (await saved()).simulacroActivo;
    await page.reload(); await page.locator(".escena-batalla").waitFor(); await page.waitForFunction(() => !document.querySelector("#juego").inert); await snap("reload");
    assert.equal((await saved()).simulacroActivo.indice, indice, "a reload keeps the question");
    await answer(true, () => page.locator(".decision-combate").count());
    await press("seguir-combate"); await answer(false, () => true);
    await press("terminar-combate"); assert.equal(await title(), "¡Victoria!");
    const last = (await saved()).simulacros.at(-1); assert.ok(last.anticipado && last.xpGanada > 0);
    await press("ver-resultado-cierre"); assert.equal(await page.locator(".loki-resultado.loki-festejo").count(), 1, "Loki celebrates a new victory");
    await press("historial-simulacros"); await press("resultado-simulacro", "0"); await press("historial-simulacros"); await press("jefes"); await press("volver-rpg");
  }],
  "chosen topics abandoned": [newGame(), async ui => {
    const { page, press, saved } = ui, answer = (...options) => answerFight(ui, ...options);
    await openMap(ui); await press("ir-golem");
    await page.locator('[name="tema-elegido"]').first().check(); await press("iniciar-jefe-elegido");
    const { id, temasElegidos } = (await saved()).simulacroActivo; assert.equal(temasElegidos.length, 1);
    await answer(true, () => true);
    await press("pausar-simulacro"); await press("confirmar-abandono"); await press("abandonar-simulacro");
    assert.deepEqual((await saved()).simulacrosAbandonados, [id]);
    await page.locator('[name="tema-elegido"]').first().check(); await press("iniciar-jefe-elegido");
    await answer(true, () => page.locator(".decision-combate, .cierre-combate").count());
    if (await page.locator(".decision-combate").count()) await press("terminar-combate");
    await press("mapa-desafio");
  }],
  "golem lost": [newGame(), async ui => {
    const { press, saved, title, page } = ui, answer = (...options) => answerFight(ui, ...options);
    await openMap(ui); await press("ir-golem"); await press("iniciar-jefe");
    await answer(false); assert.equal(await title(), "Descansemos un momento"); assert.ok((await saved()).simulacros.at(-1).caido);
    await press("ver-resultado-cierre"); assert.equal(await title(), "Te quedaste sin corazones");
    await press("jefes"); await press("iniciar-jefe"); await answer(false);
    await press("otra-vez-combate"); assert.equal((await saved()).simulacroActivo.indice, 0);
    await answer(false); await press("estudiar-tras-combate"); assert.equal(await page.locator("#aventura-global").isVisible(), true);
  }],
  "dragon": [newGame(), async ui => {
    const { page, press, saved, title, text } = ui, answer = (...options) => answerFight(ui, ...options);
    await openMap(ui); await press("seleccionar-parcial", "dragon"); await press("jefes");
    await page.locator('[name="parcial-examen"]:checked').uncheck(); await press("iniciar-dragon"); assert.match(await text("#aviso-seleccion"), /al menos un parcial/u);
    await page.locator('[name="parcial-examen"]').first().check(); await press("iniciar-dragon");
    await answer(true, () => page.locator(".decision-combate").count()); await press("seguir-combate"); await answer(true);
    assert.equal(await title(), "¡Victoria!"); assert.ok((await saved()).simulacros.at(-1).oroBono > 0);
    await press("ver-resultado-cierre"); await press("mapa-desafio"); await press("jefes"); await press("iniciar-dragon");
    await answer(false); await press("otra-vez-combate"); assert.equal((await saved()).simulacroActivo.tipo, "dragon");
  }],
  // Attempts saved by older versions: without hearts, and one left aside by another device.
  "older attempts": [newGame({ simulacroActivo: { ...unanswered(wonGolem), id: "old", vidas: undefined, preguntas: unanswered(wonGolem).preguntas.slice(0, 6) },
    simulacrosAlternativos: [{ ...unanswered(wonGolem), id: "other", combate: undefined, reglasEstrellas: undefined, vidas: undefined, tipo: "dragon", preguntas: unanswered(wonGolem).preguntas.slice(0, 4) }] }), async ui => {
    const { press, title, page, snap } = ui, answer = (...options) => answerFight(ui, ...options);
    await snap("restored"); assert.equal(await page.locator(".escena-batalla").count(), 0);
    await answer(null); assert.equal(await title(), "Resultado del combate");
    await press("jefes"); await press("reanudar-alternativo", "0"); await answer(true); assert.equal(await title(), "Resultado del simulacro");
    await press("historial-simulacros");
  }]
};
await runScenarios("Battle", scenarios);
