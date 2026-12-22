// Plays the whole boss flow in real Chrome with a fixed clock and a fixed random sequence, so two runs of the same code are identical.
// Build first: node scripts/compilar-juego.mjs --pages
// Usage: node tests/browser/battle.browser.mjs [file]   With a file, writes every screen and saved game there: to compare a refactor, record before and after.
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { crearMision, registrarRevision } from "../../juego/misiones.mjs";
import { evaluar, secuenciaDeOpciones } from "../../juego/ejercicios.mjs";
import { seleccionarJefe, vidasIniciales } from "../../juego/jefes.mjs";

const traceFile = process.argv[2];
const root = new URL("../../", import.meta.url);
const server = createServer((request, response) => {
  if (request.url !== "/") { response.statusCode = 404; return response.end(); }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(readFileSync(new URL(".valequest-pages/index.html", root)));
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));

// A player who already passed every mission of Sociales and beat its golem: every challenge is open.
const term = JSON.parse(readFileSync(new URL("contenido/sociales/parcial1.json", root), "utf8").replace(/^\uFEFF/u, ""));
const right = ({ tipo, respuesta }) => ({ "opcion-multiple": respuesta.opcionId, "seleccion-multiple": respuesta.opcionesIds, "verdadero-falso": respuesta.valor,
  escrita: respuesta.aceptadas?.[0], ordenar: respuesta.orden })[tipo] ?? respuesta.asignaciones;
let seed = 1;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
function passedMission(topic) {
  const mission = crearMision(topic, [], random);
  mission.id = `passed-${topic.id}`; // its own id is random
  for (const [id, record] of Object.entries(mission.preguntas)) {
    const question = topic.preguntas.find(item => item.id === id);
    record.borrador = right(question);
    registrarRevision(mission, question, record, evaluar(question, record.borrador), undefined, 1000);
  }
  return mission;
}
const chosen = seleccionarJefe(term, list => list, (question, topic) => {
  const { opciones, elementos } = secuenciaDeOpciones(question, random);
  return { id: question.id, capituloId: term.id, temaId: topic.id, opciones, elementos, borrador: null, respuesta: right(question), correcta: true };
});
const wonGolem = { id: "g1", materiaId: "sociales", tipo: "jefe", seleccion: [term.id], ...chosen, indice: chosen.preguntas.length, combate: true,
  reglasEstrellas: 2, fecha: "2026-12-06T10:00:00.000Z", vidas: vidasIniciales(chosen.preguntas) };
const unanswered = attempt => ({ ...attempt, indice: 0, fecha: undefined, preguntas: attempt.preguntas.map(item => ({ ...item, respuesta: null, correcta: null })) });
const newGame = (extra = {}) => JSON.parse(JSON.stringify({ version: 2, temaActivo: null, misiones: {}, preferencias: {}, xpIds: [], simulacros: [wonGolem],
  historial: Object.fromEntries(term.temas.map(topic => [topic.id, [passedMission(topic)]])), ...extra }));

const browser = await chromium.launch({ channel: "chrome", headless: true });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

