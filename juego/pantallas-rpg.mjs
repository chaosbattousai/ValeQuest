import { escapar as e } from "./ayudas.mjs";
import { dominio } from "./dominio.mjs";
import { bolsaOro, boton, icono } from "./vista.mjs";
import { marcadorMonedas } from "./monedas.mjs";
import { retratoMascota } from "./accesorios.mjs";

const figuras = {
  estrella: '<path d="m32 10 6 13 15 2-11 10 3 15-13-7-13 7 3-15-11-10 15-2Z"/>',
  laurel: '<path class="figura-linea" d="M24 52C8 42 9 28 16 17m24 35c16-10 15-24 8-35"/><path d="M13 20c-5-8 1-13 5-12 3 6 0 10-5 12Zm38 0c5-8-1-13-5-12-3 6 0 10 5 12ZM14 34c-8-3-8-11-5-13 6 3 8 8 5 13Zm36 0c8-3 8-11 5-13-6 3-8 8-5 13ZM21 46c-9 0-13-8-10-11 7 0 11 4 10 11Zm22 0c9 0 13-8 10-11-7 0-11 4-10 11ZM24 24l8-6 8 6-8 14Z"/>',
  trofeo: '<path d="M20 13h24v10c0 11-5 17-12 17s-12-6-12-17Zm8 27h8v10h9v5H19v-5h9Z"/><path class="figura-linea" d="M20 18H10v6c0 7 5 10 12 10m22-16h10v6c0 7-5 10-12 10"/>',
  castillo: '<path d="M8 51V22h5v5h6v-5h5v12h16V22h5v5h6v-5h5v29ZM24 34V13h5v6h6v-6h5v21"/><path class="figura-linea" d="M29 51V40a3 3 0 0 1 6 0v11M11 54h42"/>',
  libro: '<path d="M32 18c-8-6-17-7-24-5v34c9-2 17 0 24 6 7-6 15-8 24-6V13c-8-2-16-1-24 5Z"/><path class="figura-linea" d="M32 18v35m-18-30c4 0 9 1 12 3m-12 6c4 0 9 1 12 3m12-9c3-2 8-3 12-3m-12 12c3-2 8-3 12-3"/>',
  bandera: '<path d="M17 15c10-7 19 7 31 0v22c-12 7-21-7-31 0Z"/><path class="figura-linea" d="M17 12v41m-8 0h16"/>',
  escudo: '<path d="M32 9 51 17v16c0 9-8 18-19 23-11-5-19-14-19-23V17Z"/><path class="figura-linea" d="m32 20 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>',
  dragon: '<path d="M13 52q4-15 19-19l-7-6-8 2-8-8 14-6 3-9 7 10 12 3 9 12-5 12 5 10-12 2-8-9-8 7Z"/><circle cx="36" cy="26" r="2" fill="#4f365e"/><path class="figura-linea" d="m14 23 7-2"/>',
  moneda: '<circle cx="32" cy="32" r="21"/><circle class="figura-linea" cx="32" cy="32" r="15"/><path d="m32 22 7 10-7 10-7-10Z" fill="#765033"/>',
  ninguno: '<circle class="figura-linea" cx="32" cy="32" r="18"/><path class="figura-linea" d="m19 45 26-26"/>'
};

export function arteColeccion(tipo) {
  return `<svg class="arte-coleccion" viewBox="0 0 64 64" aria-hidden="true">${figuras[tipo] ?? figuras.ninguno}</svg>`;
}

export function crearAvisosLogros(banner, anuncio) {
  const duracion = 4200;
  const avisados = new Set();
  const cola = [];

  function siguiente() {
    const logro = cola.shift();
    if (!logro) return;
    const tarjeta = document.createElement("div");
    tarjeta.className = "aviso-logro-tarjeta";
    tarjeta.style.setProperty("--duracion-aviso", `${duracion}ms`);
    tarjeta.innerHTML = `<span class="insignia-rpg">${arteColeccion(logro.icono)}</span>
      <div class="aviso-logro-texto"><span>${e(logro.etiqueta ?? "Logro conseguido")}</span><strong>${e(logro.nombre)}</strong>
      ${logro.contexto ? `<small>${e(logro.contexto)}</small>` : ""}</div>`;
    banner.replaceChildren(tarjeta);
    banner.hidden = false;
    anuncio.textContent = [logro.etiqueta ?? "Logro conseguido", logro.nombre, logro.contexto].filter(Boolean).join(". ");
    setTimeout(() => {
      banner.hidden = true;
      banner.replaceChildren();
      anuncio.textContent = "";
      siguiente();
    }, duracion);
  }

  return logros => {
    for (const logro of logros) {
      if (avisados.has(logro.id)) continue;
      avisados.add(logro.id);
      cola.push(logro);
    }
    if (banner.hidden) siguiente();
  };
}

export const tituloDesafio = tipo => tipo === "dragon" ? "Dragón Examen" : "Jefe del parcial";

