import { escapar as e } from "./dialogs.mjs";
import { complementoDe, solucion } from "../models/exercises.mjs";
import { traduccion, textoOpcion } from "../models/translations.mjs";
import { mostrarIlustraciones, mostrarVisuales } from "./pictures-view.mjs";
import { textoMonedas } from "../models/coins.mjs";

export const icono = nombre => `<svg class="icon" aria-hidden="true"><use href="#i-${nombre}"/></svg>`;
export const boton = (accion, texto, clase = "secondary", figura = "") =>
  `<button type="button" class="${clase}" data-action="${accion}">${figura ? icono(figura) : ""}${e(texto)}</button>`;

export function bolsaOro(oro) {
  const nivel = [20, 100, 400].filter(meta => oro >= meta).length;
  return `<svg class="bolsa-oro" data-nivel="${nivel}" viewBox="0 0 64 56" aria-hidden="true">
    <g class="bolsa-oro-saco"><use href="#i-bolsa-oro"/></g>
    ${oro > 0 ? '<use href="#i-moneda" x="42" y="33" width="18" height="18"/>' : ""}
    ${nivel >= 2 ? '<use href="#i-moneda" x="35" y="41" width="14" height="14"/>' : ""}
  </svg>`;
}

export const titulosEtapa = { leccion: "Lección", practica: "Práctica", reto: "Reto", refuerzo: "Refuerzo" };
const titulosTipo = {
  "opcion-multiple": "Opción múltiple",
  "seleccion-multiple": "Selección múltiple",
  "verdadero-falso": "Verdadero o falso",
  escrita: "Respuesta escrita",
  unir: "Unir",
  clasificar: "Clasificar",
  ordenar: "Ordenar"
};

const enEspanol = texto => texto ? `<p class="traduccion" lang="es">${e(texto)}</p>` : "";

export function leccion(tema, traducir = false, recursos = null) {
  const traduccionTema = traducir ? traduccion(tema) : null;
  return `<div id="texto-leccion">
    <h2 id="titulo-escena" tabindex="-1">Antes de partir</h2>
    <p class="lead">${e(tema.resumen)}</p>
    ${enEspanol(traduccionTema?.resumen)}
    <div class="callout">${tema.ejemploHtml}</div>
    ${traduccionTema?.ejemploHtml ? `<div class="traduccion" lang="es">${traduccionTema.ejemploHtml}</div>` : ""}
    ${mostrarVisuales(tema.visuales, recursos, traducir)}
  </div>
  <div class="footer-actions">
    ${boton("concepto", "Lección completa", "secondary", "book")}
    ${boton("etapa-practica", "Empezar práctica", "primary", "arrow")}
  </div>`;
}

export function pantallaPregunta({ pregunta, ficha, etapa, indice, ids, mision, siguiente, traducir = false, recursos = null }) {
  return `
    <div class="question-meta">
      <span>${titulosEtapa[etapa]} · ${indice + 1} de ${ids.length} · ${titulosTipo[pregunta.tipo]}</span>
      <ol class="mission-track" aria-label="Progreso de esta etapa">
        ${ids.map((id, i) => `<li ${i === indice ? 'aria-current="step"' : ""} ${mision.preguntas[id].acertada ? 'class="hecha"' : ""}>
          <span class="sr-only">Pregunta ${i + 1}${mision.preguntas[id].acertada ? ", resuelta" : ""}</span></li>`).join("")}
      </ol>
    </div>
    <div id="texto-pregunta">
      ${pregunta.instruccion ? `<p class="question-instruction" id="instruccion-pregunta">${e(pregunta.instruccion)}</p>` : ""}
      ${pregunta.contexto ? `<p class="question-context" id="contexto-pregunta">${e(pregunta.contexto)}</p>` : ""}
      <h2 id="titulo-escena" tabindex="-1" ${pregunta.instruccion || pregunta.contexto ? `aria-describedby="${[pregunta.instruccion && "instruccion-pregunta", pregunta.contexto && "contexto-pregunta"].filter(Boolean).join(" ")}"` : ""}>${e(pregunta.enunciado)}</h2>
      ${enEspanol(traducir ? traduccion(pregunta)?.enunciado : null)}
      ${mostrarIlustraciones(pregunta.ilustraciones, recursos)}
      ${mostrarVisuales(pregunta.visuales, recursos, traducir)}
    </div>
    <form id="ejercicio" class="exercise" aria-labelledby="titulo-escena">
      ${controles(pregunta, ficha, "", traducir, recursos)}
    </form>
    <div id="retroalimentacion" aria-live="polite" aria-atomic="true"></div>
    <div class="footer-actions">
      ${boton("anterior", "Anterior", "plain", "back")}
      <div class="forward">
        <button class="primary" type="submit" form="ejercicio">${icono("check")}Revisar</button>
        ${boton("siguiente", siguiente, "secondary", "arrow")}
      </div>
    </div>`;
}

