// Map of a term: the route, the chosen stop and the training board. It only draws what it receives.
import { escapar as e } from "./dialogs.mjs";
import { etiquetaEstrellas, htmlEstrellas, mensajeFaltan } from "./stars-view.mjs";
import { puntosDeRuta, svgDeRuta } from "./map-drawing.mjs";
import { icono } from "./question-view.mjs";

const landmarks = [
  '<path d="M8 33 25 14l17 19H8Zm17-19v-7m0 2h10l-3 5h-7M14 33v8m11-8v8m11-8v8M5 42h40"/>',
  '<path d="M7 42V25l10-8 10 8v17M27 42V13l10-7 10 7v29M4 42h46M13 27h7v7h-7m19-8h9v9h-9"/>',
  '<path d="M13 42V11l12-6 12 6v31M9 42h32M17 15h5v6h-5m11-6h5v6h-5m-5 13h5v9h-5"/>',
  '<path d="M5 26h40M8 26v16m34-16v16M8 30c7 0 7 10 17 10s10-10 17-10M5 42h40M18 26V15m14 11V15m-18 0h22"/>',
  '<path d="M8 42V12l8-6 9 6v30M25 42V18l9-6 9 6v24M5 42h42M12 17h9m-9 7h9m9 0h9m-9 7h9"/>',
  '<path d="m25 5 19 9-4 28H10L6 14 25 5Zm-8 20h16m-14 7h12m-10-7v9m8-9v9"/>'
];

export function landmark(index, boss = false) {
  const shape = boss ? '<path d="M6 40 11 16l10 8 4-18 5 18 10-8 4 24H6Zm11-2h16M21 27h2m5 0h2"/>' : landmarks[index % landmarks.length];
  return `<svg viewBox="0 0 50 50" aria-hidden="true" focusable="false">${shape}</svg>`;
}
export const lockIcon = '<svg class="icon mapa-candado" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg>';
const starsBlock = stars => `<div class="mapa-estrellas"><small>Estrellas</small><b>${htmlEstrellas(stars.estrellas)}</b><span>${mensajeFaltan(stars)}</span></div>`;

export function golemText(term, { vencido, puede, pendientes }) {
  if (!term.temas.length) return "Sin misiones todavía";
  if (vencido) return "Superado · volver a desafiar";
  if (puede) return "Desafío disponible";
  return pendientes.length === 1 ? "Te falta 1 misión" : `Te faltan ${pendientes.length} misiones`;
}

const boardRow = ({ tema: t, parcial, info }) => `<li class="mision-tablon${info.dificultad ? " necesita-refuerzo" : ""}" data-parcial-entrenamiento="${e(parcial.id)}"${info.dificultad ? ' style="border-left: 4px solid #b76729; background: #fff2dc; padding-left: .5rem"' : ""}>
    <span class="mision-tablon-icono" aria-hidden="true">${icono("spark")}</span>
    <span class="mision-tablon-nombre"><b>${e(t.nombre)}</b><small>${e(parcial.nombre)}${info.dificultad ? " · Necesita refuerzo" : info.repaso ? " · Repaso recomendado" : info.dominado ? " · Dominado" : ""}</small></span>
    <div class="mision-tablon-medidas">
      <div><small>${info.reviewing ? "Avance del repaso" : "Avance del intento"}</small>
        ${info.result ? `<b>${info.result.respondidas} de ${info.result.total} respondidas</b><progress max="${info.result.total || 1}" value="${info.result.respondidas}" aria-label="Preguntas respondidas en ${e(t.nombre)}"></progress>` : "<b>Sin empezar</b>"}</div>
      <div><small>Dominio estimado</small><b>${e(info.conocimiento)}</b></div>
    </div>
    <button type="button" class="secondary mision-tablon-accion" data-action="abrir-mision-tablon" data-id="${e(t.id)}" aria-label="Abrir misión ${e(t.nombre)}">Abrir</button></li>`;

