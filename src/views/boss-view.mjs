// Screens of a boss fight before and during it: the challenge room, the battle and its dialogs. They only draw what they receive.
import { escape as e } from "./dialogs.mjs";
import { sceneHtml, restingPoses, whoAttacks } from "./battle-scene.mjs";
import { rulesOf } from "../models/game-rules.mjs";
import { coinsText } from "../models/coins.mjs";
import { collectionArt, challengeTitle } from "./sheet-view.mjs";
import { button, controls, icon, solutionText } from "./question-view.mjs";
import { finalBossCardHtml, golemCardsHtml } from "./boss-cards-view.mjs";

export function challengeRoom({ subject, term, terms, mode, active, others, dragonState, golemState, availableTopics, rules, topicReward, backLabel, art, lokiPortrait }) {
  const options = subject.terms.map(({ id }) =>
    `<label><input type="checkbox" name="term-exam" value="${e(id)}" ${id === term.id ? "checked" : ""}> ${e(terms[id].name)}</label>`).join("");
  const askedTopics = term.topics.filter(t => t.questions.some(p => p.inExams !== false)).length;
  return `<header class="rpg-hero challenges-cover"><div class="shell header-rpg">
    <div><p class="chapter">${e(subject.name)} · ${e(term.name)}</p>
      <h1 id="title-rpg" tabindex="-1">Sala de desafíos</h1>
      <p>Cada acierto le quita vida al jefe y cada error te quita un corazón. El Dragón guarda las soluciones para el final.</p></div>${button("back-to-rpg", backLabel, "secondary-dark", "back")}</div></header>
    <div class="shell room-challenges">
      ${active ? `<div class="challenge-resume"><div><b>${e(challengeTitle(active.type, subject))} en pausa</b><p>${active.index} de ${active.questions.length} respuestas registradas</p></div>
        ${button("resume-exam", "Continuar simulacro", "primary", "arrow")}</div>` : ""}
      ${others.map(({ attempt, index }) => `<div class="challenge-resume"><div><b>${e(challengeTitle(attempt.type, subject))} en pausa</b>
        <p>${attempt.index} de ${attempt.questions.length} respuestas registradas · Otro intento sincronizado</p></div>
        <button type="button" class="secondary" data-action="resume-alternative" data-id="${index}">Continuar este intento</button></div>`).join("")}
      <div class="challenges-grid">
        ${mode === "dragon"
          ? finalBossCardHtml({ subject, nameOf: id => terms[id].name, status: dragonState,
            active: Boolean(active), art: art.dragon, name: subject.finalBoss.name, options, maxQuestions: rules.maxQuestions })
          : golemCardsHtml({ term, status: golemState,
            eligible: availableTopics, fullGold: rules.bossReward, goldPerTopic: topicReward, byTopic: rules.questionsPerTopic,
            maxQuestions: rules.maxQuestions, evaluatedTopics: askedTopics, active: Boolean(active), art: art.golem })}
      </div>
      <footer class="room-footer"><span>${lokiPortrait("encourage")}<span><b>Loki</b> · Tómate tu tiempo. Estoy contigo.</span></span>
        ${button("history-exams", "Historial de simulacros", "secondary", "book")}</footer>
    </div>`;
}

const encouragement = attempt => attempt.fight ? "Cada intento te ayuda a aprender." : "Lee con calma. Las soluciones estarán al final.";

function turnNotice(status, attacker, boss) {
  const { previous, animated } = status;
  if (!previous) return "";
  if (animated?.final) return "¡Golpe final! Vale, Loki y Haru atacan juntos.";
  if (status.health.remaining === 0) return previous.correct ? "¡Bien! Ganas 1 de cobre y sumas para tus estrellas." : "Esta no salió, pero la victoria ya es tuya.";
  if (previous.correct) return `¡${attacker.name} ataca! El ${boss} pierde vida.`;
  return previous.reinforcement ? "" : `El ${boss} contraatacó: tus corazones bajan.`;
}

// The turn-based scene. `status` comes from battleStatus.
function battleScene({ attempt, status, phaseName, battle, creature }) {
  const id = attempt.type === "dragon" ? "dragon" : "golem";
  const notice = turnNotice(status, whoAttacks(battle.team, attempt.index - 1), creature.shortName);
  return `<div class="shell scene-wrapper">${sceneHtml({ creature: id, creatureName: creature.name, shortName: creature.shortName, team: battle.team,
    phase: status.phase, phaseLabel: phaseName,
    question: { number: attempt.index + 1, total: attempt.questions.length, answered: attempt.index },
    health: status.before.health, hearts: status.before.hearts, notice, blow: status.hit || (notice ? "boss" : ""), poses: restingPoses(status.before.health) })}</div>`;
}
// What the animation of the last turn needs.
export function turnAnimation({ attempt, status, battle }) {
  const { previous, animated, health, hearts } = status;
  return { attacker: whoAttacks(battle.team, attempt.index - 1).id, right: Boolean(previous?.correct), withoutDamage: Boolean(previous && !previous.correct && previous.reinforcement),
    final: Boolean(animated?.final), after: { health, hearts }, rest: restingPoses(health) };
}

