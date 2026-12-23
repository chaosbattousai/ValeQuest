// Pieces around the open mission: route, stages, feedback, selector, pause and saved attempts. They only draw what they receive.
import { escapar as e } from "./dialogs.mjs";
import { traduccion } from "../models/translations.mjs";
import { pendientesDe, resultadoMision } from "../models/missions.mjs";
import { boton, icono, retroalimentacion, titulosEtapa } from "./question-view.mjs";
import { mostrarVisuales } from "./pictures-view.mjs";

export const translated = html => html ? `<div class="traduccion" lang="es">${html}</div>` : "";

export const subjectTitle = (subject, term) => `${e(subject.nombre)}<span aria-hidden="true">/</span><span class="sr-only">, </span>${e(term.nombre)}`;
export const topicTitle = (topic, translate) =>
  `${e(topic.nombre)}${translate && traduccion(topic)?.nombre ? `<span class="traduccion traduccion-titulo" lang="es">${e(traduccion(topic).nombre)}</span>` : ""}`;
export const routeButton = ({ term, topic, next, passed }) =>
  `${icono("compass")}<span><b>Parada ${term.temas.indexOf(topic) + 1} de ${term.temas.length}</b>
    <small>${passed ? "Misión superada" : "Misión en curso"}${next ? ` · Siguiente: ${e(next.nombre)}` : ""}</small></span>
    <span class="ruta-enlace">Mapa ${icono("arrow")}</span>`;

const stageIcons = { leccion: "book", practica: "compass", reto: "flag", refuerzo: "spark" };
export const stageBar = (stages, shown) => stages.map(stage =>
  `<button type="button" data-action="etapa-${stage}" ${stage === shown ? 'aria-current="step"' : ""}>
      ${icono(stageIcons[stage])}${titulosEtapa[stage]}</button>`).join("");
export const translationButton = (action, on) =>
  `<button type="button" class="secondary traduccion-control" data-action="${action}" aria-pressed="${on}">${on ? "Ocultar traducción" : "Traducir al español"}</button>`;

export function feedback({ question, record, state, translate, visuals }) {
  if (!state) return "";
  const checked = state === "correcta" || state === "incorrecta";
  return retroalimentacion(question, state, translate, record.borrador) + (checked ? mostrarVisuales(question.visualesExplicacion, visuals, translate) : "");
}

function missionOption({ topic, mission, passed, current }, index) {
  const result = mission && resultadoMision(mission);
  const state = passed ? "Superada" : mission && mission.etapa !== "resumen" ? mission.pausada ? "En pausa" : "En curso" : "Disponible";
  return `<button type="button" class="selector-mision ${current ? "selector-mision-actual" : ""}" data-action="cambiar-tema" data-id="${e(topic.id)}" ${current ? 'aria-current="true"' : ""}>
        <span class="selector-mision-numero">${index + 1}</span><span class="selector-mision-texto"><b>${e(topic.nombre)}</b><small>${state}${mission ? ` · ${result.respondidas} de ${result.total} respondidas · ${result.aciertos} correctas` : " · Sin empezar"}</small></span>
        <span class="selector-mision-progreso">${icono(passed ? "check" : "arrow")}</span>
        ${mission ? `<progress max="${result.total || 1}" value="${Math.min(result.respondidas, result.total)}" aria-label="Respuestas de ${e(topic.nombre)}"></progress>` : ""}</button>`;
}
export const missionSelector = groups => `<p>Elige cualquier misión para estudiar y vuelve cuando quieras a las que tengas en curso.</p>${groups.map(({ subject, term, missions }) =>
  `<section class="mission-group"><h3>${e(subject)} · ${e(term)}</h3><div class="mission-list selector-misiones">${missions.map(missionOption).join("")}</div></section>`).join("")}`;

export const pauseDialog = hasAttempts => `<p>Cuando vuelvas, podrás seguir desde aquí.</p><div class="backup-actions">
    ${boton("reanudar", "Continuar misión", "primary", "arrow")}
    ${boton("respaldo", "Copia de progreso")}
    ${hasAttempts ? boton("intentos", "Intentos guardados") : ""}</div>`;
export const attemptsDialog = attempts => `<p>El intento actual también queda guardado al cambiar.</p>
    <div class="mission-list">${attempts.map((mission, i) => {
    const total = mission.fases.practica.length + mission.fases.reto.length;
    return `<button type="button" class="secondary" data-action="retomar-intento" data-id="${i}">
      Intento ${i + 1} · ${total - pendientesDe(mission).length} de ${total} resueltas</button>`;
  }).join("")}</div>`;
