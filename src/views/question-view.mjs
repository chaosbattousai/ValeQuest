import { escape as e } from "./dialogs.mjs";
import { supplementOf, solution } from "../models/exercises.mjs";
import { translation, optionText } from "../models/translations.mjs";
import { illustrationsHtml, picturesHtml } from "./pictures-view.mjs";
import { coinsText } from "../models/coins.mjs";

export const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const button = (action, text, cssClass = "secondary", figure = "") =>
  `<button type="button" class="${cssClass}" data-action="${action}">${figure ? icon(figure) : ""}${e(text)}</button>`;

export function coinPurse(gold) {
  const level = [20, 100, 400].filter(threshold => gold >= threshold).length;
  return `<svg class="purse-gold" data-level="${level}" viewBox="0 0 64 56" aria-hidden="true">
    <g class="purse-gold-bag"><use href="#i-purse-gold"/></g>
    ${gold > 0 ? '<use href="#i-coin" x="42" y="33" width="18" height="18"/>' : ""}
    ${level >= 2 ? '<use href="#i-coin" x="35" y="41" width="14" height="14"/>' : ""}
  </svg>`;
}

export const stageTitles = { lesson: "Lección", practice: "Práctica", challenge: "Reto", reinforcement: "Refuerzo" };
const typeTitles = {
  "single_choice": "Opción múltiple",
  "multiple_choice": "Selección múltiple",
  "true_false": "Verdadero o falso",
  written: "Respuesta escrita",
  match: "Unir",
  classify: "Clasificar",
  order: "Ordenar"
};

const inSpanish = text => text ? `<p class="translation" lang="es">${e(text)}</p>` : "";

export function lesson(topic, translate = false, resources = null) {
  const topicTranslation = translate ? translation(topic) : null;
  return `<div id="text-lesson">
    <h2 id="title-scene" tabindex="-1">Antes de partir</h2>
    <p class="lead">${e(topic.summary)}</p>
    ${inSpanish(topicTranslation?.summary)}
    <div class="callout">${topic.exampleHtml}</div>
    ${topicTranslation?.exampleHtml ? `<div class="translation" lang="es">${topicTranslation.exampleHtml}</div>` : ""}
    ${picturesHtml(topic.pictures, resources, translate)}
  </div>
  <div class="footer-actions">
    ${button("concept", "Lección completa", "secondary", "book")}
    ${button("stage-practice", "Empezar práctica", "primary", "arrow")}
  </div>`;
}

export function questionScreen({ question, card, stage, index, ids, mission, next, translate = false, resources = null }) {
  return `
    <div class="question-meta">
      <span>${stageTitles[stage]} · ${index + 1} de ${ids.length} · ${typeTitles[question.type]}</span>
      <ol class="mission-track" aria-label="Progreso de esta etapa">
        ${ids.map((id, i) => `<li ${i === index ? 'aria-current="step"' : ""} ${mission.questions[id].solved ? 'class="done"' : ""}>
          <span class="sr-only">Pregunta ${i + 1}${mission.questions[id].solved ? ", resuelta" : ""}</span></li>`).join("")}
      </ol>
    </div>
    <div id="text-question">
      ${question.instruction ? `<p class="question-instruction" id="instruction-question">${e(question.instruction)}</p>` : ""}
      ${question.context ? `<p class="question-context" id="context-question">${e(question.context)}</p>` : ""}
      <h2 id="title-scene" tabindex="-1" ${question.instruction || question.context ? `aria-describedby="${[question.instruction && "instruction-question", question.context && "context-question"].filter(Boolean).join(" ")}"` : ""}>${e(question.statement)}</h2>
      ${inSpanish(translate ? translation(question)?.statement : null)}
      ${illustrationsHtml(question.illustrations, resources)}
      ${picturesHtml(question.pictures, resources, translate)}
    </div>
    <form id="exercise" class="exercise" aria-labelledby="title-scene">
      ${controls(question, card, "", translate, resources)}
    </form>
    <div id="feedback" aria-live="polite" aria-atomic="true"></div>
    <div class="footer-actions">
      ${button("previous", "Anterior", "plain", "back")}
      <div class="forward">
        <button class="primary" type="submit" form="exercise">${icon("check")}Revisar</button>
        ${button("next", next, "secondary", "arrow")}
      </div>
    </div>`;
}

