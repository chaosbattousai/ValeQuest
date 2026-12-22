// The saved game as the database keeps it: `recordsOf` turns a game into records and `gameFrom` turns them back.
// The game keeps its own field names until they are renamed; records use the names of the tables. No screen, storage or network here.
import { savedSlots } from "./equipment-slots.mjs";

const schema = 1;

// Times: numbers of milliseconds in the game (0 when it never happened), dates in the database.
const toDate = moment => moment ? new Date(moment).toISOString() : null;
const toMoment = date => date ? Date.parse(date) : 0;
const toIso = date => new Date(date).toISOString();
// Only the fields that have a value.
const known = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined && value !== null));
const numbered = rows => rows.map((row, position) => ({ position, ...row }));
const entries = object => Object.entries(object ?? {});

// Answers -----------------------------------------------------------------------------------------------------
// A written text or the id of an option, true or false, a list of ids, or the option chosen for each item.
function answerRecord(value, results) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return { kind: "text", text_value: value };
  if (typeof value === "boolean") return { kind: "boolean", boolean_value: value };
  if (Array.isArray(value)) return { kind: "list", parts: numbered(value.map(choice_id => ({ choice_id }))) };
  return { kind: "match", parts: numbered(Object.entries(value).map(([item_id, choice_id]) => known({ item_id, choice_id, is_correct: results?.[item_id] }))) };
}
function answerFrom(record) {
  if (!record) return null;
  if (record.kind === "text") return record.text_value;
  if (record.kind === "boolean") return record.boolean_value;
  if (record.kind === "list") return (record.parts ?? []).map(part => part.choice_id);
  return Object.fromEntries((record.parts ?? []).map(part => [part.item_id, part.choice_id]));
}

const checkRecord = ({ estado, respuesta, filas, ayudas, momento }) =>
  known({ ...answerRecord(respuesta, filas), is_correct: estado === "correcta", checked_at: toDate(momento), helps: ayudas });
function checkFrom(record) {
  const rows = record.kind === "match" ? { filas: Object.fromEntries((record.parts ?? []).map(part => [part.item_id, part.is_correct])) } : {};
  return { estado: record.is_correct ? "correcta" : "incorrecta", ...rows, respuesta: answerFrom(record), ayudas: record.helps ?? [], momento: toMoment(record.checked_at) };
}

// Missions ----------------------------------------------------------------------------------------------------
const questionRecord = (question_id, record, extra) => known({ question_id, ...extra, options: record.orden.opciones, items: record.orden.elementos,
  is_solved: record.acertada, hints_seen: record.pistasVistas, helps: record.ayudas, helped_at: toDate(record.ayudaEn), edited_at: toDate(record.editadoEn),
  is_checked: record.revision !== null, draft: answerRecord(record.borrador), checks: record.revisiones.map(checkRecord) });
function questionFrom(record) {
  const checks = (record.checks ?? []).map(checkFrom);
  let last = null;
  if (record.is_checked) { const { ayudas, momento, ...check } = checks.at(-1); last = check; }
  return { orden: { opciones: record.options ?? [], elementos: record.items ?? [] }, borrador: answerFrom(record.draft), revision: last,
    acertada: record.is_solved, pistasVistas: record.hints_seen, ayudas: record.helps ?? [], ayudaEn: toMoment(record.helped_at),
    ...(record.edited_at ? { editadoEn: toMoment(record.edited_at) } : {}), revisiones: checks };
}

const stages = { leccion: "lesson", practica: "practice", reto: "challenge", resumen: "summary", refuerzo: "reinforcement" };
const stageNames = Object.fromEntries(Object.entries(stages).map(([name, stage]) => [stage, name]));

const roundRecord = (round, is_current) => known({ round_key: round.id, is_current, question_index: round.indice, is_finished: round.finalizado,
  questions: round.ejercicios.map(({ baseId, preguntaId, ficha }) => questionRecord(preguntaId, ficha, { base_question_id: baseId })) });
const roundFrom = record => ({ ...known({ id: record.round_key }), indice: record.question_index, finalizado: record.is_finished,
  ejercicios: record.questions.map(question => ({ baseId: question.base_question_id, preguntaId: question.question_id, ficha: questionFrom(question) })) });