const objetos = [
  { id: "", nombre: "Sin insignia", xp: 0, descripcion: "" },
  { id: "estrella", nombre: "Insignia de estrella", xp: 100, descripcion: "Una estrella dorada para la mochila de Loki." },
  { id: "laurel", nombre: "Insignia de laurel", xp: 200, descripcion: "Un laurel dorado para la mochila de Loki." }
];

export function puedeEquipar(id, xp) {
  return objetos.some(objeto => objeto.id === id && xp >= objeto.xp);
}

export function mochilaLoki(xp, equipado, elegido) {
  const objeto = objetos.find(o => o.id === elegido) ?? objetos[0];
  const ranuras = objetos.map(o => {
    const estado = o.id === equipado ? o.id ? "Equipado" : "Activo" : xp >= o.xp ? "Disponible" : `${o.xp} XP`;
    return `<button type="button" class="ranura-objeto" data-action="ver-accesorio" data-id="${o.id}" aria-pressed="${o === objeto}"
      aria-label="${o.nombre} · ${estado}" data-bloqueado="${xp < o.xp}">
      ${arteColeccion(o.id || "ninguno")}<small>${estado}</small></button>`;
  }).join("");
  const puesta = objeto.id === equipado;
  const bloqueada = xp < objeto.xp;
  const accion = bloqueada ? `<small>Se desbloquea con ${objeto.xp} XP globales.</small>`
    : puesta && !objeto.id ? ""
      : boton(`accesorio-${puesta || !objeto.id ? "ninguno" : objeto.id}`, puesta || !objeto.id ? "Quitar insignia" : "Equipar", "secondary");
  return `<div class="ranuras-coleccion">${ranuras}</div><div class="objeto-detalle">
    <b>${objeto.nombre}</b>${objeto.descripcion ? `<p>${objeto.descripcion}</p>` : ""}${accion}</div>`;
}

function atributo(materia, capitulos, evidencias, xpIds, superado, errores) {
  const modulos = materia.capitulos.map(c => capitulos[c.id]);
  const temas = modulos.flatMap(c => c.temas);
  const muestras = evidencias.filter(d => d.materiaId === materia.id);
  const practicados = new Set(muestras.map(d => d.temaId)).size;
  const xp = temas.flatMap(t => t.preguntas).filter(p => xpIds.has(p.id)).length * 10;
  const conocimiento = dominio(muestras);
  const valor = Number.parseInt(conocimiento, 10);
  const desglose = modulos.map(c => {
    const avance = c.temas.filter(t => superado(t.id)).length;
    const detalles = c.temas.map(t => {
      const datosTema = muestras.filter(d => d.temaId === t.id);
      const pendientes = errores(t.id);
      const conceptos = [...new Set(t.preguntas.map(p => p.conceptoId))].map(id =>
        `<li>${e(c.conceptos.find(concepto => concepto.id === id).nombre)} · ${dominio(datosTema.filter(d => d.conceptoId === id))}</li>`).join("");
      return `<details><summary>${e(t.nombre)} <small>${dominio(datosTema)}</small></summary>
        <p>${superado(t.id) ? "Misión superada" : "Misión por superar"} · ${datosTema.length} de ${t.preguntas.length} preguntas evaluadas${pendientes ? ` · ${pendientes} por reforzar` : ""}</p><ul>${conceptos}</ul></details>`;
    }).join("");
    return `<details class="ficha-parcial"><summary>${e(c.nombre)} <small>${avance} de ${c.temas.length} misiones superadas</small></summary>
      <div class="ficha-temas">${detalles}</div></details>`;
  }).join("");
  return `<section class="ficha-atributo" data-materia="${e(materia.id)}">
    <div class="atributo-cabecera"><div class="insignia-rpg">${arteColeccion("libro")}</div>
      <div><h3>${e(materia.nombre)}</h3><p>Nivel ${Math.floor(xp / 100) + 1} de asignatura · ${xp} XP acumulados</p></div></div>
    <div class="atributo-medidores">
      <label class="medidor-rpg"><span>XP de asignatura <b>${xp % 100} / 100 XP</b></span>
        <progress max="100" value="${xp % 100}"></progress></label>
      <div class="medidor-rpg dominio-rpg"><span>Dominio estimado <b>${e(conocimiento)}</b></span>
        ${Number.isFinite(valor) ? `<progress max="100" value="${valor}" aria-label="Dominio estimado de ${e(materia.nombre)}"></progress>` : ""}</div>
    </div>
    <p class="ficha-cobertura">Cobertura · ${practicados} de ${temas.length} temas con práctica</p>
    ${desglose}
  </section>`;
}

function tarjetasLogros(logros) {
  return `<div class="galeria-logros">${logros.map(({ id, icono, nombre, requisito, obtenido }) =>
    `<article data-logro="${e(id)}" data-obtenido="${obtenido}">
      <span class="insignia-rpg">${arteColeccion(icono)}</span><div><b>${e(nombre)}</b>
      <small>${obtenido ? "Obtenido" : e(requisito)}</small></div></article>`).join("")}</div>`;
}

const contarLogros = logros => `${logros.filter(l => l.obtenido).length} de ${logros.length}`;

