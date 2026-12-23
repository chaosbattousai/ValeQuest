// Cards of the challenge room: the Golem (whole and of chosen topics) and the Dragon, with their locks.
import { escape as e } from "./dialogs.mjs";
import { coinsText } from "../models/coins.mjs";
import { collectionArt } from "./sheet-view.mjs";
import { button } from "./question-view.mjs";

const artOf = (art, alternate) => art ? `<img src="${e(art)}" alt="">` : collectionArt(alternate);
const plural = (n, one, several) => n === 1 ? one : several;

export function golemCardsHtml({ term, status, eligible, fullGold, goldPerTopic, maxQuestions, byTopic = 3, evaluatedTopics, active, art }) {
  const total = term.topics.length;
  const passed = total - status.pending.length;
  const lock = status.can || !status.pending.length ? "" : `<div class="challenge-lock" role="status">
      <p><b>${plural(status.pending.length, "Te falta 1 misión", `Te faltan ${status.pending.length} misiones`)}</b> para enfrentarlo. Puedes hacerlas en el orden que quieras:</p>
      <ul>${status.pending.map(topic => `<li><button type="button" class="plain" data-action="change-topic" data-id="${e(topic.id)}">${e(topic.name)}</button></li>`).join("")}</ul></div>`;
  const action = active || !status.can || !evaluatedTopics ? ""
    : button("start-boss", status.beaten ? "Volver a desafiar" : "Desafiar al jefe", "primary", "flag");
  const complete = `<section class="challenge-card challenge-term"><div class="challenge-art">${artOf(art, "castle")}</div>
    <div class="challenge-text"><p class="rpg-eyebrow">${e(term.name)}</p><h2>${e(term.boss.name)}</h2>
      <p>Pide haber superado todas las misiones del parcial. Hasta ${byTopic} preguntas distintas por tema, con refuerzo cuando sea posible. Máximo ${maxQuestions} en total.</p>
      <div class="challenge-preparation"><span>Misiones superadas <b>${passed} / ${total}</b></span>
        <progress max="${total || 1}" value="${passed}" aria-label="Misiones superadas"></progress></div>
      ${lock}${action}</div></section>`;
  const cells = eligible.map(topic => `<label><input type="checkbox" name="topic-chosen" value="${e(topic.id)}"> ${e(topic.name)}</label>`).join("");
  const chosen = `<section class="challenge-card challenge-chosen"><div class="challenge-art">${artOf(art, "castle")}</div>
    <div class="challenge-text"><p class="rpg-eyebrow">${e(term.name)}</p><h2>Gólem de temas elegidos</h2>
      <p>Elige los temas que quieres enfrentar. Cada tema nuevo paga ${e(coinsText(goldPerTopic))} la primera vez, y el gólem completo paga ${e(coinsText(fullGold))}; completar todo siempre conviene. Este desafío no desbloquea al Dragón.</p>
      ${eligible.length ? `<fieldset class="challenge-terms"><legend>Temas con misión superada</legend>${cells}</fieldset>
        <p id="notice-topics-chosen" role="status"></p>${active || !evaluatedTopics ? "" : button("start-boss-chosen", "Desafiar con estos temas", "secondary", "flag")}`
        : "<p>Supera la misión de al menos un tema para poder elegirlo.</p>"}</div></section>`;
  return complete + chosen;
}

export function finalBossCardHtml({ subject, nameOf, status, active, art, name, options, maxQuestions = 60 }) {
  const names = status.missing.map(id => `<li>${e(nameOf(id))}</li>`).join("");
  const body = status.can
    ? (active ? "" : `<fieldset class="challenge-terms"><legend>Parciales a evaluar</legend>${options}</fieldset>
        <p id="notice-selection" role="status"></p>${button("start-dragon", "Enfrentar al Dragón", "primary", "flag")}`)
    : `<div class="challenge-lock" role="status"><p><b>El Dragón espera al final del camino.</b> Vence al gólem completo de ${plural(status.missing.length, "este parcial", "estos parciales")}:</p>
        <ul>${names}</ul></div>`;
  return `<section class="challenge-card challenge-dragon"><div class="challenge-art"><img src="${e(art)}" alt=""></div>
    <div class="challenge-text"><p class="rpg-eyebrow">${e(subject.name)} · SIMULACRO ACUMULATIVO</p><h2>${e(name)}</h2>
      <p>${subject.terms.length === 1 ? "Por ahora hay un solo parcial disponible." : "Combina temas de los parciales seleccionados."}
        Cubre todos los temas de los parciales que elijas, con al menos una pregunta de cada uno, y hasta ${maxQuestions} preguntas (el tope sube solo si hay más de ${maxQuestions} temas).</p>
      ${body}</div></section>`;
}
