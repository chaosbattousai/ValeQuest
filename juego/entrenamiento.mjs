import { espacioPartida } from "./espacio-partida.mjs";
import { evidenciasDe } from "./evidencias.mjs";
import { crearDialogo, crearGlosario, escapar as e, prepararTablas } from "./ayudas.mjs";
import { ayudasUtiles } from "./ayudas-loki.mjs";
import { barajar, evaluar, secuenciaDeOpciones, solucion } from "./ejercicios.mjs";
import { conceptosParaRepaso, dominio } from "./dominio.mjs";
import { evaluarTema, prioridadEntrenamiento, compararEntrenamientos } from "./recomendaciones.mjs";
import { configuracionJefe, elegirPreguntasTema, proteccionJefe, repartirDragon, seleccionarJefe, programarRefuerzo, resultadoJefe,
  vidasIniciales, vidasRestantes, cerrarPorCaida, cerrarPorVictoria, victoriaAsegurada } from "./jefes.mjs";
import { crearLoki } from "./loki.mjs";
import { anotarAyuda, contarRespondidas, crearMision, cuentaParaCampana, idIntento, pendientesDe, prepararRefuerzo, registrarRevision, resultadoMision, temaSuperado } from "./misiones.mjs";
import { bonificaciones, oroPorTema, premiarDragon, premiarGolems, premiarMision, premiarRepaso, premiarRepeticiones, VERSION_ECONOMIA } from "./premios.mjs";
import { fusionarPartidas } from "./fusion.mjs";
import { abrirPerfil, clavePerfil } from "./perfil.mjs";
import { crearNube } from "./nube.mjs";
import { puntosDeRuta, puntosMateria, svgDeRuta } from "./mapa.mjs";
import { htmlMapaMateria } from "./vista-mapa-materia.mjs";
import { mundoVisual } from "./mundos.mjs";
import { escenaHtml, jugarTurno, cancelarTurno, posesEnReposo, quienAtaca } from "./escena-batalla.mjs";
import { traduccion, permiteTraduccion } from "./idiomas.mjs";
import { mostrarVisuales } from "./visuales.mjs";
import { fichaAventurera, arteColeccion, crearAvisosLogros, tituloDesafio } from "./pantallas-rpg.mjs";
import { alternarLucida, normalizarLucidas } from "./medallero.mjs";
import { estadoDragon, estadoGolem, golemCompletoVencido, temasElegibles } from "./candados.mjs";
import { htmlTarjetaDragon, htmlTarjetasGolem } from "./vista-jefes.mjs";
import { estrellasDeTema, etiquetaEstrellas, htmlEstrellas, mensajeFaltan, mensajeGanada, registrarEstrellas } from "./estrellas.mjs";
import { confirmarAccesorio, indicadorTienda, listaTienda, mochilaTienda, pantallaTienda, probadorAccesorio, actualizarProbador } from "./tienda.mjs";
import { accesorioEquipable, capasMascota, equipoMascota, piezasMedallero, repisaMedallas, retratoMascota, vitrinaMedallas } from "./accesorios.mjs";
import { crearCatalogoTienda } from "./catalogo-tienda.mjs";
import { galeriaDeLogros, logrosObtenidos, medallasDeLogro, registrarAvanceLogros, registrarEncuentro, registrarLogrosDragon } from "./logros.mjs";
import { compraPara, comprasValidas, saldoTienda, tieneAccesorio } from "./compras.mjs";
import { textoMonedas } from "./monedas.mjs";
import {
  boton, controles, icono, leccion, pantallaPregunta, resumen, retroalimentacion, tableroOrden, textoSolucion, textoSolucionTraducido, titulosEtapa
} from "./vista.mjs";

const $ = selector => document.querySelector(selector);
const avisarLogros = crearAvisosLogros($("#aviso-logro"), $("#anuncio-logro"));
const { catalogo, capitulos, sprites, avatar, dragon, golem, batalla, accesorios: accesoriosAnteriores, haru, supabase } =
  JSON.parse($("#datos-valequest").textContent);
const accesorios = [...accesoriosAnteriores];
const mascotas = { haru, loki: sprites };
const equipoActual = animal => equipoMascota(guardado.datos, animal);
const equiposTienda = () => ({ haru: equipoActual("haru"), loki: equipoActual("loki") });
const compraPendiente = id => nube.compraPendiente(id);
let avisoCompra = "";
let compraEnCurso;
let mascotaMochila = "loki";
let categoriaTienda = "";
let versionCatalogo = 0;
let articulosVigentes;
const retratoLokiEquipado = (pose, opciones) => retratoMascota(sprites, pose, equipoActual("loki"), accesorios, opciones);
const temas = new Map();
for (const materia of catalogo.materias) {
  for (const entrada of materia.capitulos) {
    const capitulo = capitulos[entrada.id];
    for (const tema of capitulo.temas) temas.set(tema.id, { materia, capitulo, tema });
  }
}

const juego = $("#juego");
const escena = $("#escena");
const vistaMapa = $("#mapa-global");
const pantallaRpg = $("#pantalla-rpg");
const barra = $("#etapas");
const scroll = $("#desplazamiento");
const panelLoki = $("#loki");
const ayudasLoki = $("#loki-ayudas");
const controlLoki = $("#loki-control");
const spriteLoki = $("#loki-sprite");
const lokiConCapas = spriteLoki.parentElement;
const retratoLoki = lokiConCapas.parentElement;
const capasLoki = lokiConCapas.querySelector(".capas-loki");
const fondoLoki = lokiConCapas.querySelector(".capas-loki-fondo");
const retratoConsulta = $("#loki-consulta");
const dialogo = $("#consulta");
$("#cuerpo-consulta").addEventListener("change", evento => {
  const probador = evento.target.closest(".probador");
  const accesorio = probador && accesorios.find(objeto => objeto.id === probador.dataset.accesorio);
  if (accesorio) actualizarProbador(probador, accesorio, mascotas, equiposTienda(), accesorios);
});
const glosario = crearGlosario(() => guardarAyuda("glosario"));
const ventana = crearDialogo({
  dialogo, titulo: $("#titulo-consulta"), cuerpo: $("#cuerpo-consulta"), glosario
});
let avisoGuardado = "";
const perfilActual = document.body.dataset.perfilJuego;
const nombreJugador = document.body.dataset.nombreJugador || "Vale";
const espacioNube = espacioPartida(perfilActual);
const copiaPrevia = espacioNube.getItem(clavePerfil);
const guardado = abrirPerfil({
  almacenamiento: () => espacioNube,
  temas: new Map([...temas].map(([id, { tema }]) => [id, tema])),
  informar(texto) {
    avisoGuardado = texto;
    const avisoExamen = $("#aviso-guardado-examen");
    if (avisoExamen) avisoExamen.textContent = texto;
    const aviso = $("#aviso-guardado");
    aviso.innerHTML = `<p>${e(texto)}</p>${boton("respaldo", "Copia de progreso", "secondary")}`;
    aviso.hidden = false;
  }
});
// Premios por logros: se otorgan una sola vez (el identificador es el límite) y también a lo que Vale ya había hecho.
function reclamarPremios() {
  const nuevos = [];
  for (const mundo of catalogo.materias) for (const parcial of mundo.capitulos) {
    const datosParcial = capitulos[parcial.id];
    for (const t of datosParcial.temas) {
      if (superado(t.id) && premiarMision(guardado.datos, t.id)) nuevos.push({ id: `premio:mision:${t.id}`, icono: "moneda", etiqueta: "Premio",
        nombre: `Misión superada: ${t.nombre}`, contexto: `+${textoMonedas(bonificaciones.mision)}` });
    }
    for (const premio of premiarGolems(guardado.datos, parcial.id, datosParcial.temas.map(t => t.id), guardado.datos.simulacros ?? [])) {
      const elegido = premio.id.startsWith("golem-tema:");
      nuevos.push({ id: `premio:${premio.id}`, icono: "moneda", etiqueta: "Premio",
        nombre: `${elegido ? "Gólem de temas elegidos" : "Gólem derrotado"}: ${datosParcial.nombre}`, contexto: `+${textoMonedas(premio.cantidad)}` });
    }
  }
  if (nuevos.length) avisarLogros(nuevos);
  return nuevos.length > 0;
}
const guardarBase = guardado.guardar;
guardado.guardar = (...argumentos) => { reclamarPremios(); return guardarBase(...argumentos); };
const loki = crearLoki({
  raiz: panelLoki, imagen: spriteLoki, frase: $("#loki-frase"), recursos: sprites,
  movimientoReducido: matchMedia("(prefers-reduced-motion: reduce)"),
  alCambiarPose: pintarCapasLoki
});
const movil = matchMedia("(max-width: 800px), (max-height: 655px)");
const diccionarios = new Map();
let materia, capitulo, tema, mision, banco, diccionario;
let copiaElegida;
let enInicio = false;
let enMapa = false;
let materiaMapa;
let capituloMapa;
let regresoRpg;
let regresoTienda;
let materiaDesafio, capituloDesafio;
let seleccionMateria = null; // parcial (o "dragon") elegido en el mapa global
let modoDesafio = "golem"; // sala del parcial (gólem completo y de temas elegidos) o del Dragón
let bibliotecaActiva;

const traduccionActiva = (modulo, actividad = "leccion") =>
  permiteTraduccion(modulo, actividad) && Boolean(guardado.datos.preferencias.idiomas?.[modulo.id]);
const bloqueTraducido = contenido => contenido ? `<div class="traduccion" lang="es">${contenido}</div>` : "";

let turnoPendiente = null; // resultado del último turno por animar; no se guarda
function mostrarPantallaRpg(tipo, html, origen) {
  cancelarTurno();
  if (tipo !== "tienda") regresoTienda = null;
  if (pantallaRpg.hidden) {
    const base = $("#principal > :not([hidden]):not(#pantalla-rpg)");
    regresoRpg = { base, origen, posicion: scroll.scrollTop };
    if (base) base.hidden = true;
  }
  if (dialogo.open) ventana.cerrar(false);
  devolverLoki();
  glosario.ocultar();
  pantallaRpg.dataset.vista = tipo;
  pantallaRpg.hidden = false;
  pantallaRpg.innerHTML = html;
  const enEncuentro = tipo === "encuentro";
  $(".topbar").inert = enEncuentro;
  $(".top-actions").hidden = enEncuentro;
  marcarNavegacionRpg(tipo);
  scroll.scrollTop = 0;
  $("#titulo-rpg")?.focus({ preventScroll: true });
}

function marcarNavegacionRpg(tipo) {
  for (const vista of ["mapa", "ficha", "tienda", "biblioteca"]) {
    const control = $(`.top-actions > [data-action="${vista}"]`);
    if (tipo === vista) control.setAttribute("aria-current", "page");
    else control.removeAttribute("aria-current");
  }
}

function cerrarPantallaRpg(volver = false) {
  if (pantallaRpg.hidden) return;
  const { base, origen, posicion } = regresoRpg;
  pantallaRpg.hidden = true;
  pantallaRpg.replaceChildren();
  $(".topbar").inert = false;
  $(".top-actions").hidden = false;
  marcarNavegacionRpg(base === vistaMapa ? "mapa" : null);
  if (base) base.hidden = false;
  regresoRpg = null;
  regresoTienda = null;
  if (volver) {
    scroll.scrollTop = posicion;
    const foco = origen?.isConnected && !origen.closest("[hidden], details:not([open])") ? origen
      : origen?.closest("details")?.querySelector("summary") ?? $(".wordmark");
    foco?.focus({ preventScroll: true });
  }
}

function iniciarXP() {
  if (Array.isArray(guardado.datos.xpIds)) return;
  const existentes = new Set();
  for (const [id] of temas) {
    for (const intento of [guardado.datos.misiones[id], ...(guardado.datos.historial[id] ?? [])].filter(Boolean)) {
      for (const [preguntaId, ficha] of Object.entries(intento.preguntas)) {
        if (ficha.revisiones.some(r => r.estado === "correcta")) existentes.add(preguntaId);
      }
      for (const ronda of [...intento.refuerzosAnteriores, intento.refuerzo].filter(Boolean)) {
        for (const ejercicio of ronda.ejercicios) {
          if (ejercicio.ficha.acertada) existentes.add(ejercicio.preguntaId);
        }
      }
    }
  }
  guardado.datos.xpIds = [...existentes];
  guardado.guardar();
}
iniciarXP();
sincronizarEstrellas();

ayudasLoki.innerHTML = [
  boton("pista", "Dame una pista", "secondary", "bulb"),
  boton("concepto", "Explícame el concepto", "secondary", "book"),
  boton("tablas", "Ver regla o tabla", "secondary", "table"),
  boton("ejemplo", "Ver ejemplo parecido", "secondary", "spark"),
  boton("solucion", "Ver solución", "secondary", "check")
].join("");

function ajustarEspacioLoki() {
  juego.style.setProperty("--loki-dock-space", `${Math.ceil(panelLoki.getBoundingClientRect().height)}px`);
}

function expandirLoki(expandida) {
  ayudasLoki.hidden = !expandida;
  controlLoki.setAttribute("aria-expanded", String(expandida));
  controlLoki.setAttribute("aria-label", expandida ? "Minimizar a Loki" : "Abrir ayudas de Loki");
  ajustarEspacioLoki();
}

const preferenciaLoki = () => movil.matches ? "lokiMovil" : "lokiEscritorio";
const restaurarPreferenciaLoki = () => expandirLoki(guardado.datos.preferencias[preferenciaLoki()] ?? !movil.matches);
restaurarPreferenciaLoki();
movil.addEventListener("change", restaurarPreferenciaLoki);
const altoLoki = new ResizeObserver(ajustarEspacioLoki);
altoLoki.observe(panelLoki);
controlLoki.addEventListener("click", () => {
  guardado.datos.preferencias[preferenciaLoki()] = ayudasLoki.hidden;
  expandirLoki(ayudasLoki.hidden);
  guardado.guardar();
});
for (const evento of ["pointerdown", "focusin", "keydown"]) {
  document.addEventListener(evento, () => loki.activar());
}

function cargarTema(entrada, enfocar = false) {
  cerrarPantallaRpg();
  pintarCapasLoki(panelLoki.dataset.pose);
  enInicio = false;
  enMapa = false;
  vistaMapa.hidden = true;
  $("[data-action='mapa']")?.removeAttribute("aria-current");
  document.querySelectorAll("[data-requiere-mundo]").forEach(boton => { boton.hidden = false; });
  $("#inicio-global").hidden = true;
  $("#aventura-global").hidden = false;
  ({ materia, capitulo, tema } = entrada);
  banco = new Map(tema.preguntas.map(pregunta => [pregunta.id, pregunta]));
  if (!diccionarios.has(capitulo.id)) diccionarios.set(capitulo.id, glosario.para(capitulo.glosario));
  diccionario = diccionarios.get(capitulo.id);
  mision = guardado.datos.misiones[tema.id] ?? crearMision(tema, [], Math.random, (capitulo.prioridades ?? []).map(p => p.conceptoId));
  guardado.datos.misiones[tema.id] = mision;
  guardado.datos.temaActivo = tema.id;
  const sesiones = guardado.datos.preferencias.sesionesMateria ??= {};
  sesiones[materia.id] = { temaId: tema.id, actualizado: Date.now() };
  $("#capitulo").innerHTML = `${e(materia.nombre)}<span aria-hidden="true">/</span><span class="sr-only">, </span>${e(capitulo.nombre)}`;
  $("#tema").textContent = tema.nombre;
  scroll.scrollTop = 0;
  renderizar(enfocar);
  if (mision.pausada) abrirPausa($("[data-action='pausa']"));
}