const comprobar = (a, b) => a === b ? " checked" : "";
const seleccionar = (a, b) => a === b ? " selected" : "";

export function controles(pregunta, ficha, prefijo = "", traducir = false, recursos = null) {
  const { tipo, elementos, opciones } = pregunta;
  const { borrador, orden } = ficha;
  if (tipo === "opcion-multiple" || tipo === "seleccion-multiple" || tipo === "verdadero-falso") {
    const lista = tipo === "verdadero-falso"
      ? [{ id: true, texto: "Verdadero" }, { id: false, texto: "Falso" }]
      : orden.opciones.map(id => opciones.find(candidata => candidata.id === id));
    return `<fieldset class="options"><legend class="sr-only">${tipo === "seleccion-multiple" ? "Elige todas las respuestas correctas" : "Elige una respuesta"}</legend>
      ${lista.map(({ id, texto }) => `<label class="option">
        <input type="${tipo === "seleccion-multiple" ? "checkbox" : "radio"}" name="opcion" value="${e(id)}"${tipo === "seleccion-multiple" ? (borrador?.includes(id) ? " checked" : "") : comprobar(id, borrador)}>
        <span>${e(texto)}${traducir && textoOpcion(pregunta, id) ? `<span class="traduccion traduccion-opcion" lang="es">${e(textoOpcion(pregunta, id))}</span>` : ""}</span></label>${mostrarVisuales(opciones?.find(o => o.id === id)?.visuales, recursos, traducir)}`).join("")}
    </fieldset>`;
  }
  if (tipo === "escrita") {
    return `<label class="write">Tu respuesta
      <input type="text" name="escrita" value="${e(typeof borrador === "string" ? borrador : "")}" autocomplete="off" spellcheck="false" maxlength="500">
    </label>`;
  }
  if (tipo === "ordenar") {
    return `<p class="question-note" id="${prefijo}instruccion-orden">Toca las fichas en orden. Para quitar una, selecciónala en «Tu orden».</p>
      <div class="order-columns" id="${prefijo}tablero-fichas" aria-describedby="${prefijo}instruccion-orden">${tableroOrden(pregunta, ficha, prefijo)}</div>`;
  }
  return `<fieldset><legend class="sr-only">${tipo === "unir" ? "Une cada fila con su respuesta" : "Elige una categoría para cada fila"}</legend>
    ${orden.elementos.map(id => {
      const elemento = elementos.find(candidato => candidato.id === id);
      return `<div class="assignment">
        <label for="${prefijo}fila-${e(id)}">${e(elemento.texto)}</label>
        <select id="${prefijo}fila-${e(id)}" name="${e(id)}" aria-describedby="${prefijo}revision-${e(id)}">
          <option value="">Elige una opción</option>
          ${orden.opciones.map(opcionId => {
            const opcion = opciones.find(candidata => candidata.id === opcionId);
            return `<option value="${e(opcionId)}"${seleccionar(opcionId, borrador?.[id])}>${e(opcion.texto)}</option>`;
          }).join("")}</select>
        <span class="row-result" id="${prefijo}revision-${e(id)}" data-fila="${e(id)}" hidden></span>
      </div>`;
    }).join("")}
  </fieldset>`;
}

export function tableroOrden({ elementos }, { orden, borrador }, prefijo = "") {
  const elegidas = Array.isArray(borrador) ? borrador : [];
  const etiqueta = id => elementos.find(ficha => ficha.id === id)?.texto ?? "";
  const fichas = (ids, accion) => ids.map((id, i) => {
    const agregar = accion === "agregar-ficha";
    const texto = agregar ? etiqueta(id) : `${i + 1}. ${etiqueta(id)}`;
    const aria = agregar ? "" : ` aria-label="Quitar: ${e(texto)}"`;
    return `<button type="button" class="secondary" data-action="${prefijo}${accion}" data-ficha="${e(id)}"${aria}
      ${agregar && elegidas.includes(id) ? "disabled" : ""}>${e(texto)}</button>`;
  }).join("");
  return `<section class="order-box" aria-label="Fichas disponibles">
    <h3>Fichas disponibles</h3><div class="order-tiles">${fichas(orden.elementos, "agregar-ficha")}</div>
  </section><section class="order-box built" aria-label="Tu orden">
    <h3>Tu orden</h3><div class="order-tiles">${elegidas.length ? fichas(elegidas, "quitar-ficha") : '<span class="order-empty">Elige la primera ficha.</span>'}</div>
  </section>`;
}

