const url = "https://pwollvbqihznoorrbuyn.supabase.co";
const clave = "sb_publishable_ARUKSjCGPP9g0WdvLC-HuQ_Tj2NIHRZ";
const sesionClave = "valequest.sesion.nube";
const estadoClave = "valequest.estado.nube";

// La contraseña solo se usa en la petición de inicio; nunca se almacena.
export function crearNube({ almacenamiento, solicitar = fetch, estado, preguntas, fusionar }) {
  let sesion = null, conexion = null, pendiente = false, ocupado = false, pausa = false;
  let temporizador = null, demora = 2000, importarActual, obtenerDatosActual;
  const iguales = (a, b) => {
    const ordenar = valor => Array.isArray(valor) ? valor.map(ordenar) : valor && typeof valor === "object"
      ? Object.fromEntries(Object.keys(valor).sort().map(k => [k, ordenar(valor[k])])) : valor;
    return JSON.stringify(ordenar(a)) === JSON.stringify(ordenar(b));
  };
  const idsCompras = datos => (datos.compras ?? []).map(compra => compra.id);
  function programar() {
    if (temporizador || !sesion || !conexion) return;
    temporizador = setTimeout(() => { temporizador = null; void reanudar(importarActual, obtenerDatosActual); }, demora);
    demora = Math.min(demora * 2, 60000);
  }
  function cancelar() { if (temporizador) clearTimeout(temporizador); temporizador = null; }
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
    let fusiones = 0, combinada = false;
    try {
      while (pendiente) {
        pendiente = false;
        const datosActuales = JSON.parse(JSON.stringify(obtenerDatos()));
        const datos = conexion.envio?.datos ?? datosActuales;
        if (!iguales(datos, datosActuales)) pendiente = true;
        const xp = (datos.xpIds ?? []).map(id => {
          const materia = preguntas.get(id);
          if (!materia) throw new Error("Hay una pregunta incompatible con este catálogo.");
          return { pregunta_id: id, materia_id: materia };
        });
        // Conservar la carga enviada permite reconocer una respuesta perdida tras el commit.
        if (!conexion.envio) { conexion.envio = { revision: conexion.revision, datos }; escribir(estadoClave, conexion); }
        let revision;
        try {
          revision = await api("/rest/v1/rpc/valequest_guardar_partida", {
            method: "POST", body: JSON.stringify({ p_perfil: conexion.perfil, p_revision: conexion.revision, p_datos: datos, p_xp: xp })
          });
        } catch (error) {
          if (error.codigo !== "40001" || !conexion.envio) throw error;
          const remota = await obtener();
          if (remota.perfil_id !== conexion.perfil) throw error;
          if (remota.revision !== conexion.envio.revision + 1 || !iguales(remota.datos, conexion.envio.datos)) {
            // Otro dispositivo avanzó: se combinan ambas partidas y se vuelve a enviar.
            if (!fusionar || !importarActual || fusiones++ >= 2) throw error;
            const unida = fusionar(JSON.parse(JSON.stringify(obtenerDatos())), remota.datos);
            pausa = true;
            try { importarActual(unida, conexion.perfil, { fusion: true }); } finally { pausa = false; }
            delete conexion.envio;
            conexion.revision = remota.revision;
            conexion.comprasConfirmadas = idsCompras(remota.datos);
            escribir(estadoClave, conexion);
            pendiente = combinada = true;
            continue;
          }
          revision = remota.revision;
          pendiente = true;
        }
        delete conexion.envio;
        conexion.revision = revision;
        conexion.comprasConfirmadas = idsCompras(datos);
        conexion.pendiente = pendiente;
        escribir(estadoClave, conexion);
      }
      cancelar(); demora = 2000;
      avisar(combinada ? "Se combinó el avance de ambos dispositivos y se guardó en Supabase." : "Progreso guardado en Supabase.");
    } catch (error) {
      pendiente = true;
      avisar(error.codigo === "40001" ? "El progreso cambió en otro dispositivo. Descarga una copia y pide ayuda al adulto antes de continuar." : "Sin sincronizar. El avance sigue en este navegador; se intentará de nuevo al recuperar la conexión.");
      if (error.codigo !== "40001" && (!error.status || error.status >= 500 || error.status === 429)) programar();
    } finally { ocupado = false; }
  }
  async function conectar(correo, contrasena, importar, obtenerDatos) {
    importarActual = importar; obtenerDatosActual = obtenerDatos;
    if (conexion?.pendiente) throw new Error("Hay progreso pendiente en este navegador. Reanuda la sincronización o descarga una copia antes de cargar otra partida.");
    await autenticar(correo, contrasena);
    const partida = await obtener();
    pausa = true;
    try { importar(partida.datos); } finally { pausa = false; }
    conexion = { perfil: partida.perfil_id, revision: partida.revision, pendiente: false };
    conexion.comprasConfirmadas = idsCompras(partida.datos);
    escribir(estadoClave, conexion);
    avisar("Progreso cargado de Supabase.");
  }
  async function reanudar(importar, obtenerDatos) {
    importarActual = importar ?? importarActual; obtenerDatosActual = obtenerDatos ?? obtenerDatosActual;
    if (!sesion || !conexion || !importarActual || !obtenerDatosActual || ocupado) return;
    if (conexion.pendiente) { pendiente = true; await enviar(obtenerDatosActual); return; }
    ocupado = true;
    try {
      const partida = await obtener();
      if (partida.perfil_id !== conexion.perfil) throw new Error("La cuenta no corresponde a la partida guardada.");
      // El usuario pudo guardar mientras se esperaba la respuesta.
      if (conexion.pendiente) { pendiente = true; return; }
      // Sin cambios remotos no se recarga la pantalla en la que está estudiando.
      if (partida.revision !== conexion.revision) {
        pausa = true;
        try { importarActual(partida.datos); } finally { pausa = false; }
      }
      conexion.revision = partida.revision;
      conexion.comprasConfirmadas = idsCompras(partida.datos);
      escribir(estadoClave, conexion);
      cancelar(); demora = 2000;
      avisar("Progreso cargado de Supabase.");
    } catch (error) {
      avisar("Sin conexión con Supabase. El progreso queda en este navegador.");
      if (!error.status || error.status >= 500 || error.status === 429) programar();
    } finally {
      ocupado = false;
      if (pendiente) void enviar(obtenerDatosActual);
    }
  }
  function salir() {
    if (ocupado) {
      avisar("Se está enviando el progreso. Espera un momento y vuelve a intentar.");
      return false;
    }
    cancelar();
    const habiaPendientes = pendiente || conexion?.pendiente;
    sesion = null; conexion = null; pendiente = false;
    almacenamiento.removeItem(sesionClave); almacenamiento.removeItem(estadoClave);
    avisar(habiaPendientes
      ? "Sesión cerrada. Los cambios pendientes siguen en este navegador; descarga una copia antes de cargar otra partida."
      : "Sesión cerrada. El progreso queda en este navegador.");
    return true;
  }
  async function subirLocal(obtenerDatos) {
    if (ocupado || !sesion || !conexion) {
      avisar("Espera a que termine la sincronización y vuelve a intentar.");
      return;
    }
    cancelar();
    ocupado = true;
    try {
      const partida = await obtener();
      if (partida.perfil_id !== conexion.perfil) throw new Error("La cuenta no corresponde a la partida guardada.");
      const local = obtenerDatos();
      if (fusionar && importarActual && (local.compras?.length || partida.datos.compras?.length)) {
        pausa = true;
        try { importarActual(fusionar(local, partida.datos), conexion.perfil, { fusion: true }); } finally { pausa = false; }
      }
      conexion.revision = partida.revision;
      conexion.comprasConfirmadas = idsCompras(partida.datos);
      delete conexion.envio;
      conexion.pendiente = true;
      pendiente = true;
      escribir(estadoClave, conexion);
    } catch (error) {
      avisar("No se pudo preparar la subida. El progreso sigue en este navegador; revisa la conexión y vuelve a intentar.");
      return;
    } finally { ocupado = false; }
    await enviar(obtenerDatos);
  }
  return { conectar, reanudar, marcar, subirLocal, salir,
    compraPendiente: id => Boolean(conexion?.pendiente && !conexion.comprasConfirmadas?.includes(id)),
    reintentar: datos => { cancelar(); void reanudar(importarActual, datos); },
    conectado: () => Boolean(sesion && conexion) };
}
