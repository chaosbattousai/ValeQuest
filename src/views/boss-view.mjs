// Screens of a boss fight before and during it: the challenge room, the battle and its dialogs. They only draw what they receive.
import { escapar as e } from "./dialogs.mjs";
import { escenaHtml, posesEnReposo, quienAtaca } from "./battle-scene.mjs";
import { rulesOf } from "../models/game-rules.mjs";
import { textoMonedas } from "../models/coins.mjs";
import { arteColeccion, tituloDesafio } from "./sheet-view.mjs";
import { boton, controles, icono, textoSolucion } from "./question-view.mjs";
import { htmlTarjetaDragon, htmlTarjetasGolem } from "./boss-cards-view.mjs";

export function challengeRoom({ subject, term, terms, mode, active, others, dragonState, golemState, availableTopics, rules, topicReward, backLabel, art, lokiPortrait }) {
  const options = subject.capitulos.map(({ id }) =>
    `<label><input type="checkbox" name="parcial-examen" value="${e(id)}" ${id === term.id ? "checked" : ""}> ${e(terms[id].nombre)}</label>`).join("");
  const askedTopics = term.temas.filter(t => t.preguntas.some(p => p.aptaParaSimulacro !== false)).length;
  return `<header class="rpg-hero desafios-portada"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(subject.nombre)} · ${e(term.nombre)}</p>
      <h1 id="titulo-rpg" tabindex="-1">Sala de desafíos</h1>
      <p>Cada acierto le quita vida al jefe y cada error te quita un corazón. El Dragón guarda las soluciones para el final.</p></div>${boton("volver-rpg", backLabel, "secundario-oscuro", "back")}</div></header>
    <div class="shell sala-desafios">
      ${active ? `<div class="desafio-reanudar"><div><b>${e(tituloDesafio(active.tipo, subject))} en pausa</b><p>${active.indice} de ${active.preguntas.length} respuestas registradas</p></div>
        ${boton("reanudar-simulacro", "Continuar simulacro", "primary", "arrow")}</div>` : ""}
      ${others.map(({ attempt, index }) => `<div class="desafio-reanudar"><div><b>${e(tituloDesafio(attempt.tipo, subject))} en pausa</b>
        <p>${attempt.indice} de ${attempt.preguntas.length} respuestas registradas · Otro intento sincronizado</p></div>
        <button type="button" class="secondary" data-action="reanudar-alternativo" data-id="${index}">Continuar este intento</button></div>`).join("")}
      <div class="desafios-grid">
        ${mode === "dragon"
          ? htmlTarjetaDragon({ materia: subject, nombreDe: id => terms[id].nombre, estado: dragonState,
            activo: Boolean(active), arte: art.dragon, nombre: subject.finalBoss.name, opciones: options, maximoPreguntas: rules.maxQuestions })
          : htmlTarjetasGolem({ capitulo: term, estado: golemState,
            elegibles: availableTopics, oroCompleto: rules.bossReward, oroPorTema: topicReward, porTema: rules.questionsPerTopic,
            maximoPreguntas: rules.maxQuestions, temasEvaluados: askedTopics, activo: Boolean(active), arte: art.golem })}
      </div>
      <footer class="sala-pie"><span>${lokiPortrait("encourage")}<span><b>Loki</b> · Tómate tu tiempo. Estoy contigo.</span></span>
        ${boton("historial-simulacros", "Historial de simulacros", "secondary", "book")}</footer>
    </div>`;
}

const encouragement = attempt => attempt.combate ? "Cada intento te ayuda a aprender." : "Lee con calma. Las soluciones estarán al final.";

function turnNotice(status, attacker, boss) {
  const { previous, animated } = status;
  if (!previous) return "";
  if (animated?.final) return "¡Golpe final! Vale, Loki y Haru atacan juntos.";
  if (status.health.restante === 0) return previous.correcta ? "¡Bien! Ganas 1 de cobre y sumas para tus estrellas." : "Esta no salió, pero la victoria ya es tuya.";
  if (previous.correcta) return `¡${attacker.nombre} ataca! El ${boss} pierde vida.`;
  return previous.refuerzo ? "" : `El ${boss} contraatacó: tus corazones bajan.`;
}

// The turn-based scene. `status` comes from battleStatus.
function battleScene({ attempt, status, phaseName, battle, creature }) {
  const id = attempt.tipo === "dragon" ? "dragon" : "golem";
  const notice = turnNotice(status, quienAtaca(battle.equipo, attempt.indice - 1), creature.shortName);
  return `<div class="shell escena-envoltura">${escenaHtml({ criatura: id, nombreCriatura: creature.name, nombreCorto: creature.shortName, equipo: battle.equipo,
    fase: status.phase, etiquetaFase: phaseName,
    pregunta: { numero: attempt.indice + 1, total: attempt.preguntas.length, respondidas: attempt.indice },
    vida: status.before.health, corazones: status.before.hearts, aviso: notice, golpe: status.hit || (notice ? "jefe" : ""), poses: posesEnReposo(status.before.health) })}</div>`;
}
// What the animation of the last turn needs.
export function turnAnimation({ attempt, status, battle }) {
  const { previous, animated, health, hearts } = status;
  return { atacante: quienAtaca(battle.equipo, attempt.indice - 1).id, acierto: Boolean(previous?.correcta), sinDano: Boolean(previous && !previous.correcta && previous.refuerzo),
    final: Boolean(animated?.final), despues: { vida: health, corazones: hearts }, reposo: posesEnReposo(health) };
}

