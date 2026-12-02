const origen = Deno.env.get("SUPABASE_URL")!;
const publica = Deno.env.get("SUPABASE_ANON_KEY")!;
const servidor = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

function respuesta(valor: unknown, status = 200) {
  return Response.json(valor, { status, headers: cors });
}

async function enviar(ruta: string, datos: unknown, clave: string) {
  return await fetch(`${origen}${ruta}`, {
    method: "POST",
    headers: { apikey: clave, Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
    body: JSON.stringify(datos),
    signal: AbortSignal.timeout(8000),
  });
}

Deno.serve(async (peticion) => {
  if (peticion.method === "OPTIONS") return new Response(null, { headers: cors });
  if (peticion.method !== "POST") return respuesta({ message: "Método no permitido." }, 405);
  const datos = await peticion.json().catch(() => null);
  const { alias, password } = datos ?? {};
  if (typeof alias !== "string" || alias.length > 40 || typeof password !== "string" || password.length > 72) {
    return respuesta({ message: "Revisa el usuario y la contraseña." }, 400);
  }
  try {
    const verificacion = await enviar("/rest/v1/rpc/valequest_verificar_alias", { p_alias: alias, p_clave: password }, servidor);
    if (!verificacion.ok) throw new Error();
    const correo = await verificacion.json();
    if (typeof correo !== "string") return respuesta({ message: "Revisa el usuario y la contraseña." }, 401);
    const enlace = await enviar("/auth/v1/admin/generate_link", { type: "magiclink", email: correo }, servidor);
    if (!enlace.ok) throw new Error();
    const { hashed_token } = await enlace.json();
    if (typeof hashed_token !== "string") throw new Error();
    const verificada = await enviar("/auth/v1/verify", { token_hash: hashed_token, type: "magiclink" }, publica);
    if (!verificada.ok) throw new Error();
    const { access_token, refresh_token, expires_at, user } = await verificada.json();
    if (!access_token || !refresh_token || !user?.id) throw new Error();
    return respuesta({ access_token, refresh_token, expires_at, user: { id: user.id, user_metadata: { name: user.user_metadata?.name } } });
  } catch {
    return respuesta({ message: "El acceso no está disponible en este momento." }, 503);
  }
});
