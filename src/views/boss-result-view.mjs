// Screens after a boss fight: victory, defeat, detailed result and history. They only draw what they receive.
import { escape as e } from "./dialogs.mjs";
import { attemptScore, copperOf, questionOf } from "../models/boss-attempt.mjs";
import { allowsTranslation, translation } from "../models/translations.mjs";
import { rulesOf } from "../models/game-rules.mjs";
import { coinsText } from "../models/coins.mjs";
import { challengeTitle } from "./sheet-view.mjs";
import { button, icon, solutionText, translatedSolutionText } from "./question-view.mjs";

const starsHtml = n => `<span class="stars-ending" role="img" aria-label="${n} de 3 estrellas">${[1, 2, 3].map(i => `<i data-full="${i <= n}">★</i>`).join("")}</span>`;

export function victoryScreen({ attempt, creature, subject, firstWin }) {
  const { golem, right, total } = attemptScore(attempt);
  const copper = copperOf(attempt);
  const rewards = [attempt.xpEarned ? `${attempt.xpEarned} XP` : "", copper ? `Monedas del combate: ${coinsText(copper)}` : "",
    firstWin ? `Premio por derrotar al ${creature.name} por primera vez: ${coinsText(firstWin.count)}` : ""].filter(Boolean);
  return `<header class="rpg-hero challenges-cover hero-compact"><div class="shell header-rpg">
    <div><p class="chapter">${e(creature.name)} · ${e(subject.name)}</p><h1 id="title-rpg" tabindex="-1">¡Victoria!</h1></div></div></header>
    <div class="shell ending-body"><section class="ending-fight" data-ending="victory">
      <div class="group-scene" data-group="victory" role="img" aria-label="Vale, Loki y Haru celebran juntos"></div>
      <div class="ending-text"><h2>¡Derrotaron al ${e(creature.name)}!</h2>
        <p>${right} de ${total} aciertos${golem ? ` ${starsHtml(golem.stars)}` : ""}</p>
        ${attempt.early ? `<p>Terminaste al asegurar el ${rulesOf(attempt).winPercent} %. Si pelean hasta el final, pueden ganar más estrellas.</p>` : ""}
        ${rewards.length ? `<ul class="ending-rewards">${rewards.map(text => `<li>${e(text)}</li>`).join("")}</ul>` : ""}
        <div class="backup-actions">${button("see-result", "Ver mi resultado", "primary", "arrow")}${button("map-challenge", "Volver al mapa", "secondary", "back")}</div></div>
    </section></div>`;
}

export function defeatScreen({ attempt, creature, subject }) {
  const failedTopics = new Set(attempt.questions.filter(p => !p.correct).map(p => p.topicId)).size;
  return `<header class="rpg-hero challenges-cover hero-compact"><div class="shell header-rpg">
    <div><p class="chapter">${e(creature.name)} · ${e(subject.name)}</p><h1 id="title-rpg" tabindex="-1">Descansemos un momento</h1></div></div></header>
    <div class="shell ending-body"><section class="ending-fight" data-ending="fall">
      <div class="group-scene" data-group="defeat" role="img" aria-label="Vale, Loki y Haru descansan agotados"></div>
      <div class="ending-text"><h2>El ${e(creature.name)} ganó esta ronda</h2>
        <p>Respondiste ${attempt.index} preguntas. Todo lo que ganaste se queda contigo, y lo que falló te dice qué reforzar.</p>
        <p class="ending-question">¿Qué hacemos ahora?</p></div>
      <div class="ending-options">
        <article class="ending-option"><div class="group-scene" data-group="continue" role="img" aria-label="El equipo se prepara para otra ronda"></div>
          <h3>¡Sí, otra vez!</h3><p>Los tres se recuperan y empiezas con preguntas nuevas.</p>${button("fight-again", "¡Sí, otra vez!", "primary", "flag")}</article>
        <article class="ending-option"><div class="group-scene" data-group="retreat" role="img" aria-label="El equipo se va a estudiar con sus libros"></div>
          <h3>Primero voy a estudiar</h3><p>Loki te lleva a repasar ${failedTopics === 1 ? "el tema que falló" : "los temas que fallaron"}.</p>${button("study-after-fight", "Primero voy a estudiar", "secondary", "book")}</article>
      </div>
      <p class="ending-link">${button("see-result", "Ver mi resultado", "plain", "arrow")}</p>
    </section></div>`;
}

