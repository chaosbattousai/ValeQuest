import test from "node:test";
import assert from "node:assert/strict";
import { createTestDatabase, ids, seedAccounts, seedLegacyAccounts, signIn, signInAsServer, signOut } from "./test_database.mjs";

const newUser = "01000000-0000-0000-0000-0000000000a1";
const denied = { code: "42501" }, invalid = { code: "22023" }, stale = { code: "VQ002" }, taken = { code: "23505" };
const call = async (db, name, ...args) =>
  (await db.query(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as result`, args)).rows[0].result;
const access = db => call(db, "my_access");
const overview = db => call(db, "accounts_overview");
const open = async () => { const db = await createTestDatabase(); await seedAccounts(db); return db; };
const update = (db, user, change = {}) => {
  const { revision = 1, name = "Nombre", role = "adult", profiles = [ids.profile], username = null } = change;
  return call(db, "update_account", user, revision, name, role, profiles, username);
};
async function register(db, { actor = ids.adult, user = newUser, name = "Sol", role = "player", profiles = [], username = "sol", password = "Prueba-fixtura3!" } = {}) {
  await signOut(db);
  if (user) await db.query("insert into auth.users values ($1, $2, now()) on conflict do nothing", [user, `${user}@example.invalid`]);
  await signInAsServer(db);
  return call(db, "register_account", actor, user, name, role, profiles, username, password);
}

test("migration turns the old access rows into accounts and keeps what each one could do", async () => {
  const db = await createTestDatabase(async (name, before) => {
    if (!name.includes("_roles_and_accounts")) return;
    await seedLegacyAccounts(before);
    await before.exec(`insert into valequest_privado.alias_jugadora (perfil_id, alias) values ('${ids.profile}', 'vale');
      update auth.users set raw_user_meta_data = '{"name":" Ana "}' where id = '${ids.adult}'`);
  });
  await signIn(db, ids.player);
  assert.deepEqual(await access(db), { user_id: ids.player, name: "Vale", role: "player", permissions: ["play", "view_progress"], profiles: [{ id: ids.profile, name: "Vale" }] });
  await signIn(db, ids.adult);
  const adult = await access(db);
  assert.equal(adult.name, "Ana"); assert.equal(adult.role, "administrator"); assert.equal(adult.permissions.length, 9);
  assert.deepEqual((await db.query("select * from public.valequest_accesos")).rows,
    [{ perfil_id: ids.profile, usuario_id: ids.adult, rol: "adulto", editar_notas: true }], "older installed versions still find their access");
  await signIn(db, ids.readerAdult);
  assert.equal((await access(db)).role, "adult");
  assert.equal((await db.query("select editar_notas from public.valequest_accesos")).rows[0].editar_notas, false);
  await db.close();
});

test("migration stops when an account is both player and adult", async () => {
  await assert.rejects(createTestDatabase(async (name, before) => {
    if (!name.includes("_roles_and_accounts")) return;
    await seedLegacyAccounts(before);
    await before.exec(`insert into public.valequest_accesos values ('${ids.otherProfile}', '${ids.player}', 'adulto', false)`);
  }), /both player and adult/u);
});

test("every table is closed until a permission opens it", async () => {
  const db = await open();
  // A signed-in user without an account.
  await signOut(db); await db.query("insert into auth.users values ($1, 'x@example.invalid', now())", [newUser]);
  const tables = (await db.query("select tablename from pg_tables where schemaname = 'public'")).rows.map(row => row.tablename);
  assert.ok(tables.length > 15);
  assert.equal((await db.query("select count(*)::int as n from pg_tables where schemaname in ('public', 'valequest_privado') and not rowsecurity")).rows[0].n, 0);
  for (const role of ["account", "anon"]) {
    if (role === "anon") await db.exec("reset role; set role anon;"); else await signIn(db, newUser);
    for (const table of tables) {
      const rows = await db.query(`select * from public.${table}`).then(result => result.rows.length, error => { assert.equal(error.code, "42501"); return 0; });
      assert.equal(rows, 0, `${role} reads ${table}`);
    }
  }
  await signIn(db, newUser);
  assert.equal(await access(db), null);
  await assert.rejects(overview(db), denied);
  await db.close();
});

test("only a management permission reaches accounts and roles, and nobody writes the tables directly", async () => {
  const db = await open();
  for (const user of [ids.player, ids.readerAdult]) {
    await signIn(db, user);
    await assert.rejects(overview(db), denied);
    await assert.rejects(update(db, ids.readerAdult), denied);
    await assert.rejects(call(db, "delete_account", ids.readerAdult, 1, null), denied);
    await assert.rejects(call(db, "save_role", null, null, "Nuevo", []), denied);
    await assert.rejects(call(db, "delete_role", "adult", 1), denied);
  }
  for (const user of [ids.player, ids.readerAdult, ids.adult]) {
    await signIn(db, user);
    await assert.rejects(db.query("update public.accounts set role_id = 'administrator'"), denied);
    await assert.rejects(db.query(`insert into public.account_profiles values ('${user}', '${ids.otherProfile}', false)`), denied);
    await assert.rejects(db.query("insert into public.role_permissions values ('adult', 'manage_roles')"), denied);
    await assert.rejects(call(db, "register_account", user, null, "X", "adult", [ids.profile], null, null), denied);
    await assert.rejects(call(db, "can_change_login", ids.adult, ids.readerAdult), denied);
    assert.equal((await db.query("select * from public.accounts")).rows.length, 1);
  }
  await db.close();
});

test("the administrator sees only the accounts of their own players", async () => {
  const db = await open(); await signIn(db, ids.adult);
  const { accounts, roles, permissions } = await overview(db);
  assert.deepEqual(accounts.map(a => [a.name, a.login, a.role_id]), [["Vale", "vale", "player"], ["Ana", "adult@example.invalid", "administrator"], ["Leo", "reader@example.invalid", "adult"]]);
  assert.deepEqual(roles.map(r => [r.id, r.is_locked, r.account_count, r.can_assign]), [["administrator", true, 2, true], ["player", true, 1, false], ["adult", false, 1, true]]);
  assert.equal(permissions.length, 9);
  await assert.rejects(update(db, ids.stranger, { profiles: [ids.otherProfile] }), denied);
  await assert.rejects(call(db, "delete_account", ids.stranger, 1, null), denied);
  await assert.rejects(update(db, ids.readerAdult, { profiles: [ids.profile, ids.otherProfile] }), invalid);
  await db.close();
});

test("accounts: a player is created with a game, a username and a password, and the creator follows them", async () => {
  const db = await open();
  await register(db, { user: null });
  await signOut(db);
  assert.equal((await db.query("select count(*)::int as n from public.accounts")).rows[0].n, 4, "without a user it only validates");
  await assert.rejects(register(db, { username: "VALE" }), taken);
  await assert.rejects(register(db, { username: "año" }), invalid);
  await assert.rejects(register(db, { password: "corta" }), invalid);
  await assert.rejects(register(db, { name: "  " }), invalid);
  await assert.rejects(register(db, { actor: ids.readerAdult }), denied);
  await register(db, { username: " Sol " });
  assert.equal((await db.query("select public.valequest_verificar_alias('SOL', 'Prueba-fixtura3!') as email")).rows[0].email, `${newUser}@example.invalid`);
  await signIn(db, ids.adult);
  assert.deepEqual((await access(db)).profiles.map(p => p.name), ["Sol", "Vale"]);
  await signIn(db, newUser);
  const { profiles: [profile], role } = await access(db);
  assert.equal(role, "player");
  const [game] = (await db.query("select * from public.valequest_partidas")).rows;
  assert.equal(game.perfil_id, profile.id);
  assert.equal(Number(await call(db, "valequest_guardar_partida", profile.id, 1, game.datos, "[]")), 2);
  await assert.rejects(call(db, "valequest_guardar_partida", ids.profile, 1, game.datos, "[]"), denied);
  await signIn(db, ids.readerAdult);
  assert.equal((await db.query("select * from public.valequest_partidas")).rows.length, 1, "other adults do not follow the new player");
  await db.close();
});

test("accounts: an adult is created, edited and deleted", async () => {
  const db = await open();
  await assert.rejects(register(db, { role: "adult", profiles: [] }), invalid);
  await assert.rejects(register(db, { role: "adult", profiles: [ids.otherProfile] }), invalid);
  await assert.rejects(register(db, { role: "nothing", profiles: [ids.profile] }), invalid);
  await register(db, { role: "adult", profiles: [ids.profile, ids.profile] });
  await signInAsServer(db);
  assert.equal(await call(db, "can_change_login", ids.adult, newUser), true);
  assert.equal(await call(db, "can_change_login", ids.adult, ids.player), false);
  assert.equal(await call(db, "can_change_login", ids.stranger, newUser), false);
  await signIn(db, ids.adult);
  await update(db, newUser, { name: "Tía Sol", role: "administrator" });
  await assert.rejects(update(db, newUser), stale);
  assert.equal((await overview(db)).accounts.find(a => a.user_id === newUser).name, "Tía Sol");
  await assert.rejects(update(db, newUser, { revision: 2, role: "player" }), invalid);
  await assert.rejects(update(db, newUser, { revision: 2, profiles: [] }), invalid);
  await assert.rejects(call(db, "delete_account", newUser, 1, null), stale);
  await call(db, "delete_account", newUser, 2, null);
  await signOut(db);
  assert.equal((await db.query("select * from auth.users where id = $1", [newUser])).rows.length, 0);
  await db.close();
});

test("accounts: nobody locks themselves out or loses the last administrator", async () => {
  const db = await open(); await signIn(db, ids.adult);
  await update(db, ids.adult, { name: "Anita", role: "administrator" });
  await assert.rejects(update(db, ids.adult, { revision: 2 }), invalid);
  await assert.rejects(call(db, "delete_account", ids.adult, 2, null), invalid);
  const helper = await call(db, "save_role", null, null, "Ayudante", ["edit_grades", "adjust_coins", "edit_store", "edit_equipment", "reset_player_password", "manage_accounts", "manage_roles", "edit_content"]);
  await update(db, ids.readerAdult, { role: helper });
  await signOut(db); await db.exec(`delete from auth.users where id = '${ids.stranger}'`);
  await signIn(db, ids.readerAdult);
  await assert.rejects(update(db, ids.adult, { revision: 2 }), /al menos un administrador/u);
  await assert.rejects(call(db, "delete_account", ids.adult, 2, null), /al menos un administrador/u);
  await db.close();
});

test("accounts: a player is renamed, never changes role, and is deleted only with the username repeated", async () => {
  const db = await open(); await signIn(db, ids.adult);
  await assert.rejects(update(db, ids.player, { username: "vale" }), invalid);
  await update(db, ids.player, { name: "Valeria", role: "player", username: "Vale.2", profiles: null });
  assert.equal((await access(db)).profiles[0].name, "Valeria");
  await assert.rejects(call(db, "delete_account", ids.player, 2, "vale"), /no coincide/u);
  await assert.rejects(call(db, "delete_account", ids.player, 2, "vale.2"), /solo sigue a este jugador/u);
  await register(db);
  await assert.rejects(update(db, newUser, { name: "Sol", role: "player", username: "sol" }), denied, "the server role is not an account");
  await signIn(db, ids.adult);
  await assert.rejects(update(db, newUser, { role: "player", username: "vale.2" }), taken);
  const { profiles } = await access(db);
  await update(db, ids.readerAdult, { profiles: profiles.map(p => p.id) });
  await call(db, "delete_account", ids.player, 2, " VALE.2 ");
  assert.deepEqual((await access(db)).profiles.map(p => p.name), ["Sol"]);
  await signOut(db);
  for (const [table, column] of [["public.valequest_partidas", "perfil_id"], ["valequest_privado.alias_jugadora", "perfil_id"], ["public.account_profiles", "profile_id"]]) {
    assert.equal((await db.query(`select * from ${table} where ${column} = $1`, [ids.profile])).rows.length, 0, table);
  }
  await db.close();
});

test("roles: full CRUD, with the two basic roles locked", async () => {
  const db = await open(); await signIn(db, ids.adult);
  const role = await call(db, "save_role", null, null, " Docente ", ["edit_grades"]);
  const find = async () => (await overview(db)).roles.find(r => r.id === role);
  assert.deepEqual((await find()).permission_ids.sort(), ["edit_grades", "view_progress"]);
  await assert.rejects(call(db, "save_role", null, null, "docente", []), taken);
  await assert.rejects(call(db, "save_role", null, null, "Otro", ["play"]), invalid);
  await assert.rejects(call(db, "save_role", null, null, "Otro", ["unknown"]), invalid);
  await call(db, "save_role", role, 1, "Profesor", ["adjust_coins"]);
  assert.deepEqual([(await find()).name, (await find()).permission_ids.sort()], ["Profesor", ["adjust_coins", "view_progress"]]);
  await assert.rejects(call(db, "save_role", role, 1, "Profesor", []), stale);
  for (const locked of ["administrator", "player"]) {
    await assert.rejects(call(db, "save_role", locked, 1, "X", []), invalid);
    await assert.rejects(call(db, "delete_role", locked, 1), invalid);
  }
  await update(db, ids.readerAdult, { role });
  await assert.rejects(call(db, "delete_role", role, 2), /Hay cuentas con este rol/u);
  await update(db, ids.readerAdult, { revision: 2 });
  await call(db, "delete_role", role, 2);
  assert.equal(await find(), undefined);
  await db.close();
});

test("roles: nobody gives, or manages someone with, a permission they lack", async () => {
  const db = await open(); await signIn(db, ids.adult);
  const helper = await call(db, "save_role", null, null, "Ayudante", ["manage_accounts", "manage_roles"]);
  await update(db, ids.readerAdult, { role: helper });
  await signIn(db, ids.readerAdult);
  assert.deepEqual((await overview(db)).accounts.map(a => a.name), ["Vale", "Nombre"]);
  await assert.rejects(call(db, "save_role", null, null, "Trampa", ["edit_grades"]), denied);
  await assert.rejects(call(db, "save_role", "adult", 1, "Adulto", []), denied);
  await assert.rejects(call(db, "delete_role", "adult", 1), denied);
  await assert.rejects(update(db, ids.adult), denied);
  await assert.rejects(register(db, { actor: ids.readerAdult, role: "administrator", profiles: [ids.profile] }), denied);
  await db.close();
});

test("changing the permissions of a role changes at once what its accounts can do", async () => {
  const db = await open();
  const grade = `insert into public.school_grades (profile_id, subject_id, term_id, graded_on, evaluation_type, score, max_score)
    values ('${ids.profile}', 's', 't', '2026-12-01', 'Examen', 8, 10)`;
  const setPassword = () => call(db, "valequest_establecer_clave", ids.profile, "Prueba-fixtura3!");
  const setPrice = "insert into public.valequest_precios_tienda (id, precio) values ('gorra', 5)";
  await db.exec("insert into public.valequest_catalogo_tienda values ('gorra', 'Gorra', 'cabeza', 9, 'a.png', 'b.png')");
  await signIn(db, ids.readerAdult);
  await assert.rejects(db.query(grade), denied); await setPassword(); await db.query(setPrice);
  assert.equal((await db.query("delete from public.valequest_precios_tienda returning id")).rows.length, 1);
  await signIn(db, ids.adult); await call(db, "save_role", "adult", 1, "Adulto", ["edit_grades"]);
  await signIn(db, ids.readerAdult);
  await db.query(grade); await assert.rejects(setPassword(), denied); await assert.rejects(db.query(setPrice), denied);
  assert.equal((await db.query("select * from public.valequest_catalogo_tienda")).rows.length, 1);
  await signIn(db, ids.player);
  await assert.rejects(db.query(setPrice), denied);
  await assert.rejects(db.query("insert into public.valequest_render_ajustes (clave, valores) values ('cat:cabeza', '{}')"), denied);
  await assert.rejects(db.query(`insert into public.valequest_xp values ('${ids.profile}', 'q', 's')`), denied);
  await db.close();
});