function mostrarInicio() {
  cerrarPantallaRpg();
  guardado.guardar();
  enInicio = true;
  enMapa = false;
  vistaMapa.hidden = true;
  $("[data-action='mapa']")?.removeAttribute("aria-current");
  document.querySelectorAll("[data-requiere-mundo]").forEach(boton => { boton.hidden = true; });
  $("#aventura-global").hidden = true;
  const inicio = $("#inicio-global");
  inicio.hidden = false;
  const xp = (guardado.datos.xpIds ?? []).length * 10;
  const sesiones = guardado.datos.preferencias.sesionesMateria ?? {};
  const aventuras = catalogo.materias.map(m => {
    const id = sesiones[m.id]?.temaId;
    const entrada = temas.get(id);
    const sesion = guardado.datos.misiones[id];
    if (!entrada || !sesion || entrada.materia.id !== m.id) return null;
    const resultado = resultadoMision(sesion);
    const simulacro = guardado.datos.simulacrosMateria?.[m.id];
    const estado = simulacro ? `Simulacro en pausa · pregunta ${simulacro.indice + 1} de ${simulacro.preguntas.length}`
      : sesion.pausada ? "En pausa" : sesion.etapa === "resumen" ? "Misión terminada" : "En curso";
    return { m, entrada, sesion, simulacro, resultado, estado, fecha: sesiones[m.id].actualizado ?? 0 };
  }).filter(Boolean).sort((a, b) => b.fecha - a.fecha);
  const etapa = { leccion: "Lección", practica: "Práctica", reto: "Reto", refuerzo: "Refuerzo", resumen: "Resumen" };
  const lista = aventuras.map(a => {
    const avance = a.simulacro ? a.simulacro.indice : a.resultado.respondidas;
    const maximo = a.simulacro ? a.simulacro.preguntas.length : a.resultado.total;
    const detalle = a.simulacro ? `${a.estado} · ${avance} de ${maximo} respondidas`
      : `${etapa[a.sesion.etapa] ?? "Aventura"} · ${avance} de ${maximo} respondidas · ${a.resultado.aciertos} correctas`;
    return `<article class="inicio-aventura">
      <div class="inicio-aventura-cabecera"><span class="inicio-etiqueta">${e(a.m.nombre)} <span aria-hidden="true">·</span> ${e(a.entrada.capitulo.nombre)}</span>
        <span class="inicio-estado">${e(a.estado)}</span></div>
      <h3>${e(a.entrada.tema.nombre)}</h3><p>${e(detalle)}</p>
      <progress max="${maximo || 1}" value="${Math.min(avance, maximo)}" aria-label="${e(`Avance de ${a.entrada.tema.nombre}`)}"></progress>
      <button type="button" class="primary" data-action="continuar-materia" data-id="${e(a.m.id)}">Continuar aventura ${icono("arrow")}</button>
    </article>`;
  }).join("");
  const mundos = catalogo.materias.map(m => {
    const modulos = m.capitulos.map(c => capitulos[c.id]);
    const niveles = modulos.flatMap(c => c.temas);
    const terminadas = niveles.filter(t => superado(t.id)).length;
    const destino = temas.get(sesiones[m.id]?.temaId) ?? temas.get(niveles[0]?.id);
    if (!destino) return "";
    const explorado = Math.round(terminadas * 100 / Math.max(1, niveles.length));
    const visual = mundoVisual(m.id);
    return `<button class="mundo-card" type="button" data-action="abrir-mundo" data-id="${e(m.id)}" aria-label="Explorar ${e(m.nombre)}" style="${visual.estilo}">
      <span class="mundo-card-arte" aria-hidden="true"><svg viewBox="0 0 72 72">${visual.dibujo}</svg><span>${e(visual.lema)}</span></span>
      <span class="mundo-card-cuerpo"><span class="mundo-card-titulo"><b>${e(m.nombre)}</b><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></span>
        <span class="mundo-card-detalle">${modulos.length} ${modulos.length === 1 ? "parcial" : "parciales"} · ${niveles.length} ${niveles.length === 1 ? "misión" : "misiones"}</span>
        <span class="mundo-card-progreso"><progress max="${niveles.length || 1}" value="${terminadas}" aria-label="${e(`Misiones superadas de ${m.nombre}`)}"></progress><small>${terminadas} de ${niveles.length} misiones superadas · ${explorado} % explorado</small></span>
      </span></button>`;
  }).join("");
  const pendientes = aventuras.find(a => pendientesDe(guardado.datos.misiones[a.entrada.tema.id]).length && a.estado === "Misión terminada");
  const mensaje = pendientes
    ? `Quedan ${pendientes.resultado.total - pendientes.resultado.aciertos} preguntas por reforzar en ${pendientes.m.nombre}. Puedes volver a ellas cuando quieras.`
    : aventuras.length
      ? `Tu siguiente paso está en ${aventuras[0].m.nombre}. Sigue justo donde lo dejaste.`
      : catalogo.materias.length
        ? `Elige ${catalogo.materias[0].nombre} y empezamos una aventura a la vez.`
        : "Cuando haya un nuevo mundo en el catálogo, aquí podremos explorarlo juntas.";
  const vacio = mundos
    ? `<div class="inicio-aventura-vacia"><svg class="icon" aria-hidden="true"><use href="#i-compass"/></svg><h3>El camino empieza aquí</h3><p>Aún no hay una aventura guardada. Elige un mundo para comenzar; tu progreso se irá guardando.</p></div>`
    : `<div class="inicio-aventura-vacia"><p>No hay aventuras disponibles todavía.</p></div>`;
  inicio.innerHTML = `<header class="inicio-hero"><div class="shell inicio-hero-inner"><div class="inicio-hero-copy">
      <p class="chapter">TU AVENTURA TE ESPERA</p><h1>¡Hola, ${e(nombreJugador)}!</h1><p>Tu próximo descubrimiento comienza en este reino.</p>
      <div class="inicio-nivel"><span class="inicio-insignia-nivel"><small>NIVEL</small><b>${Math.floor(xp / 100) + 1}</b></span>
        <span class="inicio-xp"><span class="inicio-xp-detalle"><b>Experiencia global</b><span>${xp % 100} / 100 XP</span></span><progress max="100" value="${xp % 100}" aria-label="Experiencia global del nivel"></progress></span>
      </div></div>
      <div class="inicio-companeros" aria-label="${e(nombreJugador)} y Loki, listos para la aventura">
        ${nombreJugador === "Vale" ? `<figure class="inicio-personaje inicio-vale"><img src="${avatar}" alt="">${htmlRepisa()}<figcaption>${e(nombreJugador)}</figcaption></figure>` : ""}
        <figure class="inicio-personaje inicio-loki">${retratoLokiEquipado("idle", { alt: "Loki, compañero husky" })}<figcaption>Loki</figcaption></figure>
      </div></div></header>
    <main class="shell inicio-contenido">
      <div class="inicio-tablero">
        <section class="inicio-aventuras" aria-labelledby="titulo-aventuras"><div class="inicio-seccion-titulo"><div><p class="inicio-kicker">TU CAMINO</p><h2 id="titulo-aventuras">Continuar aventura</h2></div><span class="inicio-contador">${aventuras.length} ${aventuras.length === 1 ? "aventura" : "aventuras"}</span></div>
          ${lista || vacio}</section>
        <aside class="inicio-recomendacion" aria-labelledby="titulo-recomendacion"><figure class="inicio-recomendacion-loki">${retratoLokiEquipado(pendientes ? "encourage" : "idle", { alt: "" })}</figure>
          <div class="inicio-recomendacion-texto"><p class="inicio-kicker">LOKI TE ACOMPAÑA</p><h2 id="titulo-recomendacion">Una sugerencia para hoy</h2><p>${e(mensaje)}</p>
          ${pendientes ? `<button type="button" class="secondary" data-action="continuar-materia" data-id="${e(pendientes.m.id)}">Retomar ${e(pendientes.m.nombre)}</button>` : ""}</div></aside>
      </div>
      <section class="inicio-mundos" aria-labelledby="titulo-mundos"><div class="inicio-seccion-titulo"><div><p class="inicio-kicker">DESCUBRE Y APRENDE</p><h2 id="titulo-mundos">Tus mundos</h2></div></div>
        <div class="mundos">${mundos || "<p>Los mundos aparecerán aquí cuando estén incluidos en el catálogo.</p>"}</div></section>
    </main>`;
  loki.cambiarContexto("inicio", mensaje);
  scroll.scrollTop = 0;
}

function entrarMateria(id) {
  const m = catalogo.materias.find(materia => materia.id === id);
  if (!m) return;
  const guardada = guardado.datos.preferencias.sesionesMateria?.[id]?.temaId;
  const entrada = temas.get(guardada) ?? temas.get(capitulos[m.capitulos[0]?.id]?.temas[0]?.id);
  if (!entrada) return;
  cerrarPantallaRpg();
  enInicio = false;
  enMapa = true;
  ({ materia, capitulo, tema } = entrada);
  materiaMapa = materia;
  capituloMapa = capitulo;
  document.querySelectorAll("[data-requiere-mundo]").forEach(boton => { boton.hidden = false; });
  seleccionMateria = null;
  renderizarMapaMateria(materiaMapa);
}

// Del mapa global al mapa de un parcial (el de siempre).
function entrarParcial(capituloId) {
  const cap = capitulos[capituloId];
  if (!cap || !materiaMapa) return;
  const recordada = guardado.datos.preferencias.sesionesMateria?.[materiaMapa.id]?.temaId;
  capituloMapa = cap;
  renderizarMapa(cap.temas.some(t => t.id === recordada) ? recordada : cap.temas[0]?.id);
}

function continuarMateria(id) {
  const m = catalogo.materias.find(materia => materia.id === id);
  const guardada = guardado.datos.preferencias.sesionesMateria?.[id]?.temaId;
  const entrada = temas.get(guardada) ?? temas.get(capitulos[m?.capitulos[0]?.id]?.temas[0]?.id);
  if (!entrada || entrada.materia.id !== id) return;
  cargarTema(entrada, true);
  const simulacro = guardado.datos.simulacrosMateria?.[id];
  if (simulacro) {
    guardado.datos.simulacroActivo = simulacro;
    delete guardado.datos.simulacrosMateria[id];
    guardado.guardar();
    mostrarSimulacro();
  }
}

function activa() {
  const etapa = mision.etapa;
  if (etapa === "refuerzo") {
    const { ejercicios, indice } = mision.refuerzo;
    const { baseId, preguntaId, ficha } = ejercicios[indice];
    return { pregunta: banco.get(preguntaId), baseId, ficha, etapa, indice, mision, ids: ejercicios.map(e => e.baseId) };
  }
  const ids = mision.fases[etapa];
  if (!ids) return null;
  const indice = mision.indices[etapa];
  const id = ids[indice];
  return { pregunta: banco.get(id), ficha: mision.preguntas[id], etapa, ids, indice, mision };
}

function etiquetaSiguiente({ etapa, ids, indice }) {
  if (indice + 1 < ids.length) return "Siguiente";
  return etapa === "practica" && mision.fases.reto.length ? "Ir al reto" : "Ver resumen";
}

function renderizar(enfocar = true) {
  glosario.ocultar();
  if (mision.etapa === "resumen" && mision.repaso && mision.oroRepaso === undefined && resultadoMision(mision).superada) {
    conAvisoLogros(() => { mision.oroRepaso = premiarRepaso(guardado.datos); });
  }
  const posicion = capitulo.temas.findIndex(entrada => entrada.id === tema.id) + 1;
  const proxima = siguienteTema();
  const estadoRuta = superado(tema.id) ? "Misión superada" : disponible(tema.id) ? "Misión en curso" : "Entrenamiento libre";
  $("#ruta-actual").innerHTML = `${icono("compass")}<span><b>Parada ${posicion} de ${capitulo.temas.length}</b>
    <small>${estadoRuta}${proxima && disponible(proxima.id) ? ` · Siguiente: ${e(proxima.nombre)}` : ""}</small></span>
    <span class="ruta-enlace">Mapa ${icono("arrow")}</span>`;
  const actual = activa();
  const etapaVisible = mision.etapa === "resumen" ? ultimaEtapa() : mision.etapa;
  const fasesVisibles = ["leccion", "practica", ...(mision.fases.reto.length ? ["reto"] : []),
    ...(mision.refuerzo && !mision.refuerzo.finalizado ? ["refuerzo"] : [])];
  const iconos = { leccion: "book", practica: "compass", reto: "flag", refuerzo: "spark" };
  barra.innerHTML = fasesVisibles.map(etapa =>
    `<button type="button" data-action="etapa-${etapa}" ${etapa === etapaVisible ? 'aria-current="step"' : ""}>
      ${icono(iconos[etapa])}${titulosEtapa[etapa]}</button>`).join("");

  const traducir = permiteTraduccion(capitulo, actual ? "practica" : "leccion") && Boolean(guardado.datos.preferencias.idiomas?.[capitulo.id]);
  $("#tema").innerHTML = `${e(tema.nombre)}${traducir && traduccion(tema)?.nombre ? `<span class="traduccion traduccion-titulo" lang="es">${e(traduccion(tema).nombre)}</span>` : ""}`;
  if (actual) {
    const { pregunta } = actual;
    escena.innerHTML = pantallaPregunta({ ...actual, siguiente: etiquetaSiguiente(actual), traducir, recursos: capitulo.recursosVisuales });
    escena.dataset.pregunta = pregunta.id;
    escena.dataset.formato = pregunta.tipo;
    diccionario.marcar($("#texto-pregunta"));
    if (pregunta.tipo === "ordenar") diccionario.marcar($("#instruccion-orden"));
    diccionario.complementar($("#ejercicio"),
      [...(pregunta.opciones ?? []), ...(pregunta.elementos ?? [])].map(elemento => elemento.texto));
    pintarRevision(actual);
    loki.cambiarContexto(pregunta.id, "Si te atascas, podemos mirar una pista.");
  } else {
    const nombres = mision.etapa === "resumen" ? pendientesDe(mision).map(id => {
      const conceptoId = banco.get(id).conceptoId;
      return capitulo.conceptos.find(concepto => concepto.id === conceptoId).nombre;
    }) : [];
    escena.innerHTML = mision.etapa === "resumen"
      ? resumen(mision, nombres, Boolean(guardado.datos.historial[tema.id]?.length),
        resultadoMision(mision), siguienteTema() && disponible(siguienteTema().id)) : leccion(tema, traducir, capitulo.recursosVisuales);
    delete escena.dataset.pregunta;
    delete escena.dataset.formato;
    if (mision.etapa === "leccion") diccionario.marcar($("#texto-leccion"));
    loki.cambiarContexto(`${tema.id}/${mision.etapa}`, mision.etapa === "leccion"
      ? "¿Leemos el ejemplo antes de salir?" : "Podemos volver a practicar cuando quieras.");
  }
  if (mision.etapa !== "resumen" && permiteTraduccion(capitulo, actual ? "practica" : "leccion")) {
    escena.insertAdjacentHTML("afterbegin", `<button type="button" class="secondary traduccion-control" data-action="alternar-traduccion" aria-pressed="${traducir}">${traducir ? "Ocultar traducción" : "Traducir al español"}</button>`);
  }
  actualizarAyudas(actual);
  if (enfocar) {
    const titulo = $("#titulo-escena");
    titulo.focus({ preventScroll: true });
    const region = scroll.getBoundingClientRect();
    const rect = titulo.getBoundingClientRect();
    if (rect.top < region.top + 8 || rect.bottom > region.bottom - 14) {
      scroll.scrollTop += barra.getBoundingClientRect().top - region.top - 12;
    }
  }
  guardado.guardar();
}

function actualizarAyudas(actual) {
  ayudasLoki.querySelector("[data-action='pista']").hidden = !actual;
  ayudasLoki.querySelector("[data-action='solucion']").hidden = !actual?.ficha.revision;
  ayudasLoki.querySelector("[data-action='tablas']").hidden = !ayudasUtiles(capitulo, tema, actual?.pregunta).length;
  ajustarEspacioLoki();
}

function pintarRevision({ pregunta, ficha }, aviso) {
  const coincideBorrador = ficha.revision && JSON.stringify(ficha.borrador) === JSON.stringify(ficha.revision.respuesta);
  const estado = aviso ?? (coincideBorrador ? ficha.revision.estado : null);
  const retro = $("#retroalimentacion");
  const traducir = permiteTraduccion(capitulo, "practica") && Boolean(guardado.datos.preferencias.idiomas?.[capitulo.id]);
  retro.innerHTML = estado ? retroalimentacion(pregunta, estado, traducir, ficha.borrador) + ((estado === "correcta" || estado === "incorrecta") ? mostrarVisuales(pregunta.visualesExplicacion, capitulo.recursosVisuales, traducir) : "") : "";
  if (estado === "correcta" && !ficha.acertada) {
    const nota = document.createElement("p");
    nota.textContent = "Podrás confirmar lo aprendido con otra pregunta en el refuerzo.";
    retro.firstElementChild.append(nota);
  }
  diccionario.marcar(retro);
  for (const marca of escena.querySelectorAll("[data-fila]")) {
    const id = marca.dataset.fila;
    const coincide = ficha.borrador?.[id] === ficha.revision?.respuesta?.[id];
    const resultado = coincide ? ficha.revision?.filas?.[id] : undefined;
    marca.hidden = typeof resultado !== "boolean";
    if (!marca.hidden) {
      marca.dataset.correcta = resultado;
      marca.textContent = resultado ? "Correcta" : "Revisa esta fila";
    }
  }
}

function ultimaEtapa() {
  return mision.fases.reto.length ? "reto" : "practica";
}

function navegar(direccion) {
  const actual = activa();
  if (!actual) {
    mision.etapa = mision.etapa === "resumen" ? ultimaEtapa() : "practica";
  } else if (actual.etapa === "refuerzo") {
    const nuevoIndice = actual.indice + direccion;
    if (nuevoIndice >= 0 && nuevoIndice < actual.ids.length) {
      mision.refuerzo.indice = nuevoIndice;
    } else {
      if (direccion > 0) mision.refuerzo.finalizado = true;
      mision.etapa = "resumen";
    }
  } else {
    const { etapa, indice, ids } = actual;
    const nuevoIndice = indice + direccion;
    if (nuevoIndice >= 0 && nuevoIndice < ids.length) {
      mision.indices[etapa] = nuevoIndice;
    } else if (direccion < 0) {
      mision.etapa = etapa === "reto" ? "practica" : "leccion";
    } else if (etapa === "practica" && mision.fases.reto.length) {
      mision.etapa = "reto";
    } else {
      mision.etapa = "resumen";
    }
  }
  renderizar();
  if (mision.etapa === "resumen") {
    const gana = sincronizarEstrellas().find(subida => subida.temaId === tema.id);
    if (gana) loki.reaccionar("celebrate", mensajeGanada(tema.nombre, gana.desde, gana.hasta));
    else loki.reaccionar(resultadoMision(mision).superada ? "celebrate" : "encourage");
  }
}

function siguienteTema() {
  const indice = capitulo.temas.findIndex(entrada => entrada.id === tema.id);
  return capitulo.temas[indice + 1] ?? null;
}

function superado(id) {
  const intentos = [guardado.datos.misiones[id], ...(guardado.datos.historial[id] ?? [])].filter(Boolean);
  return temaSuperado(temas.get(id).tema, intentos);
}

function disponibleEn(id, cap = capitulo) {
  return cap.temas.some(entrada => entrada.id === id);
}

function disponible(id) {
  return disponibleEn(id, capitulo);
}

const hitosSvg = [
  '<path d="M8 33 25 14l17 19H8Zm17-19v-7m0 2h10l-3 5h-7M14 33v8m11-8v8m11-8v8M5 42h40"/>',
  '<path d="M7 42V25l10-8 10 8v17M27 42V13l10-7 10 7v29M4 42h46M13 27h7v7h-7m19-8h9v9h-9"/>',
  '<path d="M13 42V11l12-6 12 6v31M9 42h32M17 15h5v6h-5m11-6h5v6h-5m-5 13h5v9h-5"/>',
  '<path d="M5 26h40M8 26v16m34-16v16M8 30c7 0 7 10 17 10s10-10 17-10M5 42h40M18 26V15m14 11V15m-18 0h22"/>',
  '<path d="M8 42V12l8-6 9 6v30M25 42V18l9-6 9 6v24M5 42h42M12 17h9m-9 7h9m9 0h9m-9 7h9"/>',
  '<path d="m25 5 19 9-4 28H10L6 14 25 5Zm-8 20h16m-14 7h12m-10-7v9m8-9v9"/>'
];

function dibujoHito(indice, jefe = false) {
  const figura = jefe ? '<path d="M6 40 11 16l10 8 4-18 5 18 10-8 4 24H6Zm11-2h16M21 27h2m5 0h2"/>' : hitosSvg[indice % hitosSvg.length];
  return `<svg viewBox="0 0 50 50" aria-hidden="true" focusable="false">${figura}</svg>`;
}

function iconoCandado() {
  return '<svg class="icon mapa-candado" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg>';
}

// Sube el máximo guardado de estrellas de todos los temas; devuelve las que subieron.
function sincronizarEstrellas() {
  const subidas = registrarEstrellas(guardado.datos, [...temas.values()].map(entrada => entrada.tema));
  if (subidas.length) guardado.guardar();
  return subidas;
}

function bloqueEstrellas(parada) {
  const info = estrellasDeTema(guardado.datos, parada);
  return `<div class="mapa-estrellas"><small>Estrellas</small><b>${htmlEstrellas(info.estrellas)}</b><span>${mensajeFaltan(info)}</span></div>`;
}

function renderizarMapaMateria(m, seleccionado, desplazar = true) {
  if (!m) return;
  sincronizarEstrellas();
  const simulacros = guardado.datos.simulacros ?? [];
  const parciales = m.capitulos.map(({ id }) => {
    const cap = capitulos[id];
    return { id, nombre: cap.nombre, total: cap.temas.length, superadas: cap.temas.filter(t => superado(t.id)).length,
      estrellas: cap.temas.reduce((suma, t) => suma + estrellasDeTema(guardado.datos, t).estrellas, 0), estrellasMax: cap.temas.length * 3,
      golemVencido: golemCompletoVencido(simulacros, id), golemTexto: textoEstadoGolem(cap) };
  });
  const dragonEstado = estadoDragon(m, simulacros, materiaDeSimulacro);
  const dragonNombres = dragonEstado.faltan.map(id => capitulos[id].nombre);
  seleccionMateria = seleccionado ?? seleccionMateria;
  if (seleccionMateria !== "dragon" && !parciales.some(p => p.id === seleccionMateria)) {
    seleccionMateria = (parciales.find(p => !p.golemVencido) ?? parciales[0])?.id ?? "dragon";
  }
  vistaMapa.innerHTML = htmlMapaMateria({ materia: m, parciales, dragon: { puede: dragonEstado.puede, faltan: dragonEstado.faltan, nombres: dragonNombres },
    seleccionado: seleccionMateria, puntos: puntosMateria(parciales.length), dibujo: dibujoHito, candado: iconoCandado(),
    companeros: `<img src="${avatar}" alt="">${retratoLokiEquipado("idle")}` });
  materiaMapa = m;
  enMapa = true;
  vistaMapa.hidden = false;
  $("#aventura-global").hidden = true;
  $("#inicio-global").hidden = true;
  if (desplazar) { scroll.scrollTop = 0; $("#mapa-titulo")?.focus({ preventScroll: true }); }
}