function mostrarLogros({ generales, mundos }) {
  const todos = [...generales, ...mundos.flatMap(({ principales, parciales }) =>
    [...principales, ...parciales.flatMap(({ logros, misiones }) => [...logros, ...misiones])])];
  return `<section class="ficha-logros" aria-labelledby="titulo-logros">
    <header class="cabecera-logros"><h2 id="titulo-logros">Galería de logros</h2><span>${contarLogros(todos)} obtenidos</span></header>
    <details class="grupo-logros" open><summary>Logros generales <small>${contarLogros(generales)}</small></summary>
      ${tarjetasLogros(generales)}</details>
    ${mundos.map(({ nombre, principales, parciales }) => `
      <details class="grupo-logros"><summary>${e(nombre)} <small>${contarLogros([...principales,
        ...parciales.flatMap(({ logros, misiones }) => [...logros, ...misiones])])}</small></summary>
        ${tarjetasLogros(principales)}
        ${parciales.map(parcial => `<section class="logros-parcial">
          <h3>${e(parcial.nombre)}</h3>${tarjetasLogros(parcial.logros)}
          <details><summary>Misiones <small>${contarLogros(parcial.misiones)}</small></summary>${tarjetasLogros(parcial.misiones)}</details>
        </section>`).join("")}
      </details>`).join("")}
  </section>`;
}

export function fichaAventurera({ catalogo, capitulos, evidencias, xpIds, equipado, oro, elegido, avatar, sprites,
  equipoLoki, accesorios, mochilaCompras, superado, errores, logros, repaso, recomendaciones, nombreJugador = "Vale" }) {
  const xp = xpIds.size * 10;
  const nivel = Math.floor(xp / 100) + 1;
  return `<header class="rpg-hero ficha-portada"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(nombreJugador)} Y LOKI</p><h1 id="titulo-rpg" tabindex="-1">Ficha de aventura</h1></div>
    ${boton("volver-rpg", "Volver", "secundario-oscuro", "back")}</div></header>
  <div class="shell ficha-cuerpo">
    <aside class="ficha-identidad"><div class="ficha-retratos">
      ${nombreJugador === "Vale" ? `<div class="marco-vale-rpg"><img class="retrato-vale-rpg" src="${avatar}" alt=""></div>` : ""}
      ${retratoMascota(sprites, "idle", equipoLoki, accesorios, { alt: "Loki, compañero husky", clase: "retrato-loki-rpg", alineacion: "xMidYMax" })}
      <span id="insignia-equipada-rpg" class="insignia-equipada" ${equipado ? "" : "hidden"}>${equipado ? arteColeccion(equipado) : ""}</span>
    </div><div class="ficha-identidad-texto">
      <div class="ficha-nivel"><span class="emblema-nivel">${nivel}</span><div><h2>${e(nombreJugador)}</h2><small>Nivel ${nivel} · ${xp} XP globales</small></div></div>
      <p class="ficha-oro">${bolsaOro(oro)} <span class="saldo-monedas" data-cobre="${oro}">Tienes ${marcadorMonedas(oro)}</span></p>
      <label class="medidor-rpg global-rpg"><span>XP para el siguiente nivel <b>${xp % 100} / 100</b></span>
        <progress max="100" value="${xp % 100}"></progress></label>
      <section class="ficha-mochila" aria-labelledby="titulo-mochila"><h3 id="titulo-mochila">Insignias de Loki</h3>
        <div id="mochila-rpg">${mochilaLoki(xp, equipado, elegido)}</div><p role="status" class="sr-only" id="aviso-mochila"></p></section>
    </div></aside>
    <div class="ficha-contenido">
      <section class="ficha-atributo" aria-labelledby="titulo-equipo-tienda">
        <h2 id="titulo-equipo-tienda" tabindex="-1">Mochila de accesorios</h2>
        <div id="mochila-tienda">${mochilaCompras}</div>
      </section>
      ${mostrarLogros(logros)}
      <section><h2>Atributos por asignatura</h2>${catalogo.materias.map(m => atributo(m, capitulos, evidencias, xpIds, superado, errores)).join("")}
        <details class="dominio-nota"><summary>Cómo se calcula el dominio</summary><p>Requiere tres preguntas distintas. Se ponderan hasta doce respuestas, con mayor peso para las más recientes. Un acierto sin ayuda vale un punto y un acierto con ayuda vale medio.</p></details></section>
      <section class="ficha-repaso">${retratoMascota(sprites, "idle", equipoLoki, accesorios)}<div><h2>Loki recomienda</h2>
        <p>${recomendaciones.length ? "Puedes volver a practicar estos temas." : "Cuando practiques, aquí podrás encontrar temas para repasar."}</p>
        <div class="backup-actions">${recomendaciones.map(({ id, nombre }) => `<button type="button" class="secondary" data-action="cambiar-tema" data-id="${e(id)}">${e(nombre)} ${icono("arrow")}</button>`).join("")}
        ${repaso ? boton("repaso-espaciado", "Repasar conceptos anteriores") : ""}</div></div></section>
    </div>
  </div>`;
}