export function textoSolucion(pregunta, traducir = false, recursos = null) {
  const claves = solucion(pregunta);
  const respuestas = claves.length === 1 ? `<p><b>${e(claves[0])}</b></p>` :
    `<ul>${claves.map(clave => `<li>${e(clave)}</li>`).join("")}</ul>`;
  const ids = pregunta.tipo === "opcion-multiple" ? [pregunta.respuesta.opcionId]
    : pregunta.tipo === "seleccion-multiple" ? pregunta.respuesta.opcionesIds : [];
  const clavesTraducidas = ids.map(id => textoOpcion(pregunta, id)).filter(Boolean);
  const respuestaTraducida = clavesTraducidas.length ? `<div class="traduccion" lang="es"><b>${clavesTraducidas.map(e).join(" · ")}</b></div>` : "";
  return `${respuestas}${traducir ? respuestaTraducida : ""}<p>${e(pregunta.explicacion)}</p>${traducir ? enEspanol(traduccion(pregunta)?.explicacion) : ""}${mostrarVisuales(pregunta.visualesExplicacion, recursos, traducir)}`;
}

export function textoSolucionTraducido(pregunta) {
  const ids = pregunta.tipo === "opcion-multiple" ? [pregunta.respuesta.opcionId]
    : pregunta.tipo === "seleccion-multiple" ? pregunta.respuesta.opcionesIds : [];
  const claves = ids.map(id => textoOpcion(pregunta, id)).filter(Boolean);
  return claves.length || traduccion(pregunta)?.explicacion
    ? `<div class="traduccion" lang="es">${claves.length ? `<b>${claves.map(e).join(" · ")}</b>` : ""}${traduccion(pregunta)?.explicacion ? `<p>${e(traduccion(pregunta).explicacion)}</p>` : ""}</div>` : "";
}

export function retroalimentacion(pregunta, estado, traducir = false, respuesta = null) {
  const mensajes = {
    vacia: ["Falta responder", "Elige o escribe una respuesta y vuelve a revisar."],
    incompleta: ["Faltan elementos", "Completa las fichas o las filas que quedan."],
    correcta: ["¡Bien hecho!", complementoDe(pregunta, respuesta) ?? pregunta.explicacion],
    incorrecta: ["Vamos a revisarlo", pregunta.pistas[0]]
  };
  const [titulo, detalle] = mensajes[estado];
  const mostrar = estado === "incorrecta" && pregunta.mostrarSolucionAlFallar;
  return `<div class="feedback" data-estado="${estado}">
    <strong>${titulo}</strong>
    ${mostrar ? textoSolucion(pregunta, traducir) : `<p>${e(detalle)}</p>`}
    ${traducir && estado === "correcta" ? enEspanol(traduccion(pregunta)?.explicacion) : ""}
    ${traducir && estado === "incorrecta" && !mostrar ? enEspanol(traduccion(pregunta)?.pistas?.[0]) : ""}
  </div>`;
}

export function resumen(mision, pendientes, hayHistorial, resultado, siguiente) {
  const total = mision.fases.practica.length + mision.fases.reto.length;
  const resueltas = total - pendientes.length;
  const conceptos = [...new Set(pendientes)];
  return `<h2 id="titulo-escena" tabindex="-1">Fin de la misión</h2>
    <div class="summary-stats"><strong>${resueltas} de ${total}</strong><span>preguntas resueltas</span></div>
    ${mision.oroRepaso ? `<p>Repaso completado: +${textoMonedas(mision.oroRepaso)}.</p>` : ""}
    <p>${resultado.superada ? "¡Meta alcanzada!" : `Meta para avanzar: ${resultado.meta} de ${total}. Te faltan ${resultado.meta - resultado.aciertos}.`}</p>
    <p>${pendientes.length
      ? `Te quedan ${pendientes.length} ${pendientes.length === 1 ? "pregunta pendiente" : "preguntas pendientes"}. Puedes practicar de nuevo para demostrar lo que aprendiste.`
      : "¡Superaste la práctica y el reto con Loki!"}</p>
    ${conceptos.length ? `<div class="callout"><b>Conceptos por reforzar</b><ul>${conceptos.map(nombre => `<li>${e(nombre)}</li>`).join("")}</ul></div>` : ""}
    <p class="storage-message" id="aviso-refuerzo" role="status" hidden></p>
    <div class="footer-actions">
      ${boton("misiones", "Elegir tema", "plain", "back")}
      <div class="forward">
        ${resultado.superada && siguiente ? boton("continuar-campana", "Continuar aventura", "primary", "arrow") : ""}
        ${boton("mapa", "Ver mapa", "secondary", "compass")}
        ${hayHistorial ? boton("intentos", "Intentos guardados", "plain") : ""}
        ${boton("otra", "Nuevo desafío", pendientes.length ? "secondary" : "primary", "arrow")}
        ${pendientes.length ? boton("reforzar", "Practicar de nuevo", "primary", "compass") : ""}
      </div>
    </div>`;
}
