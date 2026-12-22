// Real Chrome against the built site and an in-memory backend. Build first: node scripts/compilar-juego.mjs --pages
// Usage: node tests/browser/adult_panel.browser.mjs [screenshot folder]
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const screenshots = process.argv[2];
const page404 = response => { response.statusCode = 404; response.end(); };
const server = createServer((request, response) => {
  if (request.url !== "/") return page404(response);
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(readFileSync(new URL("../../.valequest-pages/index.html", import.meta.url)));
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));

const tables = { school_grades: [], coin_adjustments: [] };
const answers = [];
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
async function backend(route) {
  const request = route.request(), url = new URL(request.url()), method = request.method();
  const send = (json, status = 200) => route.fulfill({ json, headers: cors, status });
  if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  if (url.pathname.includes("/token")) return send({ access_token: "t", refresh_token: "r", user: { id: "adult" } });
  const name = url.pathname.split("/").at(-1);
  // No account management here: tests/browser/accounts.browser.mjs covers it against the real database.
  if (name === "my_access") return send({ user_id: "adult", name: "Ana", role: "r", permissions: ["view_progress", "edit_grades", "adjust_coins"], profiles: [{ id: "p", name: "Vale" }] });
  if (name === "read_game") return send({ profile_id: "p", revision: 1, game: { schema: 1, economy: 2 } });
  if (name === "save_school_grade") {
    const { revision, concept_ids, ...grade } = request.postDataJSON().p_grade, row = tables.school_grades.find(x => x.id === grade.id && x.revision === revision);
    answers.push(`${revision ? "update" : "create"} school_grades`);
    if (revision && !row) return send({ code: "VQ002", message: "Hay cambios de otro editor. Pulsa Actualizar." }, 400);
    const saved = { ...grade, school_grade_concepts: concept_ids.map(concept_id => ({ concept_id })), revision: (revision ?? 0) + 1 };
    if (row) Object.assign(row, saved); else tables.school_grades.push(saved);
    return send(null);
  }
  if (!tables[name]) return send([]);
  if (method === "GET") return send(tables[name]);
  answers.push(`${method} ${name}`);
  if (method === "POST") { tables[name].push({ ...request.postDataJSON(), revision: 1, created_at: "2026-12-22T15:00:00Z" }); return send(null, 201); }
  const id = url.searchParams.get("id").slice(3), revision = Number(url.searchParams.get("revision").slice(3));
  const row = tables[name].find(x => x.id === id && x.revision === revision);
  if (!row) return send([]);
  if (method === "DELETE") tables[name] = tables[name].filter(x => x !== row);
  else Object.assign(row, request.postDataJSON(), { revision: revision + 1 });
  return send([row]);
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block" });
  await context.route("https://*.supabase.co/**", backend);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = []; page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", dialog => dialog.accept());
  const button = name => page.getByRole("button", { name, exact: true });
  const status = text => page.locator(".panel-estado", { hasText: text }).waitFor();
  const shot = async name => { if (screenshots) await page.screenshot({ path: `${screenshots}/${name}.png`, fullPage: true }); };
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.getByLabel("Usuario o correo").fill("adult@example.invalid");
  await page.getByLabel("Contraseña", { exact: true }).fill("Clave-ficticia");
  await button("Entrar a la aventura").click();
  await page.getByRole("heading", { name: "Seguimiento de Vale" }).waitFor();

  await page.click("#pestana-notas");
  await page.getByText("Registrar o editar una nota").click();
  await page.getByLabel("Fecha", { exact: true }).fill("2026-12-01");
  await page.getByLabel("Tipo de evaluación").fill("Examen");
  await page.getByLabel("Nota obtenida").fill("8");
  await button("Guardar nota").click(); await status("Cambios guardados.");
  await page.getByText("Nota real 8/10").waitFor();
  await button("Editar nota").click();
  await page.getByLabel("Nota obtenida").fill("9");
  await button("Guardar nota").click();
  await page.getByText("Nota real 9/10").waitFor();
  await shot("grades");
  await button("Editar nota").click();
  tables.school_grades[0].revision = 9; // another adult saved in the meantime
  await button("Guardar nota").click(); await status("Hay cambios de otro editor");
  await button("🔄 Actualizar").click(); await status("Partida actualizada.");
  await button("Eliminar nota").click(); await status("Eliminado.");
  await page.getByText("Aún no hay notas reales registradas.").waitFor();

  await page.click("#pestana-juego");
  assert.equal(await page.locator("#panel-tienda, #panel-editor-equipo, #pestana-cuentas").count(), 0, "what is not permitted is not shown");
  await page.getByLabel("Cantidad", { exact: true }).fill("3");
  await page.locator("#panel-oro [name=unidad]").selectOption("10");
  await page.getByLabel("Motivo del ajuste").fill("Prueba");
  await button("Guardar monedas").click(); await status("Cambios guardados.");
  const list = page.locator(".panel-adjustments");
  await list.getByText("Prueba").waitFor();
  assert.equal(tables.coin_adjustments[0].amount, 30);
  await list.getByRole("button", { name: "Editar" }).click();
  await page.getByLabel("Cantidad", { exact: true }).fill("20");
  await button("Guardar monedas").click();
  await list.getByText("Prueba").waitFor(); await list.getByText(/^\+2 \D*plata/).waitFor();
  await shot("coins");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "no sideways scroll on a phone");
  await shot("coins-mobile");
  await list.getByRole("button", { name: "Eliminar" }).click(); await status("Eliminado.");
  assert.deepEqual(tables, { school_grades: [], coin_adjustments: [] });
  assert.deepEqual(answers, ["create school_grades", "update school_grades", "update school_grades", "DELETE school_grades",
    "POST coin_adjustments", "PATCH coin_adjustments", "DELETE coin_adjustments"]);
  assert.deepEqual(errors, []);
  console.log("Adult panel: grades and coin adjustments created, edited and deleted in Chrome.");
} finally { await browser.close(); server.close(); }
