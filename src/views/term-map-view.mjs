// Map of a term: the route, the chosen stop and the training board. It only draws what it receives.
import { escape as e } from "./dialogs.mjs";
import { starsLabel, starsHtml, missingMessage } from "./stars-view.mjs";
import { routePoints, routeSvg } from "./map-drawing.mjs";
import { icon } from "./question-view.mjs";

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
export const lockIcon = '<svg class="icon map-padlock" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg>';
const starsBlock = stars => `<div class="map-stars"><small>Estrellas</small><b>${starsHtml(stars.stars)}</b><span>${missingMessage(stars)}</span></div>`;

export function golemText(term, { beaten, can, pending }) {
  if (!term.topics.length) return "Sin misiones todavía";
  if (beaten) return "Superado · volver a desafiar";
  if (can) return "Desafío disponible";
  return pending.length === 1 ? "Te falta 1 misión" : `Te faltan ${pending.length} misiones`;
}

const boardRow = ({ topic: t, term, info }) => `<li class="mission-board${info.difficulty ? " needs-reinforcement" : ""}" data-training-term="${e(term.id)}"${info.difficulty ? ' style="border-left: 4px solid #b76729; background: #fff2dc; padding-left: .5rem"' : ""}>
    <span class="mission-board-icon" aria-hidden="true">${icon("spark")}</span>
    <span class="mission-board-name"><b>${e(t.name)}</b><small>${e(term.name)}${info.difficulty ? " · Necesita refuerzo" : info.review ? " · Repaso recomendado" : info.mastered ? " · Dominado" : ""}</small></span>
    <div class="mission-board-measures">
      <div><small>${info.reviewing ? "Avance del repaso" : "Avance del intento"}</small>
        ${info.result ? `<b>${info.result.answered} de ${info.result.total} respondidas</b><progress max="${info.result.total || 1}" value="${info.result.answered}" aria-label="Preguntas respondidas en ${e(t.name)}"></progress>` : "<b>Sin empezar</b>"}</div>
      <div><small>Dominio estimado</small><b>${e(info.knowledge)}</b></div>
    </div>
    <button type="button" class="secondary mission-board-action" data-action="open-mission-board" data-id="${e(t.id)}" aria-label="Abrir misión ${e(t.name)}">Abrir</button></li>`;

function stopButton({ topic, info, finished, current }, i, point, selected) {
  const name = topic.name.length > 24 ? `${topic.name.slice(0, 22).trimEnd()}…` : topic.name;
  return `<button type="button" class="map-node status-${info.passed ? "passed" : current ? "progress" : "available"}${selected ? " selected" : ""}${info.difficulty ? " with-reinforcement" : ""}"
      style="--node-x:${(point.x * 100).toFixed(2)}%;--node-y:${(point.y * 100).toFixed(2)}%"
      data-action="select-stop" data-id="${e(topic.id)}" aria-pressed="${selected}"
      aria-label="Parada ${i + 1}: ${e(topic.name)}. ${info.passed ? "Superada" : current ? "En curso" : "Disponible"}${info.difficulty ? ". Refuerzo pendiente" : ""}. ${starsLabel(info.stars.stars)}">
      <span class="map-milestone">${landmark(i)}<span class="map-seal" aria-hidden="true">${info.passed ? "✓" : String(i + 1)}</span></span>
      <span class="map-node-title">${e(name)}</span>${starsHtml(info.stars.stars)}<span class="map-node-status">${info.difficulty ? "Practicar" : info.mastered ? "Dominado" : info.passed ? "Superada" : finished ? "Terminada" : current ? "En progreso" : "Disponible"}</span></button>`;
}
const termPicker = (subject, term) => subject.terms.length > 1 ? `<label class="map-selector">Parcial<select id="selector-term-map">${subject.terms.map(c => `<option value="${e(c.id)}" ${c.id === term.id ? "selected" : ""}>${e(c.name)}</option>`).join("")}</select></label>` : `<span class="map-term">${e(term.name)}</span>`;