function stopButton({ topic, info, finished, current }, i, point, selected) {
  const name = topic.nombre.length > 24 ? `${topic.nombre.slice(0, 22).trimEnd()}…` : topic.nombre;
  return `<button type="button" class="mapa-nodo estado-${info.passed ? "superada" : current ? "curso" : "disponible"}${selected ? " seleccionado" : ""}${info.dificultad ? " con-refuerzo" : ""}"
      style="--nodo-x:${(point.x * 100).toFixed(2)}%;--nodo-y:${(point.y * 100).toFixed(2)}%"
      data-action="seleccionar-parada" data-id="${e(topic.id)}" aria-pressed="${selected}"
      aria-label="Parada ${i + 1}: ${e(topic.nombre)}. ${info.passed ? "Superada" : current ? "En curso" : "Disponible"}${info.dificultad ? ". Refuerzo pendiente" : ""}. ${etiquetaEstrellas(info.stars.estrellas)}">
      <span class="mapa-hito">${landmark(i)}<span class="mapa-sello" aria-hidden="true">${info.passed ? "✓" : String(i + 1)}</span></span>
      <span class="mapa-nodo-titulo">${e(name)}</span>${htmlEstrellas(info.stars.estrellas)}<span class="mapa-nodo-estado">${info.dificultad ? "Practicar" : info.dominado ? "Dominado" : info.passed ? "Superada" : finished ? "Terminada" : current ? "En progreso" : "Disponible"}</span></button>`;
}
const termPicker = (subject, term) => subject.capitulos.length > 1 ? `<label class="mapa-selector">Parcial<select id="selector-capitulo-mapa">${subject.capitulos.map(c => `<option value="${e(c.id)}" ${c.id === term.id ? "selected" : ""}>${e(c.nombre)}</option>`).join("")}</select></label>` : `<span class="mapa-parcial">${e(term.nombre)}</span>`;