function missionRecord(topic_id, mission, is_current, position) {
  const phase = (ids, stage) => ids.map(id => questionRecord(id, mission.preguntas[id], { stage }));
  return known({ topic_id, is_current, position, attempt_key: mission.id, is_review: mission.repaso, pass_percent: mission.passPercent,
    stage: stages[mission.etapa], practice_index: mission.indices.practica, challenge_index: mission.indices.reto, is_paused: mission.pausada,
    is_training: Boolean(mission.entrenamientoLibre), review_reward: mission.oroRepaso, helps: mission.ayudas,
    questions: [...phase(mission.fases.practica, "practice"), ...phase(mission.fases.reto, "challenge")],
    rounds: [...mission.refuerzosAnteriores.map(round => roundRecord(round, false)), ...(mission.refuerzo ? [roundRecord(mission.refuerzo, true)] : [])] });
}
function missionFrom(record) {
  const ids = stage => record.questions.filter(question => question.stage === stage).map(question => question.question_id);
  const rounds = record.rounds ?? [], current = rounds.find(round => round.is_current);
  return { ...known({ id: record.attempt_key, repaso: record.is_review, passPercent: record.pass_percent, oroRepaso: record.review_reward }),
    ...(record.is_training ? { entrenamientoLibre: true } : {}), fases: { practica: ids("practice"), reto: ids("challenge") },
    indices: { practica: record.practice_index, reto: record.challenge_index }, etapa: stageNames[record.stage], pausada: record.is_paused,
    preguntas: Object.fromEntries(record.questions.map(question => [question.question_id, questionFrom(question)])),
    refuerzo: current ? roundFrom(current) : null, refuerzosAnteriores: rounds.filter(round => !round.is_current).map(roundFrom), ayudas: record.helps ?? [] };
}

// Boss fights -------------------------------------------------------------------------------------------------
// The database knows the topic and term of a question: it ignores the ones sent and answers with its own.
const fightQuestionRecord = question => known({ question_id: question.id, topic_id: question.temaId, term_id: question.capituloId, phase_name: question.fase,
  is_extra: Boolean(question.refuerzo), options: question.opciones, items: question.elementos, edited_at: toDate(question.editadoEn), answered_at: question.fecha,
  draft: answerRecord(question.borrador), final: question.correcta === null ? null : { ...answerRecord(question.respuesta), is_correct: question.correcta } });
const fightQuestionFrom = record => ({ id: record.question_id, capituloId: record.term_id, temaId: record.topic_id, ...known({ fase: record.phase_name }),
  opciones: record.options ?? [], elementos: record.items ?? [], borrador: answerFrom(record.draft), respuesta: answerFrom(record.final), correcta: record.final?.is_correct ?? null,
  ...(record.edited_at ? { editadoEn: toMoment(record.edited_at) } : {}), ...(record.answered_at ? { fecha: toIso(record.answered_at) } : {}),
  ...(record.is_extra ? { refuerzo: true } : {}) });

const rules = { winPercent: "win_percent", twoStarPercent: "two_star_percent", threeStarPercent: "three_star_percent", topicPercent: "topic_percent",
  maxQuestions: "max_questions", maxReinforcements: "max_reinforcements" };
// Values copied as they are, and marks that only exist when they are true.
const attemptValues = { id: "attempt_key", materiaId: "subject_id", indice: "question_index", vidas: "hearts", coberturaReducida: "has_reduced_coverage",
  previstas: "planned_questions", xpGanada: "xp_earned", cobreRepetido: "repeated_coins", oroBono: "reward_coins", reglasEstrellas: "star_rule" };
const attemptMarks = { combate: "is_fight", caido: "has_fallen", anticipado: "ended_early", siguiendo: "keeps_fighting" };
const renamed = (source, names) => known(Object.fromEntries(Object.entries(names).map(([from, to]) => [to, source[from]])));
const inverted = names => Object.fromEntries(Object.entries(names).map(([from, to]) => [to, from]));

const fightRecord = (attempt, status, position, paused_subject_id) => known({ status, position, paused_subject_id,
  type: attempt.tipo === "dragon" ? "final_boss" : "boss", ...renamed(attempt, attemptValues), ...renamed(attempt.rules ?? {}, rules),
  ...Object.fromEntries(Object.entries(attemptMarks).map(([from, to]) => [to, Boolean(attempt[from])])),
  finished_at: attempt.fecha, topics_total: attempt.cobertura?.temas, topics_covered: attempt.cobertura?.cubiertos,
  terms: numbered(attempt.seleccion.map(term_id => ({ term_id }))), chosen_topics: numbered((attempt.temasElegidos ?? []).map(topic_id => ({ topic_id }))),
  shortages: numbered((attempt.insuficientes ?? []).map(({ temaId, disponibles }) => ({ topic_id: temaId, available_questions: disponibles }))),
  questions: attempt.preguntas.map(fightQuestionRecord) });
