// Pieces around the open mission: route, stages, feedback, selector, pause and saved attempts. They only draw what they receive.
import { escape as e } from "./dialogs.mjs";
import { translation } from "../models/translations.mjs";
import { pendingOf, missionResult } from "../models/missions.mjs";
import { button, icon, feedback as feedbackHtml, stageTitles } from "./question-view.mjs";
import { picturesHtml } from "./pictures-view.mjs";

export const translated = html => html ? `<div class="translation" lang="es">${html}</div>` : "";

export const subjectTitle = (subject, term) => `${e(subject.name)}<span aria-hidden="true">/</span><span class="sr-only">, </span>${e(term.name)}`;
export const topicTitle = (topic, translate) =>
  `${e(topic.name)}${translate && translation(topic)?.name ? `<span class="translation translation-title" lang="es">${e(translation(topic).name)}</span>` : ""}`;
export const routeButton = ({ term, topic, next, passed }) =>
  `${icon("compass")}<span><b>Parada ${term.topics.indexOf(topic) + 1} de ${term.topics.length}</b>
    <small>${passed ? "Misión superada" : "Misión en curso"}${next ? ` · Siguiente: ${e(next.name)}` : ""}</small></span>
    <span class="route-link">Mapa ${icon("arrow")}</span>`;

const stageIcons = { lesson: "book", practice: "compass", challenge: "flag", reinforcement: "spark" };
export const stageBar = (stages, shown) => stages.map(stage =>
  `<button type="button" data-action="stage-${stage}" ${stage === shown ? 'aria-current="step"' : ""}>
      ${icon(stageIcons[stage])}${stageTitles[stage]}</button>`).join("");
export const translationButton = (action, on) =>
  `<button type="button" class="secondary translation-control" data-action="${action}" aria-pressed="${on}">${on ? "Ocultar traducción" : "Traducir al español"}</button>`;

export function feedback({ question, record, state, translate, visuals }) {
  if (!state) return "";
  const checked = state === "correct" || state === "incorrect";
  return feedbackHtml(question, state, translate, record.draft) + (checked ? picturesHtml(question.explanationPictures, visuals, translate) : "");
}

function missionOption({ topic, mission, passed, current }, index) {
  const result = mission && missionResult(mission);
  const state = passed ? "Superada" : mission && mission.stage !== "summary" ? mission.paused ? "En pausa" : "En curso" : "Disponible";
  return `<button type="button" class="selector-mission ${current ? "selector-mission-current" : ""}" data-action="change-topic" data-id="${e(topic.id)}" ${current ? 'aria-current="true"' : ""}>
        <span class="selector-mission-number">${index + 1}</span><span class="selector-mission-text"><b>${e(topic.name)}</b><small>${state}${mission ? ` · ${result.answered} de ${result.total} respondidas · ${result.rightCount} correctas` : " · Sin empezar"}</small></span>
        <span class="selector-mission-progress">${icon(passed ? "check" : "arrow")}</span>
        ${mission ? `<progress max="${result.total || 1}" value="${Math.min(result.answered, result.total)}" aria-label="Respuestas de ${e(topic.name)}"></progress>` : ""}</button>`;
}
export const missionSelector = groups => `<p>Elige cualquier misión para estudiar y vuelve cuando quieras a las que tengas en curso.</p>${groups.map(({ subject, term, missions }) =>
  `<section class="mission-group"><h3>${e(subject)} · ${e(term)}</h3><div class="mission-list selector-missions">${missions.map(missionOption).join("")}</div></section>`).join("")}`;

export const pauseDialog = hasAttempts => `<p>Cuando vuelvas, podrás seguir desde aquí.</p><div class="backup-actions">
    ${button("resume", "Continuar misión", "primary", "arrow")}
    ${button("backup", "Copia de progreso")}
    ${hasAttempts ? button("attempts", "Intentos guardados") : ""}</div>`;
export const attemptsDialog = attempts => `<p>El intento actual también queda guardado al cambiar.</p>
    <div class="mission-list">${attempts.map((mission, i) => {
    const total = mission.phases.practice.length + mission.phases.challenge.length;
    return `<button type="button" class="secondary" data-action="resume-attempt" data-id="${i}">
      Intento ${i + 1} · ${total - pendingOf(mission).length} de ${total} resueltas</button>`;
  }).join("")}</div>`;
