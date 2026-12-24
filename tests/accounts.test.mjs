import test from "node:test";
import assert from "node:assert/strict";
import { accessFromCopy, can, canSeeAccounts, isPlayer, offlineCopy, readAccess } from "../src/models/access.mjs";
import { createAccountsData } from "../src/data/accounts-data.mjs";
import { accountForm, accountsList, accountsShell, roleForm } from "../src/views/accounts-view.mjs";
import { createCloud } from "../src/data/cloud.mjs";

const row = { user_id: "u", name: "Ana", role: "administrator", permissions: ["manage_accounts", "view_progress"], profiles: [{ id: "p", name: "Vale" }] };

test("an account without permissions data or players has no access", () => {
  for (const bad of [null, {}, { ...row, profiles: [] }, { ...row, permissions: undefined }]) assert.throws(() => readAccess(bad), { status: 403 });
  const access = readAccess(row);
  assert.deepEqual([can(access, "manage_accounts"), can(access, "edit_grades"), isPlayer(access), canSeeAccounts(access)], [true, false, false, true]);
});

test("the offline copy opens the game as the same player, also when an older version wrote it", () => {
  const access = readAccess({ ...row, name: "Sol", role: "player", permissions: ["play", "view_progress"] });
  const restored = accessFromCopy(JSON.parse(JSON.stringify(offlineCopy(access))));
  assert.deepEqual([restored.userId, restored.name, restored.profiles[0].id, isPlayer(restored)], ["u", "Sol", "p", true]);
  assert.equal(accessFromCopy({ profile: "p", username: "u" }).name, "Vale");
});

test("signing in asks the server for the access, and the panel asks for one player", async () => {
  const paths = [], asked = [];
  const cloud = createCloud({ environment: { url: "https://db.invalid", key: "k" }, storage: { getItem: () => null, setItem() {}, removeItem() {} }, status() {},
    request: async (url, options) => {
      paths.push(url.replace("https://db.invalid", ""));
      if (url.includes("/token")) return Response.json({ access_token: "a", refresh_token: "r", user: { id: "u" } });
      if (url.includes("my_access")) return Response.json(row);
      if (url.includes("read_game")) { asked.push(JSON.parse(options.body)); return Response.json({ profile_id: "p", revision: 1, game: { schema: 1 } }); }
      return Response.json([]);
    } });
  assert.equal((await cloud.signInWithPassword("a@example.invalid", "x")).name, "Ana");
  await cloud.readGame("p");
  assert.deepEqual(asked, [{ p_profile: "p" }]);
});

test("each operation sends only what belongs to that kind of account", async () => {
  const sent = [];
  const data = createAccountsData(async (path, { body }) => { sent.push([path, JSON.parse(body)]); });
  const entered = { name: "Sol", profiles: ["p"], username: "sol", email: "s@example.invalid", password: "Prueba-fixtura3!" };
  await data.createAccount({ ...entered, role: "player" }); await data.createAccount({ ...entered, role: "adult" });
  assert.deepEqual(sent.map(([path, body]) => [path, Object.keys(body).sort().join()]), [
    ["/functions/v1/accounts", "action,name,password,role,username"], ["/functions/v1/accounts", "action,email,name,password,profiles,role"]]);
  await data.updateAccount({ ...entered, userId: "u", revision: 2, role: "player" });
  assert.deepEqual(sent.at(-1), ["/rest/v1/rpc/update_account", { p_user: "u", p_revision: 2, p_name: "Sol", p_role: "player", p_profiles: null, p_username: "sol" }]);
  await data.saveRole({ name: "Docente", permissions: [] });
  assert.deepEqual(sent.at(-1)[1], { p_role: null, p_revision: null, p_name: "Docente", p_permissions: [] });
});

test("the screens escape names and show only what the permissions allow", () => {
  const access = readAccess(row), evil = '<img src=x onerror=alert(1)>"';
  const overview = { roles: [{ id: "administrator", name: "Administrador", can_assign: true }, { id: "player", name: "Jugador" }, { id: "x", name: evil, can_assign: true }],
    accounts: [{ user_id: "u", name: "Ana", role_id: "administrator", login: "a@example.invalid", profile_ids: ["p"] }, { user_id: "v", name: evil, role_id: "x", login: evil, profile_ids: ["p"] }],
    permissions: [{ id: "view_progress", name: "Ver progreso" }, { id: "edit_grades", name: "Editar notas" }] };
  const list = accountsList(overview, access);
  assert.equal(list.includes("<img"), false);
  assert.equal((list.match(/data-delete-account/gu) ?? []).length, 1, "one's own account has no delete button");
  assert.equal(accountForm(overview, access, overview.accounts[1], "x").includes("<img"), false);
  assert.match(accountForm(overview, access, overview.accounts[0], "administrator"), /<select name="role" disabled>/u);
  assert.match(roleForm(overview, access, null), /value="edit_grades" disabled/u);
  const shell = accountsShell(access);
  assert.ok(shell.includes("ac-accounts") && !shell.includes("password-form") && !shell.includes("ac-role-list"));
});
