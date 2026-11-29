const url = "https://pwollvbqihznoorrbuyn.supabase.co";
const clavePublica = "sb_publishable_ARUKSjCGPP9g0WdvLC-HuQ_Tj2NIHRZ";

export async function registrarAdulto(correo, contrasena, solicitar = fetch) {
  const respuesta = await solicitar(`${url}/auth/v1/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: clavePublica },
    body: JSON.stringify({ email: correo, password: contrasena })
  });
  if (!respuesta.ok) {
    const error = await respuesta.json().catch(() => ({}));
    if (respuesta.status === 429) throw new Error("Demasiados intentos. Espera unos minutos y vuelve a probar.");
    if (error.code === "weak_password") throw new Error("La contraseña no cumple los requisitos de seguridad. Elige una contraseña más segura.");
    throw new Error("No se pudo crear la cuenta. Revisa el correo y la contraseña e inténtalo nuevamente.");
  }
}