async function play(scenario, game, steps) {
  const trace = [];
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", reducedMotion: "reduce" });
  let revision = 1;
  await context.route("https://*.supabase.co/**", route => {
    const request = route.request(), url = new URL(request.url());
    const send = json => route.fulfill({ json, headers: cors });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.pathname.includes("acceso-vale")) return send({ access_token: "t", refresh_token: "r", user: { id: "player" } });
    if (url.pathname.endsWith("my_access")) return send({ user_id: "player", name: "Vale", role: "player", permissions: ["play", "view_progress"], profiles: [{ id: "p", name: "Vale" }] });
    if (url.pathname.endsWith("valequest_partidas")) return send([{ perfil_id: "p", revision, datos: game }]);
    if (url.pathname.includes("/rpc/")) { game = request.postDataJSON().p_datos; return send(++revision); }
    return send([]);
  });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.setFixedTime(new Date("2026-12-20T15:00:00Z"));
  await page.addInitScript(() => {
    let state = 7;
    Math.random = () => (state = state * 16807 % 2147483647) / 2147483647;
    crypto.getRandomValues = list => { for (let i = 0; i < list.length; i++) list[i] = Math.floor(Math.random() * 4294967296); return list; };
  });
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(key => /valequest\.perfil(?!\.)/u.test(key)))));
  async function snap(step) {
    if (!traceFile) return;
    trace.push({ step: `${scenario}: ${step}`, ...await page.evaluate(() => {
      const visible = selector => { const node = document.querySelector(selector); return node && !node.hidden ? node.innerHTML.replace(/data:[^"')\s]+/gu, "data:") : null; };
      const active = document.activeElement;
      return { view: document.querySelector("#pantalla-rpg").dataset.vista, screen: visible("#pantalla-rpg"), map: visible("#mapa-global"),
        dialog: document.querySelector("#consulta").open ? visible("#consulta") : null, topbar: document.querySelector(".topbar").inert,
        focus: `${active.tagName}#${active.id} ${active.dataset.action ?? ""} ${active.dataset.id ?? ""}` };
    }), game: await saved() });
  }
  // Clicks through the page's own events; the last visible one, because a dialog comes after the screen behind it.
  async function press(action, id) {
    await page.locator(`[data-action="${action}"]${id ? `[data-id="${id}"]` : ""}`).filter({ visible: true }).last().click();
    await snap(`${action}${id ? ` ${id}` : ""}`);
  }
  // Answers until `until` says stop. `correct` decides each answer from the index of the question.
  async function answer(correct, until = () => false) {
    for (let turn = 0; turn < 90; turn++) {
      const state = await page.evaluate(wanted => {
        const game = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(key => /valequest\.perfil(?!\.)/u.test(key))));
        const attempt = game.simulacroActivo, form = document.querySelector("#formulario-examen");
        if (!attempt || !form) return null;
        const { capitulos } = JSON.parse(document.querySelector("#datos-valequest").textContent);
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
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.getByLabel("Usuario o correo").fill("Vale");
  await page.getByLabel("Contraseña", { exact: true }).fill("Clave-ficticia");
  await page.getByRole("button", { name: "Entrar a la aventura" }).click();
  await page.locator("#juego").waitFor();
  await page.waitForFunction(() => !document.querySelector("#juego").inert);
  await steps({ page, press, answer, snap, saved, title: () => page.locator("#titulo-rpg").textContent(), text: selector => page.locator(selector).innerText() });
  assert.deepEqual(errors, [], scenario);
  await context.close();
  return trace;
}

const openMap = async ({ page }) => { await page.getByRole("button", { name: /Estudios Sociales/u }).first().click(); await page.locator('[data-action="ir-golem"]').first().waitFor(); };

const scenarios = {
  "golem won": [newGame(), async ui => {
    const { page, press, answer, snap, saved, title, text } = ui;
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
    await press("ver-resultado-cierre"); await press("historial-simulacros"); await press("resultado-simulacro", "0"); await press("historial-simulacros"); await press("jefes"); await press("volver-rpg");
  }],
  "chosen topics abandoned": [newGame(), async ui => {
    const { page, press, answer, saved } = ui;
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
    const { press, answer, saved, title, page } = ui;
    await openMap(ui); await press("ir-golem"); await press("iniciar-jefe");
    await answer(false); assert.equal(await title(), "Descansemos un momento"); assert.ok((await saved()).simulacros.at(-1).caido);
    await press("ver-resultado-cierre"); assert.equal(await title(), "Te quedaste sin corazones");
    await press("jefes"); await press("iniciar-jefe"); await answer(false);
    await press("otra-vez-combate"); assert.equal((await saved()).simulacroActivo.indice, 0);
    await answer(false); await press("estudiar-tras-combate"); assert.equal(await page.locator("#aventura-global").isVisible(), true);
  }],
  "dragon": [newGame(), async ui => {
    const { page, press, answer, saved, title, text } = ui;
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
    const { press, answer, title, page, snap } = ui;
    await snap("restored"); assert.equal(await page.locator(".escena-batalla").count(), 0);
    await answer(null); assert.equal(await title(), "Resultado del combate");
    await press("jefes"); await press("reanudar-alternativo", "0"); await answer(true); assert.equal(await title(), "Resultado del simulacro");
    await press("historial-simulacros");
  }]
};
try {
  // Each scenario has its own browser context, so they run at the same time.
  const trace = (await Promise.all(Object.entries(scenarios).map(([name, [game, steps]]) => play(name, game, steps)))).flat();
  if (traceFile) writeFileSync(traceFile, JSON.stringify(trace));
  console.log(`Battle: ${Object.keys(scenarios).length} scenarios played in Chrome${traceFile ? `, ${trace.length} steps recorded` : ""}.`);
} finally { await browser.close(); server.close(); }