// `topics` maps a topic id to its data; `best` is the best golem result; `attemptNumber` is 0 when it is not in the history.
export function resultScreen({ attempt, subject, terms, topics, best, attemptNumber, justFinished, playerName, lokiPortrait }) {
  const { golem, right, total, passed } = attemptScore(attempt);
  const missed = attempt.questions.filter(p => !p.correct);
  const concepts = [...new Set(missed.map(p =>
    terms[p.termId].concepts.find(c => c.id === questionOf(terms, p)?.conceptId)?.name).filter(Boolean))];
  const reviewTopics = [...new Set(missed.map(p => p.topicId))];
  const solutions = attempt.questions.map(record => {
    const question = questionOf(terms, record);
    const translated = allowsTranslation(terms[record.termId], "review") && translation(question);
    return `<li><details><summary><span class="mark-answer" data-right="${record.correct}">${record.correct ? "Correcta" : "Para repasar"}</span>
      ${e(question.statement)}</summary><div>${solutionText(question, false, terms[record.termId].pictureResources)}${translated ? `<div class="translation-result" hidden><div class="translation" lang="es">${e(translation(question).statement)}</div>${translatedSolutionText(question)}</div>` : ""}</div></details></li>`;
  }).join("");
  return `<header class="rpg-hero challenges-cover"><div class="shell header-rpg">
    <div><p class="chapter">${e(challengeTitle(attempt.type, subject))} · ${e(subject.name)}</p>
      <h1 id="title-rpg" tabindex="-1">${attempt.fallen ? "Te quedaste sin corazones" : attempt.fight ? "Resultado del combate" : "Resultado del simulacro"}</h1></div>
    ${button(justFinished ? "map-challenge" : "history-exams", justFinished ? "Volver al mapa" : "Volver al historial", "secondary-dark", "back")}</div></header>
    <div class="shell result-body">
      <section class="result-summary" data-passed="${passed}"><div class="result-grade"><small>${attempt.fight ? "Aciertos iniciales" : "Nota del simulacro"}</small>
        <strong>${Math.round(right * 100 / total)} %</strong><span>${right} de ${total} correctas</span></div>
        <div><h2>${passed ? "¡Desafío superado!" : attempt.fallen ? "Esta vez ganó el jefe" : "Ya tienes una ruta de repaso"}</h2>
          <p>${passed ? `Bien hecho, ${e(playerName)}. Puedes revisar cómo resolviste cada pregunta.`
            : attempt.fallen ? `Respondiste ${attempt.index} preguntas y todo lo que ganaste se queda contigo. Revisa lo que falló y vuelve a intentarlo: saldrán preguntas nuevas.`
              : "Revisa las soluciones y practica estos temas antes de volver a intentarlo."}</p>
          ${attempt.fallen ? button("bosses", "Volver a intentar", "primary", "flag") : ""}
          <p>${e(attempt.selection.map(id => terms[id]?.name).filter(Boolean).join(" · "))}
            ${attemptNumber > 0 ? ` · Intento ${attemptNumber} · ${e(new Date(attempt.date).toLocaleDateString("is-EC"))}` : ""}</p></div>
        ${!golem && attempt.xpEarned !== undefined ? `<p>${attempt.xpEarned} XP · ${coinsText(copperOf(attempt))}${attempt.bonusGold ? " (incluye el premio semanal del Dragón)" : ""}</p>` : ""}
        ${lokiPortrait(passed ? "celebrate" : "encourage", { className: passed && justFinished ? "loki-result loki-celebration" : "loki-result" })}</section>
      ${golem ? `<section class="result-review"><h2>Tu aventura por temas</h2>
        <p>${golem.stars ? `${golem.stars} de 3 estrellas · ` : ""}${attempt.xpEarned ?? 0} XP · ${coinsText((attempt.xpEarned ?? 0) / 10 + (attempt.repeatedCopper ?? 0))} · ${golem.correctReinforcements} aciertos de refuerzo</p>
        <ul>${golem.byTopic.map(t => `<li>${e(topics.get(t.id)?.topic.name ?? t.id)}: ${t.correctCount} de ${t.total} correctas en preguntas iniciales</li>`).join("")}</ul>
        ${attempt.insufficient?.length ? `<p>Faltan preguntas en: ${attempt.insufficient.map(t => `${e(topics.get(t.topicId)?.topic.name ?? t.topicId)} (${t.available} disponibles)`).join(" · ")}.</p>` : ""}
        <p>Mejor resultado: ${Math.round(best.ratio * 100)} % · ${best.stars} estrellas</p></section>` : ""}
      ${attempt.coverage ? `<p>Temas cubiertos: ${attempt.coverage.covered} de ${attempt.coverage.topics}.${attempt.reducedCoverage ? ` Por el límite de preguntas no entraron todas las de cada tema.` : ""}</p>`
        : attempt.reducedCoverage ? `<p>El límite de ${rulesOf(attempt).maxQuestions} preguntas redujo la cobertura. Se evaluaron
        ${new Set(attempt.questions.map(p => p.topicId)).size} de ${attempt.selection.reduce((n, id) => n + (terms[id]?.topics.length ?? 0), 0)} temas.</p>` : ""}
      <section class="result-review"><h2>Conceptos para reforzar</h2>
        <p>${concepts.length ? concepts.map(e).join(" · ") : "Ninguno en este intento."}</p>
        <div class="backup-actions">${reviewTopics.map((id, i) => `<button type="button" class="${i ? "secondary" : "primary"}" data-action="change-topic" data-id="${e(id)}">Repasar ${e(topics.get(id).topic.name)}</button>`).join("")}
          ${button("bosses", "Sala de desafíos")}${button("history-exams", "Ver historial", "plain", "book")}</div></section>
      <section class="result-solutions"><h2>Revisión razonada</h2>${attempt.selection.some(id => allowsTranslation(terms[id], "review")) ? '<button type="button" class="secondary" data-action="toggle-translation-result" aria-pressed="false">Traducir al español</button>' : ""}<ol>${solutions}</ol></section>
    </div>`;
}

export function historyScreen({ attempts, topics }) {
  const rows = attempts.map((attempt, i) => {
    const { right, total } = attemptScore(attempt);
    return `<li><button type="button" data-action="result-exam" data-id="${i}" class="history-attempt">
      <span>${e(challengeTitle(attempt.type, topics.get(attempt.questions[0].topicId)?.subject))}<small>${e(topics.get(attempt.questions[0].topicId)?.subject.name ?? "")} · ${e(new Date(attempt.date).toLocaleDateString("is-EC"))} · Intento ${i + 1}</small></span>
      <b>${right} / ${total}${attempt.fallen ? " · cayó" : ""}</b>${icon("arrow")}</button></li>`;
  }).reverse().join("");
  return `<header class="rpg-hero challenges-cover"><div class="shell header-rpg">
    <div><h1 id="title-rpg" tabindex="-1">Historial de simulacros</h1></div>
    ${button("bosses", "Volver", "secondary-dark", "back")}</div></header>
    <div class="shell result-body"><section class="result-solutions">
    ${rows ? `<ol class="history-list">${rows}</ol>` : "<p>Tus resultados aparecerán aquí cuando termines un simulacro.</p>"}</section></div>`;
}
