// Plays everything but the boss fights: see player.mjs. Usage: node tests/browser/tour.browser.mjs [file]
import assert from "node:assert/strict";
import { newGame, openMap, passedMission, runScenarios, term } from "./player.mjs";

const item = (id, name, slot, price) => ({ id, name, slot_id: slot, price, kind: "simple", icon: `${id}.png`, for_sale: true, layers: [], revision: 1 });
const slots = Object.entries({ head: "Sombreros", neck: "Pañuelos", backpack: "Mochilas", medal: "Medallas", shield: "Escudos", wings: "Alas", aura: "Auras" });
const store = { schema: 1, slots: slots.map(([id, name], i) => ({ id, name, position: i + 1, revision: 1 })), fits: [],
  items: [item("test-crown", "Corona de prueba", "head", 90000), item("test-hat", "Gorro de prueba", "head", 20), item("test-medal", "Medalla de prueba", "medal", 30)] };
const firstDay = () => newGame({ simulacros: [], historial: {} });

// Fills the open exercise, right or wrong, and submits it.
async function solve({ page, snap }, good) {
  await page.evaluate(right => {
    const capitulos = window.testTerms;
    const id = document.querySelector("#escena").dataset.pregunta, form = document.querySelector("#ejercicio");
    const { tipo, respuesta } = Object.values(capitulos).flatMap(t => t.temas).flatMap(t => t.preguntas).find(p => p.id === id);
    const tell = control => control.dispatchEvent(new Event("input", { bubbles: true }));
    if (tipo === "ordenar") {
      for (let left; (left = form.querySelector('[data-action="quitar-ficha"]'));) left.click();
      for (const card of right ? respuesta.orden : [...respuesta.orden].reverse()) form.querySelector(`[data-action="agregar-ficha"][data-ficha="${CSS.escape(card)}"]`).click();
    } else if (respuesta.asignaciones) for (const select of form.querySelectorAll("select")) {
      const values = [...select.options].map(o => o.value).filter(Boolean), answer = respuesta.asignaciones[select.name];
      select.value = right ? answer : values.find(v => v !== answer);
      tell(select);
    } else if (tipo === "escrita") {
      const input = form.querySelector('input[type="text"]'); input.value = right ? respuesta.aceptadas[0] : "zzz"; tell(input);
    } else {
      const expected = tipo === "seleccion-multiple" ? respuesta.opcionesIds : [String(respuesta.opcionId ?? respuesta.valor)];
      const inputs = [...form.querySelectorAll('input[name="opcion"], input[type="radio"]')];
      for (const input of inputs) input.checked = false;
      for (const input of right ? inputs.filter(i => expected.includes(i.value)) : [inputs.find(i => !expected.includes(i.value))]) { input.checked = true; tell(input); }
    }
    form.requestSubmit();
  }, good);
  await snap(`solve ${good}`);
}
const stageOf = async ({ saved }) => { const game = await saved(); return game.misiones[game.temaActivo].etapa; };
// Goes to the summary; `good` decides each answer from its position.
async function finishMission(ui, good) {
  if (await stageOf(ui) === "leccion") await ui.press("etapa-practica");
  for (let turn = 0; turn < 80 && await stageOf(ui) !== "resumen"; turn++) {
    if (await ui.page.locator("#ejercicio").count()) await solve(ui, good(turn));
    await ui.press("siguiente");
  }
  assert.equal(await stageOf(ui), "resumen");
}
const closeDialog = async ({ page, snap }) => { await page.keyboard.press("Escape"); await snap("close dialog"); };
const openMenu = page => page.locator(".nav-more > summary").click();
const available = (page, action) => page.locator(`[data-action="${action}"]`).filter({ visible: true }).count();