// Attempts from before hearts existed keep their simple header.
const plainHeader = ({ attempt, status, phaseName, art, creature }) => `<header class="rpg-hero encuentro-portada"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(phaseName)}</p>
      <h1 id="titulo-rpg" tabindex="-1">${e(attempt.combate || attempt.tipo === "dragon" ? creature.name : tituloDesafio(attempt.tipo))}</h1>
      <label class="medidor-rpg global-rpg"><span>Pregunta ${attempt.indice + 1} de ${attempt.preguntas.length}</span>
        <progress max="${attempt.preguntas.length}" value="${attempt.indice}" aria-label="Preguntas respondidas"></progress></label></div>
    <div class="encuentro-arte" data-fase="${status.phase}">${attempt.tipo === "dragon" ? `<img src="${art.dragon}" alt="">` : art.golem ? `<img src="${art.golem}" alt="">` : arteColeccion("castle")}</div></div></header>`;
const plainSide = ({ attempt, saveNotice, lokiPortrait }) => `<aside class="loki-desafio">${lokiPortrait("idle")}<div><b>Loki</b><p>${attempt.combate ? "Cada intento te ayuda a aprender." : "Lee con calma. Las soluciones estarán al final."}</p>
        <p id="aviso-guardado-examen" role="status">${e(saveNotice)}</p></div></aside>`;

// With victory secured the player chooses: finish and collect, or go on for more coins and stars.
const victoryChoice = ({ attempt, status, playerName }) => `<section class="reto-rpg decision-combate" aria-labelledby="titulo-decision">
        <h2 id="titulo-decision">¡Combate ganado!</h2>
        <p>Ya conseguiste el ${rulesOf(attempt).winPercent} % de aciertos, ${e(playerName)}. Puedes terminar ahora y quedarte con tu premio, o seguir luchando:
          cada acierto te da 1 moneda de cobre y puedes ganar más estrellas.</p>
        <p class="decision-resumen">Quedan ${attempt.preguntas.length - attempt.indice} preguntas${status.copper === null ? "" : ` · Llevas ${textoMonedas(status.copper)} en este combate`}.</p>
        <div class="backup-actions">${boton("pausar-simulacro", "Pausar", "secondary", "pause")}
          ${boton("terminar-combate", "Terminar el combate", "secondary", "flag")}${boton("seguir-combate", "Seguir luchando", "primary", "arrow")}</div>
      </section>`;

// `review` is the previous question when it was missed in a golem fight.
const questionForm = ({ attempt, status, record, question, review }) => `<form class="exercise reto-rpg" id="formulario-examen" aria-labelledby="enunciado-examen">
        ${review ? `<div role="status"><b>Repasemos la pregunta anterior</b>${textoSolucion(review)}</div>` : ""}
        ${record.refuerzo ? "<p>Pregunta de refuerzo</p>" : ""}
        ${question.instruccion ? `<p class="question-instruction">${e(question.instruccion)}</p>` : ""}
        ${question.contexto ? `<p class="question-context">${e(question.contexto)}</p>` : ""}
        <h2 id="enunciado-examen">${e(question.enunciado)}</h2><div id="controles-examen">${controles(question, { orden: { opciones: record.opciones, elementos: record.elementos ?? [] }, borrador: record.borrador ?? null }, "examen-")}</div>
        <p id="aviso-examen" role="status"></p><div class="backup-actions">
          ${boton("pausar-simulacro", "Pausar", "secondary", "pause")}
          ${status.secured ? boton("terminar-combate", "Terminar el combate", "secondary", "flag") : ""}
          <button type="submit" class="primary">${attempt.indice + 1 === attempt.preguntas.length ? "Entregar simulacro" : status.withHearts ? "Atacar" : "Responder y continuar"} ${icono("arrow")}</button></div>
      </form>`;

export function battleScreen({ attempt, status, record, question, review, termName, art, battle, creature, playerName, saveNotice, lokiPortrait }) {
  const phaseName = attempt.combate ? creature.phases[status.phase] : record.fase ?? termName;
  const header = status.withHearts ? battleScene({ attempt, status, phaseName, battle, creature }) : plainHeader({ attempt, status, phaseName, art, creature });
  const footer = status.withHearts
    ? `<p class="escena-nota">${encouragement(attempt)} <span id="aviso-guardado-examen" role="status">${e(saveNotice)}</span></p>`
    : plainSide({ attempt, saveNotice, lokiPortrait });
  return `${header}
    <div class="shell encuentro-cuerpo${status.withHearts ? " escena-cuerpo" : ""}">
      ${status.secured && !attempt.siguiendo ? victoryChoice({ attempt, status, playerName }) : questionForm({ attempt, status, record, question, review })}
      ${footer}
    </div>`;
}

export const pauseDialog = saved => `<p>${saved ? "Tu respuesta y el orden de las preguntas están guardados. Puedes cerrar la aplicación y continuar después."
  : "Descarga una copia antes de cerrar para conservar este intento y tu respuesta."}</p>
    <div class="backup-actions">${boton("reanudar-simulacro", "Continuar", "primary")}
    ${boton("simulacro-inicio", "Ir al inicio")}
    ${boton("exportar", "Descargar copia")}
    ${boton("confirmar-abandono", "Abandonar intento")}</div>`;
export const abandonDialog = () => `<p>El intento actual quedará sin nota. Los resultados anteriores se conservan.</p>
    <div class="backup-actions">${boton("pausar-simulacro", "Volver")}${boton("abandonar-simulacro", "Abandonar intento", "primary")}</div>`;
export const lockedDialog = type => type === "dragon"
  ? "<p>El Dragón se desbloquea al vencer el gólem completo de cada parcial. Vuelve al mapa y sigue por ahí.</p>"
  : "<p>El gólem completo se desbloquea al superar todas las misiones del parcial. Vuelve al mapa y practica las que faltan, o prueba el gólem de temas elegidos.</p>";
