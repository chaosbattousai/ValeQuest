// Boss fights: how an attempt starts, advances, pauses and ends. No screen, storage or network here.
// `game` is the saved game; these functions change it and the caller saves it.
import { estadoDragon, estadoGolem, temasElegibles } from "./unlocks.mjs";
import { barajar, secuenciaDeOpciones } from "./exercises.mjs";
import { reaches, rulesForAttempt, rulesOf } from "./game-rules.mjs";
import { cerrarPorCaida, cerrarPorVictoria, elegirPreguntasTema, programarRefuerzo, proteccionJefe, repartirDragon, resultadoJefe,
  seleccionarJefe, vidasIniciales, vidasRestantes, victoriaAsegurada } from "./boss-rules.mjs";
import { registrarEncuentro, registrarLogrosDragon } from "./achievements.mjs";
import { idIntento } from "./missions.mjs";
import { premiarDragon, premiarRepeticiones } from "./rewards.mjs";

const usable = question => question.aptaParaSimulacro !== false;
const questionFormats = ["opcion-multiple", "verdadero-falso", "escrita", "unir", "clasificar", "ordenar"];

export const questionOf = (terms, record) =>
  terms[record.capituloId]?.temas.find(t => t.id === record.temaId)?.preguntas.find(p => p.id === record.id);
// `topics` maps a topic id to { materia, capitulo, tema }.
export const subjectIdOf = (attempt, topics) => attempt.materiaId ?? topics.get(attempt.preguntas[0]?.temaId)?.materia.id;

function newRecord(question, termId, topicId, phase) {
  const { opciones, elementos } = secuenciaDeOpciones(question);
  return { id: question.id, capituloId: termId, temaId: topicId, ...(phase ? { fase: phase } : {}), opciones, elementos,
    borrador: null, respuesta: null, correcta: null };
}

// The same locks the room shows, checked again before starting: hiding a button is not enough.
export function canChallenge({ type, subject, term, topicIds, passed, attempts, subjectOf }) {
  if (type === "dragon") return estadoDragon(subject, attempts, subjectOf).puede;
  if (!topicIds) return estadoGolem(term, passed, attempts).puede;
  const available = new Set(temasElegibles(term, passed).map(t => t.id));
  return topicIds.length > 0 && topicIds.every(id => available.has(id));
}

// Golem of a whole term, or of the chosen topics. Null when there is nothing to ask.
export function createGolemAttempt({ subjectId, term, topicIds = null }) {
  const scope = topicIds ? { ...term, temas: term.temas.filter(t => topicIds.includes(t.id)) } : term;
  const chosen = seleccionarJefe(scope, barajar, (question, topic) => newRecord(question, term.id, topic.id));
  if (!chosen.preguntas.length) return null;
  const attempt = { id: idIntento(), materiaId: subjectId, tipo: "jefe", seleccion: [term.id], ...chosen,
    indice: 0, combate: true, reglasEstrellas: 2, rules: rulesForAttempt(), ...(topicIds ? { temasElegidos: [...topicIds] } : {}) };
  attempt.vidas = vidasIniciales(attempt.preguntas);
  return attempt;
}

// Dragon: every topic of the chosen terms, varied formats, and questions other than the ones of the previous attempt.
export function createDragonAttempt({ subjectId, termIds, terms, previousAttempt }) {
  const previous = new Set(previousAttempt?.preguntas.map(p => p.id) ?? []);
  const usedFormats = new Set();
  const groupsByTerm = termIds.map(id => {
    const { nombre, temas } = terms[id];
    const frequency = Object.fromEntries(questionFormats.map(format => [format,
      temas.filter(topic => topic.preguntas.some(p => usable(p) && p.tipo === format)).length]));
    return barajar([...temas]).map(topic => {
      const bank = barajar(topic.preguntas.filter(usable));
      const wanted = questionFormats.filter(format => !usedFormats.has(format) && bank.some(p => p.tipo === format))
        .sort((a, b) => frequency[a] - frequency[b])[0];
      return elegirPreguntasTema(bank, previous, wanted).map(question => {
        usedFormats.add(question.tipo);
        return newRecord(question, id, topic.id, nombre);
      });
    });
  });
  const share = repartirDragon(groupsByTerm);
  const questions = share.preguntas.sort((a, b) => termIds.indexOf(a.capituloId) - termIds.indexOf(b.capituloId));
  if (termIds.length > 1) addMixedPhase(questions, { termIds, terms, limit: share.limite });
  if (!questions.length) return null;
  return { id: idIntento(), materiaId: subjectId, tipo: "dragon", seleccion: termIds, preguntas: questions, indice: 0, rules: rulesForAttempt(),
    coberturaReducida: share.reducida, cobertura: { temas: share.temas, cubiertos: share.cubiertos }, vidas: vidasIniciales(questions) };
}

