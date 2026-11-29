const url = "https://pwollvbqihznoorrbuyn.supabase.co";
const clave = "sb_publishable_ARUKSjCGPP9g0WdvLC-HuQ_Tj2NIHRZ";
const sesionClave = "valequest.sesion.nube";
const estadoClave = "valequest.estado.nube";

// La contraseña solo se usa en la petición de inicio; nunca se almacena.
export function crearNube({ almacenamiento, solicitar = fetch, estado, preguntas }) {
  let sesion = null, conexion = null, pendiente = false, ocupado = false, pausa = false;
  const leer = clave => { try { return JSON.parse(almacenamiento.getItem(clave)); } catch { return null; } };
  const escribir = (clave, valor) => almacenamiento.setItem(clave, JSON.stringify(valor));
  sesion = leer(sesionClave);
  conexion = leer(estadoClave);
  const avisar = texto => estado(texto);
  async function peticion(ruta, opciones = {}, autenticar = true) {
    const headers = { apikey: clave, "Content-Type": "application/json", ...opciones.headers };
    if (autenticar) headers.Authorization = `Bearer ${sesion.access_token}`;
    const controlador = new AbortController();
    const limite = setTimeout(() => controlador.abort(), 12000);
    let respuesta;
    try { respuesta = await solicitar(`${url}${ruta}`, { ...opciones, headers, signal: controlador.signal }); }
    finally { clearTimeout(limite); }
    const resultado = await respuesta.json().catch(() => null);
    if (!respuesta.ok) {
      const error = new Error(resultado?.message || resultado?.msg || "No se pudo conectar con Supabase.");
      error.status = respuesta.status;
      error.codigo = resultado?.code;
      throw error;
    }
    return resultado;
  }
  async function renovar() {
    if (!sesion?.refresh_token) throw new Error("Inicia sesión para sincronizar.");
    sesion = await peticion("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: sesion.refresh_token }) }, false);
    escribir(sesionClave, sesion);
  }
  async function autenticar(correo, contrasena) {
    const nueva = await peticion("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: correo, password: contrasena }) }, false);
    sesion = nueva;
    escribir(sesionClave, sesion);
  }
  async function api(ruta, opciones) {
    if (!sesion) throw new Error("Inicia sesión para sincronizar.");
    try { return await peticion(ruta, opciones); }
    catch (error) {
      if (error.status !== 401) throw error;
      await renovar();
      return peticion(ruta, opciones);
    }
  }
  async function obtener() {
    const partidas = await api("/rest/v1/valequest_partidas?select=perfil_id,datos,revision");
    if (partidas.length !== 1) throw new Error("La cuenta no tiene exactamente una partida vinculada. Contacta al adulto administrador.");
    return partidas[0];
  }
  function marcar(datos) {
    if (!conexion || pausa) return;
    conexion.pendiente = true;
    escribir(estadoClave, conexion);
    pendiente = true;
    avisar("Guardando progreso en la nube…");
    void enviar(datos);
  }
  async function enviar(obtenerDatos) {
    if (ocupado || !conexion || !sesion) return;
    ocupado = true;
    try {
      while (pendiente) {
        pendiente = false;
        const datos = JSON.parse(JSON.stringify(obtenerDatos()));
        const xp = (datos.xpIds ?? []).map(id => {
          const materia = preguntas.get(id);
          if (!materia) throw new Error("Hay una pregunta incompatible con este catálogo.");
          return { pregunta_id: id, materia_id: materia };
        });
        const revision = await api("/rest/v1/rpc/valequest_guardar_partida", {
          method: "POST", body: JSON.stringify({ p_perfil: conexion.perfil, p_revision: conexion.revision, p_datos: datos, p_xp: xp })
        });
        conexion.revision = revision;
        conexion.pendiente = pendiente;
        escribir(estadoClave, conexion);
      }
      avisar("Progreso guardado en Supabase.");
    } catch (error) {
      pendiente = true;
      avisar(error.codigo === "40001" ? "El progreso cambió en otro dispositivo. Descarga una copia y pide ayuda al adulto antes de continuar." : "Sin sincronizar. El avance sigue en este navegador; se intentará de nuevo al recuperar la conexión.");
    } finally { ocupado = false; }
  }
  async function conectar(correo, contrasena, importar, obtenerDatos) {
    await autenticar(correo, contrasena);
    const partida = await obtener();
    pausa = true;
    try { importar(partida.datos); } finally { pausa = false; }
    conexion = { perfil: partida.perfil_id, revision: partida.revision, pendiente: false };
    escribir(estadoClave, conexion);
    avisar("Progreso cargado de Supabase.");
  }
  async function reanudar(importar, obtenerDatos) {
    if (!sesion || !conexion) return;
    if (conexion.pendiente) { pendiente = true; await enviar(obtenerDatos); return; }
    const partida = await obtener();
    if (partida.perfil_id !== conexion.perfil) throw new Error("La cuenta no corresponde a la partida guardada.");
    pausa = true;
    try { importar(partida.datos); } finally { pausa = false; }
    conexion.revision = partida.revision;
    escribir(estadoClave, conexion);
    avisar("Progreso cargado de Supabase.");
  }
  function salir() {
    if (ocupado) {
      avisar("Se está enviando el progreso. Espera un momento y vuelve a intentar.");
      return false;
    }
    const habiaPendientes = pendiente || conexion?.pendiente;
    sesion = null; conexion = null; pendiente = false;
    almacenamiento.removeItem(sesionClave); almacenamiento.removeItem(estadoClave);
    avisar(habiaPendientes
      ? "Sesión cerrada. Los cambios pendientes siguen en este navegador; descarga una copia antes de cargar otra partida."
      : "Sesión cerrada. El progreso queda en este navegador.");
    return true;
  }
  return { conectar, reanudar, marcar, reintentar: datos => { if (conexion?.pendiente) { pendiente = true; void enviar(datos); } }, salir, conectado: () => Boolean(sesion && conexion) };
}

