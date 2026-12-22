// The store in real Chrome against the real migrations: the family edits it in the panel and the player finds it in the game.
// Build first: node scripts/compilar-juego.mjs --pages     Usage: node tests/browser/store.browser.mjs [screenshot folder]
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { deflateSync, crc32 } from "node:zlib";
import { ids, signOut } from "../database/test_database.mjs";
import { startSite } from "./database_site.mjs";
import { contentSql, readContent } from "../../scripts/content.mjs";

const screenshots = process.argv[2];
// A square of one color, so each picture is a different file.
function picture(name, color) {
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
  const header = Buffer.alloc(13); header.writeUInt32BE(8, 0); header.writeUInt32BE(8, 4); header.set([8, 2, 0, 0, 0], 8);
  const pixels = Buffer.concat(Array.from({ length: 8 }, () => Buffer.from([0, ...Array(8).fill(color).flat()])));
  return { name, mimeType: "image/png", buffer: Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(pixels)), chunk("IEND", Buffer.alloc(0))]) };
}
const red = picture("red.png", [200, 40, 40]), blue = picture("blue.png", [40, 40, 200]), green = picture("green.png", [40, 160, 40]);

const { db, url, backend, passwords, files, close } = await startSite(db => db.exec(contentSql(readContent())));
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const errors = [];
  async function enter(user, password) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block" });
    await context.route("https://*.supabase.co/**", backend);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", dialog => dialog.accept());
    await page.goto(url);
    await page.getByLabel("Usuario o correo").fill(user);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar a la aventura" }).click();
    return page;
  }
  const query = async (sql, values) => { await signOut(db); return (await db.query(sql, values)).rows; };
  const page = await enter("adult@example.invalid", "Prueba-fixtura1!");
  await page.click("#pestana-juego");
  await page.locator("#panel-tienda > summary").click();
  const area = page.locator(".store-editor"), form = area.locator('[data-store-form="item"]'), list = area.locator(".se-rows");
  const button = (name, within = area) => within.getByRole("button", { name, exact: true });
  const field = name => form.getByLabel(name, { exact: true }).filter({ visible: true });
  const choice = name => form.getByRole("combobox", { name, exact: true });
  const status = page.locator(".panel-estado");
  const saved = async (text = "Cambios guardados.") => { await status.filter({ hasText: text }).waitFor(); await status.evaluate(node => { node.textContent = ""; }); };
  const save = async text => { await button("Guardar", form).click(); await saved(text); };
  const shot = async name => { if (screenshots) await page.screenshot({ path: `${screenshots}/${name}.png`, fullPage: true }); };
  const fits = async () => (await query("select coalesce(item_id, slot_id) as owner, pet, pose, x, y, scale from public.store_fits order by 1, 2, 3"));

  // Items: every kind of drawing, a medal of a subject, editing and deleting.
  await button("Nuevo artículo").click();
  await field("Nombre").fill("Gorra roja"); await field("Precio en cobre").fill("20"); await save("Elige el icono.");
  assert.equal(await field("Nombre").inputValue(), "Gorra roja", "a refused form keeps what was typed");
  await field("Icono").setInputFiles({ ...red, mimeType: "image/jpeg", name: "red.jpg" }); await save("Usa una imagen PNG.");
  await field("Icono").setInputFiles(red); await save();
  await list.getByText("Gorra roja").waitFor();
  await list.locator('image[href^="blob:"]').first().waitFor({ state: "attached" });
  await button("Nuevo artículo").click();
  await field("Nombre").fill("Alas azules"); await choice("Categoría").selectOption({ label: "Alas" }); await choice("Dibujo").selectOption({ label: "Alas" }); await field("Precio en cobre").fill("30");
  await field("Icono").setInputFiles(blue); await field("Ala izquierda").setInputFiles(blue); await save("Faltan imágenes de ese dibujo.");
  await field("Ala derecha").setInputFiles(green); await shot("store-item"); await save();
  assert.equal(await area.locator('[data-store-slot="wings"]').getAttribute("aria-current"), "true", "it goes to the category of the item");
  assert.equal(files.size, 3, "the same picture is uploaded once");
  await button("Medallas").click(); await button("Nuevo artículo").click();
  await field("Nombre").fill("Medalla de Sociales"); await field("Icono").setInputFiles(green);
  await choice("Se gana al").selectOption({ label: "Completar un parcial" }); await save("Elige la materia.");
  assert.equal(await field("A la venta").isDisabled(), true);
  await choice("Materia").selectOption({ label: "Estudios Sociales" }); await field("Número: horizontal").fill("128"); await field("Número: vertical").fill("187"); await shot("store-medal"); await save();
  await list.getByText("Se gana").waitFor();
  assert.deepEqual(await query("select earned_by, subject_id, for_sale, number_x from public.store_items where slot_id = 'medal'"), [{ earned_by: "term_passed", subject_id: "sociales", for_sale: false, number_x: 128 }]);

  // Prices one by one and for the whole category; the name of the category.
  await button("Sombreros").click();
  await button("Nuevo artículo").click(); await field("Nombre").fill("Gorro verde"); await field("Precio en cobre").fill("40"); await field("Icono").setInputFiles(green); await save();
  const price = name => area.getByLabel(`Precio de ${name} en cobre`);
  await price("Gorra roja").fill("0"); await list.getByText("El precio va de 1").waitFor();
  assert.equal(await area.locator('[data-store="save-prices"]').isDisabled(), true);
  await price("Gorra roja").fill("35"); await button("Guardar precios (1)").click(); await saved();
  await area.getByLabel("Mismo precio para todos").fill("5"); await area.getByRole("combobox", { name: "Moneda" }).selectOption({ label: "de plata" }); await button("Fijar").click();
  await shot("store-list"); await button("Guardar precios (2)").click(); await saved();
  assert.deepEqual(await query("select distinct price from public.store_items where slot_id = 'head'"), [{ price: 50 }]);
  await area.getByLabel("Categoría", { exact: true }).first().fill("Gorros"); await button("Guardar", area.locator('[data-store-form="slot"]')).click(); await saved(); await button("Gorros").waitFor();
  await button("Editar Gorro verde").click(); await field("Nombre").fill("Gorro de bosque"); await field("A la venta").uncheck(); await save(); await list.getByText("Sin vender").waitFor();
  await button("Eliminar Gorro de bosque").click(); await saved("Eliminado."); await list.getByText("Gorro de bosque").waitFor({ state: "detached" });

  // Two editors: the second one is told, and nothing is overwritten.
  await button("Editar Gorra roja").click();
  await query("update public.store_items set price = 20 where name = 'Gorra roja'");
  await field("Nombre").fill("Otra"); await save("Hay cambios de otro editor.");
  await page.getByRole("button", { name: "🔄 Actualizar" }).click(); await saved("Partida actualizada."); await button("Cancelar", form).click();
  assert.equal(await price("Gorra roja").inputValue(), "20");

  // How things fit.
  await page.locator("#panel-editor-equipo > summary").click();
  const editor = page.locator(".eq"), tell = page.locator(".eq-estado");
  await editor.locator('[data-capa-accesorio]').first().waitFor({ state: "attached" });
  await editor.locator('input[type="number"][data-field="x"]').fill("12"); await editor.locator('input[type="number"][data-field="width"]').fill("120");
  assert.equal(await editor.locator('input[type="number"][data-field="height"]').inputValue(), "120", "the proportion is kept");
  await editor.locator(".eq-lienzo").focus(); await page.keyboard.press("Shift+ArrowDown");
  await button("Guardar (1)", editor).click(); await tell.getByText("Cambios guardados.").waitFor();
  const [{ owner: hat }] = await fits();
  assert.deepEqual(await fits(), [{ owner: hat, pet: "loki", pose: "idle", x: 12, y: 5, scale: null }]);
  await editor.locator(".eq-lienzo").evaluate(node => node.scrollIntoView({ block: "center" }));
  const box = await editor.locator(".eq-lienzo").boundingBox(), from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + 50, from.y, { steps: 4 }); await page.mouse.up();
  await editor.getByRole("combobox", { name: "Se aplica a", exact: true }).selectOption({ label: "Toda la categoría siempre" }); await editor.locator('input[type="number"][data-field="scale"]').fill("1.5");
  await editor.getByRole("radio", { name: "Haru" }).check(); await editor.getByRole("combobox", { name: "Se aplica a", exact: true }).selectOption({ label: "Este accesorio en esta pose" });
  await editor.getByText("Copiar ajustes").click(); await button("Traer de Loki", editor).click(); await shot("equipment"); await button("Guardar (3)", editor).click(); await tell.getByText("Cambios guardados.").waitFor();
  const after = await fits();
  assert.deepEqual(after.map(({ owner, pet, pose, scale }) => [owner === hat ? "hat" : owner, pet, pose, scale]).sort(), [["hat", "haru", "idle", null], ["hat", "loki", "idle", null], ["head", null, null, 1.5]].sort());
  assert.ok(after.find(fit => fit.pet === "loki").x > 12, "dragging moves it");
  assert.equal(after.find(fit => fit.pet === "haru").x, after.find(fit => fit.pet === "loki").x);
  await button("Restablecer", editor).click(); await button("Guardar (1)", editor).click(); await tell.getByText("Cambios guardados.").waitFor();
  assert.equal((await fits()).length, 2);
  await editor.getByRole("combobox", { name: "Categoría", exact: true }).selectOption({ label: "Alas" }); await editor.locator('input[type="number"][data-field="wing_spread"]').waitFor();
  const [file] = await Promise.all([page.waitForEvent("download"), button("Exportar", editor).click()]);
  await editor.getByLabel("Importar").setInputFiles(await file.path()); await tell.getByText("Importado.").waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ["store-mobile", "store-mobile-form"]) {
    if (name.endsWith("form")) await button("Editar Gorra roja").click();
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth ? [] : [...document.querySelectorAll("#panel-tienda *, .eq *")].filter(node => node.getBoundingClientRect().right > innerWidth).map(node => `${node.tagName}.${node.className}`));
    assert.deepEqual(await wide(), [], `no sideways scroll on a phone: ${name}`);
    await shot(name);
  }

  // The player: buys the cap, wears it, and it can no longer be deleted.
  await query("update public.valequest_partidas set datos = datos || jsonb_build_object('premios', '[{\"id\":\"repaso:1\",\"cantidad\":50,\"momento\":1}]'::jsonb) where perfil_id = $1", [ids.profile]);
  passwords.set("player@example.invalid", "Prueba-fixtura2!");
  const game = await enter("player@example.invalid", "Prueba-fixtura2!");
  await game.waitForFunction(() => document.querySelector("#juego") && !document.querySelector("#juego").inert);
  await game.locator('.top-actions > [data-action="tienda"]').click();
  await game.getByRole("heading", { name: "Gorros" }).waitFor();
  await game.locator('.tienda-exhibidor image[href^="blob:"]').first().waitFor({ state: "attached" });
  await game.getByRole("button", { name: "Comprar Gorra roja" }).click(); await game.getByRole("button", { name: "Confirmar compra" }).click();
  await game.getByText("está en tu mochila").waitFor();
  if (screenshots) await game.screenshot({ path: `${screenshots}/store-player.png` });
  await game.getByRole("button", { name: "Ver mochila" }).click(); await game.locator('[data-action="alternar-accesorio-tienda"]').click();
  await game.locator(`.equipo-prueba-retrato [data-capa-accesorio="${hat}"]`).first().waitFor({ state: "attached" });
  await game.getByText("Medalla de Sociales").first().waitFor();
  for (let i = 0; i < 40 && !(await query("select 1 from public.valequest_partidas where datos->'compras' <> '[]'")).length; i++) await game.waitForTimeout(200);
  await page.setViewportSize({ width: 1366, height: 900 });
  await button("Cancelar", form).click(); await button("Eliminar Gorra roja").click(); await saved("Alguien ya lo compró. Quítalo de la venta.");
  assert.deepEqual(errors, []);
  console.log("Store: items, medals, prices, categories and fits created, edited and deleted in Chrome, and bought and worn in the game.");
} catch (error) {
  if (screenshots) for (const context of browser.contexts()) for (const page of context.pages()) await page.screenshot({ path: `${screenshots}/failure.png`, fullPage: true });
  throw error;
} finally { await browser.close(); await close(); }