// With several terms, one extra question of each while there is room.
function addMixedPhase(questions, { termIds, terms, limit }) {
  const used = new Set(questions.map(p => p.id));
  const concepts = new Set();
  for (const id of termIds) {
    if (questions.length >= limit) break;
    const [chosen] = barajar(terms[id].temas.flatMap(topic => topic.preguntas.map(question => ({ topic, question })))
      .filter(({ question }) => usable(question) && !used.has(question.id) && !concepts.has(question.conceptoId)));
    if (!chosen) continue;
    questions.push(newRecord(chosen.question, id, chosen.topic.id, "Fase mixta"));
    used.add(chosen.question.id);
    concepts.add(chosen.question.conceptoId);
  }
}

export function startAttempt(game, attempt) {
  game.simulacroActivo = attempt;
  registrarEncuentro(game, attempt, attempt.materiaId);
}

// Marks the current question and moves on. Returns the turn to animate and whether the fight is over.
export function answerQuestion(game, attempt, { evaluation, topic, now = new Date() }) {
  const record = attempt.preguntas[attempt.indice];
  const healthBefore = attempt.vidas > 0 ? proteccionJefe(attempt).restante : null;
  record.respuesta = record.borrador;
  record.correcta = evaluation.estado === "correcta";
  if (attempt.combate) {
    record.fecha = now.toISOString();
    if (record.correcta && !game.xpIds.includes(record.id)) {
      game.xpIds.push(record.id);
      attempt.xpGanada = (attempt.xpGanada ?? 0) + 10;
    } else if (record.correcta) attempt.cobreRepetido = (attempt.cobreRepetido ?? 0) + 1; // repeated: 1 copper at the end
    if (!record.correcta) programarRefuerzo(attempt, topic, (p, t) => newRecord(p, record.capituloId, t.id), barajar);
  }
  const turn = healthBefore === null ? null : { key: `${record.id}:${attempt.indice}`,
    final: healthBefore > 0 && proteccionJefe(attempt).restante === 0 };
  attempt.indice++;
  // Attempts from before hearts existed (no `vidas`) run to the last question.
  const fallen = attempt.vidas > 0 && vidasRestantes(attempt) === 0;
  if (fallen) cerrarPorCaida(attempt);
  return { turn, finished: fallen || attempt.indice === attempt.preguntas.length };
}

// Closes an attempt that was finished, lost, or ended once victory was certain: rewards and history.
export function closeAttempt(game, attempt, { subject, terms, subjectOf, achievements, now = new Date() }) {
  attempt.fecha = now.toISOString();
  if (attempt.tipo === "dragon") {
    // The Dragon pays at the end, so it does not reveal which answers were right.
    const right = attempt.preguntas.filter(p => p.correcta);
    attempt.cobreRepetido = right.filter(p => game.xpIds.includes(p.id)).length;
    const fresh = right.filter(p => !game.xpIds.includes(p.id)).map(p => p.id);
    game.xpIds.push(...fresh);
    attempt.xpGanada = fresh.length * 10;
    attempt.oroBono = premiarDragon(game, subject.id, attempt);
  }
  premiarRepeticiones(game, attempt);
  (game.simulacros ??= []).push(attempt);
  if (attempt.tipo === "dragon") registrarLogrosDragon(game, subject, terms, subjectOf, achievements);
  game.simulacroActivo = null;
}

// Only once victory is certain; only what was answered counts.
export function endWithVictory(attempt) {
  if (!attempt || !victoriaAsegurada(attempt)) return false;
  cerrarPorVictoria(attempt);
  return true;
}
export function keepFighting(attempt) {
  if (!attempt || !victoriaAsegurada(attempt)) return false;
  attempt.siguiendo = true;
  return true;
}

