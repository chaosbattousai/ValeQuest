// What home and the map show about the progress: plain data, no HTML.
import { askable } from "./content-model.mjs";
import { estadoDragon, estadoGolem, golemCompletoVencido } from "./candados.mjs";
import { estrellasDeTema } from "./estrellas.mjs";
import { evidenciasDe } from "./evidencias.mjs";
import { contarRespondidas, cuentaParaCampana, pendientesDe, resultadoMision } from "./misiones.mjs";
import { missedQuestions } from "./mission-flow.mjs";
import { compararEntrenamientos, evaluarTema, prioridadEntrenamiento } from "./recomendaciones.mjs";

// Adventures already started, the latest first.
export function startedAdventures(game, subjects, topics) {
  const sessions = game.preferencias.sesionesMateria ?? {};
  return subjects.map(subject => {
    const id = sessions[subject.id]?.temaId, entry = topics.get(id), mission = game.misiones[id];
    if (!entry || !mission || entry.materia.id !== subject.id) return null;
    const boss = game.simulacrosMateria?.[subject.id], result = resultadoMision(mission);
    const finished = !boss && !mission.pausada && mission.etapa === "resumen";
    return { subject, term: entry.capitulo, topic: entry.tema, mission, boss, result, finished,
      toReinforce: finished && pendientesDe(mission).length > 0, date: sessions[subject.id].actualizado ?? 0 };
  }).filter(Boolean).sort((a, b) => b.date - a.date);
}
export const worldProgress = (subject, terms, passed) => {
  const own = subject.capitulos.map(({ id }) => terms[id]), missions = own.flatMap(term => term.temas);
  return { subject, terms: own.length, missions: missions.length, done: missions.filter(topic => passed(topic.id)).length };
};

export function subjectMap({ game, subject, terms, passed, subjectOf, chosen }) {
  const attempts = game.simulacros ?? [];
  const parts = subject.capitulos.map(({ id }) => {
    const term = terms[id];
    return { id, term, nombre: term.nombre, total: term.temas.length, superadas: term.temas.filter(topic => passed(topic.id)).length,
      estrellas: term.temas.reduce((sum, topic) => sum + estrellasDeTema(game, topic).estrellas, 0), estrellasMax: term.temas.length * 3,
      golemVencido: golemCompletoVencido(attempts, id), golem: estadoGolem(term, passed, game.simulacros) };
  });
  const valid = chosen === "dragon" || parts.some(part => part.id === chosen);
  return { parts, dragon: estadoDragon(subject, attempts, subjectOf),
    chosen: valid ? chosen : (parts.find(part => !part.golemVencido) ?? parts[0])?.id ?? "dragon" };
}

function topicProgress(game, topic, term, evidence, passed) {
  const mission = game.misiones[topic.id], missed = missedQuestions(mission).length;
  const samples = evidence.filter(d => d.temaId === topic.id);
  const info = evaluarTema(samples, missed);
  info.dominado &&= passed(topic.id); // mastered also needs the whole mission passed
  const suggested = (term.prioridades ?? []).some(p => askable(topic).some(q => q.conceptoId === p.conceptoId) && !samples.some(d => d.conceptoId === p.conceptoId));
  const prioridad = prioridadEntrenamiento(info, samples, missed);
  if (suggested && !info.dificultad) { prioridad.categoria = "Recomendación inicial"; prioridad.grupo = 2; }
  return { ...info, prioridad, suggested, passed: passed(topic.id), result: mission && resultadoMision(mission),
    reviewing: Boolean(mission && !cuentaParaCampana(mission, topic)), stars: estrellasDeTema(game, topic),
    covered: new Set(samples.map(d => d.preguntaId)).size };
}

// The map of a term: its stops, the chosen one in detail, and the training board of the whole subject. Null when the term is empty.
export function termMap({ game, subject, term, terms, topics, passed, chosenId }) {
  const evidence = evidenciasDe(game, topics);
  const board = subject.capitulos.flatMap(({ id }) => terms[id].temas.map(topic => {
    const info = topicProgress(game, topic, terms[id], evidence, passed);
    return { tema: topic, parcial: terms[id], info, prioridad: info.prioridad };
  }));
  const infoOf = new Map(board.map(row => [row.tema.id, row.info]));
  const stops = term.temas.map(topic => {
    const mission = game.misiones[topic.id], info = infoOf.get(topic.id);
    return { topic, info, finished: mission?.etapa === "resumen", current: Boolean(mission && !info.passed && mission.etapa !== "resumen") };
  });
  if (!stops.length) return null;
  const position = id => stops.findIndex(stop => stop.topic.id === id);
  const index = [position(chosenId), position(game.temaActivo), 0].find(i => i >= 0);
  const { topic, info } = stops[index], mission = game.misiones[topic.id];
  const concepts = missedQuestions(mission).map(id => topic.preguntas.find(p => p.id === id)?.conceptoId);
  const chosen = { topic, info, mission, index,
    current: Boolean(mission && mission.etapa !== "resumen" && (!info.passed || mission.entrenamientoLibre)),
    finished: mission?.etapa === "resumen", toReinforce: Boolean(mission && pendientesDe(mission).length && mission.etapa === "resumen"),
    stages: ["practica", "reto"].map(stage => ({ stage, total: mission?.fases[stage]?.length ?? 0, answered: mission ? contarRespondidas(mission, mission.fases[stage] ?? []) : 0 })),
    concepts: [...new Set(concepts.map(id => term.conceptos.find(c => c.id === id)?.nombre).filter(Boolean))],
    xp: (game.xpIds ?? []).filter(id => topic.preguntas.some(p => p.id === id)).length * 10 };
  return { subject, term, stops, chosen, done: stops.filter(stop => stop.info.passed).length, board: board.sort(compararEntrenamientos),
    recommended: board.filter(({ info: i }) => i.dificultad || i.repaso || i.suggested).length, golem: estadoGolem(term, passed, game.simulacros) };
}

// Topics of the character sheet that need work, at most five.
export function topicsToReinforce(game, topics) {
  const evidence = evidenciasDe(game, topics);
  return [...topics.values()].map(entry => entry.tema)
    .filter(topic => evaluarTema(evidence.filter(d => d.temaId === topic.id), missedQuestions(game.misiones[topic.id]).length).dificultad).slice(0, 5);
}
