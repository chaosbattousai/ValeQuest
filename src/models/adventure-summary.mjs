// What home and the map show about the progress: plain data, no HTML.
import { askable } from "./content-model.mjs";
import { finalBossState, golemStateOf, fullGolemBeaten } from "./unlocks.mjs";
import { topicStarsOf } from "./stars.mjs";
import { evidenceOf } from "./evidence.mjs";
import { countAnswered, countsForCampaign, pendingOf, missionResult } from "./missions.mjs";
import { missedQuestions } from "./mission-flow.mjs";
import { compareTrainings, evaluateTopic, trainingPriority } from "./recommendations.mjs";

// Adventures already started, the latest first.
export function startedAdventures(game, subjects, topics) {
  const sessions = game.preferences.subjectSessions ?? {};
  return subjects.map(subject => {
    const id = sessions[subject.id]?.topicId, entry = topics.get(id), mission = game.missions[id];
    if (!entry || !mission || entry.subject.id !== subject.id) return null;
    const boss = game.examsBySubject?.[subject.id], result = missionResult(mission);
    const finished = !boss && !mission.paused && mission.stage === "summary";
    return { subject, term: entry.term, topic: entry.topic, mission, boss, result, finished,
      toReinforce: finished && pendingOf(mission).length > 0, date: sessions[subject.id].updated ?? 0 };
  }).filter(Boolean).sort((a, b) => b.date - a.date);
}
export const worldProgress = (subject, terms, passed) => {
  const own = subject.terms.map(({ id }) => terms[id]), missions = own.flatMap(term => term.topics);
  return { subject, terms: own.length, missions: missions.length, done: missions.filter(topic => passed(topic.id)).length };
};

export function subjectMap({ game, subject, terms, passed, subjectOf, chosen }) {
  const attempts = game.exams ?? [];
  const parts = subject.terms.map(({ id }) => {
    const term = terms[id];
    return { id, term, name: term.name, total: term.topics.length, passed: term.topics.filter(topic => passed(topic.id)).length,
      stars: term.topics.reduce((sum, topic) => sum + topicStarsOf(game, topic).stars, 0), maxStars: term.topics.length * 3,
      golemBeaten: fullGolemBeaten(attempts, id), golem: golemStateOf(term, passed, game.exams) };
  });
  const valid = chosen === "dragon" || parts.some(part => part.id === chosen);
  return { parts, dragon: finalBossState(subject, attempts, subjectOf),
    chosen: valid ? chosen : (parts.find(part => !part.golemBeaten) ?? parts[0])?.id ?? "dragon" };
}

function topicProgress(game, topic, term, evidence, passed) {
  const mission = game.missions[topic.id], missed = missedQuestions(mission).length;
  const samples = evidence.filter(d => d.topicId === topic.id);
  const info = evaluateTopic(samples, missed);
  info.mastered &&= passed(topic.id); // mastered also needs the whole mission passed
  const suggested = (term.priorities ?? []).some(p => askable(topic).some(q => q.conceptId === p.conceptId) && !samples.some(d => d.conceptId === p.conceptId));
  const priority = trainingPriority(info, samples, missed);
  if (suggested && !info.difficulty) { priority.category = "Recomendación inicial"; priority.group = 2; }
  return { ...info, priority, suggested, passed: passed(topic.id), result: mission && missionResult(mission),
    reviewing: Boolean(mission && !countsForCampaign(mission, topic)), stars: topicStarsOf(game, topic),
    covered: new Set(samples.map(d => d.questionId)).size };
}

// The map of a term: its stops, the chosen one in detail, and the training board of the whole subject. Null when the term is empty.
export function termMap({ game, subject, term, terms, topics, passed, chosenId }) {
  const evidence = evidenceOf(game, topics);
  const board = subject.terms.flatMap(({ id }) => terms[id].topics.map(topic => {
    const info = topicProgress(game, topic, terms[id], evidence, passed);
    return { topic, term: terms[id], info, priority: info.priority };
  }));
  const infoOf = new Map(board.map(row => [row.topic.id, row.info]));
  const stops = term.topics.map(topic => {
    const mission = game.missions[topic.id], info = infoOf.get(topic.id);
    return { topic, info, finished: mission?.stage === "summary", current: Boolean(mission && !info.passed && mission.stage !== "summary") };
  });
  if (!stops.length) return null;
  const position = id => stops.findIndex(stop => stop.topic.id === id);
  const index = [position(chosenId), position(game.activeTopicId), 0].find(i => i >= 0);
  const { topic, info } = stops[index], mission = game.missions[topic.id];
  const concepts = missedQuestions(mission).map(id => topic.questions.find(p => p.id === id)?.conceptId);
  const chosen = { topic, info, mission, index,
    current: Boolean(mission && mission.stage !== "summary" && (!info.passed || mission.freeTraining)),
    finished: mission?.stage === "summary", toReinforce: Boolean(mission && pendingOf(mission).length && mission.stage === "summary"),
    stages: ["practice", "challenge"].map(stage => ({ stage, total: mission?.phases[stage]?.length ?? 0, answered: mission ? countAnswered(mission, mission.phases[stage] ?? []) : 0 })),
    concepts: [...new Set(concepts.map(id => term.concepts.find(c => c.id === id)?.name).filter(Boolean))],
    xp: (game.xpIds ?? []).filter(id => topic.questions.some(p => p.id === id)).length * 10 };
  return { subject, term, stops, chosen, done: stops.filter(stop => stop.info.passed).length, board: board.sort(compareTrainings),
    recommended: board.filter(({ info: i }) => i.difficulty || i.review || i.suggested).length, golem: golemStateOf(term, passed, game.exams) };
}

// Topics of the character sheet that need work, at most five.
export function topicsToReinforce(game, topics) {
  const evidence = evidenceOf(game, topics);
  return [...topics.values()].map(entry => entry.topic)
    .filter(topic => evaluateTopic(evidence.filter(d => d.topicId === topic.id), missedQuestions(game.missions[topic.id]).length).difficulty).slice(0, 5);
}