const check = (a, b) => a === b ? " checked" : "";
const select = (a, b) => a === b ? " selected" : "";

export function controls(question, card, prefix = "", translate = false, resources = null) {
  const { type, items, options } = question;
  const { draft, order } = card;
  if (type === "single_choice" || type === "multiple_choice" || type === "true_false") {
    const list = type === "true_false"
      ? [{ id: true, text: "Verdadero" }, { id: false, text: "Falso" }]
      : order.options.map(id => options.find(candidate => candidate.id === id));
    return `<fieldset class="options"><legend class="sr-only">${type === "multiple_choice" ? "Elige todas las respuestas correctas" : "Elige una respuesta"}</legend>
      ${list.map(({ id, text }) => `<label class="option">
        <input type="${type === "multiple_choice" ? "checkbox" : "radio"}" name="option" value="${e(id)}"${type === "multiple_choice" ? (draft?.includes(id) ? " checked" : "") : check(id, draft)}>
        <span>${e(text)}${translate && optionText(question, id) ? `<span class="translation translation-option" lang="es">${e(optionText(question, id))}</span>` : ""}</span></label>${picturesHtml(options?.find(o => o.id === id)?.pictures, resources, translate)}`).join("")}
    </fieldset>`;
  }
  if (type === "written") {
    return `<label class="write">Tu respuesta
      <input type="text" name="written" value="${e(typeof draft === "string" ? draft : "")}" autocomplete="off" spellcheck="false" maxlength="500">
    </label>`;
  }
  if (type === "order") {
    return `<p class="question-note" id="${prefix}instruction-order">Toca las fichas en orden. Para quitar una, selecciónala en «Tu orden».</p>
      <div class="order-columns" id="${prefix}board-cards" aria-describedby="${prefix}instruction-order">${orderBoard(question, card, prefix)}</div>`;
  }
  return `<fieldset><legend class="sr-only">${type === "match" ? "Une cada fila con su respuesta" : "Elige una categoría para cada fila"}</legend>
    ${order.items.map(id => {
      const item = items.find(candidate => candidate.id === id);
      return `<div class="assignment">
        <label for="${prefix}row-${e(id)}">${e(item.text)}</label>
        <select id="${prefix}row-${e(id)}" name="${e(id)}" aria-describedby="${prefix}revision-${e(id)}">
          <option value="">Elige una opción</option>
          ${order.options.map(optionId => {
            const option = options.find(candidate => candidate.id === optionId);
            return `<option value="${e(optionId)}"${select(optionId, draft?.[id])}>${e(option.text)}</option>`;
          }).join("")}</select>
        <span class="row-result" id="${prefix}revision-${e(id)}" data-row="${e(id)}" hidden></span>
      </div>`;
    }).join("")}
  </fieldset>`;
}

export function orderBoard({ items }, { order, draft }, prefix = "") {
  const chosen = Array.isArray(draft) ? draft : [];
  const label = id => items.find(card => card.id === id)?.text ?? "";
  const cards = (ids, action) => ids.map((id, i) => {
    const add = action === "add-card";
    const text = add ? label(id) : `${i + 1}. ${label(id)}`;
    const aria = add ? "" : ` aria-label="Quitar: ${e(text)}"`;
    return `<button type="button" class="secondary" data-action="${prefix}${action}" data-card="${e(id)}"${aria}
      ${add && chosen.includes(id) ? "disabled" : ""}>${e(text)}</button>`;
  }).join("");
  return `<section class="order-box" aria-label="Fichas disponibles">
    <h3>Fichas disponibles</h3><div class="order-tiles">${cards(order.items, "add-card")}</div>
  </section><section class="order-box built" aria-label="Tu orden">
    <h3>Tu orden</h3><div class="order-tiles">${chosen.length ? cards(chosen, "remove-card") : '<span class="order-empty">Elige la primera ficha.</span>'}</div>
  </section>`;
}

