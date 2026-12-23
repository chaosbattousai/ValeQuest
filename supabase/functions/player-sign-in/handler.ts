// Signs a player in with a username: the database checks the password and Supabase Auth opens the session.
// The internal e-mail of the player never leaves the server.
type Settings = { url: string; publicKey: string; serverKey: string; send?: typeof fetch };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });
const wrongLogin = "Revisa el usuario y la contraseña.";

export function createHandler({ url, publicKey, serverKey, send = fetch }: Settings) {
  async function ask(path: string, body: unknown, key = serverKey) {
    const response = await send(`${url}${path}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`${path} failed`);
    return await response.json();
  }

  return async (request: Request) => {
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return reply({ message: "Método no permitido." }, 405);
    const { username, password } = await request.json().catch(() => null) ?? {};
    if (typeof username !== "string" || username.length > 40 || typeof password !== "string" || password.length > 72) {
      return reply({ message: wrongLogin }, 400);
    }
    try {
      const email = await ask("/rest/v1/rpc/verify_player_password", { p_username: username, p_password: password });
      if (typeof email !== "string") return reply({ message: wrongLogin }, 401);
      const { hashed_token } = await ask("/auth/v1/admin/generate_link", { type: "magiclink", email });
      if (typeof hashed_token !== "string") throw new Error("Missing token");
      const { access_token, refresh_token, expires_at, user } = await ask("/auth/v1/verify", { token_hash: hashed_token, type: "magiclink" }, publicKey);
      if (!access_token || !refresh_token || !user?.id) throw new Error("Missing session");
      return reply({ access_token, refresh_token, expires_at, user: { id: user.id, user_metadata: { name: user.user_metadata?.name } } });
    } catch {
      return reply({ message: "El acceso no está disponible en este momento." }, 503);
    }
  };
}