// Attempts from before hearts existed keep their simple header.
const plainHeader = ({ attempt, status, phaseName, art, creature }) => `<header class="rpg-hero encounter-cover"><div class="shell header-rpg">
    <div><p class="chapter">${e(phaseName)}</p>
      <h1 id="title-rpg" tabindex="-1">${e(attempt.fight || attempt.type === "dragon" ? creature.name : challengeTitle(attempt.type))}</h1>
      <label class="meter-rpg global-rpg"><span>Pregunta ${attempt.index + 1} de ${attempt.questions.length}</span>
        <progress max="${attempt.questions.length}" value="${attempt.index}" aria-label="Preguntas respondidas"></progress></label></div>
    <div class="encounter-art" data-phase="${status.phase}">${attempt.type === "dragon" ? `<img src="${art.dragon}" alt="">` : art.golem ? `<img src="${art.golem}" alt="">` : collectionArt("castle")}</div></div></header>`;
const plainSide = ({ attempt, saveNotice, lokiPortrait }) => `<aside class="loki-challenge">${lokiPortrait("idle")}<div><b>Loki</b><p>${attempt.fight ? "Cada intento te ayuda a aprender." : "Lee con calma. Las soluciones estarán al final."}</p>
        <p id="notice-save-exam" role="status">${e(saveNotice)}</p></div></aside>`;

// With victory secured the player chooses: finish and collect, or go on for more coins and stars.
const victoryChoice = ({ attempt, status, playerName }) => `<section class="challenge-rpg decision-fight" aria-labelledby="title-decision">
        <h2 id="title-decision">¡Combate ganado!</h2>
        <p>Ya conseguiste el ${rulesOf(attempt).winPercent} % de aciertos, ${e(playerName)}. Puedes terminar ahora y quedarte con tu premio, o seguir luchando:
          cada acierto te da 1 moneda de cobre y puedes ganar más estrellas.</p>
        <p class="decision-summary">Quedan ${attempt.questions.length - attempt.index} preguntas${status.copper === null ? "" : ` · Llevas ${coinsText(status.copper)} en este combate`}.</p>
        <div class="backup-actions">${button("pause-exam", "Pausar", "secondary", "pause")}
          ${button("finish-fight", "Terminar el combate", "secondary", "flag")}${button("continue-fight", "Seguir luchando", "primary", "arrow")}</div>
      </section>`;

// `review` is the previous question when it was missed in a golem fight.
const questionForm = ({ attempt, status, record, question, review }) => `<form class="exercise challenge-rpg" id="form-exam" aria-labelledby="statement-exam">
        ${review ? `<div role="status"><b>Repasemos la pregunta anterior</b>${solutionText(review)}</div>` : ""}
        ${record.reinforcement ? "<p>Pregunta de refuerzo</p>" : ""}
        ${question.instruction ? `<p class="question-instruction">${e(question.instruction)}</p>` : ""}
        ${question.context ? `<p class="question-context">${e(question.context)}</p>` : ""}
        <h2 id="statement-exam">${e(question.statement)}</h2><div id="controls-exam">${controls(question, { order: { options: record.options, items: record.items ?? [] }, draft: record.draft ?? null }, "exam-")}</div>
        <p id="notice-exam" role="status"></p><div class="backup-actions">
          ${button("pause-exam", "Pausar", "secondary", "pause")}
          ${status.secured ? button("finish-fight", "Terminar el combate", "secondary", "flag") : ""}
          <button type="submit" class="primary">${attempt.index + 1 === attempt.questions.length ? "Entregar simulacro" : status.withHearts ? "Atacar" : "Responder y continuar"} ${icon("arrow")}</button></div>
      </form>`;

export function battleScreen({ attempt, status, record, question, review, termName, art, battle, creature, playerName, saveNotice, lokiPortrait }) {
  const phaseName = attempt.fight ? creature.phases[status.phase] : record.phase ?? termName;
  const header = status.withHearts ? battleScene({ attempt, status, phaseName, battle, creature }) : plainHeader({ attempt, status, phaseName, art, creature });
  const footer = status.withHearts
    ? `<p class="scene-grade">${encouragement(attempt)} <span id="notice-save-exam" role="status">${e(saveNotice)}</span></p>`
    : plainSide({ attempt, saveNotice, lokiPortrait });
  return `${header}
    <div class="shell encounter-body${status.withHearts ? " scene-body" : ""}">
      ${status.secured && !attempt.following ? victoryChoice({ attempt, status, playerName }) : questionForm({ attempt, status, record, question, review })}
      ${footer}
    </div>`;
}

export const pauseDialog = saved => `<p>${saved ? "Tu respuesta y el orden de las preguntas están guardados. Puedes cerrar la aplicación y continuar después."
  : "Descarga una copia antes de cerrar para conservar este intento y tu respuesta."}</p>
    <div class="backup-actions">${button("resume-exam", "Continuar", "primary")}
    ${button("exam-home", "Ir al inicio")}
    ${button("export", "Descargar copia")}
    ${button("confirm-abandon", "Abandonar intento")}</div>`;
export const abandonDialog = () => `<p>El intento actual quedará sin nota. Los resultados anteriores se conservan.</p>
    <div class="backup-actions">${button("pause-exam", "Volver")}${button("abandon-exam", "Abandonar intento", "primary")}</div>`;
export const lockedDialog = type => type === "dragon"
  ? "<p>El Dragón se desbloquea al vencer el gólem completo de cada parcial. Vuelve al mapa y sigue por ahí.</p>"
  : "<p>El gólem completo se desbloquea al superar todas las misiones del parcial. Vuelve al mapa y practica las que faltan, o prueba el gólem de temas elegidos.</p>";