function fightFrom(record) {
  const chosen = (record.chosen_topics ?? []).map(({ topic_id }) => topic_id), shortages = record.shortages ?? [];
  return { tipo: record.type === "final_boss" ? "dragon" : "jefe", ...renamed(record, inverted(attemptValues)),
    ...Object.fromEntries(Object.entries(attemptMarks).filter(([, name]) => record[name]).map(([name]) => [name, true])),
    ...(record.finished_at ? { fecha: toIso(record.finished_at) } : {}), ...(record.win_percent === undefined || record.win_percent === null ? {} : { rules: renamed(record, inverted(rules)) }),
    ...(record.topics_total === undefined || record.topics_total === null ? {} : { cobertura: { temas: record.topics_total, cubiertos: record.topics_covered } }),
    ...(record.is_fight || shortages.length ? { insuficientes: shortages.map(row => ({ temaId: row.topic_id, disponibles: row.available_questions })) } : {}),
    ...(chosen.length ? { temasElegidos: chosen } : {}), seleccion: record.terms.map(({ term_id }) => term_id), preguntas: record.questions.map(fightQuestionFrom) };
}

// Rewards, milestones and medals: the game packs what they are about in one text -------------------------------
const packed = {
  rewards: [
    ["topic_mission", /^mision:(?<topic_id>.+)$/u, row => `mision:${row.topic_id}`],
    ["chosen_topic", /^golem-tema:(?<term_id>[^:]+):(?<topic_id>.+)$/u, row => `golem-tema:${row.term_id}:${row.topic_id}`],
    ["boss", /^golem:(?<term_id>.+)$/u, row => `golem:${row.term_id}`],
    ["final_boss", /^dragon:(?<subject_id>[^:]+):(?<day>\d{4}-\d\d-\d\d)$/u, row => `dragon:${row.subject_id}:${row.day}`],
    ["review", /^repaso:(?<day>\d{4}-\d\d-\d\d)$/u, row => `repaso:${row.day}`],
    ["repeated_answers", /^combate:(?<attempt_finished_at>.+)$/u, row => `combate:${toIso(row.attempt_finished_at)}`]
  ],
  milestones: [
    ["subject_completed", /^mundo:(?<subject_id>.+)$/u, row => `mundo:${row.subject_id}`],
    ["term_completed", /^parcial:(?<term_id>.+)$/u, row => `parcial:${row.term_id}`],
    ["boss_faced", /^enfrentar-jefe:(?<term_id>.+)$/u, row => `enfrentar-jefe:${row.term_id}`],
    ["final_boss_times", /^enfrentar-dragon:veces(?<goal>\d+)-(?<subject_id>.+)$/u, row => `enfrentar-dragon:veces${row.goal}-${row.subject_id}`],
    ["final_boss_bank", /^enfrentar-dragon:banco-(?<subject_id>.+)$/u, row => `enfrentar-dragon:banco-${row.subject_id}`],
    ["final_boss_faced", /^enfrentar-dragon:(?<subject_id>.+)$/u, row => `enfrentar-dragon:${row.subject_id}`]
  ]
};
function unpack(list, id) {
  for (const [kind, pattern] of packed[list]) {
    const { groups } = pattern.exec(id) ?? {};
    if (groups) return { kind, ...groups, ...(groups.goal ? { goal: Number(groups.goal) } : {}) };
  }
  throw new Error("La partida tiene un premio o logro desconocido.");
}
const pack = (list, row) => packed[list].find(([kind]) => kind === row.kind)[2](row);
function medalRecord(key) {
  const { item_id, subject_id, number } = /^(?<item_id>[^#]+)(?:#(?:(?<subject_id>[^:]+):)?(?<number>\d+))?$/u.exec(key).groups;
  return known({ item_id, subject_id, number: number && Number(number) });
}
const medalFrom = ({ item_id, subject_id, number }) => number ? `${item_id}#${subject_id ? `${subject_id}:` : ""}${number}` : item_id;

// The whole game ----------------------------------------------------------------------------------------------
const slotIds = inverted(savedSlots);

export function recordsOf(game) {
  const { preferencias: preferences = {} } = game;
  const missions = [...entries(game.misiones).map(([topicId, mission]) => missionRecord(topicId, mission, true, 0)),
    ...entries(game.historial).flatMap(([topicId, earlier]) => earlier.map((mission, i) => missionRecord(topicId, mission, false, i)))];
  const fights = [...(game.simulacros ?? []).map((attempt, i) => fightRecord(attempt, "finished", i)),
    ...(game.simulacroActivo ? [fightRecord(game.simulacroActivo, "active", 0)] : []),
    ...entries(game.simulacrosMateria).map(([subjectId, attempt]) => fightRecord(attempt, "paused", 0, subjectId)),
    ...(game.simulacrosAlternativos ?? []).map((attempt, i) => fightRecord(attempt, "other", i))];
  return { schema, ...known({ economy: game.economia, active_topic_id: game.temaActivo, loki_open_on_phone: preferences.lokiMovil, loki_open_on_desktop: preferences.lokiEscritorio }),
    earned_questions: numbered((game.xpIds ?? []).map(question_id => ({ question_id }))),
    topic_stars: entries(game.estrellasTema).map(([topic_id, stars]) => ({ topic_id, stars })),
    rewards: numbered((game.premios ?? []).map(({ id, cantidad, momento }) => known({ ...unpack("rewards", id), amount: cantidad, earned_at: toDate(momento) }))),
    purchases: numbered((game.compras ?? []).map(({ id, accesorio, precio, momento }) => known({ purchase_key: id, item_id: accesorio, price: precio, bought_at: toDate(momento) }))),
    milestones: numbered((game.hitosLogros ?? []).map(id => unpack("milestones", id))),
    worn_items: entries(preferences.equipoTienda).map(([key, { id, momento }]) => { const [pet, slot] = key.split("-"); return known({ pet, slot_id: slotIds[slot], item_id: id, changed_at: toDate(momento) }); }),
    displayed_medals: numbered((preferences.medallasLucidas ?? []).map(medalRecord)),
    translated_terms: entries(preferences.idiomas).map(([term_id, is_on]) => ({ term_id, is_on })),
    concept_reviews: entries(preferences.repasos).map(([concept_id, moment]) => known({ concept_id, reviewed_at: toDate(moment) })),
    subject_sessions: entries(preferences.sesionesMateria).map(([subject_id, { temaId, actualizado }]) => known({ subject_id, topic_id: temaId, opened_at: toDate(actualizado) })),
    abandoned_attempts: (game.simulacrosAbandonados ?? []).map(attempt_key => ({ attempt_key })),
    mission_attempts: missions, boss_attempts: fights };
}

export function gameFrom(records) {
  if (records?.schema !== schema) throw new Error("Esta versión no puede leer la partida. Actualiza la página.");
  const byId = (rows, key, value) => Object.fromEntries((rows ?? []).map(row => [row[key], value(row)]));
  const history = {}, fights = status => (records.boss_attempts ?? []).filter(row => row.status === status);
  for (const mission of (records.mission_attempts ?? []).filter(row => !row.is_current)) (history[mission.topic_id] ??= []).push(missionFrom(mission));
  return { version: 2, ...known({ economia: records.economy }), temaActivo: records.active_topic_id ?? null,
    misiones: byId((records.mission_attempts ?? []).filter(row => row.is_current), "topic_id", missionFrom), historial: history,
    preferencias: { ...known({ lokiMovil: records.loki_open_on_phone, lokiEscritorio: records.loki_open_on_desktop }),
      equipoTienda: Object.fromEntries((records.worn_items ?? []).map(row => [`${row.pet}-${savedSlots[row.slot_id]}`, { id: row.item_id ?? null, momento: toMoment(row.changed_at) }])),
      medallasLucidas: (records.displayed_medals ?? []).map(medalFrom), idiomas: byId(records.translated_terms, "term_id", row => row.is_on),
      repasos: byId(records.concept_reviews, "concept_id", row => toMoment(row.reviewed_at)),
      sesionesMateria: byId(records.subject_sessions, "subject_id", row => ({ temaId: row.topic_id, actualizado: toMoment(row.opened_at) })) },
    xpIds: (records.earned_questions ?? []).map(row => row.question_id), estrellasTema: byId(records.topic_stars, "topic_id", row => row.stars),
    premios: (records.rewards ?? []).map(row => ({ id: pack("rewards", row), cantidad: row.amount, momento: toMoment(row.earned_at) })),
    compras: (records.purchases ?? []).map(row => ({ id: row.purchase_key, accesorio: row.item_id, precio: row.price, momento: toMoment(row.bought_at) })),
    hitosLogros: (records.milestones ?? []).map(row => pack("milestones", row)),
    simulacros: fights("finished").map(fightFrom), simulacroActivo: fights("active").map(fightFrom)[0] ?? null,
    simulacrosMateria: byId(fights("paused"), "paused_subject_id", fightFrom), simulacrosAlternativos: fights("other").map(fightFrom),
    simulacrosAbandonados: (records.abandoned_attempts ?? []).map(row => row.attempt_key) };
}
