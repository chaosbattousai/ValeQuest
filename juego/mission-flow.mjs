// How a mission moves forward: stages, attempts, training and review. No screen or storage here.
// `game` is the saved game; these functions change it and the caller saves it.
import { askable } from "./content-model.mjs";
import { conceptosParaRepaso } from "./dominio.mjs";
import { crearMision, pendientesDe, prepararRefuerzo, registrarRevision, temaSuperado } from "./misiones.mjs";
import { evaluarTema } from "./recomendaciones.mjs";

export function currentExercise(mission, bank) {
  const stage = mission.etapa;
  if (stage === "refuerzo") {
    const { ejercicios, indice } = mission.refuerzo;
    const { baseId, preguntaId, ficha } = ejercicios[indice];
    return { pregunta: bank.get(preguntaId), baseId, ficha, etapa: stage, indice, mision: mission, ids: ejercicios.map(item => item.baseId) };
  }
  const ids = mission.fases[stage];
  if (!ids) return null;
  const indice = mission.indices[stage];
  return { pregunta: bank.get(ids[indice]), ficha: mission.preguntas[ids[indice]], etapa: stage, ids, indice, mision: mission };
}

const hasChallenge = mission => mission.fases.reto.length > 0;
const lastStage = mission => hasChallenge(mission) ? "reto" : "practica";
export const visibleStages = mission => ["leccion", "practica", ...(hasChallenge(mission) ? ["reto"] : []),
  ...(mission.refuerzo && !mission.refuerzo.finalizado ? ["refuerzo"] : [])];
export const shownStage = mission => mission.etapa === "resumen" ? lastStage(mission) : mission.etapa;
export function nextLabel(mission, { etapa, ids, indice }) {
  if (indice + 1 < ids.length) return "Siguiente";
  return etapa === "practica" && hasChallenge(mission) ? "Ir al reto" : "Ver resumen";
}

// `step` is 1 or -1.
export function moveMission(mission, step) {
  const stage = mission.etapa;
  if (stage === "resumen") mission.etapa = lastStage(mission);
  else if (stage === "refuerzo") {
    const { ejercicios, indice } = mission.refuerzo, next = indice + step;
    if (next >= 0 && next < ejercicios.length) mission.refuerzo.indice = next;
    else {
      if (step > 0) mission.refuerzo.finalizado = true;
      mission.etapa = "resumen";
    }
  } else if (!mission.fases[stage]) mission.etapa = "practica";
  else {
    const next = mission.indices[stage] + step;
    if (next >= 0 && next < mission.fases[stage].length) mission.indices[stage] = next;
    else if (step < 0) mission.etapa = stage === "reto" ? "practica" : "leccion";
    else mission.etapa = stage === "practica" && hasChallenge(mission) ? "reto" : "resumen";
  }
}

export function topicPassed(game, topic) {
  return temaSuperado(topic, [game.misiones[topic.id], ...(game.historial[topic.id] ?? [])].filter(Boolean));
}
// Pending questions that were answered wrong at least once.
export const missedQuestions = mission => mission
  ? pendientesDe(mission).filter(id => mission.preguntas[id]?.revisiones.some(r => r.estado === "incorrecta")) : [];

export function openMission(game, { materia, capitulo, tema }, now = Date.now()) {
  const mission = game.misiones[tema.id] ?? crearMision(tema, [], Math.random, (capitulo.prioridades ?? []).map(p => p.conceptoId));
  game.misiones[tema.id] = mission;
  game.temaActivo = tema.id;
  (game.preferencias.sesionesMateria ??= {})[materia.id] = { temaId: tema.id, actualizado: now };
  return mission;
}

// Marks the answer of the open exercise and gives its XP once.
export function checkAnswer(game, mission, { pregunta, ficha, baseId }, evaluation) {
  registrarRevision(mission, pregunta, ficha, evaluation, baseId);
  // A variant of a question already recovered in the mission credits that question, not extra XP for the variant.
  const rewardId = baseId && mission.preguntas[pregunta.id]?.acertada ? baseId : pregunta.id;
  if (ficha.acertada && !game.xpIds.includes(rewardId)) game.xpIds.push(rewardId);
}

