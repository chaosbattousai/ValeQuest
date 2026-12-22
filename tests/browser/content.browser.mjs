// The "Contenido" tab in real Chrome against the real migrations, with the whole course loaded.
// Build first: node scripts/compilar-juego.mjs --pages     Usage: node tests/browser/content.browser.mjs [screenshot folder]
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { signOut } from "../database/test_database.mjs";
import { startSite } from "./database_site.mjs";
import { contentSql, readContent } from "../../scripts/content.mjs";

const screenshots = process.argv[2];
const { db, url, backend, passwords, files, close } = await startSite(db => db.exec(contentSql(readContent())));
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const errors = [], dialogs = [];
  async function enter(user, password) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block" });
    await context.route("https://*.supabase.co/**", backend);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", dialog => { dialogs.push(dialog.message()); return dialog.accept(); });
    await page.goto(url);
    await page.getByLabel("Usuario o correo").fill(user);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar a la aventura" }).click();
    return page;
  }
  const page = await enter("adult@example.invalid", "Prueba-fixtura1!");
  const tab = page.locator("#vista-contenido"), form = page.locator("#content-form"), place = page.locator(".ce-place"), list = page.locator(".ce-list");
  const button = (name, within = tab) => within.getByRole("button", { name, exact: true });
  const field = name => form.getByRole("textbox", { name, exact: true }).or(form.getByLabel(name, { exact: true }));
  const choice = name => form.getByRole("combobox", { name, exact: true });
  const saved = async (text = "Cambios guardados.") => { await page.locator(".panel-estado", { hasText: text }).waitFor(); };
  const save = async (name = "Guardar", text) => { await button(name, form).click(); await saved(text); await page.locator(".panel-estado").evaluate(node => { node.textContent = ""; }); };
  const shot = async name => { if (screenshots) await page.screenshot({ path: `${screenshots}/${name}.png`, fullPage: true }); };
  const query = async sql => { await signOut(db); return (await db.query(sql)).rows; };

  await page.click("#pestana-contenido");
  await list.getByRole("button", { name: /^Editar /u }).first().waitFor();
  await shot("content-questions");

  // A whole subject from nothing.
  await button("Materias").click(); await button("Nueva materia").click();
  await field("Nombre").fill("Música"); await save();
  await button("Parciales").click(); await place.getByLabel("Materia").selectOption({ label: "Música" });
  await button("Nuevo parcial").click(); await field("Nombre").fill("Primer parcial"); await choice("Traducción").selectOption({ label: "Español" }); await save();
  await button("Conceptos").click(); await button("Nuevo concepto").click(); await field("Nombre").fill("Notas"); await save();
  await button("Fuentes").click(); await button("Nueva fuente").click(); await field("Título").fill("Libro"); await save();
  await button("Ayudas").click(); await button("Nueva ayuda").click(); await field("Título").fill("Las notas"); await field("Texto del botón").fill("Ver notas");
  await field("Contenido (vacío: glosario)").fill("<p onclick='x'>mal</p>"); await save("Guardar", "formato no permitido");
  assert.equal(await field("Título").inputValue(), "Las notas", "a refused form keeps what was typed");
  await field("Contenido (vacío: glosario)").fill("<p>do re mi</p>"); await save();
  await button("Glosario").click(); await button("Nueva palabra").click(); await field("Palabra").fill("compás"); await field("Significado").fill("Unidad de tiempo."); await save();
  await button("Imágenes").click(); await button("Nueva imagen").click();
  await field("Título").fill("Clave"); await field("Descripción").fill("Clave de sol"); await field("Texto alternativo").fill("Una clave de sol");
  await field("Archivo").setInputFiles({ name: "clave.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>') }); await save();
  assert.equal(files.size, 1);
  await list.locator('img[src^="data:image/svg+xml"]').waitFor();
  await button("Temas").click(); await button("Nuevo tema").click();
  await field("Nombre").fill("El pentagrama"); await field("Resumen").fill("Cinco líneas."); await field("Explicación").fill("<p>Cinco líneas.</p>"); await field("Ejemplo resuelto").fill("<p>Sol.</p>");
  await field("Objetivo").fill("Leer notas"); await field("Las notas").check(); await field("Clave").check();
  await shot("content-topic"); await save();

  // One question of each type, published; the first one goes through a draft.
  await button("Preguntas").click();
  const common = async statement => { await field("Enunciado").fill(statement); await field("Pista 1").fill("Mira el dibujo."); await field("Pista 2").fill("Cuenta las líneas."); await field("Explicación").fill("Son cinco."); };
  const cell = (label, i) => form.getByLabel(label, { exact: true }).nth(i);
  const add = i => form.getByRole("button", { name: "Añadir", exact: true }).nth(i).click();
  await button("Nueva pregunta").click(); await common("¿Cuántas líneas tiene?");
  await cell("Opción", 0).fill("Cuatro"); await cell("Opción", 1).fill("Cinco"); await add(0); await cell("Opción", 2).fill("Seis");
  await save("Publicar", "Marca una respuesta correcta.");
  await cell("Correcta", 1).check(); await shot("content-question"); await save("Guardar borrador", "Borrador guardado.");
  await list.getByText("Borrador").waitFor();
  assert.deepEqual(await query("select o.text from public.question_options o join public.questions q on q.id = o.question_id where q.statement = '¿Cuántas líneas tiene?' and o.is_correct"), [{ text: "Cinco" }]);
  await button("Editar ¿Cuántas líneas tiene?").click(); assert.equal(await cell("Correcta", 1).isChecked(), true); await save("Publicar");
  const publish = async (type, statement, fill) => {
    await button("Nueva pregunta").click(); await choice("Tipo").selectOption({ label: type }); await common(statement); await fill(); await save("Publicar");
    await button(`Editar ${statement}`).waitFor();
  };
  await publish("Varias opciones", "Varias", async () => { await cell("Opción", 0).fill("do"); await cell("Opción", 1).fill("re"); await cell("Correcta", 0).check(); await cell("Correcta", 1).check(); });
  await publish("Verdadero o falso", "Cierto", () => choice("Respuesta").selectOption({ label: "Falso" }));
  await publish("Escrita", "Escribe", async () => { await cell("Respuesta aceptada", 0).fill("sol"); await field("No evaluar tildes").check(); });
  await publish("Unir parejas", "Une", async () => { for (const [i, [a, b]] of [["do", "C"], ["re", "D"]].entries()) { await cell("Elemento", i).fill(a); await cell("Pareja", i).fill(b); } });
  await publish("Clasificar", "Clasifica", async () => {
    await cell("Categoría", 0).fill("Agudas"); await cell("Categoría", 1).fill("Graves"); await add(0); await form.locator('[data-rows="categories"] [data-cell=text]').nth(2).fill("Medias");
    await cell("Elemento", 0).fill("si"); await cell("Elemento", 1).fill("do"); await form.locator('[data-cell="category"]').nth(1).selectOption({ label: "Medias" });
    await form.getByRole("button", { name: "Quitar", exact: true }).nth(1).click(); // "Graves" goes away: "do" stays in "Medias"
    assert.equal(await form.locator('[data-cell="category"]').nth(1).evaluate(select => select.selectedOptions[0].text), "Medias");
  });
  await publish("Ordenar", "Ordena", async () => { await cell("Elemento", 0).fill("do"); await cell("Elemento", 1).fill("re"); });

  // Editing: the wording stays in place, a new answer key makes a new question, and published ones are retired.
  const cierto = "select id, status, statement from public.questions where statement like 'Cierto%' order by status";
  const [{ id }] = await query(cierto);
  await button("Editar Cierto").click(); await field("Enunciado").fill("Cierto o no"); await save();
  assert.deepEqual(await query(cierto), [{ id, status: "active", statement: "Cierto o no" }]);
  await button("Editar Cierto o no").click(); await choice("Respuesta").selectOption({ label: "Verdadero" }); await save("Guardar", "Guardada como pregunta nueva.");
  assert.deepEqual((await query(cierto)).map(row => [row.status, row.id === id]), [["active", false], ["retired", true]]);
  await list.getByText("Retirada").waitFor();
  await button("Retirar Une").click(); await saved("Pregunta retirada.");
  assert.match(dialogs.at(-1), /Dejará de salir/u);
  await button("Nueva pregunta").click(); await common("Sobra"); await cell("Opción", 0).fill("a"); await cell("Opción", 1).fill("b"); await cell("Correcta", 0).check(); await save("Guardar borrador", "Borrador guardado.");
  await button("Eliminar Sobra").click(); await list.getByText("Sobra").waitFor({ state: "detached" });
  await place.getByLabel("Buscar").fill("clasif"); assert.equal(await list.getByRole("listitem").count(), 1);
  await button("Temas").click(); await button("Eliminar El pentagrama").click(); await saved("Está en uso. No se puede eliminar.");
  await button("Glosario").click(); await button("Editar compás").click(); await field("Significado").fill("Otra cosa."); await save();
  await button("Eliminar compás").click(); await list.getByText("compás").waitFor({ state: "detached" });

  // Creatures, how a subject looks, achievements and rules.
  await button("Jefes").click(); await button("Nuevo jefe").click(); await field("Nombre").fill("Esfinge"); await field("Nombre corto").fill("Esfinge");
  await save("Guardar", "Escribe al menos una fase."); await cell("Fase", 0).fill("Primer acertijo"); await add(0); await cell("Fase", 1).fill("Segundo acertijo"); await shot("content-creature"); await save();
  await button("Nuevo jefe").click(); await choice("Tipo").selectOption({ label: "Dragón (final)" }); assert.equal(await cell("Fase", 0).isVisible(), false);
  await field("Nombre").fill("Hidra"); await field("Nombre corto").fill("Hidra"); await save();
  await button("Editar Esfinge").click(); assert.equal(await cell("Fase", 1).inputValue(), "Segundo acertijo"); assert.equal(await choice("Tipo").count(), 0); await button("Cancelar", form).click();
  await button("Parciales").click(); await button("Editar Primer parcial").click(); await choice("Jefe").selectOption({ label: "Esfinge" }); await save();
  await button("Materias").click(); await button("Editar Música").click(); await field("Lema").fill("Sonidos y pausas"); await choice("Paisaje").selectOption({ label: "Valle" });
  assert.deepEqual(await choice("Jefe final").locator("option").allTextContents(), ["Dragón Examen", "Hidra"]); await choice("Jefe final").selectOption({ label: "Hidra" }); await shot("content-subject"); await save();
  await button("Jefes").click(); await button("Eliminar Hidra").click(); await saved("Está en uso. No se puede eliminar.");
  await button("Logros").click(); await button("Nuevo logro").click(); await field("Nombre").fill("Imparable"); await field("Requisito").fill("Acierta 200 preguntas diferentes.");
  await field("Meta").fill("100"); await save("Guardar", "Ya existe."); await field("Meta").fill("200"); await save();
  await button("Eliminar Imparable").click(); await list.getByText("Imparable").waitFor({ state: "detached" });
  await button("Reglas").click(); assert.equal(await list.getByRole("button").count(), 1, "the rules are only edited");
  await button("Editar Reglas").click(); await field("Jefe: 2 estrellas (%)").fill("70"); await save("Guardar", "fuera de rango");
  await field("Jefe: 2 estrellas (%)").fill("90"); await field("XP por nivel").fill("50"); await shot("content-rules"); await save();
  assert.deepEqual(await query("select xp_per_level from public.game_rules"), [{ xp_per_level: 50 }]);

  // Two editors: the second one is told, and nothing is overwritten.
  await button("Materias").click(); await button("Editar Música").click();
  await query("update public.subjects set name = 'Canto' where name = 'Música'");
  await field("Nombre").fill("Piano"); await save("Guardar", "Hay cambios de otro editor.");
  await button("Cancelar", form).click(); await page.getByRole("button", { name: "🔄 Actualizar" }).click(); await list.getByText("Canto").waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ["Preguntas", "Temas", "Reglas"]) {
    await button(name).click(); await list.getByRole("button", { name: /^Editar /u }).first().click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `no sideways scroll on a phone: ${name}`);
    await shot(`content-mobile-${name}`);
  }

  // The player gets the new subject when entering; an adult without the permission does not get the tab.
  passwords.set("player@example.invalid", "Prueba-fixtura2!");
  const game = await enter("player@example.invalid", "Prueba-fixtura2!");
  await game.getByText("Canto").first().waitFor();
  await game.getByText("Sonidos y pausas").first().waitFor();
  if (screenshots) await game.screenshot({ path: `${screenshots}/content-player.png` });
  assert.equal(await game.locator("#pestana-contenido").count(), 0);
  assert.deepEqual(errors, []);
  console.log("Content: every kind of record and question created, edited, retired and deleted in Chrome, and played afterwards.");
} catch (error) {
  if (screenshots) for (const context of browser.contexts()) for (const page of context.pages()) await page.screenshot({ path: `${screenshots}/failure.png`, fullPage: true });
  throw error;
} finally { await browser.close(); await close(); }