// One paused attempt per subject; a second one goes to the list of others.
export function pauseAttempt(game, subjectId) {
  const paused = game.simulacrosMateria ??= {};
  if (paused[subjectId]) (game.simulacrosAlternativos ??= []).push(paused[subjectId]);
  paused[subjectId] = game.simulacroActivo;
  game.simulacroActivo = null;
}
export function resumeAttempt(game, subjectId) {
  const paused = game.simulacrosMateria?.[subjectId];
  if (game.simulacroActivo || !paused) return false;
  game.simulacroActivo = paused;
  delete game.simulacrosMateria[subjectId];
  return true;
}
export function resumeOther(game, index) {
  if (game.simulacroActivo) return false;
  const [attempt] = game.simulacrosAlternativos.splice(index, 1);
  if (!attempt) return false;
  game.simulacroActivo = attempt;
  return true;
}
export function abandonAttempt(game, subjectOf) {
  const attempt = game.simulacroActivo;
  if (attempt) registrarEncuentro(game, attempt, subjectOf(attempt));
  if (attempt?.id) (game.simulacrosAbandonados ??= []).push(attempt.id);
  game.simulacroActivo = null;
}

const phaseOf = (attempt, phases) => attempt.combate ? Math.min(phases - 1,
  Math.floor(attempt.indice * phases / Math.max(1, attempt.preguntas.filter(p => !p.refuerzo).length))) : 0;

// What the fight looks like now. `turn` is the last one, when its animation is still due: then `before` holds the state it starts from.
// `phases` is how many the creature has.
export function battleStatus(attempt, turn = null, phases = 1) {
  const previous = attempt.indice > 0 ? attempt.preguntas[attempt.indice - 1] : null;
  const withHearts = attempt.vidas > 0;
  const animated = turn && previous && turn.key === `${previous.id}:${attempt.indice - 1}` ? turn : null;
  const status = { previous, withHearts, animated, phase: phaseOf(attempt, phases), secured: victoriaAsegurada(attempt),
    copper: attempt.combate ? (attempt.xpGanada ?? 0) / 10 + (attempt.cobreRepetido ?? 0) : null };
  if (!withHearts) return status;
  const health = proteccionJefe(attempt), hearts = { restantes: vidasRestantes(attempt), total: attempt.vidas };
  const hitBoss = previous?.correcta && !previous.refuerzo;
  // Reinforcement questions cost no hearts.
  const hitTeam = previous?.correcta === false && !previous.refuerzo;
  return { ...status, health, hearts, hit: !previous ? "" : previous.correcta ? "jefe" : previous.refuerzo ? "" : "vale", before: {
    health: animated && hitBoss ? { ...health, restante: Math.min(health.total, health.restante + 1) } : health,
    hearts: animated && hitTeam ? { ...hearts, restantes: Math.min(hearts.total, hearts.restantes + 1) } : hearts } };
}

// Score of a closed attempt. `golem` has the stars and topics; null for the Dragon and for older attempts.
export function attemptScore(attempt) {
  const golem = attempt.combate ? resultadoJefe(attempt) : null;
  const right = golem?.correctas ?? attempt.preguntas.filter(p => p.correcta).length;
  return { golem, right, total: golem?.total ?? attempt.previstas ?? attempt.preguntas.length,
    passed: golem?.victoria ?? (!attempt.caido && reaches(right, attempt.preguntas.length, rulesOf(attempt).winPercent)) };
}
// Best golem result among the attempts of the same term and kind (whole term, or chosen topics).
export function bestGolemScore(attempts, attempt) {
  return attempts.filter(i => i.combate && i.seleccion[0] === attempt.seleccion[0] && Boolean(i.temasElegidos) === Boolean(attempt.temasElegidos))
    .map(i => resultadoJefe(i)).sort((a, b) => b.estrellas - a.estrellas || b.proporcion - a.proporcion)[0] ?? attemptScore(attempt).golem;
}
export const copperOf = attempt => (attempt.xpGanada ?? 0) / 10 + (attempt.cobreRepetido ?? 0) + (attempt.oroBono ?? 0);
export const firstWinReward = (rewards, attempt) =>
  (rewards ?? []).find(p => p.id === `golem:${attempt.seleccion[0]}` && p.momento >= Date.parse(attempt.fecha));
