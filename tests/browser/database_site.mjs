// The built site and a backend for Chrome tests: the real migrations in an in-memory database and the real edge function handler.
// Build first: node scripts/compilar-juego.mjs --pages
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createTestDatabase, seedAccounts, signIn, signInAsServer, signOut } from "../database/test_database.mjs";
import { createHandler } from "../../supabase/functions/accounts/handler.ts";

// `prepare(db)` runs before anyone signs in, to load data.
export async function startSite(prepare = async () => {}) {
  const server = createServer((request, response) => {
    if (request.url !== "/") { response.statusCode = 404; return response.end(); }
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    response.end(readFileSync(new URL("../../.valequest-pages/index.html", import.meta.url)));
  });
  const [db] = await Promise.all([createTestDatabase(), new Promise(resolve => server.listen(0, "127.0.0.1", resolve))]);
  await prepare(db);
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
  // One-row writes, as PostgREST does them: the columns sent, filtered by id and revision.
  const contentTables = new Set(["subjects", "terms", "content_sources", "content_images", "concepts", "glossary_entries", "help_sheets", "topics", "creatures", "achievements", "game_rules", "store_slots", "store_items"]);
  async function writeRow(token, table, method, query, data) {
    const columns = Object.keys(data ?? {}), values = Object.values(data ?? {});
    if (!columns.every(column => /^[a-z_]+$/u.test(column))) throw new Error("Unexpected column");
    const where = `where id = $${values.length + 1} and revision = $${values.length + 2} returning id`;
    const key = [query.get("id")?.slice(3), query.get("revision")?.slice(3)];
    try {
      if (method === "POST") { await runAs(token, `insert into public.${table} (${columns}) values (${columns.map((_, i) => `$${i + 1}`)})`, values); return [201, null]; }
      return [200, method === "DELETE" ? await runAs(token, `delete from public.${table} ${where}`, key)
        : await runAs(token, `update public.${table} set ${columns.map((column, i) => `${column} = $${i + 1}`)} ${where}`, [...values, ...key])];
    } catch (error) { return [error.code === "42501" ? 403 : 409, { code: error.code, message: error.message }]; }
  }
  const files = new Map();
  async function storage(request, name, token, route, send) {
    if (request.method() === "GET") return files.has(name) ? route.fulfill({ ...files.get(name), headers: cors }) : send([404, { message: "not found" }]);
    if (files.has(name)) return send([409, { message: "The resource already exists" }]);
    files.set(name, { body: request.postDataBuffer(), contentType: request.headers()["content-type"] });
    return send([200, {}]);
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
    const token = request.headers().authorization?.slice(7), data = url.pathname.includes("/storage/") ? null : request.postDataJSON();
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
    if (/\/(lesson-images|valequest-tienda)\//u.test(url.pathname)) return storage(request, name, token, route, send);
    if (contentTables.has(name)) return send(await writeRow(token, name, request.method(), url.searchParams, data));
    return send([200, []]);
  }
  return { db, backend, passwords, files, url: `http://127.0.0.1:${server.address().port}/`, close: async () => { server.close(); await db.close(); } };
}