function textoEstadoGolem(parcial) {
  if (!parcial.temas.length) return "Sin misiones todavía";
  const estado = estadoGolem(parcial, superado, guardado.datos.simulacros);
  if (estado.vencido) return "Superado · volver a desafiar";
  if (estado.puede) return "Desafío disponible";
  const n = estado.pendientes.length;
  return n === 1 ? "Te falta 1 misión" : `Te faltan ${n} misiones`;
}

function renderizarMapa(idSeleccionado = tema.id) {
  if (!capituloMapa || !materiaMapa) return;
  sincronizarEstrellas();
  const paradas = capituloMapa.temas;
  const muestras = evidencias();
  const informacion = new Map(materiaMapa.capitulos.flatMap(c => capitulos[c.id].temas.map(t => {
    const m = guardado.datos.misiones[t.id];
    const falladas = m ? pendientesDe(m).filter(id => m.preguntas[id]?.revisiones.some(r => r.estado === "incorrecta")).length : 0;
    const evidencia = muestras.filter(d => d.temaId === t.id);
    const info = evaluarTema(evidencia, falladas);
    // «Dominado» exige además haber superado la misión completa.
    info.dominado &&= superado(t.id);
    const inicial = (capitulos[c.id].prioridades ?? []).some(p => t.preguntas.some(q => q.conceptoId === p.conceptoId) && !evidencia.some(m => m.conceptoId === p.conceptoId));
    const prioridad = prioridadEntrenamiento(info, evidencia, falladas);
    if (inicial && !info.dificultad) { prioridad.categoria = "Recomendación inicial"; prioridad.grupo = 2; }
    const avance = m && resultadoMision(m);
    const repasoActual = m && !cuentaParaCampana(m, t);
    return [t.id, { ...info, prioridad, inicial, avance, repasoActual }];
  })));
  const entrenamientos = materiaMapa.capitulos.flatMap(c => capitulos[c.id].temas.map(t => {
    const info = informacion.get(t.id);
    return { tema: t, parcial: capitulos[c.id], info, prioridad: info.prioridad };
  })).sort(compararEntrenamientos);
  const recomendados = entrenamientos.filter(x => x.info.dificultad || x.info.repaso || x.info.inicial);
  const filaEntrenamiento = ({ tema: t, parcial, info }) => `<li class="mision-tablon${info.dificultad ? " necesita-refuerzo" : ""}" data-parcial-entrenamiento="${e(parcial.id)}"${info.dificultad ? ' style="border-left: 4px solid #b76729; background: #fff2dc; padding-left: .5rem"' : ""}>
    <span class="mision-tablon-icono" aria-hidden="true">${icono("spark")}</span>
    <span class="mision-tablon-nombre"><b>${e(t.nombre)}</b><small>${e(parcial.nombre)}${info.dificultad ? " · Necesita refuerzo" : info.repaso ? " · Repaso recomendado" : info.dominado ? " · Dominado" : ""}</small></span>
    <div class="mision-tablon-medidas">
      <div><small>${info.repasoActual ? "Avance del repaso" : "Avance del intento"}</small>
        ${info.avance ? `<b>${info.avance.respondidas} de ${info.avance.total} respondidas</b><progress max="${info.avance.total || 1}" value="${info.avance.respondidas}" aria-label="Preguntas respondidas en ${e(t.nombre)}"></progress>` : "<b>Sin empezar</b>"}</div>
      <div><small>Dominio estimado</small><b>${e(info.conocimiento)}</b></div>
    </div>
    <button type="button" class="secondary mision-tablon-accion" data-action="abrir-mision-tablon" data-id="${e(t.id)}" aria-label="Abrir misión ${e(t.nombre)}">Abrir</button></li>`;
  const puntos = puntosDeRuta(paradas.length);
  const ruta = svgDeRuta(puntos);
  const activoGuardado = guardado.datos.temaActivo;
  const terminadas = paradas.filter(entrada => superado(entrada.id)).length;
  const elegida = paradas.some(entrada => entrada.id === idSeleccionado) ? idSeleccionado
    : paradas.find(entrada => entrada.id === activoGuardado)?.id ?? paradas[0]?.id;
  const indice = paradas.findIndex(entrada => entrada.id === elegida);
  const entrada = paradas[indice];
  if (!entrada) return;
  const intento = guardado.datos.misiones[elegida];
  const completada = superado(elegida);
  const abierta = disponibleEn(elegida, capituloMapa);
  const enCurso = Boolean(intento && intento.etapa !== "resumen" && (!completada || intento.entrenamientoLibre));
  const refuerzo = Boolean(intento && pendientesDe(intento).length && intento.etapa === "resumen");
  const nodos = paradas.map((parada, i) => {
    const guardada = guardado.datos.misiones[parada.id];
    const hecha = superado(parada.id);
    const accesible = disponibleEn(parada.id, capituloMapa);
    const actual = Boolean(guardada && !hecha && guardada.etapa !== "resumen");
    const pendiente = informacion.get(parada.id)?.dificultad;
    const situacion = hecha ? "superada" : actual ? "curso" : accesible ? "disponible" : "bloqueada";
    const nombre = parada.nombre.length > 24 ? `${parada.nombre.slice(0, 22).trimEnd()}…` : parada.nombre;
    const punto = puntos[i];
    const seleccionada = parada.id === elegida;
    return `<button type="button" class="mapa-nodo estado-${situacion}${seleccionada ? " seleccionado" : ""}${pendiente ? " con-refuerzo" : ""}"
      style="--nodo-x:${(punto.x * 100).toFixed(2)}%;--nodo-y:${(punto.y * 100).toFixed(2)}%"
      data-action="seleccionar-parada" data-id="${e(parada.id)}" aria-pressed="${seleccionada}"
      aria-label="Parada ${i + 1}: ${e(parada.nombre)}. ${hecha ? "Superada" : actual ? "En curso" : accesible ? "Disponible" : "Bloqueada"}${pendiente ? ". Refuerzo pendiente" : ""}. ${etiquetaEstrellas(estrellasDeTema(guardado.datos, parada).estrellas)}">
      <span class="mapa-hito">${dibujoHito(i)}<span class="mapa-sello" aria-hidden="true">${hecha ? "✓" : accesible ? String(i + 1) : iconoCandado()}</span></span>
      <span class="mapa-nodo-titulo">${e(nombre)}</span>${htmlEstrellas(estrellasDeTema(guardado.datos, parada).estrellas)}<span class="mapa-nodo-estado">${pendiente ? "Practicar" : informacion.get(parada.id)?.dominado ? "Dominado" : hecha ? "Superada" : guardada?.etapa === "resumen" ? "Terminada" : actual ? "En progreso" : accesible ? "Disponible" : "Bloqueada"}</span></button>`;
  }).join("");
  const evidencia = muestras.filter(muestra => muestra.temaId === elegida);
  const conocimiento = informacion.get(elegida).conocimiento;
  const cobertura = new Set(evidencia.map(muestra => muestra.preguntaId)).size;
  const preguntas = entrada.preguntas.length;
  const xp = (guardado.datos.xpIds ?? []).filter(id => entrada.preguntas.some(p => p.id === id)).length * 10;
  const fases = intento ? ["practica", "reto"].map(fase => {
    const ids = intento.fases[fase] ?? [];
    const respondidas = contarRespondidas(intento, ids);
    return `<span><b>${fase === "practica" ? "Práctica" : "Reto"}</b><small>${respondidas} de ${ids.length} respondidas</small></span>`;
  }).join("") : '<span><b>Práctica</b><small>Aún sin empezar</small></span><span><b>Reto</b><small>Aún sin empezar</small></span>';
  const pendientes = intento ? [...new Set(pendientesDe(intento).filter(id => intento.preguntas[id]?.revisiones?.some(r => r.estado === "incorrecta")).map(id => {
    const concepto = entrada.preguntas.find(p => p.id === id)?.conceptoId;
    return capituloMapa.conceptos.find(c => c.id === concepto)?.nombre;
  }).filter(Boolean))] : [];
  const resultado = informacion.get(elegida).avance;
  const repasoActual = informacion.get(elegida).repasoActual;
  const accion = `<button type="button" class="primary mapa-accion" data-action="ir-parada" data-id="${e(elegida)}">${enCurso ? "Continuar misión" : intento?.etapa === "resumen" || completada ? "Practicar de nuevo" : "Iniciar misión"}${icono("arrow")}</button>`;
  const selector = materiaMapa.capitulos.length > 1 ? `<label class="mapa-selector">Parcial<select id="selector-capitulo-mapa">${materiaMapa.capitulos.map(c => `<option value="${e(c.id)}" ${c.id === capituloMapa.id ? "selected" : ""}>${e(c.nombre)}</option>`).join("")}</select></label>` : `<span class="mapa-parcial">${e(capituloMapa.nombre)}</span>`;
  vistaMapa.innerHTML = `<div class="shell campana"><header class="campana-cabecera">
    <div class="campana-titulo"><p class="chapter">${e(materiaMapa.nombre)} <span aria-hidden="true">/</span> ${e(capituloMapa.nombre)}</p><h1 id="mapa-titulo">Camino de aventura</h1>
      <p>Elige la misión que quieras estudiar y avanza a tu ritmo.</p></div>
    <div class="campana-progreso"><div><b>Ruta del parcial</b><span>${terminadas} de ${paradas.length} misiones superadas</span></div>
      <progress max="${paradas.length || 1}" value="${terminadas}" aria-label="Misiones superadas de ${e(capituloMapa.nombre)}"></progress>
      ${selector}<button type="button" class="secondary" data-action="mapa-materia">Mapa de la materia</button><button type="button" class="primary" data-action="continuar-materia" data-id="${e(materiaMapa.id)}">Continuar aventura</button></div></header>
    <div class="mapa-aviso-entrenamientos"><span aria-hidden="true">${icono("spark")}</span><span>${recomendados.length ? `<b>${recomendados.length}</b> ${recomendados.length === 1 ? "entrenamiento recomendado" : "entrenamientos recomendados"}` : "Sin entrenamientos recomendados por ahora"}</span><button type="button" class="plain" data-action="ir-tablon">Ver tablón ${icono("arrow")}</button></div>
    <div class="campana-layout"><section class="mapa-marco" aria-label="Mapa del capítulo"><div class="mapa-lienzo" role="group" aria-label="Ruta con ${paradas.length} misiones y el guardián del parcial">
      <svg class="mapa-ruta-svg" viewBox="0 0 1000 667" preserveAspectRatio="none" aria-hidden="true"><path class="mapa-ruta-sombra" d="${ruta}"/><path class="mapa-ruta-trazo" d="${ruta}"/></svg>
      ${nodos}<button type="button" class="mapa-jefe" data-action="jefes" data-modo="golem" aria-label="Abrir el desafío del Gólem del parcial"><span class="mapa-jefe-arte">${dibujoHito(0, true)}</span><span><b>Jefe del parcial</b><small>${textoEstadoGolem(capituloMapa)}</small></span></button>
      <span class="mapa-companeros" aria-hidden="true" style="--nodo-x:${(puntos[indice].x * 100).toFixed(2)}%;--nodo-y:${(puntos[indice].y * 100).toFixed(2)}%"><img src="${avatar}" alt="">${retratoLokiEquipado("idle")}</span>
    </div><div class="mapa-leyenda" aria-label="Estados de las paradas"><span><i class="leyenda-check">✓</i> Superada</span><span><i class="leyenda-actual">◆</i> En curso</span><span><i class="leyenda-disponible">1</i> Disponible</span><span><i class="leyenda-refuerzo">•</i> Refuerzo pendiente</span></div></section>
    <aside class="mapa-detalle" aria-live="polite" aria-labelledby="mapa-parada-titulo"><p class="mapa-kicker">PARADA ${indice + 1} DE ${paradas.length}</p><h2 id="mapa-parada-titulo">${e(entrada.nombre)}</h2>
      <p class="mapa-estado ${completada ? "estado-verde" : enCurso ? "estado-morado" : abierta ? "estado-dorado" : "estado-cerrado"}">${completada ? "Misión superada" : intento?.etapa === "resumen" ? "Actividades terminadas" : enCurso ? "Aventura en curso" : abierta ? "Parada disponible · sin empezar" : "Parada bloqueada · sin empezar"}${informacion.get(elegida).dificultad ? " · Requiere entrenamiento" : informacion.get(elegida).dominado ? " · Dominado" : ""}</p>
      ${intento ? `<div class="mapa-intento"><b>${repasoActual ? "Avance del repaso" : "Avance del intento"}</b><span>${resultado.respondidas} de ${resultado.total} respondidas</span><progress max="${resultado.total || 1}" value="${resultado.respondidas}" aria-label="Preguntas respondidas en este intento"></progress>
        <span>${resultado.aciertos} de ${resultado.total} correctas · Meta: ${resultado.meta} aciertos</span><div class="mapa-fases">${fases}</div></div>` : '<p class="mapa-sin-intento">Todavía no hay un intento guardado para esta parada.</p>'}
      ${bloqueEstrellas(entrada)}
      <div class="mapa-datos"><div><small>Dominio estimado</small><b>${e(conocimiento)}</b></div><div><small>Preguntas evaluadas en el historial</small><b>${cobertura} de ${preguntas} preguntas</b></div><div><small>Experiencia de la misión</small><b>${xp} XP</b></div></div>
      ${pendientes.length ? `<div class="mapa-pendientes"><b>Conceptos pendientes en este intento</b><p>${pendientes.map(e).join(" · ")}</p></div>` : refuerzo ? '<p class="mapa-refuerzo">Esta misión conserva respuestas pendientes que puedes reforzar.</p>' : ""}
      ${accion}${informacion.get(elegida).dificultad || informacion.get(elegida).repaso ? `<button type="button" class="secondary mapa-accion" data-action="entrenar-tema" data-id="${e(elegida)}">Entrenar habilidad ${icono("spark")}</button>` : ""}<button type="button" class="plain mapa-secundaria" data-action="jefes" data-modo="golem">Enfrentarse al jefe ${icono("arrow")}</button>
    </aside></div>
    <section class="mapa-entrenamientos" id="tablon-entrenamiento" aria-labelledby="titulo-entrenamientos" tabindex="-1"><div class="tablon-cabecera"><span class="tablon-emblema" aria-hidden="true">${icono("spark")}</span><div><p class="mapa-kicker">EL TABLÓN DE LOKI</p><h2 id="titulo-entrenamientos">Todas las misiones</h2></div><span class="tablon-cantidad">${entrenamientos.length} misiones</span></div>
      <details class="tablon-todas"><summary>¿Cómo se calculan el avance y el dominio?</summary>
        <p>El avance cuenta las preguntas que ya revisaste en este intento, incluidas las recuperadas en el refuerzo. Para superar la misión necesitas acertar al menos el 80 %.</p>
        <p>El dominio se estima a partir de tus respuestas en el tema, con un mínimo de 3 preguntas distintas. Los aciertos con ayuda cuentan la mitad y las respuestas recientes pesan más.</p></details>
      ${materiaMapa.capitulos.length > 1 ? `<label class="tablon-filtro">Parcial <select id="filtro-entrenamientos"><option value="">Todos los parciales</option>${materiaMapa.capitulos.map(c => `<option value="${e(c.id)}">${e(c.nombre)}</option>`).join("")}</select></label>` : ""}
      <ul class="tablon-lista tablon-lista-completa">${entrenamientos.map(filaEntrenamiento).join("")}</ul><p class="tablon-sin-filtro" hidden>No hay misiones en este parcial.</p>
    </section></div>`;
  vistaMapa.hidden = false;
  $("#aventura-global").hidden = true;
  $("#inicio-global").hidden = true;
  scroll.scrollTop = 0;
}

function abrirMapa() {
  if (enInicio) return;
  cerrarPantallaRpg();
  devolverLoki();
  guardado.guardar();
  enMapa = true;
  materiaMapa = materia;
  capituloMapa = capitulo;
  renderizarMapa(tema.id);
  $("[data-action='mapa']")?.setAttribute("aria-current", "page");
}

function volverAventura() {
  enMapa = false;
  vistaMapa.hidden = true;
  $("#aventura-global").hidden = false;
  $("[data-action='mapa']")?.removeAttribute("aria-current");
  scroll.scrollTop = 0;
}

function abrirJefes(origen, modo) {
  if (enInicio && pantallaRpg.hidden) return;
  if (modo === "golem" || modo === "dragon") modoDesafio = modo;
  if (pantallaRpg.hidden || !["desafios", "encuentro", "resultado", "historial"].includes(pantallaRpg.dataset.vista)) {
    materiaDesafio = enMapa ? materiaMapa : materia;
    capituloDesafio = enMapa ? capituloMapa : capitulo;
  }
  const opciones = materiaDesafio.capitulos.map(({ id }) =>
    `<label><input type="checkbox" name="parcial-examen" value="${e(id)}" ${id === capituloDesafio.id ? "checked" : ""}> ${e(capitulos[id].nombre)}</label>`).join("");
  const temasEvaluados = capituloDesafio.temas.filter(t => t.preguntas.some(p => p.aptaParaSimulacro !== false)).length;
  const activo = guardado.datos.simulacroActivo ?? guardado.datos.simulacrosMateria?.[materiaDesafio.id];
  const alternativos = (guardado.datos.simulacrosAlternativos ?? []).map((intento, indice) => ({ intento, indice }))
    .filter(({ intento }) => materiaDeSimulacro(intento) === materiaDesafio.id);
  const accionesCabecera = boton("volver-rpg", enMapa ? "Volver al mapa" : "Volver", "secundario-oscuro", "back");
  mostrarPantallaRpg("desafios", `<header class="rpg-hero desafios-portada"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(materiaDesafio.nombre)} · ${e(capituloDesafio.nombre)}</p>
      <h1 id="titulo-rpg" tabindex="-1">Sala de desafíos</h1>
      <p>Cada acierto le quita vida al jefe y cada error te quita un corazón. El Dragón guarda las soluciones para el final.</p></div>${accionesCabecera}</div></header>
    <div class="shell sala-desafios">
      ${activo ? `<div class="desafio-reanudar"><div><b>${tituloDesafio(activo.tipo)} en pausa</b><p>${activo.indice} de ${activo.preguntas.length} respuestas registradas</p></div>
        ${boton("reanudar-simulacro", "Continuar simulacro", "primary", "arrow")}</div>` : ""}
      ${alternativos.map(({ intento, indice }) => `<div class="desafio-reanudar"><div><b>${tituloDesafio(intento.tipo)} en pausa</b>
        <p>${intento.indice} de ${intento.preguntas.length} respuestas registradas · Otro intento sincronizado</p></div>
        <button type="button" class="secondary" data-action="reanudar-alternativo" data-id="${indice}">Continuar este intento</button></div>`).join("")}
      <div class="desafios-grid">
        ${modoDesafio === "dragon"
          ? htmlTarjetaDragon({ materia: materiaDesafio, nombreDe: id => capitulos[id].nombre, estado: estadoDragon(materiaDesafio, guardado.datos.simulacros, materiaDeSimulacro),
            activo: Boolean(activo), arte: dragon, opciones, maximoPreguntas: configuracionJefe.maximoPreguntas })
          : htmlTarjetasGolem({ capitulo: capituloDesafio, estado: estadoGolem(capituloDesafio, superado, guardado.datos.simulacros),
            elegibles: temasElegibles(capituloDesafio, superado), oroCompleto: bonificaciones.golem, oroPorTema: oroPorTema(capituloDesafio.temas.length),
            maximoPreguntas: configuracionJefe.maximoPreguntas, temasEvaluados, activo: Boolean(activo), arte: golem })}
      </div>
      <footer class="sala-pie"><span>${retratoLokiEquipado("encourage")}<span><b>Loki</b> · Tómate tu tiempo. Estoy contigo.</span></span>
        ${boton("historial-simulacros", "Historial de simulacros", "secondary", "book")}</footer>
    </div>`, origen);
}

