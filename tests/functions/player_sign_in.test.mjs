import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../../supabase/functions/player-sign-in/handler.ts";

const session = { access_token: "a", refresh_token: "r", expires_at: 9, user: { id: "u", email: "hidden@players.invalid", user_metadata: { name: "Sol" } } };
function setup(answers = {}) {
  const calls = [];
  const defaults = { "/rest/v1/rpc/verify_player_password": [200, "hidden@players.invalid"], "/auth/v1/admin/generate_link": [200, { hashed_token: "h" }], "/auth/v1/verify": [200, session] };
  const handle = createHandler({ url: "https://db.invalid", publicKey: "public", serverKey: "server", send: async (input, options) => {
    const path = new URL(input).pathname, [status, data] = answers[path] ?? defaults[path];
    calls.push({ path, body: JSON.parse(options.body), key: options.headers.apikey });
    return Response.json(data, { status });
  } });
  const post = async body => {
    const response = await handle(new Request("https://f.invalid/", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
    return { status: response.status, body: await response.json() };
  };
  return { calls, post, handle };
}
const login = { username: "sol", password: "Prueba-fixtura3!" };

test("a right password opens a session, and the internal e-mail never reaches the answer", async () => {
  const { calls, post } = setup(), { status, body } = await post(login);
  assert.equal(status, 200);
  assert.deepEqual(body, { access_token: "a", refresh_token: "r", expires_at: 9, user: { id: "u", user_metadata: { name: "Sol" } } });
  assert.deepEqual(calls.map(({ key }) => key), ["server", "server", "public"]);
  assert.deepEqual(calls[0].body, { p_username: "sol", p_password: login.password });
});

test("a wrong password, bad data and a failing server are told apart without details", async () => {
  assert.equal((await setup({ "/rest/v1/rpc/verify_player_password": [200, null] }).post(login)).status, 401);
  for (const bad of [{}, { username: "x".repeat(41), password: "p" }, { username: "x", password: 5 }, "not json"]) {
    const { calls, post } = setup();
    assert.equal((await post(bad)).status, 400);
    assert.equal(calls.length, 0);
  }
  for (const path of ["/rest/v1/rpc/verify_player_password", "/auth/v1/admin/generate_link", "/auth/v1/verify"]) {
    const { status, body } = await setup({ [path]: [500, { message: "secret detail" }] }).post(login);
    assert.deepEqual([status, body], [503, { message: "El acceso no está disponible en este momento." }]);
  }
  assert.equal((await setup().handle(new Request("https://f.invalid/"))).status, 405);
});
