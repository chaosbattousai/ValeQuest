import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../../supabase/functions/accounts/handler.ts";

const adult = { action: "create", role: "adult", name: "Tía Sol", profiles: ["p"], email: " Sol@Example.invalid ", password: "Prueba-fixtura3!" };
const player = { action: "create", role: "player", name: "Sol", username: "sol", password: "Prueba-fixtura3!" };
const userId = "01000000-0000-0000-0000-0000000000a1";

// `answers` maps "METHOD path" to what that service returns: [status, body], a function, or nothing for the default.
function setup(answers = {}) {
  const calls = [];
  const defaults = { "GET /auth/v1/user": [200, { id: "actor" }], "POST /rest/v1/rpc/register_account": [204], "POST /rest/v1/rpc/can_change_login": [200, true],
    "POST /auth/v1/admin/users": [200, { id: userId }], [`DELETE /auth/v1/admin/users/${userId}`]: [200, {}], [`PUT /auth/v1/admin/users/${userId}`]: [200, {}] };
  const handle = createHandler({ url: "https://db.invalid", publicKey: "public", serverKey: "server", send: async (input, options) => {
    const key = `${options.method} ${new URL(input).pathname}`, body = options.body && JSON.parse(options.body);
    calls.push({ key, body, headers: options.headers });
    const answer = answers[key] ?? defaults[key];
    const [status, data] = typeof answer === "function" ? answer(body) : answer;
    return new Response(data === undefined ? null : JSON.stringify(data), { status });
  } });
  const post = async (body, headers = { Authorization: "Bearer session" }) => {
    const response = await handle(new Request("https://f.invalid/", { method: "POST", headers, body: JSON.stringify(body) }));
    return { status: response.status, ...await response.json() };
  };
  return { calls, post, handle, keys: () => calls.map(call => call.key) };
}

test("creates a player with a made-up e-mail that never reaches the answer", async () => {
  const { calls, post, keys } = setup();
  assert.deepEqual(await post(player), { status: 200, ok: true });
  assert.deepEqual(keys(), ["GET /auth/v1/user", "POST /rest/v1/rpc/register_account", "POST /auth/v1/admin/users", "POST /rest/v1/rpc/register_account"]);
  assert.deepEqual([calls[0].headers.apikey, calls[0].headers.Authorization], ["public", "Bearer session"]);
  assert.match(calls[2].body.email, /^player-[0-9a-f-]{36}@players\.invalid$/u);
  assert.ok(calls[2].body.password.length <= 72 && calls[2].body.password !== player.password);
  assert.deepEqual([calls[1].body.p_user, calls[3].body.p_user, calls[3].body.p_actor], [null, userId, "actor"]);
});

test("creates an adult with their own e-mail, and the password never goes to the database", async () => {
  const { calls, post } = setup();
  assert.equal((await post({ ...adult, p_actor: "other", username: "x" })).status, 200);
  assert.deepEqual(calls[2].body, { email: "sol@example.invalid", password: adult.password, email_confirm: true });
  assert.deepEqual(calls[3].body, { p_actor: "actor", p_name: "Tía Sol", p_role: "adult", p_profiles: ["p"], p_username: null, p_password: null, p_user: userId });
});

test("creates nothing when the database refuses", async () => {
  const { post, keys } = setup({ "POST /rest/v1/rpc/register_account": [403, { code: "42501", message: "No tienes permiso." }] });
  assert.deepEqual(await post(player), { status: 403, message: "No tienes permiso." });
  assert.equal(keys().includes("POST /auth/v1/admin/users"), false);
});

test("removes the sign-in user when registering is refused, but not after a lost answer", async () => {
  const failing = [[400, { code: "23505", message: "Ese usuario ya existe." }], [500, { code: "XX000", message: "secret detail" }]];
  const [refused, lost] = failing.map(answer => setup({ "POST /rest/v1/rpc/register_account": body => body.p_user ? answer : [204] }));
  assert.deepEqual(await refused.post(player), { status: 400, message: "Ese usuario ya existe." });
  assert.equal(refused.keys().at(-1), `DELETE /auth/v1/admin/users/${userId}`);
  assert.deepEqual(await lost.post(player), { status: 503, message: "No se pudo guardar. Inténtalo de nuevo." });
  assert.equal(lost.keys().some(key => key.startsWith("DELETE")), false);
});

test("needs a valid session and valid data", async () => {
  const { post, calls } = setup();
  assert.equal((await post(player, {})).status, 401);
  assert.equal(calls.length, 0);
  assert.equal((await setup({ "GET /auth/v1/user": [401, {}] }).post(player)).status, 401);
  assert.equal((await setup({ "GET /auth/v1/user": [502, {}] }).post(player)).status, 503);
  for (const input of [null, {}, { action: "constructor" }, { ...adult, email: "sol" }, { ...adult, password: "corta" }, { ...adult, password: "ñ".repeat(40) },
    { ...adult, name: 5 }, { action: "change_login", user_id: "../x", password: adult.password }, { action: "change_login", user_id: userId }]) {
    const { status, message } = await setup().post(input);
    assert.equal(status, 400, JSON.stringify(input)); assert.ok(message);
  }
  assert.equal((await setup({ "POST /auth/v1/admin/users": [422, { error_code: "email_exists" }] }).post(adult)).message, "Ese correo ya tiene una cuenta.");
  assert.equal((await setup().handle(new Request("https://f.invalid/", { method: "OPTIONS" }))).headers.get("Access-Control-Allow-Headers").includes("authorization"), true);
});

test("changes an adult's sign-in only when the database allows it", async () => {
  const change = { action: "change_login", user_id: userId, email: "", password: "Prueba-fixtura4!" };
  const allowed = setup();
  assert.equal((await allowed.post(change)).status, 200);
  assert.deepEqual(allowed.calls.at(-1).body, { password: "Prueba-fixtura4!" });
  const refused = setup({ "POST /rest/v1/rpc/can_change_login": [200, false] });
  assert.equal((await refused.post(change)).status, 403);
  assert.equal(refused.keys().some(key => key.startsWith("PUT")), false);
});