const scenarios = {
  "first day": [firstDay(), async ui => {
    const { page, press, snap, saved } = ui;
    await snap("home"); await openMap(ui); await snap("world");
    await press("entrar-parcial"); await press("seleccionar-parada", term.temas[1].id); await press("ir-tablon");
    await press("mapa-materia"); await press("entrar-parcial"); await press("abrir-mision-tablon", term.temas[2].id);
    await press("mapa"); await press("ir-parada"); await press("concepto"); await closeDialog(ui); await press("ejemplo"); await closeDialog(ui);
    await press("etapa-practica");
    await page.locator("[type=submit][form=ejercicio]").click(); await snap("empty answer");
    await press("pista"); await press("otra-pista"); await closeDialog(ui);
    for (const help of ["concepto", "tablas", "ejemplo"]) if (await available(page, help)) { await press(help); await closeDialog(ui); }
    await solve(ui, false); await press("solucion"); await closeDialog(ui); await solve(ui, true);
    await press("siguiente"); await press("anterior"); await press("etapa-leccion");
    await press("pausa"); await press("reanudar");
    await openMenu(page); await press("misiones"); await press("cambiar-tema", term.temas[0].id);
    await finishMission(ui, turn => turn % 3 > 0);
    for (const action of ["etapa-refuerzo", "reforzar"]) if (await available(page, action)) { await press(action); break; }
    await finishMission(ui, () => true);
    if (await available(page, "continuar-campana")) await press("continuar-campana");
    await press("inicio"); await press("continuar-materia"); await page.reload(); await page.waitForFunction(() => { const game = document.querySelector("#juego"); return !game.hidden && !game.inert; }); await snap("reload");
    assert.ok((await saved()).xpIds.length > 3);
  }],
  "attempts": [firstDay(), async ui => {
    const { page, press, saved } = ui;
    await openMap(ui); await press("entrar-parcial"); await press("ir-parada");
    await finishMission(ui, () => true);
    const first = await saved(), topic = first.temaActivo, id = first.misiones[topic].id;
    await press("otra"); assert.equal((await saved()).historial[topic].length, 1);
    await press("pausa"); await press("intentos"); await press("retomar-intento", "0"); assert.equal((await saved()).misiones[topic].id, id);
    await press("mapa"); await press("volver-aventura").catch(() => {});
    if (await page.locator("#mapa-global").isVisible()) await press("ir-parada");
    assert.equal((await saved()).misiones[topic].entrenamientoLibre, true, "a passed mission opens as training");
  }],
  "sheet and store": [newGame(), async ui => {
    const { page, press, snap, saved, text } = ui;
    await press("ficha"); await press("tienda"); await page.locator('[data-accesorio="test-hat"]').waitFor(); await snap("catalogue");
    await page.locator("#categoria-tienda").selectOption("medal"); await snap("medals"); await page.locator("#categoria-tienda").selectOption(""); await snap("all");
    await press("probar-accesorio", "test-hat"); await page.locator('[name="probador-mascota"][value="loki"]').check(); await snap("try on Loki"); await closeDialog(ui);
    await press("comprar-accesorio", "test-hat"); await press("cancelar-compra"); assert.equal((await saved()).compras, undefined);
    for (const id of ["test-hat", "test-medal"]) { await press("comprar-accesorio", id); await press("confirmar-compra", id); }
    assert.deepEqual((await saved()).compras.map(c => c.accesorio), ["test-hat", "test-medal"]);
    assert.match(await text("#aviso-compra-tienda"), /está en tu mochila/u);
    await press("volver-tienda"); await press("elegir-mascota-equipo", "haru"); await press("alternar-accesorio-tienda", "test-hat");
    await press("elegir-mascota-equipo", "loki"); await press("alternar-accesorio-tienda", "test-hat"); await press("alternar-accesorio-tienda", "test-hat"); await press("alternar-accesorio-tienda", "test-hat");
    await page.locator('[data-action="lucir-medalla"][data-clave*="test-medal"]').first().click(); await page.waitForTimeout(100); await snap("show medal");
    assert.equal((await saved()).preferencias.medallasLucidas.length, 1);
    await press("tienda"); await press("mochila-desde-tienda"); await press("volver-rpg"); await press("tienda"); await press("volver-tienda");
  }],
  "review": [newGame({ misiones: { [term.temas[0].id]: passedMission(term.temas[0]) } }), async ui => {
    const { page, press, saved } = ui;
    await press("ficha"); await press("repaso-espaciado");
    const { temaActivo } = await saved(); assert.equal((await saved()).misiones[temaActivo].repaso, true);
    await finishMission(ui, () => true); assert.notEqual((await saved()).misiones[temaActivo].oroRepaso, undefined);
    await press("mapa");
    if (await available(page, "entrenar-tema")) await press("entrenar-tema");
  }],
  "library and translation": [firstDay(), async ui => {
    const { page, press, snap } = ui;
    await press("biblioteca"); await page.locator('.biblioteca-enlace').filter({ visible: true }).nth(1).click(); await snap("second resource"); await press("volver-rpg");
    await page.locator('[data-action="abrir-mundo"]').filter({ hasText: "Science" }).first().click(); await snap("english world");
    await press("entrar-parcial"); await press("ir-parada"); await press("alternar-traduccion");
    await press("biblioteca"); if (await available(page, "alternar-traduccion-biblioteca")) await press("alternar-traduccion-biblioteca"); await press("volver-rpg");
    await press("etapa-practica"); await press("pista"); await closeDialog(ui); await press("concepto"); await closeDialog(ui); await press("ejemplo"); await closeDialog(ui);
    if (await available(page, "tablas")) { await press("tablas"); await closeDialog(ui); }
    await solve(ui, false); await press("solucion"); await closeDialog(ui); await press("alternar-traduccion"); await solve(ui, true);
    await page.locator("#loki-control").click(); await snap("Loki folded"); await page.locator("#loki-control").click(); await snap("Loki open");
    await press("mapa"); const term = page.locator("#selector-capitulo-mapa");
    if (await term.count()) { await term.selectOption({ index: 1 }); await snap("other term"); }
    const filter = page.locator("#filtro-entrenamientos");
    if (await filter.count()) { await filter.selectOption({ index: 1 }); await snap("training of a term"); }
  }],
  "backup": [newGame(), async ui => {
    const { page, press, snap, saved } = ui;
    await openMenu(page); await press("cuenta-nube");
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator('#consulta [data-action="exportar"]').click()]);
    assert.equal(download.suggestedFilename(), "valequest-progreso.json");
    const copy = JSON.parse(await (await import("node:fs/promises")).readFile(await download.path(), "utf8"));
    await closeDialog(ui); await openMap(ui); await press("entrar-parcial"); await press("ir-parada"); await press("pausa"); await press("respaldo");
    const choose = content => page.locator("#archivo-progreso").setInputFiles({ name: "copy.json", mimeType: "application/json", buffer: Buffer.from(content) });
    await choose("{"); await page.waitForFunction(() => /dañada/u.test(document.querySelector("#consulta").innerText)); await snap("damaged copy");
    await choose(JSON.stringify(copy)); await page.locator('[data-action="importar"]').waitFor(); await snap("valid copy"); await press("importar");
    assert.equal((await saved()).simulacros.length, 1);
  }]
};
await runScenarios("Tour", scenarios, store);