function materiaDeSimulacro(intento) {
  return intento.materiaId ?? temas.get(intento.preguntas[0]?.temaId)?.materia.id;
}

function iniciarSimulacro(tipo, seleccionFija = null, temasElegidos = null) {
  if (guardado.datos.simulacroActivo) {
    mostrarSimulacro();
    return;
  }
  // Los candados se comprueban también aquí: ocultar un botón no basta.
  if (tipo === "jefe") {
    const elegibles = new Set(temasElegibles(capituloDesafio, superado).map(t => t.id));
    const permitido = temasElegidos
      ? temasElegidos.length > 0 && temasElegidos.every(id => elegibles.has(id))
      : estadoGolem(capituloDesafio, superado, guardado.datos.simulacros).puede;
    if (!permitido) return false;
  } else if (!estadoDragon(materiaDesafio, guardado.datos.simulacros, materiaDeSimulacro).puede) return false;
  const seleccion = seleccionFija ?? (tipo === "jefe" ? [capituloDesafio.id] : [...pantallaRpg.querySelectorAll('[name="parcial-examen"]:checked')].map(el => el.value));
  if (!seleccion.length) {
    $("#aviso-seleccion").textContent = "Elige al menos un parcial.";
    return;
  }
  const preguntas = [];
  if (tipo === "jefe") {
    const preparar = (pregunta, tema) => {
      const orden = secuenciaDeOpciones(pregunta);
      return { id: pregunta.id, capituloId: capituloDesafio.id, temaId: tema.id,
        opciones: orden.opciones, elementos: orden.elementos, borrador: null, respuesta: null, correcta: null };
    };
    const capituloJefe = temasElegidos ? { ...capituloDesafio, temas: capituloDesafio.temas.filter(t => temasElegidos.includes(t.id)) } : capituloDesafio;
    const elegido = seleccionarJefe(capituloJefe, barajar, preparar);
    if (!elegido.preguntas.length) return;
    guardado.datos.simulacroActivo = { id: idIntento(), materiaId: materiaDesafio.id, tipo, seleccion, ...elegido,
      indice: 0, combate: true, reglasEstrellas: 2, ...(temasElegidos ? { temasElegidos: [...temasElegidos] } : {}) };
    guardado.datos.simulacroActivo.vidas = vidasIniciales(guardado.datos.simulacroActivo.preguntas);
    registrarEncuentro(guardado.datos, guardado.datos.simulacroActivo, materiaDesafio.id);
    guardado.guardar();
    mostrarSimulacro();
    return;
  }
  const anteriores = new Set((guardado.datos.simulacros ?? []).at(-1)?.preguntas.map(p => p.id) ?? []);
  const formatos = ["opcion-multiple", "verdadero-falso", "escrita", "unir", "clasificar", "ordenar"];
  const tiposUsados = new Set();
  const gruposPorCapitulo = [];
  for (const id of seleccion) {
    const grupos = [];
    const frecuencia = Object.fromEntries(formatos.map(tipo => [tipo,
      capitulos[id].temas.filter(seccion => seccion.preguntas.some(p => p.aptaParaSimulacro !== false && p.tipo === tipo)).length]));
    for (const seccion of barajar([...capitulos[id].temas])) {
      const bancoTema = barajar(seccion.preguntas.filter(p => p.aptaParaSimulacro !== false));
      const tipoBuscado = formatos.filter(tipo => !tiposUsados.has(tipo) && bancoTema.some(p => p.tipo === tipo))
        .sort((a, b) => frecuencia[a] - frecuencia[b])[0];
      const preferidas = elegirPreguntasTema(bancoTema, anteriores, tipoBuscado);
      grupos.push(preferidas.map(pregunta => {
        tiposUsados.add(pregunta.tipo);
        const orden = secuenciaDeOpciones(pregunta);
        return { id: pregunta.id, capituloId: id, temaId: seccion.id, fase: capitulos[id].nombre,
          opciones: orden.opciones, elementos: orden.elementos, borrador: null, respuesta: null, correcta: null };
      }));
    }
    gruposPorCapitulo.push(grupos);
  }
  const reparto = repartirDragon(gruposPorCapitulo);
  preguntas.push(...reparto.preguntas.sort((a, b) => seleccion.indexOf(a.capituloId) - seleccion.indexOf(b.capituloId)));
  const coberturaReducida = reparto.reducida;
  if (seleccion.length > 1) {
    const usados = new Set(preguntas.map(p => p.id));
    const conceptos = new Set();
    for (const id of seleccion) {
      if (preguntas.length >= reparto.limite) break;
      const candidatas = barajar(capituloPreguntas(id).filter(({ pregunta }) =>
        pregunta.aptaParaSimulacro !== false && !usados.has(pregunta.id) && !conceptos.has(pregunta.conceptoId)));
      const elegida = candidatas[0];
      if (!elegida) continue;
      const { pregunta, seccion } = elegida;
      const orden = secuenciaDeOpciones(pregunta);
      preguntas.push({ id: pregunta.id, capituloId: id, temaId: seccion.id, fase: "Fase mixta",
        opciones: orden.opciones, elementos: orden.elementos, borrador: null, respuesta: null, correcta: null });
      usados.add(pregunta.id);
      conceptos.add(pregunta.conceptoId);
    }
  }
  if (!preguntas.length) return;
  guardado.datos.simulacroActivo = { id: idIntento(), materiaId: materiaDesafio.id, tipo, seleccion, preguntas, indice: 0,
    coberturaReducida, cobertura: { temas: reparto.temas, cubiertos: reparto.cubiertos }, vidas: vidasIniciales(preguntas) };
  registrarEncuentro(guardado.datos, guardado.datos.simulacroActivo, materiaDesafio.id);
  guardado.guardar();
  mostrarSimulacro();
}

function capituloPreguntas(id) {
  return capitulos[id].temas.flatMap(seccion => seccion.preguntas.map(pregunta => ({ seccion, pregunta })));
}

function preguntaSimulacro(ficha) {
  return capitulos[ficha.capituloId]?.temas.find(t => t.id === ficha.temaId)?.preguntas.find(p => p.id === ficha.id);
}

function reanudarSimulacro() {
  const pendiente = guardado.datos.simulacrosMateria?.[materiaDesafio?.id];
  if (!guardado.datos.simulacroActivo && pendiente) {
    guardado.datos.simulacroActivo = pendiente;
    delete guardado.datos.simulacrosMateria[materiaDesafio.id];
    guardado.guardar();
  }
  mostrarSimulacro();
}

function mostrarSimulacro() {
  const intento = guardado.datos.simulacroActivo;
  if (!intento) return;
  modoDesafio = intento.tipo === "dragon" ? "dragon" : "golem";
  const ficha = intento.preguntas[intento.indice];
  const pregunta = preguntaSimulacro(ficha);
  if (!pregunta) return;
  const entrada = temas.get(ficha.temaId);
  materiaDesafio = entrada.materia;
  capituloDesafio = capitulos[intento.seleccion[0]] ?? entrada.capitulo;
  const orden = { opciones: ficha.opciones, elementos: ficha.elementos ?? [] };
  const controlesHtml = controles(pregunta, { orden, borrador: ficha.borrador ?? null }, "examen-");
  const fase = intento.combate ? Math.min(configuracionJefe.fases.length - 1,
    Math.floor(intento.indice * configuracionJefe.fases.length / Math.max(1, intento.preguntas.filter(p => !p.refuerzo).length))) : 0;
  const previa = intento.indice > 0 ? intento.preguntas[intento.indice - 1] : null;
  const anterior = intento.combate ? previa : null;
  const conVidas = intento.vidas > 0;
  const jefe = intento.tipo === "dragon" ? "Dragón" : "Gólem";
  // Efecto del último golpe: al jefe si acertó, a Vale si falló (el refuerzo no cuesta corazones).
  const golpe = !conVidas || !previa ? "" : previa.correcta ? "jefe" : previa.refuerzo ? "" : "vale";
  const vidas = conVidas ? vidasRestantes(intento) : 0;
  const proteccion = intento.combate || conVidas ? proteccionJefe(intento) : null;
  // Escena por turnos con corazones; los intentos antiguos sin corazones conservan la cabecera de siempre.
  const criaturaId = intento.tipo === "dragon" ? "dragon" : "golem";
  const criatura = batalla.criaturas[criaturaId];
  const giro = turnoPendiente && previa && turnoPendiente.clave === `${previa.id}:${intento.indice - 1}` ? turnoPendiente : null;
  turnoPendiente = null;
  let cabecera = "", lateral = "", escenaDatos = null;
  if (conVidas) {
    const equipoEscena = batalla.equipo;
    const atacante = quienAtaca(equipoEscena, intento.indice - 1);
    const quita = previa?.correcta && !previa.refuerzo ? 1 : 0;
    const pierde = previa && previa.correcta === false && !previa.refuerzo;
    const vidaDespues = proteccion, corazonesDespues = { restantes: vidas, total: intento.vidas };
    const vidaAntes = giro ? { ...vidaDespues, restante: Math.min(vidaDespues.total, vidaDespues.restante + quita) } : vidaDespues;
    const corazonesAntes = giro && pierde ? { ...corazonesDespues, restantes: Math.min(intento.vidas, vidas + 1) } : corazonesDespues;
    const asegurada = vidaDespues.restante === 0;
    const aviso = !previa ? "" : giro?.final ? "¡Golpe final! Vale, Loki y Haru atacan juntos."
      : asegurada ? (previa.correcta ? "¡Bien! Ganas 1 de cobre y sumas para tus estrellas." : "Esta no salió, pero la victoria ya es tuya.")
      : previa.correcta ? `¡${atacante.nombre} ataca! El ${jefe} pierde vida.`
        : previa.refuerzo ? "" : `El ${jefe} contraatacó: tus corazones bajan.`;
    cabecera = `<div class="shell escena-envoltura">${escenaHtml({ criatura: criaturaId, nombreCriatura: criatura.nombre, nombreCorto: jefe, equipo: equipoEscena,
      fase, etiquetaFase: intento.combate ? configuracionJefe.fases[fase] : ficha.fase ?? entrada.capitulo.nombre,
      pregunta: { numero: intento.indice + 1, total: intento.preguntas.length, respondidas: intento.indice },
      vida: vidaAntes, corazones: corazonesAntes, aviso, golpe: golpe || (aviso ? "jefe" : ""), poses: posesEnReposo(giro ? vidaAntes : vidaDespues) })}</div>`;
    escenaDatos = { atacante: atacante.id, acierto: Boolean(previa?.correcta), sinDano: Boolean(previa && !previa.correcta && previa.refuerzo), final: Boolean(giro?.final),
      despues: { vida: vidaDespues, corazones: corazonesDespues }, reposo: posesEnReposo(vidaDespues) };
  } else {
    cabecera = `<header class="rpg-hero encuentro-portada"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(intento.combate ? configuracionJefe.fases[fase] : ficha.fase ?? entrada.capitulo.nombre)}</p>
      <h1 id="titulo-rpg" tabindex="-1">${intento.combate ? "Gólem Ancestral" : tituloDesafio(intento.tipo)}</h1>
      <label class="medidor-rpg global-rpg"><span>Pregunta ${intento.indice + 1} de ${intento.preguntas.length}</span>
        <progress max="${intento.preguntas.length}" value="${intento.indice}" aria-label="Preguntas respondidas"></progress></label></div>
    <div class="encuentro-arte" data-fase="${fase}">${intento.tipo === "dragon" ? `<img src="${dragon}" alt="">` : golem ? `<img src="${golem}" alt="">` : arteColeccion("castillo")}</div></div></header>`;
    lateral = `<aside class="loki-desafio">${retratoLokiEquipado("idle")}<div><b>Loki</b><p>${intento.combate ? "Cada intento te ayuda a aprender." : "Lee con calma. Las soluciones estarán al final."}</p>
        <p id="aviso-guardado-examen" role="status">${e(avisoGuardado)}</p></div></aside>`;
  }
  // Con el 80 % asegurado la jugadora elige: terminar y cobrar, o seguir por más plata y estrellas.
  const decision = conVidas && victoriaAsegurada(intento) && !intento.siguiendo;
  const ganado = intento.combate ? (intento.xpGanada ?? 0) / 10 + (intento.cobreRepetido ?? 0) : null;
  const panelDecision = `<section class="reto-rpg decision-combate" aria-labelledby="titulo-decision">
        <h2 id="titulo-decision">¡Combate ganado!</h2>
        <p>Ya conseguiste el 80 % de aciertos, ${e(nombreJugador)}. Puedes terminar ahora y quedarte con tu premio, o seguir luchando:
          cada acierto te da 1 moneda de cobre y puedes ganar más estrellas.</p>
        <p class="decision-resumen">Quedan ${intento.preguntas.length - intento.indice} preguntas${ganado === null ? "" : ` · Llevas ${textoMonedas(ganado)} en este combate`}.</p>
        <div class="backup-actions">${boton("pausar-simulacro", "Pausar", "secondary", "pause")}
          ${boton("terminar-combate", "Terminar el combate", "secondary", "flag")}${boton("seguir-combate", "Seguir luchando", "primary", "arrow")}</div>
      </section>`;
  const formularioHtml = `<form class="exercise reto-rpg" id="formulario-examen" aria-labelledby="enunciado-examen">
        ${anterior && !anterior.correcta ? `<div role="status"><b>Repasemos la pregunta anterior</b>${textoSolucion(preguntaSimulacro(anterior))}</div>` : ""}
        ${ficha.refuerzo ? "<p>Pregunta de refuerzo</p>" : ""}
        ${pregunta.instruccion ? `<p class="question-instruction">${e(pregunta.instruccion)}</p>` : ""}
        ${pregunta.contexto ? `<p class="question-context">${e(pregunta.contexto)}</p>` : ""}
        <h2 id="enunciado-examen">${e(pregunta.enunciado)}</h2><div id="controles-examen">${controlesHtml}</div>
        <p id="aviso-examen" role="status"></p><div class="backup-actions">
          ${boton("pausar-simulacro", "Pausar", "secondary", "pause")}
          ${conVidas && victoriaAsegurada(intento) ? boton("terminar-combate", "Terminar el combate", "secondary", "flag") : ""}
          <button type="submit" class="primary">${intento.indice + 1 === intento.preguntas.length ? "Entregar simulacro" : conVidas ? "Atacar" : "Responder y continuar"} ${icono("arrow")}</button></div>
      </form>`;
  mostrarPantallaRpg("encuentro", `${cabecera}
    <div class="shell encuentro-cuerpo${conVidas ? " escena-cuerpo" : ""}">
      ${decision ? panelDecision : formularioHtml}
      ${lateral || `<p class="escena-nota">${intento.combate ? "Cada intento te ayuda a aprender." : "Lee con calma. Las soluciones estarán al final."} <span id="aviso-guardado-examen" role="status">${e(avisoGuardado)}</span></p>`}
    </div>`, null);
  if (escenaDatos) {
    const raiz = pantallaRpg.querySelector(".escena-batalla"), formulario = pantallaRpg.querySelector("#formulario-examen, .decision-combate");
    const reducir = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (giro && raiz) {
      formulario.inert = !reducir;
      jugarTurno(raiz, escenaDatos, { reducirMovimiento: reducir, alTerminar: () => { formulario.inert = false; } });
    }
  }
}

function pausarSimulacro() {
  const persistido = guardado.guardar();
  const mensaje = persistido ? "Tu respuesta y el orden de las preguntas están guardados. Puedes cerrar la aplicación y continuar después."
    : "Descarga una copia antes de cerrar para conservar este intento y tu respuesta.";
  ventana.mostrar("Simulacro en pausa", `<p>${mensaje}</p>
    <div class="backup-actions">${boton("reanudar-simulacro", "Continuar", "primary")}
    ${boton("simulacro-inicio", "Ir al inicio")}
    ${boton("exportar", "Descargar copia")}
    ${boton("confirmar-abandono", "Abandonar intento")}</div>`, null);
}

function guardarSimulacroEIrInicio() {
  const intento = guardado.datos.simulacroActivo;
  if (!intento) return;
  const porMateria = guardado.datos.simulacrosMateria ??= {};
  if (porMateria[materiaDesafio.id]) (guardado.datos.simulacrosAlternativos ??= []).push(porMateria[materiaDesafio.id]);
  porMateria[materiaDesafio.id] = intento;
  guardado.datos.simulacroActivo = null;
  guardado.guardar();
  ventana.cerrar(false);
  mostrarInicio();
}

function confirmarAbandono() {
  ventana.mostrar("Abandonar simulacro", `<p>El intento actual quedará sin nota. Los resultados anteriores se conservan.</p>
    <div class="backup-actions">${boton("pausar-simulacro", "Volver")}${boton("abandonar-simulacro", "Abandonar intento", "primary")}</div>`, null);
}

function abandonarSimulacro() {
  const intento = guardado.datos.simulacroActivo;
  if (intento) registrarEncuentro(guardado.datos, intento, materiaDeSimulacro(intento));
  const id = intento?.id;
  if (id) (guardado.datos.simulacrosAbandonados ??= []).push(id);
  guardado.datos.simulacroActivo = null;
  guardado.guardar();
  abrirJefes(null);
}

