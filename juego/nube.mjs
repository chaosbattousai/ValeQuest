import { filtroIdsSeguros } from "./precios.mjs";
// La compilación elige el entorno (prod o dev) y lo incluye en los datos del juego.
const entornoCompilado = (() => {
  try { return JSON.parse(globalThis.document?.querySelector("#datos-valequest")?.textContent ?? "null")?.supabase; } catch { return null; }
})();
const url = entornoCompilado?.url ?? "https://pwollvbqihznoorrbuyn.supabase.co";
const clave = entornoCompilado?.clave ?? "sb_publishable_ARUKSjCGPP9g0WdvLC-HuQ_Tj2NIHRZ";
const sesionClave = "valequest.sesion.nube";
const estadoClave = "valequest.estado.nube";

// La contraseña solo se usa en la petición de inicio; nunca se almacena.
export function crearNube({ almacenamiento, solicitar = fetch, estado, preguntas, fusionar }) {
  let sesion = null, conexion = null, pendiente = false, ocupado = false, pausa = false;
  let temporizador = null, demora = 2000, importarActual, obtenerDatosActual, renovacion, guardandoNota = false;
  const iguales = (a, b) => {
    const ordenar = valor => Array.isArray(valor) ? valor.map(ordenar) : valor && typeof valor === "object"
      ? Object.fromEntries(Object.keys(valor).sort().map(k => [k, ordenar(valor[k])])) : valor;
    return JSON.stringify(ordenar(a)) === JSON.stringify(ordenar(b));
  };
  const datosDeJuego = ({ notasReales, notasLocales, ajustesOro, ...datos }) => datos;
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
  async function peticion(ruta, opciones = {}, autenticar = true, comoImagen = false) {
    const headers = { apikey: clave, "Content-Type": "application/json", ...opciones.headers };
    if (autenticar) headers.Authorization = `Bearer ${sesion.access_token}`;
    const controlador = new AbortController();
    const limite = setTimeout(() => controlador.abort(), 12000);
    let respuesta;
    try { respuesta = await solicitar(`${url}${ruta}`, { ...opciones, headers, signal: controlador.signal }); }
    finally { clearTimeout(limite); }
    if (respuesta.ok && comoImagen) return respuesta.blob();
    const resultado = await respuesta.json().catch(() => null);
    if (!respuesta.ok) {
      const error = new Error(resultado?.message || resultado?.msg || "No se pudo conectar con Supabase.");
      error.status = (comoImagen && Number(resultado?.statusCode)) || respuesta.status;
      error.codigo = resultado?.code;
      throw error;
    }
    return resultado;
  }
  async function renovar() {
    if (!sesion?.refresh_token) throw new Error("Inicia sesión para sincronizar.");
    const usuario = sesion.user?.id;
    const renovada = await peticion("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: sesion.refresh_token }) }, false);
    if (usuario && leer(sesionClave)?.user?.id !== usuario) {
      throw Object.assign(new Error("La cuenta cambió en otra pestaña."), { status: 401 });
    }
    sesion = renovada;
    escribir(sesionClave, sesion);
  }
  async function autenticar(correo, contrasena, admiteAlias = false) {
    const esCorreo = !admiteAlias || correo.includes("@");
    const ruta = esCorreo ? "/auth/v1/token?grant_type=password" : "/functions/v1/acceso-vale";
    const nueva = await peticion(ruta, { method: "POST", body: JSON.stringify(esCorreo
      ? { email: correo, password: contrasena } : { alias: correo, password: contrasena }) }, false);
    if (!nueva?.access_token || !nueva?.refresh_token) throw new Error("No se pudo iniciar sesión.");
    sesion = nueva;
    escribir(sesionClave, sesion);
  }
  async function api(ruta, opciones, comoImagen = false) {
    if (!sesion) throw new Error("Inicia sesión para sincronizar.");
    const token = sesion.access_token;
    try { return await peticion(ruta, opciones, true, comoImagen); }
    catch (error) {
      if (error.status !== 401) throw error;
      if (sesion.access_token === token) {
        renovacion ??= renovar().finally(() => { renovacion = null; });
        await renovacion;
      }
      return peticion(ruta, opciones, true, comoImagen);
    }
  }
  async function obtener() {
    const partidas = await api("/rest/v1/valequest_partidas?select=perfil_id,datos,revision");
    if (partidas.length !== 1) throw new Error("La cuenta no tiene exactamente una partida vinculada. Contacta al adulto administrador.");
    return partidas[0];
  }
  async function acceso() {
    const roles = await api("/rest/v1/valequest_accesos?select=usuario_id,perfil_id,rol,editar_notas");
    if (roles.length !== 1 || !["adulto", "jugadora"].includes(roles[0].rol)) {
      throw Object.assign(new Error("La cuenta no tiene acceso a ValeQuest."), { status: 403 });
    }
    return roles[0];
  }
  async function iniciarSesion(usuario, contrasena) {
    await autenticar(usuario, contrasena, true);
    try { return await acceso(); }
    catch (error) { salir(); throw error; }
  }
  async function abrirPartida(perfil, importar, obtenerDatos, reutilizarLocal) {
    if (conexion?.perfil === perfil && reutilizarLocal) return reanudar(importar, obtenerDatos);
    if (conexion?.pendiente) throw new Error("Hay progreso pendiente que este navegador no puede recuperar automáticamente.");
    const partida = await obtener();
    if (partida.perfil_id !== perfil) throw new Error("La cuenta no corresponde a esta partida.");
    pausa = true;
    try { importar(partida.datos, perfil); } finally { pausa = false; }
    conexion = { perfil, revision: partida.revision, pendiente: false, comprasConfirmadas: idsCompras(partida.datos) };
    escribir(estadoClave, conexion);
    importarActual = importar; obtenerDatosActual = obtenerDatos;
    avisar("Progreso cargado de Supabase.");
  }
  const operarPerfil = (operacion, datos) => api(`/rest/v1/rpc/${operacion}`, { method: "POST", body: JSON.stringify(datos) });
  function marcar(datos) {
    if (!conexion || pausa) return;
    conexion.pendiente = true;
    pendiente = true;
    try { escribir(estadoClave, conexion); }
    catch {
      avisar("No se pudo guardar la cola de sincronización. Descarga una copia del progreso antes de cerrar.");
      return;
    }
    avisar(sesion ? "Guardando progreso en la nube…" : "Progreso pendiente. Vuelve a iniciar sesión para sincronizar.");
    void enviar(datos);
  }
  async function enviar(obtenerDatos) {
    if (ocupado || !conexion || !sesion) return;
    ocupado = true;
    let fusiones = 0, combinada = false;
    try {
      while (pendiente) {
        pendiente = false;
        const datosActuales = JSON.parse(JSON.stringify(datosDeJuego(obtenerDatos())));
        const datos = conexion.envio ? datosDeJuego(conexion.envio.datos) : datosActuales;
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
          if (remota.revision !== conexion.envio.revision + 1 || !iguales(datosDeJuego(remota.datos), datos)) {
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
      avisar(error.codigo === "40001" ? "El progreso cambió en otro dispositivo. Descarga una copia y pide ayuda al adulto antes de continuar."
        : error.codigo === "42501" ? "Esta cuenta solo puede consultar el progreso o editar notas. El avance del juego sigue en este navegador."
          : "Sin sincronizar. El avance sigue en este navegador; se intentará de nuevo al recuperar la conexión.");
      if (error.codigo !== "40001" && (!error.status || error.status >= 500 || error.status === 429)) programar();
    } finally { ocupado = false; }
  }
  async function conectar(correo, contrasena, importar, obtenerDatos) {
    if (ocupado || guardandoNota) throw new Error("Espera a que termine la sincronización y vuelve a intentar.");
    const sesionPrevia = sesion;
    ocupado = true;
    try {
      await autenticar(correo, contrasena);
      const partida = await obtener();
      const recuperar = conexion?.pendiente;
      if (recuperar && conexion.perfil !== partida.perfil_id) {
        throw new Error("Hay progreso pendiente de otro perfil. Entra con una cuenta vinculada a ese perfil para sincronizarlo.");
      }
      if (!recuperar) {
        pausa = true;
        try { importar(partida.datos, partida.perfil_id); } finally { pausa = false; }
        conexion = { perfil: partida.perfil_id, revision: partida.revision, pendiente: false };
        conexion.comprasConfirmadas = idsCompras(partida.datos);
        escribir(estadoClave, conexion);
      }
      importarActual = importar; obtenerDatosActual = obtenerDatos;
      pendiente = Boolean(recuperar);
    } catch (error) {
      sesion = sesionPrevia;
      if (sesion) escribir(sesionClave, sesion);
      else almacenamiento.removeItem(sesionClave);
      throw error;
    } finally { ocupado = false; }
    if (pendiente) await enviar(obtenerDatos);
    else avisar("Progreso cargado de Supabase.");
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
      const local = obtenerDatosActual();
      if (partida.revision !== conexion.revision || !iguales(partida.datos.notasReales, local.notasReales)
        || !iguales(partida.datos.ajustesOro, local.ajustesOro)) {
        pausa = true;
        try { importarActual(partida.datos, conexion.perfil); } finally { pausa = false; }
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
    if (ocupado || guardandoNota) {
      avisar("Se está enviando el progreso. Espera un momento y vuelve a intentar.");
      return false;
    }
    cancelar();
    const habiaPendientes = pendiente || conexion?.pendiente;
    almacenamiento.removeItem(sesionClave);
    sesion = null;
    avisar(habiaPendientes
      ? "Sesión cerrada. Los cambios pendientes siguen en este navegador y se sincronizarán al entrar al mismo perfil."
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
  async function guardarNota(nota, anterior) {
    if (!sesion || !conexion) throw new Error("Inicia sesión con la cuenta adulta para sincronizar la nota.");
    if (guardandoNota) throw new Error("Espera a que termine el guardado de la nota.");
    guardandoNota = true;
    try {
      return await api("/rest/v1/rpc/valequest_guardar_nota", {
        method: "POST", body: JSON.stringify({ p_perfil: conexion.perfil, p_nota: nota, p_anterior: anterior ?? null })
      });
    } catch (error) {
      if (error.codigo === "40001") {
        const partida = await obtener().catch(() => null);
        if (partida?.perfil_id === conexion.perfil) {
          error.notaActual = partida.datos.notasReales?.find(n => n.id === nota.id) ?? null;
        }
      }
      throw error;
    } finally { guardandoNota = false; }
  }
  return { conectar, reanudar, marcar, subirLocal, guardarNota, salir,
    iniciarSesion, acceso, abrirPartida, leerPartida: obtener, operarPerfil,
    leerTienda: () => api("/rest/v1/valequest_catalogo_tienda?select=id,nombre,ranura,precio,imagen,capa,en_venta&order=nombre,id"),
    leerRender: () => api("/rest/v1/valequest_render_accesorio?select=id,tipo,capas,config&order=id"),
    leerAjustes: () => api("/rest/v1/valequest_render_ajustes?select=clave,valores&order=clave"),
    leerPrecios: () => api("/rest/v1/valequest_precios_tienda?select=id,precio&order=id"),
    guardarPrecios: filas => api("/rest/v1/valequest_precios_tienda?on_conflict=id", {
      method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(filas) }),
    borrarPrecios: ids => { const filtro = filtroIdsSeguros(ids); return filtro ? api(`/rest/v1/valequest_precios_tienda?id=${filtro}`, { method: "DELETE" }) : Promise.resolve(); },
    guardarAjustes: filas => api("/rest/v1/valequest_render_ajustes?on_conflict=clave", {
      method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(filas) }),
    borrarAjuste: clave => api(`/rest/v1/valequest_render_ajustes?clave=eq.${encodeURIComponent(clave)}`, { method: "DELETE" }),
    descargarImagenTienda: ruta => api(
      "/storage/v1/object/authenticated/valequest-tienda/" + ruta.split("/").map(encodeURIComponent).join("/"),
      { cache: "no-store" }, true),
    tieneSesion: () => Boolean(sesion),
    usuarioSesion: () => sesion?.user?.id,
    nombreSesion: () => typeof sesion?.user?.user_metadata?.name === "string" ? sesion.user.user_metadata.name.trim().slice(0, 40) || "Vale" : "Vale",
    compraPendiente: id => Boolean(conexion?.pendiente && !conexion.comprasConfirmadas?.includes(id)),
    perfil: () => conexion?.perfil ?? null,
    reintentar: datos => { cancelar(); void reanudar(importarActual, datos); },
    conectado: () => Boolean(sesion && conexion) };
}