// Returns false when nothing can be reinforced yet.
export function startReinforcement(mission, bank, now = Date.now()) {
  const round = mission.refuerzo;
  if (round && !round.finalizado && mission.preguntas[round.ejercicios[round.indice].baseId].acertada) {
    const pending = exercise => !mission.preguntas[exercise.baseId].acertada;
    const following = round.ejercicios.findIndex((exercise, i) => i > round.indice && pending(exercise));
    const index = following >= 0 ? following : round.ejercicios.findIndex(pending);
    if (index >= 0) round.indice = index;
    else round.finalizado = true;
  }
  if (!prepararRefuerzo(mission, bank, now, Math.random, null)) return false;
  mission.etapa = "refuerzo";
  return true;
}

const archive = (game, topicId) => { if (game.misiones[topicId]) (game.historial[topicId] ??= []).push(game.misiones[topicId]); };

// Free training of a topic, first what is weak. An unfinished one continues.
export function startTraining(game, topic, evidence, now = Date.now()) {
  const current = game.misiones[topic.id];
  if (current?.entrenamientoLibre && current.etapa !== "resumen") return;
  const samples = evidence.filter(d => d.temaId === topic.id);
  const { conceptos } = evaluarTema(samples);
  archive(game, topic.id);
  const mission = crearMision(topic, samples.map(d => d.preguntaId), Math.random, conceptos);
  mission.entrenamientoLibre = true;
  mission.etapa = "practica";
  game.misiones[topic.id] = mission;
  if (conceptos.length) (game.preferencias.repasos ??= {})[conceptos[0]] = now;
}
const dueConcepts = (game, evidence, now) => conceptosParaRepaso(evidence, game.preferencias.repasos ?? {}, now);
export const reviewDue = (game, evidence, now = Date.now()) => dueConcepts(game, evidence, now).length > 0;
// Spaced review of the first concept that is due. Returns its topic entry, or null.
export function startReview(game, topics, evidence, now = Date.now()) {
  const askedIn = concept => evidence.find(d => d.conceptoId === concept && askable(topics.get(d.temaId).tema).some(p => p.conceptoId === concept));
  const concept = dueConcepts(game, evidence, now).find(askedIn);
  if (!concept) return null;
  const entry = topics.get(askedIn(concept).temaId), { tema } = entry;
  archive(game, tema.id);
  const mission = crearMision({ ...tema, preguntas: tema.preguntas.filter(p => p.conceptoId === concept) },
    evidence.map(d => d.preguntaId), Math.random, [concept]);
  mission.repaso = true;
  game.misiones[tema.id] = mission;
  (game.preferencias.repasos ??= {})[concept] = now;
  return entry;
}
// A new attempt with other questions, first the concepts marked in school grades.
export function startAnother(game, topic, termId) {
  const mission = game.misiones[topic.id];
  archive(game, topic.id);
  const priorities = [...new Set((game.notasReales ?? []).filter(grade => grade.capituloId === termId).flatMap(grade => grade.conceptos ?? []))];
  return game.misiones[topic.id] = crearMision(topic, [...mission.fases.practica, ...mission.fases.reto], Math.random, priorities);
}
export function swapAttempt(game, topicId, index) {
  const earlier = game.historial[topicId];
  if (!earlier?.[index]) return false;
  [game.misiones[topicId]] = earlier.splice(index, 1, game.misiones[topicId]);
  return true;
}

// Games saved before XP had its own list: every question answered right counts.
export function xpFromHistory(game, topicIds) {
  const earned = new Set();
  for (const topicId of topicIds) for (const mission of [game.misiones[topicId], ...(game.historial[topicId] ?? [])].filter(Boolean)) {
    for (const [id, record] of Object.entries(mission.preguntas)) if (record.revisiones.some(r => r.estado === "correcta")) earned.add(id);
    for (const round of [...mission.refuerzosAnteriores, mission.refuerzo].filter(Boolean)) {
      for (const exercise of round.ejercicios) if (exercise.ficha.acertada) earned.add(exercise.preguntaId);
    }
  }
  return [...earned];
}
// Games saved before each subject had its own session: the last topic opened, or the first one with a mission.
export function restoreSubjectSessions(game, subjects, topics) {
  const sessions = game.preferencias.sesionesMateria ??= {};
  for (const { id } of subjects) {
    if (sessions[id]) continue;
    const started = [...topics.values()].filter(entry => entry.materia.id === id && game.misiones[entry.tema.id]);
    const chosen = started.find(entry => entry.tema.id === game.temaActivo) ?? started[0];
    if (chosen) sessions[id] = { temaId: chosen.tema.id, actualizado: 0 };
  }
}