function responderSimulacro() {
  const intento = guardado.datos.simulacroActivo;
  if (!intento) return;
  const ficha = intento.preguntas[intento.indice];
  const pregunta = preguntaSimulacro(ficha);
  const evaluacion = evaluar(pregunta, ficha.borrador ?? null);
  if (evaluacion.estado === "vacia" || evaluacion.estado === "incompleta") {
    $("#aviso-examen").textContent = "Completa tu respuesta para continuar.";
    return;
  }
  const restanteAntes = intento.vidas > 0 ? proteccionJefe(intento).restante : null;
  ficha.respuesta = ficha.borrador;
  ficha.correcta = evaluacion.estado === "correcta";
  if (intento.combate) {
    ficha.fecha = new Date().toISOString();
    if (ficha.correcta && !guardado.datos.xpIds.includes(ficha.id)) {
      guardado.datos.xpIds.push(ficha.id);
      intento.xpGanada = (intento.xpGanada ?? 0) + 10;
    } else if (ficha.correcta) intento.cobreRepetido = (intento.cobreRepetido ?? 0) + 1; // repetida: 1 de cobre al terminar
    if (!ficha.correcta) {
      const tema = temas.get(ficha.temaId).tema;
      programarRefuerzo(intento, tema, (p, t) => {
        const orden = secuenciaDeOpciones(p);
        return { id: p.id, capituloId: ficha.capituloId, temaId: t.id, opciones: orden.opciones,
          elementos: orden.elementos, borrador: null, respuesta: null, correcta: null };
      }, barajar);
    }
  }
  turnoPendiente = restanteAntes === null ? null : { clave: `${ficha.id}:${intento.indice}`, turno: intento.indice,
    final: restanteAntes > 0 && proteccionJefe(intento).restante === 0 };
  intento.indice++;
  // Los intentos empezados antes de existir los corazones (sin `vidas`) terminan como siempre.
  const caida = intento.vidas > 0 && vidasRestantes(intento) === 0;
  if (caida || intento.indice === intento.preguntas.length) {
    if (caida) cerrarPorCaida(intento);
    finalizarIntento(intento);
  } else {
    guardado.guardar();
    mostrarSimulacro();
  }
}

// Cierra un intento (terminado, caído o terminado antes al asegurar la victoria): premios, historial y resultado.
function finalizarIntento(intento) {
  intento.fecha = new Date().toISOString();
  if (intento.tipo === "dragon") {
    // El Dragón premia al entregar, para no revelar aciertos durante el intento.
    intento.cobreRepetido = intento.preguntas.filter(p => p.correcta && guardado.datos.xpIds.includes(p.id)).length;
    const nuevas = intento.preguntas.filter(p => p.correcta && !guardado.datos.xpIds.includes(p.id)).map(p => p.id);
    guardado.datos.xpIds.push(...nuevas);
    intento.xpGanada = nuevas.length * 10;
    intento.oroBono = premiarDragon(guardado.datos, temas.get(intento.preguntas[0].temaId).materia.id, intento);
  }
  premiarRepeticiones(guardado.datos, intento);
  (guardado.datos.simulacros ??= []).push(intento);
  if (intento.tipo === "dragon") registrarLogrosDragon(guardado.datos, temas.get(intento.preguntas[0].temaId).materia, capitulos, materiaDeSimulacro);
  guardado.datos.simulacroActivo = null;
  guardado.guardar();
  mostrarCierreCombate(intento);
}

// La jugadora termina el combate al asegurar el 80 %; solo cuenta lo respondido.
function terminarCombateAnticipado() {
  const intento = guardado.datos.simulacroActivo;
  if (!intento || !victoriaAsegurada(intento)) return;
  cerrarPorVictoria(intento);
  finalizarIntento(intento);
}

// Al cerrar un combate con corazones: victoria o «¿Continuar?»; después, el resultado de siempre.
function mostrarCierreCombate(intento) {
  if (!(intento.vidas > 0)) { mostrarResultadoSimulacro(intento, true); return; }
  const entrada = temas.get(intento.preguntas[0].temaId);
  materiaDesafio = entrada.materia;
  capituloDesafio = capitulos[intento.seleccion[0]] ?? entrada.capitulo;
  if (intento.caido) mostrarContinuar(intento); else mostrarVictoria(intento);
}

const criaturaDe = intento => batalla.criaturas[intento.tipo === "dragon" ? "dragon" : "golem"];
const estrellasHtml = n => `<span class="estrellas-cierre" role="img" aria-label="${n} de 3 estrellas">${[1, 2, 3].map(i => `<i data-llena="${i <= n}">★</i>`).join("")}</span>`;

function mostrarVictoria(intento) {
  modoDesafio = intento.tipo === "dragon" ? "dragon" : "golem";
  const resultado = intento.combate ? resultadoJefe(intento) : null;
  const aciertos = resultado?.correctas ?? intento.preguntas.filter(p => p.correcta).length;
  const total = resultado?.total ?? intento.previstas ?? intento.preguntas.length;
  const criatura = criaturaDe(intento);
  const cobre = (intento.xpGanada ?? 0) / 10 + (intento.cobreRepetido ?? 0) + (intento.oroBono ?? 0);
  const premioGolem = (guardado.datos.premios ?? []).find(p => p.id === `golem:${intento.seleccion[0]}` && p.momento >= Date.parse(intento.fecha));
  const premios = [intento.xpGanada ? `${intento.xpGanada} XP` : "", cobre ? `Monedas del combate: ${textoMonedas(cobre)}` : "",
    premioGolem ? `Premio por derrotar al ${criatura.nombre} por primera vez: ${textoMonedas(premioGolem.cantidad)}` : ""].filter(Boolean);
  mostrarPantallaRpg("resultado", `<header class="rpg-hero desafios-portada hero-compacto"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(criatura.nombre)} · ${e(materiaDesafio.nombre)}</p><h1 id="titulo-rpg" tabindex="-1">¡Victoria!</h1></div></div></header>
    <div class="shell cierre-cuerpo"><section class="cierre-combate" data-cierre="victoria">
      <div class="grupo-escena" data-grupo="victory" role="img" aria-label="Vale, Loki y Haru celebran juntos"></div>
      <div class="cierre-texto"><h2>¡Derrotaron al ${e(criatura.nombre)}!</h2>
        <p>${aciertos} de ${total} aciertos${resultado ? ` ${estrellasHtml(resultado.estrellas)}` : ""}</p>
        ${intento.anticipado ? "<p>Terminaste al asegurar el 80 %. Si pelean hasta el final, pueden ganar más estrellas.</p>" : ""}
        ${premios.length ? `<ul class="cierre-premios">${premios.map(texto => `<li>${e(texto)}</li>`).join("")}</ul>` : ""}
        <div class="backup-actions">${boton("ver-resultado-cierre", "Ver mi resultado", "primary", "arrow")}${boton("mapa-desafio", "Volver al mapa", "secondary", "back")}</div></div>
    </section></div>`, null);
}

function mostrarContinuar(intento) {
  modoDesafio = intento.tipo === "dragon" ? "dragon" : "golem";
  const criatura = criaturaDe(intento);
  const temasFallados = [...new Set(intento.preguntas.filter(p => !p.correcta).map(p => p.temaId))];
  mostrarPantallaRpg("resultado", `<header class="rpg-hero desafios-portada hero-compacto"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(criatura.nombre)} · ${e(materiaDesafio.nombre)}</p><h1 id="titulo-rpg" tabindex="-1">Descansemos un momento</h1></div></div></header>
    <div class="shell cierre-cuerpo"><section class="cierre-combate" data-cierre="caida">
      <div class="grupo-escena" data-grupo="defeat" role="img" aria-label="Vale, Loki y Haru descansan agotados"></div>
      <div class="cierre-texto"><h2>El ${e(criatura.nombre)} ganó esta ronda</h2>
        <p>Respondiste ${intento.indice} preguntas. Todo lo que ganaste se queda contigo, y lo que falló te dice qué reforzar.</p>
        <p class="cierre-pregunta">¿Qué hacemos ahora?</p></div>
      <div class="cierre-opciones">
        <article class="cierre-opcion"><div class="grupo-escena" data-grupo="continue" role="img" aria-label="El equipo se prepara para otra ronda"></div>
          <h3>¡Sí, otra vez!</h3><p>Los tres se recuperan y empiezas con preguntas nuevas.</p>${boton("otra-vez-combate", "¡Sí, otra vez!", "primary", "flag")}</article>
        <article class="cierre-opcion"><div class="grupo-escena" data-grupo="retreat" role="img" aria-label="El equipo se va a estudiar con sus libros"></div>
          <h3>Primero voy a estudiar</h3><p>Loki te lleva a repasar ${temasFallados.length === 1 ? "el tema que falló" : "los temas que fallaron"}.</p>${boton("estudiar-tras-combate", "Primero voy a estudiar", "secondary", "book")}</article>
      </div>
      <p class="cierre-enlace">${boton("ver-resultado-cierre", "Ver mi resultado", "plain", "arrow")}</p>
    </section></div>`, null);
}

function reintentarCombate(origen) {
  const intento = guardado.datos.simulacros?.at(-1);
  if (!intento || guardado.datos.simulacroActivo) return;
  let iniciado;
  conAvisoLogros(() => { iniciado = iniciarSimulacro(intento.tipo, intento.seleccion, Array.isArray(intento.temasElegidos) ? intento.temasElegidos : null); });
  if (iniciado === false) {
    ventana.mostrar("Todavía no se puede repetir", intento.tipo === "dragon"
      ? "<p>El Dragón se desbloquea al vencer el gólem completo de cada parcial. Vuelve al mapa y sigue por ahí.</p>"
      : "<p>El gólem completo se desbloquea al superar todas las misiones del parcial. Vuelve al mapa y practica las que faltan, o prueba el gólem de temas elegidos.</p>", origen);
  }
}

function estudiarTrasCaida() {
  const intento = guardado.datos.simulacros?.at(-1);
  const entrada = temas.get(intento?.preguntas.find(p => !p.correcta)?.temaId);
  if (!entrada) { if (intento) mostrarResultadoSimulacro(intento, true); return; }
  ventana.cerrar(false);
  cargarTema(entrada, true);
  loki.cambiarContexto("tras-combate", "Repasemos juntos lo que falló y volvemos más fuertes.");
  loki.reaccionar("celebrate", "¡Muy buena decisión! Repasemos juntos lo que falló.");
}

function seguirCombate() {
  const intento = guardado.datos.simulacroActivo;
  if (!intento || !victoriaAsegurada(intento)) return;
  intento.siguiendo = true;
  guardado.guardar();
  mostrarSimulacro();
}

pantallaRpg.addEventListener("input", evento => {
  if (!evento.target.closest("#controles-examen")) return;
  const intento = guardado.datos.simulacroActivo;
  const ficha = intento?.preguntas[intento.indice];
  if (!ficha) return;
  const pregunta = preguntaSimulacro(ficha);
  const control = evento.target;
  if (control.type === "radio") ficha.borrador = pregunta.tipo === "verdadero-falso" ? control.value === "true" : control.value;
  else if (control.type === "checkbox" && pregunta.tipo === "seleccion-multiple") ficha.borrador = [...control.form.querySelectorAll('input[name="opcion"]:checked')].map(input => input.value);
  else if (control.type === "text") ficha.borrador = control.value;
  else if (control.tagName === "SELECT") ficha.borrador = { ...ficha.borrador, [control.name]: control.value };
  else return;
  ficha.editadoEn = Date.now();
  guardado.guardar();
});

pantallaRpg.addEventListener("submit", evento => {
  if (evento.target.id !== "formulario-examen") return;
  evento.preventDefault();
  conAvisoLogros(responderSimulacro);
});

pantallaRpg.addEventListener("keydown", evento => {
  if (pantallaRpg.dataset.vista === "encuentro" && evento.key === "Escape" && !dialogo.open) {
    evento.preventDefault();
    pausarSimulacro();
  }
});

function ordenarExamen(origen, agregar) {
  const intento = guardado.datos.simulacroActivo;
  const ficha = intento.preguntas[intento.indice];
  const pregunta = preguntaSimulacro(ficha);
  const anterior = Array.isArray(ficha.borrador) ? ficha.borrador : [];
  ficha.borrador = agregar ? [...anterior, origen.dataset.ficha] : anterior.filter(id => id !== origen.dataset.ficha);
  ficha.editadoEn = Date.now();
  const tablero = $("#examen-tablero-fichas");
  tablero.innerHTML = tableroOrden(pregunta, { orden: { elementos: ficha.elementos }, borrador: ficha.borrador }, "examen-");
  (tablero.querySelector("[data-action='examen-agregar-ficha']:not(:disabled)") ?? tablero.querySelector("[data-action='examen-quitar-ficha']"))?.focus();
  guardado.guardar();
}

function mostrarResultadoSimulacro(intento, recienTerminado = false) {
  if (!intento) return;
  modoDesafio = intento.tipo === "dragon" ? "dragon" : "golem";
  const entrada = temas.get(intento.preguntas[0].temaId);
  materiaDesafio = entrada.materia;
  capituloDesafio = capitulos[intento.seleccion[0]] ?? entrada.capitulo;
  const resultado = intento.combate ? resultadoJefe(intento) : null;
  const aciertos = resultado?.correctas ?? intento.preguntas.filter(p => p.correcta).length;
  const totalResultado = resultado?.total ?? intento.previstas ?? intento.preguntas.length;
  const porcentaje = Math.round(aciertos * 100 / totalResultado);
  const superar = resultado?.victoria ?? (!intento.caido && aciertos >= Math.ceil(intento.preguntas.length * .8));
  const numeroIntento = guardado.datos.simulacros?.indexOf(intento) + 1;
  const pendientes = intento.preguntas.filter(p => !p.correcta);
  const conceptos = [...new Set(pendientes.map(p =>
    capitulos[p.capituloId].conceptos.find(c => c.id === preguntaSimulacro(p)?.conceptoId)?.nombre).filter(Boolean))];
  const temasRepaso = [...new Set(pendientes.map(p => p.temaId))];
  const mejores = intento.combate ? (guardado.datos.simulacros ?? []).filter(i => i.combate && i.seleccion[0] === intento.seleccion[0] && Boolean(i.temasElegidos) === Boolean(intento.temasElegidos))
    .map(i => resultadoJefe(i)).sort((a, b) => b.estrellas - a.estrellas || b.proporcion - a.proporcion) : [];
  const mejor = mejores[0] ?? resultado;
  const soluciones = intento.preguntas.map(ficha => {
    const pregunta = preguntaSimulacro(ficha);
    const puedeTraducir = permiteTraduccion(capitulos[ficha.capituloId], "revision") && traduccion(pregunta);
    return `<li><details><summary><span class="marca-respuesta" data-acierto="${ficha.correcta}">${ficha.correcta ? "Correcta" : "Para repasar"}</span>
      ${e(pregunta.enunciado)}</summary><div>${textoSolucion(pregunta, false, capitulos[ficha.capituloId].recursosVisuales)}${puedeTraducir ? `<div class="traduccion-resultado" hidden>${bloqueTraducido(e(traduccion(pregunta).enunciado))}${textoSolucionTraducido(pregunta)}</div>` : ""}</div></details></li>`;
  }).join("");
  const pose = superar ? "celebrate" : "encourage";
  mostrarPantallaRpg("resultado", `<header class="rpg-hero desafios-portada"><div class="shell encabezado-rpg">
    <div><p class="chapter">${tituloDesafio(intento.tipo)} · ${e(materiaDesafio.nombre)}</p>
      <h1 id="titulo-rpg" tabindex="-1">${intento.caido ? "Te quedaste sin corazones" : intento.combate ? "Resultado del combate" : "Resultado del simulacro"}</h1></div>
    ${boton(recienTerminado ? "mapa-desafio" : "historial-simulacros", recienTerminado ? "Volver al mapa" : "Volver al historial", "secundario-oscuro", "back")}</div></header>
    <div class="shell resultado-cuerpo">
      <section class="resultado-resumen" data-superado="${superar}"><div class="resultado-nota"><small>${intento.combate ? "Aciertos iniciales" : "Nota del simulacro"}</small>
        <strong>${porcentaje} %</strong><span>${aciertos} de ${totalResultado} correctas</span></div>
        <div><h2>${superar ? "¡Desafío superado!" : intento.caido ? "Esta vez ganó el jefe" : "Ya tienes una ruta de repaso"}</h2>
          <p>${superar ? `Bien hecho, ${e(nombreJugador)}. Puedes revisar cómo resolviste cada pregunta.`
            : intento.caido ? `Respondiste ${intento.indice} preguntas y todo lo que ganaste se queda contigo. Revisa lo que falló y vuelve a intentarlo: saldrán preguntas nuevas.`
              : "Revisa las soluciones y practica estos temas antes de volver a intentarlo."}</p>
          ${intento.caido ? boton("jefes", "Volver a intentar", "primary", "flag") : ""}
          <p>${e(intento.seleccion.map(id => capitulos[id]?.nombre).filter(Boolean).join(" · "))}
            ${numeroIntento > 0 ? ` · Intento ${numeroIntento} · ${e(new Date(intento.fecha).toLocaleDateString("es-EC"))}` : ""}</p></div>
        ${!resultado && intento.xpGanada !== undefined ? `<p>${intento.xpGanada} XP · ${textoMonedas(intento.xpGanada / 10 + (intento.cobreRepetido ?? 0) + (intento.oroBono ?? 0))}${intento.oroBono ? " (incluye el premio semanal del Dragón)" : ""}</p>` : ""}
        ${retratoLokiEquipado(pose, { clase: superar && recienTerminado ? "loki-resultado loki-festejo" : "loki-resultado" })}</section>
      ${resultado ? `<section class="resultado-repaso"><h2>Tu aventura por temas</h2>
        <p>${resultado.estrellas ? `${resultado.estrellas} de 3 estrellas · ` : ""}${intento.xpGanada ?? 0} XP · ${textoMonedas((intento.xpGanada ?? 0) / 10 + (intento.cobreRepetido ?? 0))} · ${resultado.refuerzosCorrectos} aciertos de refuerzo</p>
        <ul>${resultado.porTema.map(t => `<li>${e(temas.get(t.id)?.tema.nombre ?? t.id)}: ${t.correctas} de ${t.total} correctas en preguntas iniciales</li>`).join("")}</ul>
        ${intento.insuficientes?.length ? `<p>Faltan preguntas en: ${intento.insuficientes.map(t => `${e(temas.get(t.temaId)?.tema.nombre ?? t.temaId)} (${t.disponibles} disponibles)`).join(" · ")}.</p>` : ""}
        <p>Mejor resultado: ${Math.round(mejor.proporcion * 100)} % · ${mejor.estrellas} estrellas</p></section>` : ""}
      ${intento.cobertura ? `<p>Temas cubiertos: ${intento.cobertura.cubiertos} de ${intento.cobertura.temas}.${intento.coberturaReducida ? ` Por el límite de preguntas no entraron todas las de cada tema.` : ""}</p>`
        : intento.coberturaReducida ? `<p>El límite de ${configuracionJefe.maximoPreguntas} preguntas redujo la cobertura. Se evaluaron
        ${new Set(intento.preguntas.map(p => p.temaId)).size} de ${intento.seleccion.reduce((n, id) => n + (capitulos[id]?.temas.length ?? 0), 0)} temas.</p>` : ""}
      <section class="resultado-repaso"><h2>Conceptos para reforzar</h2>
        <p>${conceptos.length ? conceptos.map(e).join(" · ") : "Ninguno en este intento."}</p>
        <div class="backup-actions">${temasRepaso.map((id, i) => `<button type="button" class="${i ? "secondary" : "primary"}" data-action="cambiar-tema" data-id="${e(id)}">Repasar ${e(temas.get(id).tema.nombre)}</button>`).join("")}
          ${boton("jefes", "Sala de desafíos")}${boton("historial-simulacros", "Ver historial", "plain", "book")}</div></section>
      <section class="resultado-soluciones"><h2>Revisión razonada</h2>${intento.seleccion.some(id => permiteTraduccion(capitulos[id], "revision")) ? '<button type="button" class="secondary" data-action="alternar-traduccion-resultado" aria-pressed="false">Traducir al español</button>' : ""}<ol>${soluciones}</ol></section>
    </div>`, null);
}

