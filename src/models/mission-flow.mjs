// How a mission moves forward: stages, attempts, training and review. No screen or storage here.
// `game` is the saved game; these functions change it and the caller saves it.
import { askable } from "./content-model.mjs";
import { conceptsForReview } from "./mastery.mjs";
import { createMission, pendingOf, prepareReinforcement, recordCheck, topicBeaten } from "./missions.mjs";
import { evaluateTopic } from "./recommendations.mjs";

export function currentExercise(mission, bank) {
  const stage = mission.stage;
  if (stage === "reinforcement") {
    const { exercises, index } = mission.reinforcement;
    const { baseId, questionId, card } = exercises[index];
    return { question: bank.get(questionId), baseId, card, stage, index, mission, ids: exercises.map(item => item.baseId) };
  }
  const ids = mission.phases[stage];
  if (!ids) return null;
  const index = mission.indexes[stage];
  return { question: bank.get(ids[index]), card: mission.questions[ids[index]], stage, ids, index, mission };
}

const hasChallenge = mission => mission.phases.challenge.length > 0;
const lastStage = mission => hasChallenge(mission) ? "challenge" : "practice";
export const visibleStages = mission => ["lesson", "practice", ...(hasChallenge(mission) ? ["challenge"] : []),
  ...(mission.reinforcement && !mission.reinforcement.finished ? ["reinforcement"] : [])];
export const shownStage = mission => mission.stage === "summary" ? lastStage(mission) : mission.stage;
export function nextLabel(mission, { stage, ids, index }) {
  if (index + 1 < ids.length) return "Siguiente";
  return stage === "practice" && hasChallenge(mission) ? "Ir al reto" : "Ver resumen";
}

// `step` is 1 or -1.
export function moveMission(mission, step) {
  const stage = mission.stage;
  if (stage === "summary") mission.stage = lastStage(mission);
  else if (stage === "reinforcement") {
    const { exercises, index } = mission.reinforcement, next = index + step;
    if (next >= 0 && next < exercises.length) mission.reinforcement.index = next;
    else {
      if (step > 0) mission.reinforcement.finished = true;
      mission.stage = "summary";
    }
  } else if (!mission.phases[stage]) mission.stage = "practice";
  else {
    const next = mission.indexes[stage] + step;
    if (next >= 0 && next < mission.phases[stage].length) mission.indexes[stage] = next;
    else if (step < 0) mission.stage = stage === "challenge" ? "practice" : "lesson";
    else mission.stage = stage === "practice" && hasChallenge(mission) ? "challenge" : "summary";
  }
}

export function topicPassed(game, topic) {
  return topicBeaten(topic, [game.missions[topic.id], ...(game.history[topic.id] ?? [])].filter(Boolean));
}
// Pending questions that were answered wrong at least once.
export const missedQuestions = mission => mission
  ? pendingOf(mission).filter(id => mission.questions[id]?.checks.some(r => r.status === "incorrect")) : [];

export function openMission(game, { subject, term, topic }, now = Date.now()) {
  const mission = game.missions[topic.id] ?? createMission(topic, [], Math.random, (term.priorities ?? []).map(p => p.conceptId));
  game.missions[topic.id] = mission;
  game.activeTopicId = topic.id;
  (game.preferences.subjectSessions ??= {})[subject.id] = { topicId: topic.id, updated: now };
  return mission;
}

// Marks the answer of the open exercise and gives its XP once.
export function checkAnswer(game, mission, { question, card, baseId }, evaluation) {
  recordCheck(mission, question, card, evaluation, baseId);
  // A variant of a question already recovered in the mission credits that question, not extra XP for the variant.
  const rewardId = baseId && mission.questions[question.id]?.solved ? baseId : question.id;
  if (card.solved && !game.xpIds.includes(rewardId)) game.xpIds.push(rewardId);
}

