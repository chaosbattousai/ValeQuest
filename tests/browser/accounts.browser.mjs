// Real Chrome, the built site, the real migrations in an in-memory database and the real edge function handler.
// Build first: node scripts/compilar-juego.mjs --pages     Usage: node tests/browser/accounts.browser.mjs [screenshot folder]
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createTestDatabase, ids, seedAccounts, signIn, signInAsServer, signOut } from "../database/test_database.mjs";
import { createHandler } from "../../supabase/functions/accounts/handler.ts";

const screenshots = process.argv[2];
const server = createServer((request, response) => {
  if (request.url !== "/") { response.statusCode = 404; return response.end(); }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(readFileSync(new URL("../../.valequest-pages/index.html", import.meta.url)));
});
const [db] = await Promise.all([createTestDatabase(), new Promise(resolve => server.listen(0, "127.0.0.1", resolve))]);
await seedAccounts(db, '{"version":2,"economia":2,"temaActivo":null,"misiones":{},"historial":{},"preferencias":{},"xpIds":[]}');

// One statement at a time: the database has a single connection and each request signs in as someone else.
let queue = Promise.resolve();
const alone = work => { const result = queue.then(work); queue = result.catch(() => {}); return result; };
const runAs = (token, sql, values) => alone(async () => {
  if (token === "server") await signInAsServer(db); else await signIn(db, token);
  try { return (await db.query(sql, values)).rows; } finally { await signOut(db); }
});
async function rpc(token, name, args) {
  const keys = Object.keys(args);
  const values = keys.map(key => args[key] !== null && typeof args[key] === "object" && !Array.isArray(args[key]) ? JSON.stringify(args[key]) : args[key]);
  try { return [200, (await runAs(token, `select public.${name}(${keys.map((key, i) => `${key} => $${i + 1}`).join(", ")}) as result`, values))[0].result]; }
  catch (error) { return [error.code === "42501" ? 403 : 400, { code: error.code, message: error.message }]; }
}
// Stand-in for Supabase Auth: the session token is the user id.
const passwords = new Map([["adult@example.invalid", "Prueba-fixtura1!"]]);
async function authService(method, path, token, body) {
  if (path === "/auth/v1/user") return [200, { id: token }];
  if (path === "/auth/v1/admin/users") {
    passwords.set(body.email, body.password);
    return [200, (await alone(() => db.query("insert into auth.users values (gen_random_uuid(), $1, now()) returning id", [body.email]))).rows[0]];
  }
  const id = path.split("/").at(-1);
  if (method === "PUT") {
    const { email } = (await alone(() => db.query("update auth.users set email = coalesce($2, email) where id = $1 returning email", [id, body.email ?? null]))).rows[0];
    if (body.password) passwords.set(email, body.password);
  }
  return [200, {}];
}
const accountsFunction = createHandler({ url: "https://db.invalid", publicKey: "public", serverKey: "server", send: async (url, { method, headers, body }) => {
  const path = new URL(url).pathname, token = headers.Authorization.slice(7), data = body && JSON.parse(body);
  const [status, answer] = path.startsWith("/rest/") ? await rpc(token, path.split("/").at(-1), data) : await authService(method, path, token, data);
  return Response.json(answer ?? null, { status });
} });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
async function backend(route) {
  const request = route.request(), url = new URL(request.url()), name = url.pathname.split("/").at(-1);
  const send = ([status, json]) => route.fulfill({ json: json ?? null, headers: cors, status });
  if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  const token = request.headers().authorization?.slice(7), data = request.postDataJSON();
  const session = async email => { const [user] = (await alone(() => db.query("select id from auth.users where email = $1", [email]))).rows; return [200, { access_token: user.id, refresh_token: "r", user }]; };
  if (name === "token") return send(passwords.get(data.email) === data.password ? await session(data.email) : [400, { msg: "Invalid login credentials" }]);
  if (name === "acceso-vale") {
    const [, email] = await rpc("server", "valequest_verificar_alias", { p_alias: data.alias, p_clave: data.password });
    return send(email ? await session(email) : [401, { message: "Revisa el usuario y la contraseña." }]);
  }
  if (name === "accounts") {
    const answer = await accountsFunction(new Request("https://f.invalid/", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: request.postData() }));
    return send([answer.status, await answer.json()]);
  }
  if (url.pathname.includes("/rpc/")) return send(await rpc(token, name, name === "valequest_guardar_partida" ? { ...data, p_xp: JSON.stringify(data.p_xp) } : data));
  if (name === "valequest_partidas") {
    const profile = url.searchParams.get("perfil_id")?.slice(3) ?? null;
    return send([200, await runAs(token, "select perfil_id, datos, revision::int from public.valequest_partidas where $1::uuid is null or perfil_id = $1", [profile])]);
  }
  return send([200, []]);
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const errors = [];
  let answerPrompt = "";
  async function enter(user, password) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block" });
    await context.route("https://*.supabase.co/**", backend);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", error => errors.push(error.message));
    page.on("dialog", dialog => dialog.type() === "prompt" ? dialog.accept(answerPrompt) : dialog.accept());
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.getByLabel("Usuario o correo").fill(user);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar a la aventura" }).click();
    return page;
  }
  const page = await enter("adult@example.invalid", "Prueba-fixtura1!");
  const button = name => page.getByRole("button", { name, exact: true });
  const status = text => page.locator(".panel-estado", { hasText: text }).waitFor();
  const shot = async name => { if (screenshots) await page.screenshot({ path: `${screenshots}/${name}.png`, fullPage: true }); };
  const accounts = page.locator(".ac-accounts"), form = page.locator("#account-form"), roleForm = page.locator("#role-form");
  await page.getByRole("heading", { name: "Seguimiento de Vale" }).waitFor();
  await page.click("#pestana-cuentas");
  await accounts.getByRole("row", { name: /Vale vale Jugador/u }).waitFor();
  await shot("accounts");

  // A player: refused with a taken username, then created, and signs in with username and password only.
  await button("Nueva cuenta").click();
  await form.getByLabel("Nombre").fill("Sol"); await form.getByLabel("Usuario").fill("vale"); await form.getByLabel("Contraseña").fill("Prueba-fixtura3!");
  await button("Guardar cuenta").click(); await status("Ese usuario ya existe.");
  assert.equal(await form.getByLabel("Nombre").inputValue(), "Sol", "a refused form keeps what was typed");
  await form.getByLabel("Usuario").fill("sol");
  await button("Guardar cuenta").click(); await status("Cambios guardados.");
  await accounts.getByRole("row", { name: /Sol sol Jugador/u }).waitFor();
  const game = await enter("Sol", "Prueba-fixtura3!");
  await game.getByRole("heading", { name: "¡Hola, Sol!" }).waitFor();
  assert.equal(await game.locator("#panel-adulto").isVisible(), false);

  // The panel follows either player.
  await page.getByLabel("Jugador", { exact: true }).first().selectOption({ label: "Sol" });
  await page.getByRole("heading", { name: "Seguimiento de Sol" }).waitFor();

  // Roles: create, edit, and use one for a new adult.
  await button("Nuevo rol").click();
  await roleForm.getByLabel("Nombre").fill("Docente"); await roleForm.getByLabel("Editar notas").check();
  assert.equal(await roleForm.getByLabel("Ver progreso").isDisabled(), true);
  await shot("role-form");
  await button("Guardar rol").click(); await status("Cambios guardados.");
  await button("Editar rol Docente").click(); await roleForm.getByLabel("Nombre").fill("Profesora");
  await button("Guardar rol").click(); await button("Editar rol Profesora").waitFor();
  await button("Nueva cuenta").click();
  await form.getByLabel("Nombre").fill("Tía Luz"); await form.getByLabel("Rol").selectOption({ label: "Profesora" });
  assert.equal(await form.getByLabel("Nombre").inputValue(), "Tía Luz", "changing the role keeps the name");
  await form.getByLabel("Correo").fill("luz@example.invalid"); await form.getByLabel("Contraseña").fill("Prueba-fixtura4!");
  await form.getByLabel("Sol").uncheck();
  await shot("account-form");
  await button("Guardar cuenta").click(); await accounts.getByRole("row", { name: /Tía Luz luz@example.invalid Profesora/u }).waitFor();
  await button("Eliminar rol Profesora").click(); await status("Hay cuentas con este rol.");
  const teacher = await enter("luz@example.invalid", "Prueba-fixtura4!");
  await teacher.getByRole("heading", { name: "Seguimiento de Vale" }).waitFor();
  assert.deepEqual([await teacher.locator("#panel-nota").count(), await teacher.locator("#panel-oro").count(), await teacher.locator("#pestana-cuentas").count()], [1, 0, 0]);

  // Edit an adult, including the sign-in e-mail and password.
  await button("Editar Tía Luz").click();
  await form.getByLabel("Correo").fill("luz2@example.invalid"); await form.getByLabel("Nueva contraseña").fill("Prueba-fixtura5!");
  await button("Guardar cuenta").click(); await accounts.getByText("luz2@example.invalid").waitFor();
  assert.equal(passwords.get("luz2@example.invalid"), "Prueba-fixtura5!");
  await button("Editar Ana").click();
  assert.deepEqual([await form.getByLabel("Rol").isDisabled(), await form.getByLabel("Vale").isDisabled()], [true, true]);
  await form.getByLabel("Nombre").fill("Anita");
  await button("Guardar cuenta").click(); await accounts.getByRole("row", { name: /Anita/u }).waitFor();

  // Player password, from its own form.
  const passwordForm = page.locator("#password-form");
  await passwordForm.getByLabel("Jugador").selectOption({ label: "Vale" });
  await passwordForm.getByLabel("Nueva contraseña").fill("Prueba-fixtura6!"); await passwordForm.getByLabel("Repetir contraseña").fill("Otra-fixtura6!");
  await button("Cambiar contraseña").click(); await status("Las contraseñas no coinciden.");
  await passwordForm.getByLabel("Repetir contraseña").fill("Prueba-fixtura6!");
  await button("Cambiar contraseña").click(); await status("Cambios guardados.");
  await (await enter("vale", "Prueba-fixtura6!")).getByRole("heading", { name: "¡Hola, Vale!" }).waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  await button("Editar Tía Luz").click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "no sideways scroll on a phone");
  await shot("accounts-mobile");
  await button("Cancelar").click();
  await page.setViewportSize({ width: 1366, height: 900 });

  // Delete: a player needs the username, and the panel falls back to the remaining player.
  answerPrompt = "otra"; await button("Eliminar Sol").click(); await status("El usuario escrito no coincide.");
  answerPrompt = "sol"; await button("Eliminar Sol").click(); await status("Eliminado.");
  await page.getByRole("heading", { name: "Seguimiento de Vale" }).waitFor();
  await button("Eliminar Tía Luz").click(); await accounts.getByText("Tía Luz").waitFor({ state: "detached" });
  await button("Eliminar rol Profesora").click(); await button("Eliminar rol Profesora").waitFor({ state: "detached" });
  await signOut(db);
  assert.deepEqual((await db.query("select display_name from public.accounts order by 1")).rows.map(row => row.display_name), ["Anita", "Eva", "Leo", "Vale"]);
  assert.equal((await db.query("select count(*)::int as n from public.valequest_partidas")).rows[0].n, 2);
  assert.deepEqual(errors, []);
  console.log("Accounts: players, adults and roles created, edited and deleted in Chrome against the real migrations.");
} finally { await browser.close(); server.close(); await db.close(); }