function historialSimulacros(origen) {
  const intentos = guardado.datos.simulacros ?? [];
  const filas = intentos.map((intento, i) => {
    const nota = intento.combate ? resultadoJefe(intento) : null;
    const aciertos = nota?.correctas ?? intento.preguntas.filter(p => p.correcta).length;
    const materiaIntento = temas.get(intento.preguntas[0].temaId)?.materia;
    return `<li><button type="button" data-action="resultado-simulacro" data-id="${i}" class="historial-intento">
      <span>${tituloDesafio(intento.tipo)}<small>${e(materiaIntento?.nombre ?? "")} · ${e(new Date(intento.fecha).toLocaleDateString("es-EC"))} · Intento ${i + 1}</small></span>
      <b>${aciertos} / ${nota?.total ?? intento.previstas ?? intento.preguntas.length}${intento.caido ? " · cayó" : ""}</b>${icono("arrow")}</button></li>`;
  }).reverse().join("");
  mostrarPantallaRpg("historial", `<header class="rpg-hero desafios-portada"><div class="shell encabezado-rpg">
    <div><h1 id="titulo-rpg" tabindex="-1">Historial de simulacros</h1></div>
    ${boton("jefes", "Volver", "secundario-oscuro", "back")}</div></header>
    <div class="shell resultado-cuerpo"><section class="resultado-soluciones">
    ${filas ? `<ol class="historial-lista">${filas}</ol>` : "<p>Tus resultados aparecerán aquí cuando termines un simulacro.</p>"}</section></div>`, origen);
}

function mapaDesdeDesafio() {
  const conservarParcial = enMapa && materiaMapa.id === materiaDesafio.id;
  cerrarPantallaRpg();
  enInicio = false;
  enMapa = true;
  materiaMapa = materiaDesafio;
  if (!conservarParcial) capituloMapa = capituloDesafio;
  document.querySelectorAll("[data-requiere-mundo]").forEach(boton => { boton.hidden = false; });
  if (modoDesafio === "dragon") { renderizarMapaMateria(materiaMapa, "dragon"); return; }
  renderizarMapa(tema.id);
  $("[data-action='mapa']").setAttribute("aria-current", "page");
  $("[data-action='volver-aventura']")?.focus({ preventScroll: true });
}

const evidencias = () => evidenciasDe(guardado.datos, temas);

function leerLogros() {
  return galeriaDeLogros({ catalogo, capitulos, datos: guardado.datos, superado, materiaDeIntento: materiaDeSimulacro });
}

function idsDeLogrosObtenidos() {
  return new Set(logrosObtenidos(leerLogros()).map(logro => logro.id));
}

function anunciarLogrosNuevos(anteriores) {
  avisarLogros(logrosObtenidos(leerLogros()).filter(logro => !anteriores.has(logro.id)));
}

function conAvisoLogros(accion) {
  const anteriores = idsDeLogrosObtenidos();
  accion();
  anunciarLogrosNuevos(anteriores);
}

const htmlMochila = () => mochilaTienda(mascotaMochila, mascotas, equiposTienda(), accesorios, guardado.datos);

// Medallero de Vale: compradas y ganadas; ella elige hasta 3 para lucirlas en la Ficha y en el inicio.
const medallasCompradas = () => accesorios.filter(a => a.ranura === "medalla" && accesorioEquipable(a) && tieneAccesorio(guardado.datos, a.id));
const piezasDeMedallas = () => piezasMedallero(medallasCompradas(), medallasDeLogro(leerLogros()), accesorios);
const clavesPoseidas = piezas => new Set(piezas.filter(p => p.poseida).map(p => p.clave));
const leerLucidas = (piezas = piezasDeMedallas()) => normalizarLucidas(guardado.datos.preferencias.medallasLucidas, clavesPoseidas(piezas));
const htmlMedallero = () => vitrinaMedallas(medallasCompradas(), undefined, medallasDeLogro(leerLogros()), accesorios,
  { lucidas: leerLucidas(), interactivo: true });
const htmlRepisa = () => { const piezas = piezasDeMedallas(); return repisaMedallas(piezas, leerLucidas(piezas)); };

function abrirFicha(origen) {
  let cambioLogros = false;
  for (const mundo of catalogo.materias) {
    if (registrarAvanceLogros(guardado.datos, mundo, capitulos, superado)) cambioLogros = true;
    if (registrarLogrosDragon(guardado.datos, mundo, capitulos, materiaDeSimulacro)) cambioLogros = true;
  }
  if (cambioLogros) guardado.guardar();
  sincronizarEstrellas();
  const datos = evidencias();
  const recomendaciones = [...temas.values()].filter(({ tema: t }) => {
    const intento = guardado.datos.misiones[t.id];
    const falladas = intento ? pendientesDe(intento).filter(id => intento.preguntas[id]?.revisiones.some(r => r.estado === "incorrecta")).length : 0;
    return evaluarTema(datos.filter(d => d.temaId === t.id), falladas).dificultad;
  }).slice(0, 5).map(entrada => entrada.tema);
  const repaso = conceptosParaRepaso(datos, guardado.datos.preferencias.repasos ?? {}, Date.now()).length > 0;
  mostrarPantallaRpg("ficha", fichaAventurera({
    nombreJugador,
    catalogo, capitulos, evidencias: datos, xpIds: new Set(guardado.datos.xpIds),
    oro: saldoTienda(guardado.datos), medallero: htmlMedallero(), repisa: htmlRepisa(),
    estrellasDe: id => estrellasDeTema(guardado.datos, temas.get(id).tema).estrellas, avatar, sprites, superado, repaso, recomendaciones,
    equipoLoki: equipoActual("loki"), accesorios,
    mochilaCompras: htmlMochila(),
    logros: leerLogros(),
    errores(id) {
      const intento = guardado.datos.misiones[id];
      return intento ? pendientesDe(intento).filter(p => intento.preguntas[p].revisiones.some(r => r.estado === "incorrecta")).length : 0;
    }
  }), origen);
}

function abrirTienda(origen) {
  if (!pantallaRpg.hidden && pantallaRpg.dataset.vista === "tienda") return;
  if (!pantallaRpg.hidden) {
    regresoTienda = {
      vista: pantallaRpg.dataset.vista,
      contenido: [...pantallaRpg.childNodes],
      posicion: scroll.scrollTop,
      origen
    };
  }
  mostrarPantallaRpg("tienda", pantallaTienda({ accesorios, datos: guardado.datos, haru, equipo: equipoActual("haru"),
    pendiente: compraPendiente, aviso: avisoCompra, categoria: categoriaTienda, estado: catalogoTienda.estado() }), origen);
  poseHaru("welcome", 2400);
  void catalogoTienda.actualizar();
}

function poseHaru(pose, duracion = 0) {
  const retrato = $("#haru-tienda");
  if (!retrato) return;
  retrato.querySelector(".sprite-mascota").setAttribute("href", haru.states[pose].src);
  retrato.dataset.poseMascota = pose;
  pintarCapasRetrato(retrato);
  if (duracion) setTimeout(() => {
    if (retrato.isConnected && retrato.dataset.poseMascota === pose) poseHaru("idle");
  }, duracion);
}

function actualizarTienda() {
  const vitrina = $(".tienda-vitrina");
  if (!vitrina) return;
  const saldo = $(".tienda-saldo");
  const aviso = $("#aviso-compra-tienda");
  const oro = saldoTienda(guardado.datos);
  if (Number(saldo.querySelector("[data-cobre]")?.dataset.cobre) !== oro) saldo.innerHTML = indicadorTienda(oro);
  if (aviso.textContent !== avisoCompra) aviso.textContent = avisoCompra;
  const estado = JSON.stringify([oro, categoriaTienda, versionCatalogo, catalogoTienda.estado(),
    (guardado.datos.compras ?? []).map(c => [c.accesorio, compraPendiente(c.id)])]);
  if (vitrina.dataset.estado === estado) return;
  const foco = vitrina.contains(document.activeElement) ? document.activeElement : null;
  vitrina.dataset.estado = estado;
  vitrina.innerHTML = listaTienda(guardado.datos, accesorios, compraPendiente, categoriaTienda, catalogoTienda.estado());
  if (foco?.dataset.action) vitrina.querySelector(`[data-action="${CSS.escape(foco.dataset.action)}"][data-id="${CSS.escape(foco.dataset.id)}"]`)
    ?.focus({ preventScroll: true });
}

function abrirCompra(origen) {
  const accesorio = accesorios.find(objeto => objeto.id === origen.dataset.id && objeto.en_venta);
  if (!accesorio || tieneAccesorio(guardado.datos, accesorio.id) || saldoTienda(guardado.datos) < accesorio.precio) return;
  compraEnCurso = accesorio.id;
  poseHaru("selling");
  ventana.mostrar("Confirmar compra", confirmarAccesorio(accesorio, saldoTienda(guardado.datos)), origen, {
    alCerrar() { if ($("#haru-tienda")?.dataset.poseMascota === "selling") poseHaru("idle"); }
  });
}

function completarCompra(origen) {
  if (!dialogo.open || !$("#haru-tienda") || compraEnCurso !== origen.dataset.id) return;
  const accesorio = accesorios.find(objeto => objeto.id === compraEnCurso && objeto.en_venta);
  compraEnCurso = null;
  const datos = guardado.datos;
  const compra = compraPara(datos, accesorio, idIntento(), Date.now());
  if (!compra) avisoCompra = "El saldo o la mochila cambiaron. Revisa el catálogo.";
  else {
    const anterior = datos.compras;
    datos.compras = [...(anterior ?? []), compra];
    if (guardado.guardar()) {
      avisoCompra = `${accesorio.nombre} está en tu mochila.`;
      poseHaru("celebrate", 2400);
    } else {
      if (anterior) datos.compras = anterior;
      else delete datos.compras;
      avisoCompra = "No se pudo guardar la compra. Tu oro sigue disponible.";
    }
  }
  ventana.cerrar(false);
  actualizarTienda();
  const tarjeta = $(`.tienda-accesorio[data-accesorio="${CSS.escape(origen.dataset.id)}"]`);
  (tarjeta?.querySelector(".tienda-estado-objeto[tabindex], [data-action='comprar-accesorio']")
    ?? $("[data-action='mochila-desde-tienda']")).focus({ preventScroll: true });
}

function volverDeTienda() {
  if (!regresoTienda) {
    cerrarPantallaRpg(true);
    return;
  }
  const { vista, contenido, posicion, origen } = regresoTienda;
  regresoTienda = null;
  pantallaRpg.dataset.vista = vista;
  pantallaRpg.replaceChildren(...contenido);
  if (vista === "ficha") {
    $(".ficha-oro").innerHTML = indicadorTienda(saldoTienda(guardado.datos));
    $("#mochila-tienda").innerHTML = htmlMochila();
  }
  marcarNavegacionRpg(vista);
  scroll.scrollTop = posicion;
  (origen?.isConnected ? origen : $(".top-actions > [data-action='tienda']")).focus({ preventScroll: true });
}

function iniciarRepasoEspaciado() {
  const datos = evidencias();
  const conceptosVencidos = conceptosParaRepaso(datos, guardado.datos.preferencias.repasos ?? {}, Date.now());
  const vencido = datos.find(d => d.conceptoId === conceptosVencidos[0]);
  if (!vencido) return;
  const entrada = temas.get(vencido.temaId);
  const actual = guardado.datos.misiones[entrada.tema.id];
  if (actual) (guardado.datos.historial[entrada.tema.id] ??= []).push(actual);
  const seleccion = entrada.tema.preguntas.filter(p => p.conceptoId === vencido.conceptoId);
  guardado.datos.misiones[entrada.tema.id] = crearMision({ ...entrada.tema, preguntas: seleccion },
    datos.map(d => d.preguntaId), Math.random, [vencido.conceptoId]);
  guardado.datos.misiones[entrada.tema.id].repaso = true;
  (guardado.datos.preferencias.repasos ??= {})[vencido.conceptoId] = Date.now();
  guardado.guardar();
  ventana.cerrar(false);
  cargarTema(entrada, true);
}

function devolverLoki() {
  if (retratoConsulta.hidden) return;
  retratoLoki.append(lokiConCapas);
  retratoConsulta.hidden = true;
  loki.cerrarAyuda();
}

function guardarAyuda(tipo) {
  if (enInicio || !mision || !tipo) return;
  anotarAyuda(activa()?.ficha ?? mision, tipo);
  guardado.guardar();
}

function abrirAyuda(titulo, html, origen, { pista = false, incluirGlosario = true, tipo } = {}) {
  guardarAyuda(tipo);
  loki.abrirAyuda(pista);
  if (retratoConsulta.hidden) {
    retratoConsulta.append(lokiConCapas);
    retratoConsulta.hidden = false;
  }
  ventana.mostrar(titulo, html, origen, {
    diccionario: incluirGlosario ? diccionario : null,
    alCerrar: devolverLoki
  });
}

function abrirPista(origen, avanzar = false) {
  const actual = activa();
  if (!actual) return;
  const { ficha, pregunta } = actual;
  if (!ficha.pistasVistas || avanzar) ficha.pistasVistas = Math.min(pregunta.pistas.length, ficha.pistasVistas + 1);
  const numero = ficha.pistasVistas;
  const otra = numero < pregunta.pistas.length ? boton("otra-pista", "Dame otra pista", "secondary", "bulb") : "";
  const pistaTraducida = permiteTraduccion(capitulo, "practica") && guardado.datos.preferencias.idiomas?.[capitulo.id] ? traduccion(pregunta)?.pistas?.[numero - 1] : null;
  abrirAyuda(`Pista ${numero} de ${pregunta.pistas.length}`,
    `<p>${e(pregunta.pistas[numero - 1])}</p>${pistaTraducida ? `<p class="traduccion" lang="es">${e(pistaTraducida)}</p>` : ""}${mostrarVisuales(pregunta.visualesPistas?.[numero - 1], capitulo.recursosVisuales, Boolean(pistaTraducida))}${otra}`, origen,
    { pista: true, tipo: `pista-${numero}` });
}

function abrirConcepto(origen) {
  const actual = activa();
  const concepto = capitulo.conceptos.find(registro => registro.id === actual?.pregunta.conceptoId);
  const objetivos = `<ul>${tema.objetivos.map(objetivo => `<li>${e(objetivo)}</li>`).join("")}</ul>`;
  const t = traduccionActiva(capitulo) ? traduccion(tema) : null;
  const objetivosEs = t?.objetivos ? `<ul>${t.objetivos.map(objetivo => `<li>${e(objetivo)}</li>`).join("")}</ul>` : "";
  abrirAyuda(concepto?.nombre ?? tema.nombre, `${objetivos}${tema.explicacionHtml}${t ? bloqueTraducido(`${objetivosEs}${t.explicacionHtml}`) : ""}${mostrarVisuales(concepto?.visuales ?? tema.visuales, capitulo.recursosVisuales, Boolean(t))}`, origen, { tipo: "concepto" });
}

function abrirEjemplo(origen) {
  const actual = activa();
  if (!actual) {
    const t = traduccionActiva(capitulo) ? traduccion(tema) : null;
    abrirAyuda("Ejemplo resuelto", tema.ejemploHtml + (t ? bloqueTraducido(t.ejemploHtml) : ""), origen, { tipo: "ejemplo" });
    return;
  }
  const { pregunta } = actual;
  const mismaRespuesta = solucion(pregunta).join("\n");
  const candidatas = tema.preguntas.filter(p => p.tipo === pregunta.tipo &&
    !Object.hasOwn(mision.preguntas, p.id) && solucion(p).join("\n") !== mismaRespuesta);
  const parecida = candidatas.find(p => p.conceptoId === pregunta.conceptoId) ?? candidatas[0];
  const contexto = parecida?.contexto ? `<p>${e(parecida.contexto)}</p>` : "";
  const traducir = traduccionActiva(capitulo, "practica");
  const traducida = parecida && traducir ? traduccion(parecida)?.enunciado : null;
  const html = parecida ? `${contexto}<p><b>${e(parecida.enunciado)}</b></p>${traducida ? bloqueTraducido(e(traducida)) : ""}${textoSolucion(parecida, traducir, capitulo.recursosVisuales)}` : tema.ejemploHtml + (traducir ? bloqueTraducido(traduccion(tema)?.ejemploHtml) : "");
  abrirAyuda("Ejemplo resuelto", html, origen, { tipo: "ejemplo" });
}

function abrirTablas(origen) {
  const ids = ayudasUtiles(capitulo, tema, activa()?.pregunta);
  if (ids.length === 1) return abrirConsulta(ids[0], origen);
  const traducir = traduccionActiva(capitulo);
  const secciones = ids.map(id => {
    const ayuda = capitulo.ayudas[id];
    const t = traducir ? traduccion(ayuda) : null;
    guardarAyuda(`tabla-${id}`);
    return `<section><h3>${e(ayuda.titulo)}</h3>${ayuda.html}${t?.html ? bloqueTraducido(t.html) : ""}${mostrarVisuales(ayuda.visuales, capitulo.recursosVisuales, Boolean(t))}</section>`;
  }).join("");
  abrirAyuda("Reglas y tablas", secciones, origen);
}

function abrirBiblioteca(origen) {
  const actual = enMapa ? capituloMapa : enInicio ? capitulos[catalogo.materias[0]?.capitulos[0]?.id] : capitulo;
  if (!actual) return;
  const desdeEstudio = !enInicio && !enMapa && (pantallaRpg.hidden || regresoRpg?.base?.id === "aventura-global");
  const recursos = new Map();
  const opcion = (modulo, recurso) => {
    const id = `${modulo.id}:${recurso.id}`;
    recursos.set(id, { ...recurso, modulo });
    return `<button type="button" class="biblioteca-enlace" data-action="leer-biblioteca" data-id="${e(id)}">
      ${icono(recurso.icono)}<span>${e(recurso.titulo)}</span></button>`;
  };
  const capitulosHtml = catalogo.materias.map(m => `<section><h2>${e(m.nombre)}</h2>
    ${m.capitulos.map(({ id }) => {
      const modulo = capitulos[id];
      const ayudas = Object.entries(modulo.ayudas).map(([id, ayuda]) => opcion(modulo, {
        id, titulo: ayuda.titulo.replace(/^[^\p{L}\p{N}]+/u, ""),
        tipo: ayuda.tipo === "glosario" ? "Glosario" : "Material de consulta",
        icono: ayuda.tipo === "glosario" ? "book" : "table",
        contenido: ayuda.tipo === "glosario" ? fichasGlosario(modulo) : ayuda.html,
        contenidoTraducido: ayuda.tipo === "glosario" ? null : traduccion(ayuda)?.html,
        ayuda: ayuda.tipo === "glosario" ? "glosario" : `tabla-${id}`
      })).join("");
      const lecciones = modulo.temas.map(t => opcion(modulo, {
        id: t.id, titulo: t.nombre, tipo: "Lección", icono: "book",
        contenido: `<ul>${t.objetivos.map(objetivo => `<li>${e(objetivo)}</li>`).join("")}</ul>${t.explicacionHtml}
          <h3>Ejemplo resuelto</h3>${t.ejemploHtml}${mostrarVisuales(t.visuales, modulo.recursosVisuales, traduccionActiva(modulo))}`,
        contenidoTraducido: traduccion(t) ? `<ul>${traduccion(t).objetivos.map(objetivo => `<li>${e(objetivo)}</li>`).join("")}</ul>${traduccion(t).explicacionHtml}<h3>Ejemplo resuelto</h3>${traduccion(t).ejemploHtml}` : null,
        ayuda: "concepto"
      })).join("");
      return `<details ${id === actual.id ? "open" : ""}><summary>${e(modulo.nombre)}</summary>
        <div class="biblioteca-enlaces">${ayudas}<details class="biblioteca-temas" ${desdeEstudio && id === actual.id && !movil.matches ? "open" : ""}>
          <summary>Lecciones del parcial</summary>${lecciones}</details></div></details>`;
    }).join("")}</section>`).join("");
  bibliotecaActiva = { recursos, desdeEstudio };
  mostrarPantallaRpg("biblioteca", `<header class="rpg-hero biblioteca-portada"><div class="shell encabezado-rpg">
    <div><h1 id="titulo-rpg" tabindex="-1">Biblioteca del conocimiento</h1></div>
    ${boton("volver-rpg", desdeEstudio ? "Volver a la misión" : "Volver", "secundario-oscuro", "back")}</div></header>
    <div class="shell biblioteca-cuerpo"><nav class="biblioteca-indice" aria-label="Recursos de la biblioteca">${capitulosHtml}</nav>
      <article class="biblioteca-lectura" id="lectura-biblioteca" aria-labelledby="titulo-lectura"></article>
      <aside class="loki-desafio biblioteca-loki">${retratoLokiEquipado("explaining")}<div><b>Loki</b>
        <p>Elige una lección o consulta el glosario y las tablas del parcial.</p></div></aside></div>`, origen);
  const inicial = desdeEstudio ? `${capitulo.id}:${tema.id}` : [...recursos.keys()].find(id => id.startsWith(`${actual.id}:`));
  leerBiblioteca(inicial, false);
}