export function termMapScreen(map, { avatar, lokiPortrait, passPercent }) {
  const { subject, term, stops, chosen } = map, { topic, info, mission } = chosen;
  const points = routePoints(stops.length), path = routeSvg(points);
  const stages = chosen.stages.map(({ stage, total, answered }) =>
    `<span><b>${stage === "practice" ? "Práctica" : "Reto"}</b><small>${answered} de ${total} respondidas</small></span>`).join("");
  const action = `<button type="button" class="primary map-action" data-action="go-stop" data-id="${e(topic.id)}">${chosen.current ? "Continuar misión" : chosen.finished || info.passed ? "Practicar de nuevo" : "Iniciar misión"}${icon("arrow")}</button>`;
  return `<div class="shell campaign"><header class="campaign-header">
    <div class="campaign-title"><p class="chapter">${e(subject.name)} <span aria-hidden="true">/</span> ${e(term.name)}</p><h1 id="map-title">Camino de aventura</h1>
      <p>Elige la misión que quieras estudiar y avanza a tu ritmo.</p></div>
    <div class="campaign-progress"><div><b>Ruta del parcial</b><span>${map.done} de ${stops.length} misiones superadas</span></div>
      <progress max="${stops.length || 1}" value="${map.done}" aria-label="Misiones superadas de ${e(term.name)}"></progress>
      ${termPicker(subject, term)}<button type="button" class="secondary" data-action="map-subject">Mapa de la materia</button><button type="button" class="primary" data-action="continue-subject" data-id="${e(subject.id)}">Continuar aventura</button></div></header>
    <div class="map-notice-trainings"><span aria-hidden="true">${icon("spark")}</span><span>${map.recommended ? `<b>${map.recommended}</b> ${map.recommended === 1 ? "entrenamiento recomendado" : "entrenamientos recomendados"}` : "Sin entrenamientos recomendados por ahora"}</span><button type="button" class="plain" data-action="go-board">Ver tablón ${icon("arrow")}</button></div>
    <div class="campaign-layout"><section class="map-frame" aria-label="Mapa del capítulo"><div class="map-canvas" role="group" aria-label="Ruta con ${stops.length} misiones y el guardián del parcial">
      <svg class="map-route-svg" viewBox="0 0 1000 667" preserveAspectRatio="none" aria-hidden="true"><path class="map-route-shadow" d="${path}"/><path class="map-route-stroke" d="${path}"/></svg>
      ${stops.map((stop, i) => stopButton(stop, i, points[i], i === chosen.index)).join("")}<button type="button" class="map-boss" data-action="bosses" data-mode="golem" aria-label="Abrir el desafío del Gólem del parcial"><span class="map-boss-art">${landmark(0, true)}</span><span><b>Jefe del parcial</b><small>${golemText(term, map.golem)}</small></span></button>
      <span class="map-companions" aria-hidden="true" style="--node-x:${(points[chosen.index].x * 100).toFixed(2)}%;--node-y:${(points[chosen.index].y * 100).toFixed(2)}%"><img src="${avatar}" alt="">${lokiPortrait("idle")}</span>
    </div><div class="map-legend" aria-label="Estados de las paradas"><span><i class="legend-check">✓</i> Superada</span><span><i class="legend-current">◆</i> En curso</span><span><i class="legend-available">1</i> Disponible</span><span><i class="legend-reinforcement">•</i> Refuerzo pendiente</span></div></section>
    <aside class="map-detail" aria-live="polite" aria-labelledby="map-stop-title"><p class="map-kicker">PARADA ${chosen.index + 1} DE ${stops.length}</p><h2 id="map-stop-title">${e(topic.name)}</h2>
      <p class="map-status ${info.passed ? "status-green" : chosen.current ? "status-purple" : "status-gold"}">${info.passed ? "Misión superada" : chosen.finished ? "Actividades terminadas" : chosen.current ? "Aventura en curso" : "Parada disponible · sin empezar"}${info.difficulty ? " · Requiere entrenamiento" : info.mastered ? " · Dominado" : ""}</p>
      ${mission ? `<div class="map-attempt"><b>${info.reviewing ? "Avance del repaso" : "Avance del intento"}</b><span>${info.result.answered} de ${info.result.total} respondidas</span><progress max="${info.result.total || 1}" value="${info.result.answered}" aria-label="Preguntas respondidas en este intento"></progress>
        <span>${info.result.rightCount} de ${info.result.total} correctas · Meta: ${info.result.goal} aciertos</span><div class="map-phases">${stages}</div></div>` : '<p class="map-without-attempt">Todavía no hay un intento guardado para esta parada.</p>'}
      ${starsBlock(info.stars)}
      <div class="map-data"><div><small>Dominio estimado</small><b>${e(info.knowledge)}</b></div><div><small>Preguntas evaluadas en el historial</small><b>${info.covered} de ${topic.questions.length} preguntas</b></div><div><small>Experiencia de la misión</small><b>${chosen.xp} XP</b></div></div>
      ${chosen.concepts.length ? `<div class="map-pending"><b>Conceptos pendientes en este intento</b><p>${chosen.concepts.map(e).join(" · ")}</p></div>` : chosen.toReinforce ? '<p class="map-reinforcement">Esta misión conserva respuestas pendientes que puedes reforzar.</p>' : ""}
      ${action}${info.difficulty || info.review ? `<button type="button" class="secondary map-action" data-action="train-topic" data-id="${e(topic.id)}">Entrenar habilidad ${icon("spark")}</button>` : ""}<button type="button" class="plain map-secondary" data-action="bosses" data-mode="golem">Enfrentarse al jefe ${icon("arrow")}</button>
    </aside></div>
    <section class="map-trainings" id="board-training" aria-labelledby="title-trainings" tabindex="-1"><div class="board-header"><span class="board-emblem" aria-hidden="true">${icon("spark")}</span><div><p class="map-kicker">EL TABLÓN DE LOKI</p><h2 id="title-trainings">Todas las misiones</h2></div><span class="board-count">${map.board.length} misiones</span></div>
      <details class="board-all"><summary>¿Cómo se calculan el avance y el dominio?</summary>
        <p>El avance cuenta las preguntas que ya revisaste en este intento, incluidas las recuperadas en el refuerzo. Para superar la misión necesitas acertar al menos el ${passPercent} %.</p>
        <p>El dominio se estima a partir de tus respuestas en el tema, con un mínimo de 3 preguntas distintas. Los aciertos con ayuda cuentan la mitad y las respuestas recientes pesan más.</p></details>
      ${subject.terms.length > 1 ? `<label class="board-filter">Parcial <select id="filter-trainings"><option value="">Todos los parciales</option>${subject.terms.map(c => `<option value="${e(c.id)}">${e(c.name)}</option>`).join("")}</select></label>` : ""}
      <ul class="board-list board-list-complete">${map.board.map(boardRow).join("")}</ul><p class="board-no-filter" hidden>No hay misiones en este parcial.</p>
    </section></div>`;
}