// Returns false when nothing can be reinforced yet.
export function startReinforcement(mission, bank, now = Date.now()) {
  const round = mission.reinforcement;
  if (round && !round.finished && mission.questions[round.exercises[round.index].baseId].solved) {
    const pending = exercise => !mission.questions[exercise.baseId].solved;
    const following = round.exercises.findIndex((exercise, i) => i > round.index && pending(exercise));
    const index = following >= 0 ? following : round.exercises.findIndex(pending);
    if (index >= 0) round.index = index;
    else round.finished = true;
  }
  if (!prepareReinforcement(mission, bank, now, Math.random, null)) return false;
  mission.stage = "reinforcement";
  return true;
}

const archive = (game, topicId) => { if (game.missions[topicId]) (game.history[topicId] ??= []).push(game.missions[topicId]); };

// Free training of a topic, first what is weak. An unfinished one continues.
export function startTraining(game, topic, evidence, now = Date.now()) {
  const current = game.missions[topic.id];
  if (current?.freeTraining && current.stage !== "summary") return;
  const samples = evidence.filter(d => d.topicId === topic.id);
  const { concepts } = evaluateTopic(samples);
  archive(game, topic.id);
  const mission = createMission(topic, samples.map(d => d.questionId), Math.random, concepts);
  mission.freeTraining = true;
  mission.stage = "practice";
  game.missions[topic.id] = mission;
  if (concepts.length) (game.preferences.reviews ??= {})[concepts[0]] = now;
}
const dueConcepts = (game, evidence, now) => conceptsForReview(evidence, game.preferences.reviews ?? {}, now);
export const reviewDue = (game, evidence, now = Date.now()) => dueConcepts(game, evidence, now).length > 0;
// Spaced review of the first concept that is due. Returns its topic entry, or null.
export function startReview(game, topics, evidence, now = Date.now()) {
  const askedIn = concept => evidence.find(d => d.conceptId === concept && askable(topics.get(d.topicId).topic).some(p => p.conceptId === concept));
  const concept = dueConcepts(game, evidence, now).find(askedIn);
  if (!concept) return null;
  const entry = topics.get(askedIn(concept).topicId), { topic } = entry;
  archive(game, topic.id);
  const mission = createMission({ ...topic, questions: topic.questions.filter(p => p.conceptId === concept) },
    evidence.map(d => d.questionId), Math.random, [concept]);
  mission.review = true;
  game.missions[topic.id] = mission;
  (game.preferences.reviews ??= {})[concept] = now;
  return entry;
}
// A new attempt with other questions, first the concepts marked in school grades.
export function startAnother(game, topic, termId) {
  const mission = game.missions[topic.id];
  archive(game, topic.id);
  const priorities = [...new Set((game.schoolGrades ?? []).filter(grade => grade.termId === termId).flatMap(grade => grade.concepts ?? []))];
  return game.missions[topic.id] = createMission(topic, [...mission.phases.practice, ...mission.phases.challenge], Math.random, priorities);
}
export function swapAttempt(game, topicId, index) {
  const earlier = game.history[topicId];
  if (!earlier?.[index]) return false;
  [game.missions[topicId]] = earlier.splice(index, 1, game.missions[topicId]);
  return true;
}

// Games saved before XP had its own list: every question answered right counts.
export function xpFromHistory(game, topicIds) {
  const earned = new Set();
  for (const topicId of topicIds) for (const mission of [game.missions[topicId], ...(game.history[topicId] ?? [])].filter(Boolean)) {
    for (const [id, record] of Object.entries(mission.questions)) if (record.checks.some(r => r.status === "correct")) earned.add(id);
    for (const round of [...mission.previousReinforcements, mission.reinforcement].filter(Boolean)) {
      for (const exercise of round.exercises) if (exercise.card.solved) earned.add(exercise.questionId);
    }
  }
  return [...earned];
}
// Games saved before each subject had its own session: the last topic opened, or the first one with a mission.
export function restoreSubjectSessions(game, subjects, topics) {
  const sessions = game.preferences.subjectSessions ??= {};
  for (const { id } of subjects) {
    if (sessions[id]) continue;
    const started = [...topics.values()].filter(entry => entry.subject.id === id && game.missions[entry.topic.id]);
    const chosen = started.find(entry => entry.topic.id === game.activeTopicId) ?? started[0];
    if (chosen) sessions[id] = { topicId: chosen.topic.id, updated: 0 };
  }
}
