// Real Chrome, the built site, the real migrations in an in-memory database and the real edge function handler.
// Build first: node scripts/compilar-juego.mjs --pages     Usage: node tests/browser/accounts.browser.mjs [screenshot folder]
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { signOut } from "../database/test_database.mjs";
import { startSite } from "./database_site.mjs";

const screenshots = process.argv[2];
const { db, url, backend, passwords, close } = await startSite();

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
    await page.goto(url);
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
} finally { await browser.close(); await close(); }