export function termMapScreen(map, { avatar, lokiPortrait, passPercent }) {
  const { subject, term, stops, chosen } = map, { topic, info, mission } = chosen;
  const points = puntosDeRuta(stops.length), path = svgDeRuta(points);
  const stages = chosen.stages.map(({ stage, total, answered }) =>
    `<span><b>${stage === "practica" ? "Práctica" : "Reto"}</b><small>${answered} de ${total} respondidas</small></span>`).join("");
  const action = `<button type="button" class="primary mapa-accion" data-action="ir-parada" data-id="${e(topic.id)}">${chosen.current ? "Continuar misión" : chosen.finished || info.passed ? "Practicar de nuevo" : "Iniciar misión"}${icono("arrow")}</button>`;
  return `<div class="shell campana"><header class="campana-cabecera">
    <div class="campana-titulo"><p class="chapter">${e(subject.nombre)} <span aria-hidden="true">/</span> ${e(term.nombre)}</p><h1 id="mapa-titulo">Camino de aventura</h1>
      <p>Elige la misión que quieras estudiar y avanza a tu ritmo.</p></div>
    <div class="campana-progreso"><div><b>Ruta del parcial</b><span>${map.done} de ${stops.length} misiones superadas</span></div>
      <progress max="${stops.length || 1}" value="${map.done}" aria-label="Misiones superadas de ${e(term.nombre)}"></progress>
      ${termPicker(subject, term)}<button type="button" class="secondary" data-action="mapa-materia">Mapa de la materia</button><button type="button" class="primary" data-action="continuar-materia" data-id="${e(subject.id)}">Continuar aventura</button></div></header>
    <div class="mapa-aviso-entrenamientos"><span aria-hidden="true">${icono("spark")}</span><span>${map.recommended ? `<b>${map.recommended}</b> ${map.recommended === 1 ? "entrenamiento recomendado" : "entrenamientos recomendados"}` : "Sin entrenamientos recomendados por ahora"}</span><button type="button" class="plain" data-action="ir-tablon">Ver tablón ${icono("arrow")}</button></div>
    <div class="campana-layout"><section class="mapa-marco" aria-label="Mapa del capítulo"><div class="mapa-lienzo" role="group" aria-label="Ruta con ${stops.length} misiones y el guardián del parcial">
      <svg class="mapa-ruta-svg" viewBox="0 0 1000 667" preserveAspectRatio="none" aria-hidden="true"><path class="mapa-ruta-sombra" d="${path}"/><path class="mapa-ruta-trazo" d="${path}"/></svg>
      ${stops.map((stop, i) => stopButton(stop, i, points[i], i === chosen.index)).join("")}<button type="button" class="mapa-jefe" data-action="jefes" data-modo="golem" aria-label="Abrir el desafío del Gólem del parcial"><span class="mapa-jefe-arte">${landmark(0, true)}</span><span><b>Jefe del parcial</b><small>${golemText(term, map.golem)}</small></span></button>
      <span class="mapa-companeros" aria-hidden="true" style="--nodo-x:${(points[chosen.index].x * 100).toFixed(2)}%;--nodo-y:${(points[chosen.index].y * 100).toFixed(2)}%"><img src="${avatar}" alt="">${lokiPortrait("idle")}</span>
    </div><div class="mapa-leyenda" aria-label="Estados de las paradas"><span><i class="leyenda-check">✓</i> Superada</span><span><i class="leyenda-actual">◆</i> En curso</span><span><i class="leyenda-disponible">1</i> Disponible</span><span><i class="leyenda-refuerzo">•</i> Refuerzo pendiente</span></div></section>
    <aside class="mapa-detalle" aria-live="polite" aria-labelledby="mapa-parada-titulo"><p class="mapa-kicker">PARADA ${chosen.index + 1} DE ${stops.length}</p><h2 id="mapa-parada-titulo">${e(topic.nombre)}</h2>
      <p class="mapa-estado ${info.passed ? "estado-verde" : chosen.current ? "estado-morado" : "estado-dorado"}">${info.passed ? "Misión superada" : chosen.finished ? "Actividades terminadas" : chosen.current ? "Aventura en curso" : "Parada disponible · sin empezar"}${info.dificultad ? " · Requiere entrenamiento" : info.dominado ? " · Dominado" : ""}</p>
      ${mission ? `<div class="mapa-intento"><b>${info.reviewing ? "Avance del repaso" : "Avance del intento"}</b><span>${info.result.respondidas} de ${info.result.total} respondidas</span><progress max="${info.result.total || 1}" value="${info.result.respondidas}" aria-label="Preguntas respondidas en este intento"></progress>
        <span>${info.result.aciertos} de ${info.result.total} correctas · Meta: ${info.result.meta} aciertos</span><div class="mapa-fases">${stages}</div></div>` : '<p class="mapa-sin-intento">Todavía no hay un intento guardado para esta parada.</p>'}
      ${starsBlock(info.stars)}
      <div class="mapa-datos"><div><small>Dominio estimado</small><b>${e(info.conocimiento)}</b></div><div><small>Preguntas evaluadas en el historial</small><b>${info.covered} de ${topic.preguntas.length} preguntas</b></div><div><small>Experiencia de la misión</small><b>${chosen.xp} XP</b></div></div>
      ${chosen.concepts.length ? `<div class="mapa-pendientes"><b>Conceptos pendientes en este intento</b><p>${chosen.concepts.map(e).join(" · ")}</p></div>` : chosen.toReinforce ? '<p class="mapa-refuerzo">Esta misión conserva respuestas pendientes que puedes reforzar.</p>' : ""}
      ${action}${info.dificultad || info.repaso ? `<button type="button" class="secondary mapa-accion" data-action="entrenar-tema" data-id="${e(topic.id)}">Entrenar habilidad ${icono("spark")}</button>` : ""}<button type="button" class="plain mapa-secundaria" data-action="jefes" data-modo="golem">Enfrentarse al jefe ${icono("arrow")}</button>
    </aside></div>
    <section class="mapa-entrenamientos" id="tablon-entrenamiento" aria-labelledby="titulo-entrenamientos" tabindex="-1"><div class="tablon-cabecera"><span class="tablon-emblema" aria-hidden="true">${icono("spark")}</span><div><p class="mapa-kicker">EL TABLÓN DE LOKI</p><h2 id="titulo-entrenamientos">Todas las misiones</h2></div><span class="tablon-cantidad">${map.board.length} misiones</span></div>
      <details class="tablon-todas"><summary>¿Cómo se calculan el avance y el dominio?</summary>
        <p>El avance cuenta las preguntas que ya revisaste en este intento, incluidas las recuperadas en el refuerzo. Para superar la misión necesitas acertar al menos el ${passPercent} %.</p>
        <p>El dominio se estima a partir de tus respuestas en el tema, con un mínimo de 3 preguntas distintas. Los aciertos con ayuda cuentan la mitad y las respuestas recientes pesan más.</p></details>
      ${subject.capitulos.length > 1 ? `<label class="tablon-filtro">Parcial <select id="filtro-entrenamientos"><option value="">Todos los parciales</option>${subject.capitulos.map(c => `<option value="${e(c.id)}">${e(c.nombre)}</option>`).join("")}</select></label>` : ""}
      <ul class="tablon-lista tablon-lista-completa">${map.board.map(boardRow).join("")}</ul><p class="tablon-sin-filtro" hidden>No hay misiones en este parcial.</p>
    </section></div>`;
}