function fichasGlosario(modulo) {
  const entradas = Object.entries(modulo.glosario).sort(([a], [b]) => a.localeCompare(b, "es"));
  return `<dl class="biblioteca-glosario">${entradas.map(([termino, significado]) => {
    const t = modulo.glosarioTraducciones?.es?.[termino];
    const concepto = modulo.conceptos.find(c => c.nombre === termino);
    return `<div><dt>${e(termino)}</dt><dd>${e(significado)}</dd>${t ? `<dd class="traduccion" lang="es"><b>${e(t.termino)}</b> · ${e(t.definicion)}</dd>` : ""}${concepto?.visuales ? `<dd>${mostrarVisuales(concepto.visuales, modulo.recursosVisuales, true)}</dd>` : ""}</div>`;
  }).join("")}</dl>`;
}

function leerBiblioteca(id, enfocar = true) {
  const recurso = bibliotecaActiva?.recursos.get(id);
  if (!recurso) return;
  if (bibliotecaActiva.desdeEstudio && recurso.modulo.id === capitulo.id) guardarAyuda(recurso.ayuda);
  glosario.ocultar();
  bibliotecaActiva.recursoActual = id;
  const lectura = $("#lectura-biblioteca");
  lectura.innerHTML = `<p class="rpg-antetitulo">${e(recurso.modulo.nombre)} · ${recurso.tipo}</p>
    <h2 id="titulo-lectura" tabindex="-1">${e(recurso.titulo)}</h2>
    ${recurso.contenidoTraducido && permiteTraduccion(recurso.modulo, "leccion") ? `<button type="button" class="secondary traduccion-control" data-action="alternar-traduccion-biblioteca" aria-pressed="${traduccionActiva(recurso.modulo)}">${traduccionActiva(recurso.modulo) ? "Ocultar traducción" : "Traducir al español"}</button>` : ""}
    <div class="biblioteca-texto">${recurso.contenido}${traduccionActiva(recurso.modulo) ? bloqueTraducido(recurso.contenidoTraducido) : ""}</div>`;
  prepararTablas(lectura);
  if (recurso.tipo !== "Glosario") glosario.para(recurso.modulo.glosario).marcar(lectura);
  for (const enlace of pantallaRpg.querySelectorAll(".biblioteca-enlace")) {
    if (enlace.dataset.id === id) enlace.setAttribute("aria-current", "true");
    else enlace.removeAttribute("aria-current");
  }
  if (enfocar) {
    if (movil.matches) {
      for (const lista of pantallaRpg.querySelectorAll(".biblioteca-temas[open]")) lista.open = false;
      lectura.scrollIntoView({ block: "start" });
    }
    $("#titulo-lectura").focus({ preventScroll: true });
  }
}

function abrirConsulta(id, origen) {
  const ayuda = capitulo.ayudas[id];
  if (!ayuda) return;
  if (ayuda.tipo === "glosario") {
    abrirAyuda(ayuda.titulo, fichasGlosario(capitulo), origen, { incluirGlosario: false, tipo: "glosario" });
  } else {
    const t = traduccionActiva(capitulo) ? traduccion(ayuda) : null;
    abrirAyuda(ayuda.titulo, ayuda.html + (t?.html ? bloqueTraducido(t.html) : "") + mostrarVisuales(ayuda.visuales, capitulo.recursosVisuales, Boolean(t)), origen, { tipo: `tabla-${id}` });
  }
}

function abrirMisiones(origen) {
  if (enInicio) return;
  devolverLoki();
  const html = catalogo.materias.map(m => m.capitulos.map(refCapitulo => {
    const modulo = capitulos[refCapitulo.id];
    const botones = modulo.temas.map((registro, indice) => {
      const intento = guardado.datos.misiones[registro.id];
      const resultado = intento && resultadoMision(intento);
      const terminada = superado(registro.id);
      const enCurso = Boolean(intento && !terminada && intento.etapa !== "resumen");
      const estado = terminada ? "Superada" : enCurso ? intento.pausada ? "En pausa" : "En curso"
        : disponibleEn(registro.id, modulo) ? "Disponible" : "Bloqueada en la campa\u00f1a";
      const respondidas = resultado?.respondidas ?? 0;
      const maximo = resultado?.total ?? 0;
      return `<button type="button" class="selector-mision ${registro.id === tema.id ? "selector-mision-actual" : ""}" data-action="cambiar-tema" data-id="${e(registro.id)}" ${registro.id === tema.id ? 'aria-current="true"' : ""}>
        <span class="selector-mision-numero">${indice + 1}</span><span class="selector-mision-texto"><b>${e(registro.nombre)}</b><small>${estado}${intento ? ` \u00b7 ${respondidas} de ${maximo} respondidas \u00b7 ${resultado.aciertos} correctas` : " \u00b7 Sin empezar"}</small></span>
        <span class="selector-mision-progreso">${terminada ? icono("check") : !disponibleEn(registro.id, modulo) ? iconoCandado() : icono("arrow")}</span>
        ${intento ? `<progress max="${maximo || 1}" value="${Math.min(respondidas, maximo)}" aria-label="Respuestas de ${e(registro.nombre)}"></progress>` : ""}</button>`;
    }).join("");
    return `<section class="mission-group"><h3>${e(m.nombre)} \u00b7 ${e(refCapitulo.nombre)}</h3><div class="mission-list selector-misiones">${botones}</div></section>`;
  }).join("")).join("");
  ventana.mostrar("Selector de misiones", `<p>Elige cualquier misi\u00f3n para estudiar y vuelve cuando quieras a las que tengas en curso.</p>${html}`, origen);
}

function abrirPausa(origen) {
  const pausada = mision;
  pausada.pausada = true;
  guardado.guardar();
  loki.pausar(true);
  ventana.mostrar("Misión en pausa", `<p>Cuando vuelvas, podrás seguir desde aquí.</p><div class="backup-actions">
    ${boton("reanudar", "Continuar misión", "primary", "arrow")}
    ${boton("respaldo", "Copia de progreso")}
    ${guardado.datos.historial[tema.id]?.length ? boton("intentos", "Intentos guardados") : ""}</div>`, origen, {
    alCerrar: () => {
      pausada.pausada = false;
      guardado.guardar();
      loki.pausar(false);
    }
  });
}

function abrirRespaldo(origen, mensaje = "") {
  copiaElegida = null;
  ventana.mostrar("Copia de progreso", `<p>Descarga tu progreso para conservarlo o continuar en otro dispositivo.</p>
    <div class="backup-actions">${boton("exportar", "Descargar copia", "primary")}</div>
    <label class="backup-file">Importar una copia<input type="file" id="archivo-progreso" accept=".json,application/json"></label>
    <p role="status">${e(mensaje)}</p>`, origen);
}

function abrirCuentaNube(origen) {
  const recuperacion = espacioNube.getItem("valequest.perfil.antes-del-acceso");
  ventana.mostrar("Cuenta y progreso", `<p>${e($("#estado-nube").textContent)}</p>
      <p><small>Versión ${e($(".app-version")?.textContent.replace(/^v/, "") ?? "")}</small></p>
      ${boton("exportar", "Descargar progreso")}
      ${recuperacion ? boton("exportar-antes-acceso", "Descargar copia anterior") : ""}
      <p id="aviso-cerrar-nube" role="status"></p>${boton("cerrar-sesion-nube", "Cerrar sesión")}`, origen);
}

