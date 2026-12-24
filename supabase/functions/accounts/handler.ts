// Creates accounts and changes the e-mail or password an adult signs in with.
// Only this needs the server key; the database decides who may do it (register_account, can_change_login).
type Settings = { url: string; publicKey: string; serverKey: string; send?: typeof fetch };
type Answer = { ok: boolean; status: number; data: any };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });

class Refusal extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
function adultEmail(value: unknown) {
  if (!isText(value, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value.trim())) throw new Refusal("Revisa el correo.");
  return value.trim().toLowerCase();
}
function adultPassword(value: unknown) {
  if (!isText(value, 72) || value.length < 8 || new TextEncoder().encode(value).length > 72) {
    throw new Refusal("La contraseña debe tener entre 8 y 72 caracteres.");
  }
  return value;
}

export function createHandler({ url, publicKey, serverKey, send = fetch }: Settings) {
  async function ask(method: string, path: string, body?: unknown, token = serverKey, key = serverKey): Promise<Answer> {
    const response = await send(`${url}${path}`, {
      method,
      headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    return { ok: response.ok, status: response.status, data: await response.json().catch(() => null) };
  }
  async function database(name: string, args: unknown) {
    const { ok, data } = await ask("POST", `/rest/v1/rpc/${name}`, args);
    if (ok) return data;
    // These codes carry a message written for the person; anything else is an internal failure.
    if (["42501", "22023", "23505"].includes(data?.code)) throw new Refusal(data.message, data.code === "42501" ? 403 : 400);
    throw new Error(`${name} failed`);
  }
  function authRefusal({ data }: Answer) {
    const code = data?.error_code ?? data?.code;
    if (code === "email_exists") return new Refusal("Ese correo ya tiene una cuenta.");
    if (code === "weak_password") return new Refusal("Elige una contraseña más segura.");
    if (code === "email_address_invalid" || code === "validation_failed") return new Refusal("Revisa el correo.");
    return new Error("Auth failed");
  }

  async function create(actor: string, input: any) {
    const { name, role } = input;
    if (!isText(name, 200) || !isText(role, 100)) throw new Refusal("Revisa los datos.");
    const player = role === "player";
    const account = {
      p_actor: actor, p_name: name, p_role: role,
      p_profiles: player ? null : input.profiles,
      p_username: player ? input.username : null,
      p_password: player ? input.password : null,
    };
    const login = player
      // Supabase needs an e-mail and a password; a player signs in with neither and nobody ever sees them.
      ? { email: `player-${crypto.randomUUID()}@players.invalid`, password: crypto.randomUUID() + crypto.randomUUID() }
      : { email: adultEmail(input.email), password: adultPassword(input.password) };
    await database("register_account", { ...account, p_user: null });
    const created = await ask("POST", "/auth/v1/admin/users", { ...login, email_confirm: true });
    if (!created.ok || !created.data?.id) throw authRefusal(created);
    try {
      await database("register_account", { ...account, p_user: created.data.id });
    } catch (error) {
      // Undo only after a clear "no". After a lost answer the account may exist; without one, the user has no access.
      if (error instanceof Refusal) await ask("DELETE", `/auth/v1/admin/users/${created.data.id}`).catch(() => null);
      throw error;
    }
  }

  async function changeLogin(actor: string, input: any) {
    if (!isText(input.user_id, 36) || !/^[0-9a-f-]{36}$/u.test(input.user_id)) throw new Refusal("Revisa los datos.");
    const change: Record<string, unknown> = {};
    if (input.email) Object.assign(change, { email: adultEmail(input.email), email_confirm: true });
    if (input.password) change.password = adultPassword(input.password);
    if (!Object.keys(change).length) throw new Refusal("Revisa los datos.");
    if (await database("can_change_login", { p_actor: actor, p_user: input.user_id }) !== true) throw new Refusal("No tienes permiso.", 403);
    const changed = await ask("PUT", `/auth/v1/admin/users/${input.user_id}`, change);
    if (!changed.ok) throw authRefusal(changed);
  }

  const actions: Record<string, (actor: string, input: any) => Promise<void>> = { create, change_login: changeLogin };

  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return reply({ message: "Método no permitido." }, 405);
    try {
      const token = request.headers.get("Authorization")?.replace(/^Bearer /u, "");
      if (!token) throw new Refusal("Inicia sesión.", 401);
      const caller = await ask("GET", "/auth/v1/user", undefined, token, publicKey);
      if (!caller.ok && caller.status >= 500) throw new Error("Auth failed");
      if (!caller.ok || !caller.data?.id) throw new Refusal("Inicia sesión.", 401);
      const input = await request.json().catch(() => null);
      const action = Object.hasOwn(actions, input?.action ?? "") ? actions[input.action] : null;
      if (!action) throw new Refusal("Revisa los datos.");
      await action(caller.data.id, input);
      return reply({ ok: true });
    } catch (error) {
      if (error instanceof Refusal) return reply({ message: error.message }, error.status);
      return reply({ message: "No se pudo guardar. Inténtalo de nuevo." }, 503);
    }
  };
}