export function solutionText(question, translate = false, resources = null) {
  const keys = solution(question);
  const answers = keys.length === 1 ? `<p><b>${e(keys[0])}</b></p>` :
    `<ul>${keys.map(key => `<li>${e(key)}</li>`).join("")}</ul>`;
  const ids = question.type === "single_choice" ? [question.answer.optionId]
    : question.type === "multiple_choice" ? question.answer.optionIds : [];
  const translatedKeys = ids.map(id => optionText(question, id)).filter(Boolean);
  const answerTranslated = translatedKeys.length ? `<div class="translation" lang="es"><b>${translatedKeys.map(e).join(" · ")}</b></div>` : "";
  return `${answers}${translate ? answerTranslated : ""}<p>${e(question.explanation)}</p>${translate ? inSpanish(translation(question)?.explanation) : ""}${picturesHtml(question.explanationPictures, resources, translate)}`;
}

export function translatedSolutionText(question) {
  const ids = question.type === "single_choice" ? [question.answer.optionId]
    : question.type === "multiple_choice" ? question.answer.optionIds : [];
  const keys = ids.map(id => optionText(question, id)).filter(Boolean);
  return keys.length || translation(question)?.explanation
    ? `<div class="translation" lang="es">${keys.length ? `<b>${keys.map(e).join(" · ")}</b>` : ""}${translation(question)?.explanation ? `<p>${e(translation(question).explanation)}</p>` : ""}</div>` : "";
}

export function feedback(question, status, translate = false, answer = null) {
  const messages = {
    empty: ["Falta responder", "Elige o escribe una respuesta y vuelve a revisar."],
    incomplete: ["Faltan elementos", "Completa las fichas o las filas que quedan."],
    correct: ["¡Bien hecho!", supplementOf(question, answer) ?? question.explanation],
    incorrect: ["Vamos a revisarlo", question.hints[0]]
  };
  const [title, detail] = messages[status];
  const show = status === "incorrect" && question.showSolutionOnMiss;
  return `<div class="feedback" data-status="${status}">
    <strong>${title}</strong>
    ${show ? solutionText(question, translate) : `<p>${e(detail)}</p>`}
    ${translate && status === "correct" ? inSpanish(translation(question)?.explanation) : ""}
    ${translate && status === "incorrect" && !show ? inSpanish(translation(question)?.hints?.[0]) : ""}
  </div>`;
}

export function summary(mission, pending, hasHistory, result, next) {
  const total = mission.phases.practice.length + mission.phases.challenge.length;
  const solved = total - pending.length;
  const concepts = [...new Set(pending)];
  return `<h2 id="title-scene" tabindex="-1">Fin de la misión</h2>
    <div class="summary-stats"><strong>${solved} de ${total}</strong><span>preguntas resueltas</span></div>
    ${mission.reviewGold ? `<p>Repaso completado: +${coinsText(mission.reviewGold)}.</p>` : ""}
    <p>${result.passed ? "¡Meta alcanzada!" : `Meta para avanzar: ${result.goal} de ${total}. Te faltan ${result.goal - result.rightCount}.`}</p>
    <p>${pending.length
      ? `Te quedan ${pending.length} ${pending.length === 1 ? "pregunta pendiente" : "preguntas pendientes"}. Puedes practicar de nuevo para demostrar lo que aprendiste.`
      : "¡Superaste la práctica y el reto con Loki!"}</p>
    ${concepts.length ? `<div class="callout"><b>Conceptos por reforzar</b><ul>${concepts.map(name => `<li>${e(name)}</li>`).join("")}</ul></div>` : ""}
    <p class="storage-message" id="notice-reinforcement" role="status" hidden></p>
    <div class="footer-actions">
      ${button("missions", "Elegir tema", "plain", "back")}
      <div class="forward">
        ${result.passed && next ? button("continue-campaign", "Continuar aventura", "primary", "arrow") : ""}
        ${button("map", "Ver mapa", "secondary", "compass")}
        ${hasHistory ? button("attempts", "Intentos guardados", "plain") : ""}
        ${button("other", "Nuevo desafío", pending.length ? "secondary" : "primary", "arrow")}
        ${pending.length ? button("reinforce", "Practicar de nuevo", "primary", "compass") : ""}
      </div>
    </div>`;
}