function exportarProgreso() {
  const url = URL.createObjectURL(new Blob([guardado.exportar(perfilActual)], { type: "application/json" }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = "valequest-progreso.json";
  dialogo.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

dialogo.addEventListener("change", async evento => {
  const campo = evento.target;
  if (campo.id !== "archivo-progreso" || !campo.files.length) return;
  let perfil;
  try {
    perfil = guardado.leerCopia(await campo.files[0].text(), perfilActual);
  } catch (error) {
    if (campo.isConnected && dialogo.open) {
      const mensaje = error.message === "La copia pertenece a otra cuenta de ValeQuest." ? error.message : "La copia es incompatible o está dañada.";
      abrirRespaldo(campo, `${mensaje} Tu progreso actual sigue disponible.`);
    }
    return;
  }
  if (!campo.isConnected || !dialogo.open) return;
  copiaElegida = perfil;
  ventana.mostrar("Restaurar progreso", `<p>La copia ocupará el lugar del perfil de esta ventana. Puedes descargar tu progreso actual antes.</p>
    <div class="backup-actions">
      ${boton("exportar", "Descargar progreso actual")}
      ${boton("respaldo", "Cancelar")}
      ${boton("importar", "Restaurar esta copia", "primary")}
    </div>`, campo);
});

function importarProgreso() {
  if (!copiaElegida) return;
  copiaElegida.ajustesOro = guardado.datos.ajustesOro;
  if (!comprasValidas(copiaElegida)) {
    abrirRespaldo(null, "La copia contiene compras que el oro de este perfil no cubre. Tu partida actual sigue disponible.");
    return;
  }
  guardado.importar(copiaElegida);
  iniciarXP();
  copiaElegida = null;
  dialogo.addEventListener("close", () => {
    restaurarPreferenciaLoki();
    cargarTema(temas.get(guardado.datos.temaActivo) ?? temas.values().next().value, true);
    if (guardado.datos.simulacroActivo) mostrarSimulacro();
  }, { once: true });
  ventana.cerrar(false);
}

function abrirIntentos(origen) {
  const intentos = guardado.datos.historial[tema.id] ?? [];
  const lista = intentos.map((intento, i) => {
    const total = intento.fases.practica.length + intento.fases.reto.length;
    const pendientes = pendientesDe(intento).length;
    return `<button type="button" class="secondary" data-action="retomar-intento" data-id="${i}">
      Intento ${i + 1} · ${total - pendientes} de ${total} resueltas</button>`;
  }).join("");
  ventana.mostrar("Intentos guardados", `<p>El intento actual también queda guardado al cambiar.</p>
    <div class="mission-list">${lista}</div>`, origen);
}

function retomarIntento(origen) {
  const anteriores = guardado.datos.historial[tema.id];
  const indice = Number(origen.dataset.id);
  if (!anteriores?.[indice]) return;
  const [anterior] = anteriores.splice(indice, 1, mision);
  guardado.datos.misiones[tema.id] = anterior;
  guardado.guardar();
  const entrada = temas.get(tema.id);
  dialogo.addEventListener("close", () => cargarTema(entrada, true), { once: true });
  ventana.cerrar(false);
}

function iniciarRefuerzo(soloIds = null) {
  const ronda = mision.refuerzo;
  if (ronda && !ronda.finalizado && mision.preguntas[ronda.ejercicios[ronda.indice].baseId].acertada) {
    const pendiente = ejercicio => !mision.preguntas[ejercicio.baseId].acertada;
    const siguiente = ronda.ejercicios.findIndex((ejercicio, i) => i > ronda.indice && pendiente(ejercicio));
    const indice = siguiente >= 0 ? siguiente : ronda.ejercicios.findIndex(pendiente);
    if (indice >= 0) ronda.indice = indice;
    else ronda.finalizado = true;
  }
  if (!prepararRefuerzo(mision, banco, Date.now(), Math.random, soloIds)) {
    guardado.guardar();
    const aviso = $("#aviso-refuerzo");
    if (aviso) {
      aviso.hidden = false;
      aviso.textContent = "Las preguntas que faltan se podrán repasar más adelante, cuando puedas intentarlas de nuevo.";
    }
    return;
  }
  mision.etapa = "refuerzo";
  guardado.guardar();
  renderizar();
}

function entrenarTema(id) {
  const entrada = temas.get(id);
  if (!entrada) return;
  const actual = guardado.datos.misiones[id];
  if (actual?.entrenamientoLibre && actual.etapa !== "resumen") {
    cargarTema(entrada, true);
    return;
  }
  const datos = evidencias().filter(d => d.temaId === id);
  const info = evaluarTema(datos);
  const conceptos = info.conceptos;
  if (actual) (guardado.datos.historial[id] ??= []).push(actual);
  const nuevo = crearMision(entrada.tema,
    datos.map(d => d.preguntaId), Math.random, conceptos);
  nuevo.entrenamientoLibre = true;
  nuevo.etapa = "practica";
  guardado.datos.misiones[id] = nuevo;
  if (conceptos.length) (guardado.datos.preferencias.repasos ??= {})[conceptos[0]] = Date.now();
  cargarTema(entrada, true);
  guardado.guardar();
}

function ordenarFicha(botonFicha, agregar) {
  const actual = activa();
  const { pregunta, ficha } = actual;
  const id = botonFicha.dataset.ficha;
  const anterior = Array.isArray(ficha.borrador) ? ficha.borrador : [];
  ficha.borrador = agregar ? [...anterior, id] : anterior.filter(fichaId => fichaId !== id);
  ficha.editadoEn = Date.now();
  const tablero = $("#tablero-fichas");
  tablero.innerHTML = tableroOrden(pregunta, ficha);
  const foco = agregar ? tablero.querySelector("[data-action='agregar-ficha']:not(:disabled)") :
    tablero.querySelector(`[data-action='agregar-ficha'][data-ficha="${CSS.escape(id)}"]`);
  (foco ?? tablero.querySelector("[data-action='quitar-ficha']"))?.focus({ preventScroll: true });
  pintarRevision(actual);
  guardado.guardar();
}

juego.addEventListener("input", evento => {
  const actual = activa();
  const control = evento.target;
  if (!actual || control.form?.id !== "ejercicio") return;
  const { pregunta, ficha } = actual;
  if (control.type === "radio") {
    ficha.borrador = pregunta.tipo === "verdadero-falso" ? control.value === "true" : control.value;
  } else if (control.type === "checkbox" && pregunta.tipo === "seleccion-multiple") {
    ficha.borrador = [...control.form.querySelectorAll('input[name="opcion"]:checked')].map(input => input.value);
  } else if (control.type === "text") {
    ficha.borrador = control.value;
  } else if (control.tagName === "SELECT") {
    ficha.borrador = { ...ficha.borrador, [control.name]: control.value };
  } else return;
  ficha.editadoEn = Date.now();
  if (ficha.revision || $("#retroalimentacion").firstElementChild) pintarRevision(actual);
  guardado.guardar();
});

juego.addEventListener("submit", evento => {
  if (evento.target.id !== "ejercicio") return;
  evento.preventDefault();
  const actual = activa();
  const { pregunta, ficha, baseId } = actual;
  const revision = evaluar(pregunta, ficha.borrador);
  if (revision.estado === "vacia" || revision.estado === "incompleta") {
    pintarRevision(actual, revision.estado);
    return;
  }
  const logrosAnteriores = idsDeLogrosObtenidos();
  registrarRevision(mision, pregunta, ficha, revision, baseId);
  // Una variante ya acertada en la misión acredita la pregunta recuperada, no XP duplicada por la variante.
  const recompensaId = baseId && mision.preguntas[pregunta.id]?.acertada ? baseId : pregunta.id;
  if (ficha.acertada && !guardado.datos.xpIds.includes(recompensaId)) guardado.datos.xpIds.push(recompensaId);
  if (ficha.acertada && superado(tema.id)) registrarAvanceLogros(guardado.datos, materia, capitulos, superado);
  if (mision.preguntas[baseId ?? pregunta.id].acertada) {
    const marcador = escena.querySelector(".mission-track [aria-current]");
    marcador.classList.add("hecha");
    marcador.firstElementChild.textContent = `Pregunta ${actual.indice + 1}, resuelta`;
  }
  pintarRevision(actual);
  actualizarAyudas(actual);
  loki.reaccionar(revision.estado === "correcta" ? "happy" : "encourage");
  guardado.guardar();
  anunciarLogrosNuevos(logrosAnteriores);
});

const acciones = {
  "alternar-traduccion": () => {
    const idiomas = guardado.datos.preferencias.idiomas ??= {};
    idiomas[capitulo.id] = !idiomas[capitulo.id];
    guardado.guardar();
    renderizar(false);
    escena.querySelector('[data-action="alternar-traduccion"]')?.focus({ preventScroll: true });
  },
  "alternar-traduccion-biblioteca": () => {
    const recurso = bibliotecaActiva?.recursos.get(bibliotecaActiva.recursoActual);
    if (!recurso) return;
    const idiomas = guardado.datos.preferencias.idiomas ??= {};
    idiomas[recurso.modulo.id] = !idiomas[recurso.modulo.id];
    guardado.guardar();
    leerBiblioteca(bibliotecaActiva.recursoActual, false);
    pantallaRpg.querySelector('[data-action="alternar-traduccion-biblioteca"]')?.focus({ preventScroll: true });
  },
  "alternar-traduccion-resultado": origen => {
    const activar = origen.getAttribute("aria-pressed") !== "true";
    origen.setAttribute("aria-pressed", String(activar));
    origen.textContent = activar ? "Ocultar traducción" : "Traducir al español";
    for (const bloque of pantallaRpg.querySelectorAll('.traduccion-resultado')) bloque.hidden = !activar;
  },
  "ampliar-visual": origen => {
    const activo = origen.getAttribute("aria-pressed") !== "true";
    origen.setAttribute("aria-pressed", String(activo));
    origen.setAttribute("aria-label", `${activo ? "Reducir" : "Ampliar"} imagen: ${origen.closest("figure")?.querySelector("figcaption b")?.textContent ?? ""}`);
  },
  inicio: mostrarInicio,
  "abrir-mundo": origen => entrarMateria(origen.dataset.id),
  "continuar-materia": origen => continuarMateria(origen.dataset.id),
  "etapa-leccion": () => { mision.etapa = "leccion"; renderizar(); },
  "etapa-practica": () => { mision.etapa = "practica"; renderizar(); },
  "etapa-reto": () => { mision.etapa = "reto"; renderizar(); },
  "etapa-refuerzo": () => iniciarRefuerzo(),
  anterior: () => navegar(-1),
  siguiente: () => navegar(1),
  misiones: abrirMisiones,
  mapa: abrirMapa,
  "mapa-desafio": mapaDesdeDesafio,
  "volver-rpg": () => cerrarPantallaRpg(true),
  "volver-aventura": volverAventura,
  "mapa-materia": () => renderizarMapaMateria(materiaMapa, capituloMapa?.id),
  "seleccionar-parcial": origen => {
    renderizarMapaMateria(materiaMapa, origen.dataset.id, false);
    vistaMapa.querySelector(`[data-action="seleccionar-parcial"][data-id="${CSS.escape(origen.dataset.id)}"]`)?.focus({ preventScroll: true });
  },
  "entrar-parcial": origen => entrarParcial(origen.dataset.id),
  "ir-golem": origen => {
    capituloMapa = capitulos[origen.dataset.id];
    abrirJefes(origen, "golem");
  },
  "seleccionar-parada": origen => {
    const id = origen.dataset.id;
    renderizarMapa(id);
    vistaMapa.querySelector(`[data-action="seleccionar-parada"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  },
  "entrenar-tema": origen => entrenarTema(origen.dataset.id),
  "ir-tablon": () => {
    const tablon = $("#tablon-entrenamiento");
    tablon?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    tablon?.focus({ preventScroll: true });
  },
  jefes: origen => abrirJefes(origen, origen?.dataset?.modo),
  "iniciar-jefe": () => conAvisoLogros(() => iniciarSimulacro("jefe")),
  "iniciar-jefe-elegido": () => {
    const elegidos = [...pantallaRpg.querySelectorAll('[name="tema-elegido"]:checked')].map(el => el.value);
    if (!elegidos.length) { $("#aviso-temas-elegidos").textContent = "Elige al menos un tema."; return; }
    conAvisoLogros(() => iniciarSimulacro("jefe", null, elegidos));
  },
  "iniciar-dragon": () => conAvisoLogros(() => iniciarSimulacro("dragon")),
  "terminar-combate": () => conAvisoLogros(terminarCombateAnticipado),
  "seguir-combate": seguirCombate,
  "ver-resultado-cierre": () => mostrarResultadoSimulacro(guardado.datos.simulacros?.at(-1), true),
  "otra-vez-combate": reintentarCombate,
  "estudiar-tras-combate": estudiarTrasCaida,
  "reanudar-simulacro": reanudarSimulacro,
  "reanudar-alternativo": origen => {
    if (guardado.datos.simulacroActivo) return;
    const [intento] = guardado.datos.simulacrosAlternativos.splice(Number(origen.dataset.id), 1);
    if (!intento) return;
    guardado.datos.simulacroActivo = intento;
    guardado.guardar();
    mostrarSimulacro();
  },
  "pausar-simulacro": pausarSimulacro,
  "simulacro-inicio": guardarSimulacroEIrInicio,
  "confirmar-abandono": confirmarAbandono,
  "abandonar-simulacro": abandonarSimulacro,
  "examen-agregar-ficha": origen => ordenarExamen(origen, true),
  "examen-quitar-ficha": origen => ordenarExamen(origen, false),
  "historial-simulacros": historialSimulacros,
  "resultado-simulacro": origen => mostrarResultadoSimulacro(guardado.datos.simulacros[Number(origen.dataset.id)]),
  ficha: abrirFicha,
  tienda: abrirTienda,
  "volver-tienda": volverDeTienda,
  "comprar-accesorio": abrirCompra,
  "confirmar-compra": origen => conAvisoLogros(() => completarCompra(origen)),
  "cancelar-compra": () => ventana.cerrar(),
  "mochila-desde-tienda": origen => {
    abrirFicha(origen);
    $("#titulo-equipo-tienda").focus();
  },
  "probar-accesorio": origen => {
    const accesorio = accesorios.find(objeto => objeto.id === origen.dataset.id && accesorioEquipable(objeto));
    if (accesorio) ventana.mostrar(accesorio.nombre, probadorAccesorio(accesorio, mascotas, equiposTienda(), accesorios), origen);
  },
  "elegir-mascota-equipo": origen => {
    if (!Object.hasOwn(mascotas, origen.dataset.id)) return;
    mascotaMochila = origen.dataset.id;
    refrescarMochilaTienda(origen);
  },
  "alternar-accesorio-tienda": origen => {
    const accesorio = accesorios.find(objeto => objeto.id === origen.dataset.id);
    if (!accesorioEquipable(accesorio) || !tieneAccesorio(guardado.datos, accesorio.id)) return;
    const clave = mascotaMochila + "-" + accesorio.ranura;
    const preferencias = (guardado.datos.preferencias.equipoTienda ??= {});
    const id = preferencias[clave]?.id === accesorio.id ? null : accesorio.id;
    preferencias[clave] = { id, momento: Math.max(Date.now(), (preferencias[clave]?.momento ?? 0) + 1) };
    guardado.guardar();
    refrescarMochilaTienda(origen);
    if (mascotaMochila === "loki") {
      pintarCapasLoki(panelLoki.dataset.pose);
      for (const retrato of juego.querySelectorAll('[data-mascota="loki"]')) {
        pintarCapasRetrato(retrato);
      }
    }
  },
  "lucir-medalla": origen => {
    const clave = origen.dataset.clave;
    const poseidas = clavesPoseidas(piezasDeMedallas());
    const { lista, lleno } = alternarLucida(guardado.datos.preferencias.medallasLucidas, clave, poseidas);
    if (!lleno) {
      guardado.datos.preferencias.medallasLucidas = lista;
      guardado.guardar();
    }
    $("#medallero-rpg").innerHTML = htmlMedallero();
    $("#repisa-rpg").innerHTML = htmlRepisa();
    const aviso = $("#aviso-medallero");
    aviso.textContent = ""; // vaciar antes permite que el lector repita un aviso idéntico
    requestAnimationFrame(() => {
      aviso.textContent = lleno ? "Ya luces 3 medallas; quita una para elegir otra."
        : lista.includes(clave) ? "Medalla elegida." : "Medalla quitada.";
    });
    $(`#medallero-rpg [data-clave="${CSS.escape(clave)}"]`)?.focus({ preventScroll: true });
  },
  "repaso-espaciado": iniciarRepasoEspaciado,
  "cuenta-nube": abrirCuentaNube,
  "exportar-antes-acceso": () => {
    const copia = espacioNube.getItem("valequest.perfil.antes-del-acceso");
    if (!copia) return;
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(new Blob([copia], { type: "application/json" }));
    enlace.download = "valequest-progreso-anterior.json";
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
  },
  "cerrar-sesion-nube": () => {
    if (nube.salir()) location.reload();
    else $("#aviso-cerrar-nube").textContent = "Se está enviando el progreso. Espera un momento y vuelve a intentar.";
  },
  "abrir-mision-tablon": origen => {
    const entrada = temas.get(origen.dataset.id);
    if (!entrada) return;
    ventana.cerrar(false);
    const actual = guardado.datos.misiones[entrada.tema.id];
    if (actual?.etapa === "resumen" || (!actual && superado(entrada.tema.id))) entrenarTema(entrada.tema.id);
    else cargarTema(entrada, true);
  },
  "ir-parada": origen => {
    if (!disponibleEn(origen.dataset.id, enMapa ? capituloMapa : capitulo)) return;
    const entrada = temas.get(origen.dataset.id);
    ventana.cerrar(false);
    const actual = guardado.datos.misiones[entrada.tema.id];
    if (actual?.etapa === "resumen" || (!actual && superado(entrada.tema.id))) entrenarTema(entrada.tema.id);
    else cargarTema(entrada, true);
  },
  "continuar-campana": () => {
    const siguiente = siguienteTema();
    if (siguiente && resultadoMision(mision).superada && disponible(siguiente.id)) cargarTema(temas.get(siguiente.id), true);
  },
  biblioteca: abrirBiblioteca,
  "leer-biblioteca": origen => leerBiblioteca(origen.dataset.id),
  pausa: abrirPausa,
  reanudar: () => ventana.cerrar(),
  respaldo: abrirRespaldo,
  exportar: exportarProgreso,
  importar: importarProgreso,
  reforzar: () => entrenarTema(tema.id),
  intentos: abrirIntentos,
  "retomar-intento": retomarIntento,
  pista: abrirPista,
  "otra-pista": origen => abrirPista(origen, true),
  concepto: abrirConcepto,
  tablas: abrirTablas,
  ejemplo: abrirEjemplo,
  solucion: origen => {
    const actual = activa();
    if (actual?.ficha.revision) abrirAyuda("Solución razonada", textoSolucion(actual.pregunta, traduccionActiva(capitulo, "practica"), capitulo.recursosVisuales), origen, { tipo: "solucion" });
  },
  "agregar-ficha": origen => ordenarFicha(origen, true),
  "quitar-ficha": origen => ordenarFicha(origen, false),
  "cambiar-tema": origen => {
    const entrada = temas.get(origen.dataset.id);
    if (!entrada) return;
    ventana.cerrar(false);
    cargarTema(entrada, true);
  },
  otra: () => {
    (guardado.datos.historial[tema.id] ??= []).push(mision);
    const prioridades = [...new Set((guardado.datos.notasReales ?? [])
      .filter(nota => nota.capituloId === capitulo.id).flatMap(nota => nota.conceptos ?? []))];
    mision = crearMision(tema, [...mision.fases.practica, ...mision.fases.reto], Math.random, prioridades);
    guardado.datos.misiones[tema.id] = mision;
    scroll.scrollTop = 0;
    renderizar();
  }
};

function pintarCapasLoki(pose) {
  fondoLoki.innerHTML = capasMascota(sprites, pose, equipoActual("loki"), accesorios, true);
  capasLoki.innerHTML = capasMascota(sprites, pose, equipoActual("loki"), accesorios);
}

function pintarCapasRetrato(retrato) {
  const { mascota, poseMascota } = retrato.dataset;
  const equipo = equipoActual(mascota);
  retrato.querySelector(".capas-mascota-fondo").innerHTML = capasMascota(mascotas[mascota], poseMascota, equipo, accesorios, true);
  retrato.querySelector(".capas-mascota").innerHTML = capasMascota(mascotas[mascota], poseMascota, equipo, accesorios);
}

function refrescarMochilaTienda(origen) {
  const mochila = $("#mochila-tienda");
  mochila.innerHTML = htmlMochila();
  mochila.querySelector(`[data-action="${CSS.escape(origen.dataset.action)}"][data-id="${CSS.escape(origen.dataset.id)}"]`)?.focus({ preventScroll: true });
}

const accionesEncuentro = new Set(["pausar-simulacro", "reanudar-simulacro", "simulacro-inicio",
  "confirmar-abandono", "abandonar-simulacro", "examen-agregar-ficha", "examen-quitar-ficha", "exportar", "terminar-combate", "seguir-combate"]);
document.addEventListener("error", evento => {
  if (evento.target instanceof HTMLImageElement) evento.target.closest(".recurso-visual")?.setAttribute("hidden", "");
}, true);
document.addEventListener("click", evento => {
  const origen = evento.target.closest?.("[data-action]");
  if (!evento.target.closest?.(".nav-more")) document.querySelector(".nav-more")?.removeAttribute("open");
  origen?.closest(".nav-more")?.removeAttribute("open");
  const accion = origen?.dataset.action;
  if (guardado.datos.simulacroActivo && pantallaRpg.dataset.vista === "encuentro" && !accionesEncuentro.has(accion)) return;
  if (accion && Object.hasOwn(acciones, accion)) acciones[accion](origen);
});

document.addEventListener("change", evento => {
  if (evento.target.id === "categoria-tienda") {
    categoriaTienda = evento.target.value;
    actualizarTienda();
    return;
  }
  if (evento.target.id === "filtro-entrenamientos") {
    const filas = [...vistaMapa.querySelectorAll(".tablon-lista-completa [data-parcial-entrenamiento]")];
    for (const fila of filas) fila.hidden = Boolean(evento.target.value && fila.dataset.parcialEntrenamiento !== evento.target.value);
    const vacio = vistaMapa.querySelector(".tablon-sin-filtro");
    if (vacio) vacio.hidden = filas.some(fila => !fila.hidden);
    return;
  }
  if (evento.target.id !== "selector-capitulo-mapa" || !enMapa) return;
  const id = evento.target.value;
  const entrada = materiaMapa.capitulos.find(cap => cap.id === id);
  if (!entrada) return;
  capituloMapa = capitulos[entrada.id];
  const recordada = guardado.datos.preferencias.sesionesMateria?.[materiaMapa.id]?.temaId;
  const seleccion = capituloMapa.temas.some(registro => registro.id === recordada) ? recordada : capituloMapa.temas[0]?.id;
  renderizarMapa(seleccion);
});

const habiaSesion = Boolean(guardado.datos.temaActivo);
const sesionesPrevias = guardado.datos.preferencias.sesionesMateria ??= {};
for (const materiaCatalogo of catalogo.materias) {
  if (sesionesPrevias[materiaCatalogo.id]) continue;
  const disponibles = [...temas.values()].filter(entrada => entrada.materia.id === materiaCatalogo.id &&
    guardado.datos.misiones[entrada.tema.id]);
  const elegida = disponibles.find(entrada => entrada.tema.id === guardado.datos.temaActivo) ?? disponibles[0];
  if (elegida) sesionesPrevias[materiaCatalogo.id] = { temaId: elegida.tema.id, actualizado: 0 };
}
cargarTema(temas.get(guardado.datos.temaActivo) ?? temas.values().next().value);
if (!habiaSesion) {
  delete guardado.datos.misiones[tema.id];
  delete guardado.datos.preferencias.sesionesMateria[materia.id];
  guardado.datos.temaActivo = null;
}
mostrarInicio();
if (guardado.datos.simulacroActivo) mostrarSimulacro();

const preguntasNube = new Map([...temas.values()].flatMap(({ materia, tema }) => tema.preguntas.map(p => [p.id, materia.id])));
const nube = crearNube({ almacenamiento: espacioNube, preguntas: preguntasNube,
  fusionar: (local, remota) => fusionarPartidas(local, remota, materiaDeSimulacro),
  estado: texto => { const aviso = $("#estado-nube"); aviso.textContent = texto; aviso.classList.toggle("estado-nube-discreto", /^Progreso (guardado|cargado)/.test(texto));
    aviso.classList.toggle("estado-nube-guardando", /^Guardando/.test(texto)); actualizarTienda(); } });
const catalogoTienda = crearCatalogoTienda({
  nube, almacenamiento: espacioNube, espacio: `${supabase.entorno}:${nube.usuarioSesion()}:${perfilActual}`,
  url: supabase.url, raiz: document.body, actualizarVista: aplicarCatalogoTienda
});
function aplicarCatalogoTienda() {
  const articulos = catalogoTienda.articulos();
  const vigentes = JSON.stringify([articulos, [...catalogoTienda.ajustes()]]);
  if (vigentes !== articulosVigentes) {
    articulosVigentes = vigentes;
    accesorios.splice(accesoriosAnteriores.length, Infinity, ...articulos);
    versionCatalogo++;
    pintarCapasLoki(panelLoki.dataset.pose ?? "idle");
    for (const retrato of juego.querySelectorAll(".retrato-mascota")) pintarCapasRetrato(retrato);
    const mochila = $("#mochila-tienda");
    if (mochila) mochila.innerHTML = htmlMochila();
  }
  actualizarTienda();
}
aplicarCatalogoTienda();
const guardarLocal = guardado.guardar;
// Navegar guarda en local; a la nube solo va lo que realmente cambió.
const estadoJuego = ({ notasLocales, notasReales, ajustesOro, ...datos }) => JSON.stringify(datos);
let marcado = estadoJuego(guardado.datos);
guardado.guardar = () => {
  const resultado = guardarLocal();
  const texto = estadoJuego(guardado.datos);
  if (resultado && texto !== marcado) {
    marcado = texto;
    nube.marcar(() => guardado.datos);
  }
  return resultado;
};
function cargarPartidaNube(datos, perfil, { fusion = false } = {}) {
  const enTienda = Boolean($("#haru-tienda"));
  const posicionTienda = scroll.scrollTop;
  const anuladas = fusion ? (guardado.datos.compras ?? []).filter(compra => !tieneAccesorio(datos, compra.accesorio)) : [];
  const locales = guardado.datos.notasLocales ?? [];
  const previas = nube.perfil() ? [] : guardado.datos.notasReales ?? [];
  const idsRemotos = new Set((datos.notasReales ?? []).map(n => n.id));
  const pendientes = [...locales, ...previas.filter(nota => !idsRemotos.has(nota.id)).map(nota => ({ perfil, nota }))];
  const validada = guardado.leerCopia(JSON.stringify({ ...datos, notasLocales: pendientes }));
  if (!guardado.importar(validada)) throw new Error("No se pudo guardar la partida en este navegador.");
  if (anuladas.length) {
    avisoCompra = anuladas.length === 1 ? "Una compra quedó sin efecto porque el oro se gastó en otro dispositivo."
      : "Algunas compras quedaron sin efecto porque el oro se gastó en otro dispositivo.";
  }
  // Una partida de la economía anterior (ya migrada al leerla) o con logros sin premiar sube a la nube enseguida.
  const premiada = reclamarPremios();
  if (datos.economia !== VERSION_ECONOMIA || premiada) setTimeout(() => { marcado = null; guardado.guardar(); }, 0);
  iniciarXP();
  sincronizarEstrellas();
  restaurarPreferenciaLoki();
  cargarTema(temas.get(guardado.datos.temaActivo) ?? temas.values().next().value, true);
  mostrarInicio();
  if (guardado.datos.simulacroActivo) mostrarSimulacro();
  else if (enTienda) {
    abrirTienda($(".top-actions > [data-action='tienda']"));
    scroll.scrollTop = posicionTienda;
  }
}
juego.inert = true;
try {
  if (!nube.perfil() && copiaPrevia && !espacioNube.getItem("valequest.perfil.antes-del-acceso")) {
    espacioNube.setItem("valequest.perfil.antes-del-acceso", copiaPrevia);
  }
  if (document.body.dataset.sinConexion !== "true") {
    await nube.abrirPartida(perfilActual, cargarPartidaNube, () => guardado.datos, Boolean(copiaPrevia) && !avisoGuardado);
  } else {
    if (avisoGuardado) throw new Error(avisoGuardado);
    void nube.reanudar(cargarPartidaNube, () => guardado.datos);
  }
  if (nube.conectado()) {
    mostrarInicio();
    if (guardado.datos.simulacroActivo) mostrarSimulacro();
  }
} finally { juego.inert = false; }
if (reclamarPremios()) guardado.guardar();
if (document.body.dataset.sinConexion !== "true") void catalogoTienda.actualizar();
window.addEventListener("online", () => {
  nube.reintentar(() => guardado.datos);
  void catalogoTienda.actualizar();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") nube.reintentar(() => guardado.datos);
});
