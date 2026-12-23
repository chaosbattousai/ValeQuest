import { currentRules, neededFor, reaches, rulesOf } from "./game-rules.mjs";

// Every topic gives a question before the next round starts.
export function dealQuestions(groups, limit) {
  const questions = [];
  const rounds = Math.max(0, ...groups.map(group => group.length));
  for (let round = 0; round < rounds && questions.length < limit; round++) {
    questions.push(...groups.flatMap(group => group[round] ? [group[round]] : []).slice(0, limit - questions.length));
  }
  return questions;
}

// Dragon: the limit of questions stays (60), but no topic is left out. Each round takes one question of each topic,
// so a limit below the number of topics grows to that number.
// `groupsByTerm`: for each term a list of topics and, for each topic, its chosen cards (each one has its `topicId`).
export function dealDragon(groupsByTerm, rules = currentRules()) {
  const groups = dealQuestions(groupsByTerm, Infinity).filter(group => group.length);
  const limit = Math.max(rules.maxQuestions, groups.length);
  const questions = dealQuestions(groups, limit);
  return { questions, topics: groups.length, covered: new Set(questions.map(p => p.topicId)).size, limit,
    reduced: questions.length < groups.reduce((total, group) => total + group.length, 0) };
}

export function chooseTopicQuestions(bank, previous, wantedType, min = currentRules().questionsPerTopic) {
  return [...new Map(bank.filter(p => p.inExams !== false).map(p => [p.id, p])).values()]
    .sort((a, b) => Number(previous.has(a.id)) - Number(previous.has(b.id))
      || Number(b.type === wantedType) - Number(a.type === wantedType)).slice(0, min);
}

export function selectBoss(term, shuffle, prepare, rules = currentRules()) {
  const groups = [], insufficient = [];
  for (const topic of shuffle([...term.topics])) {
    const bank = shuffle(topic.questions.filter(p => p.inExams !== false));
    const unique = [...new Map(bank.map(p => [p.id, p])).values()];
    if (unique.length < rules.questionsPerTopic) insufficient.push({ topicId: topic.id, available: unique.length });
    const selection = [], levels = ["comprehension", "application", "mastery"];
    for (const level of levels) {
      const p = unique.find(p => p.teachingLevel === level && !selection.includes(p));
      if (p) selection.push(p);
    }
    for (const p of unique) if (selection.length < rules.questionsPerTopic && !selection.includes(p)) selection.push(p);
    groups.push(selection.slice(0, rules.questionsPerTopic).map(p => prepare(p, topic)));
  }
  const limit = Math.max(rules.maxQuestions - rules.maxReinforcements, Math.min(groups.length, rules.maxQuestions));
  const questions = dealQuestions(groups, limit);
  const reducedCoverage = questions.length < groups.reduce((total, group) => total + group.length, 0);
  const mix = shuffle(questions);
  const level = new Map(term.topics.flatMap(t => t.questions.map(p => [p.id, p.teachingLevel])));
  const order = { comprehension: 0, application: 1, mastery: 2 };
  mix.sort((a, b) => (order[level.get(a.id)] ?? 1) - (order[level.get(b.id)] ?? 1));
  return { questions: mix, insufficient, reducedCoverage };
}

export function scheduleReinforcement(attempt, topic, prepare, shuffle, rules = rulesOf(attempt)) {
  if (attempt.questions.length >= rules.maxQuestions
    || attempt.questions.filter(p => p.reinforcement).length >= rules.maxReinforcements) return false;
  const used = new Set(attempt.questions.map(p => p.id));
  const candidate = shuffle(topic.questions.filter(p => p.inExams !== false && !used.has(p.id)))[0];
  if (!candidate) return false;
  const card = prepare(candidate, topic);
  card.reinforcement = true;
  attempt.questions.push(card);
  return true;
}

// The shield reaches zero exactly when the first right answers are enough to win.
export function bossShield(attempt, { winPercent } = rulesOf(attempt)) {
  const original = attempt.questions.filter(p => !p.reinforcement);
  const total = Math.max(1, neededFor(attempt.planned ?? original.length, winPercent));
  return { total, remaining: Math.max(0, total - original.filter(p => p.correct).length) };
}

// Hearts: the mistakes that still allow to win, plus one. The player falls exactly when winning is no longer possible.
// Las preguntas de refuerzo no cuestan corazones: equivocarse al reforzar es parte de aprender.
export function initialLives(questions, { winPercent } = currentRules()) {
  const total = questions.filter(p => !p.reinforcement).length;
  return total - neededFor(total, winPercent) + 1;
}

export const remainingLives = attempt => Math.max(0,
  attempt.lives - attempt.questions.filter(p => !p.reinforcement && p.correct === false).length);

// After a fall only the answered questions stay, as the saved game requires, and how many were planned.
export function closeByDefeat(attempt) {
  attempt.fallen = true;
  attempt.planned = attempt.questions.filter(p => !p.reinforcement).length;
  attempt.questions = attempt.questions.slice(0, attempt.index);
}

// With the boss at 0 there are already enough right answers: the hearts are enough, so the victory cannot be lost.
export const victorySecured = attempt => attempt.lives > 0 && !attempt.fallen && bossShield(attempt).remaining === 0;

// Ending the fight once the victory is certain: as after a fall, only the answered ones stay and how many were planned.
export function closeByVictory(attempt) {
  attempt.early = true;
  attempt.planned = attempt.questions.filter(p => !p.reinforcement).length;
  attempt.questions = attempt.questions.slice(0, attempt.index);
}

export function bossResult(attempt, rules = rulesOf(attempt)) {
  const original = attempt.questions.filter(p => !p.reinforcement);
  const correctCount = original.filter(p => p.correct).length;
  const total = attempt.planned ?? original.length;
  const ratio = total ? correctCount / total : 0;
  const byTopic = [...new Set(original.map(p => p.topicId))].map(id => {
    const cards = original.filter(p => p.topicId === id);
    return { id, total: cards.length, correctCount: cards.filter(p => p.correct).length };
  });
  const victory = !attempt.fallen && total > 0 && reaches(correctCount, total, rules.winPercent) && attempt.index === attempt.questions.length;
  const complete = !(attempt.insufficient?.length || attempt.reducedCoverage);
  const stars = !victory ? 0 : !reaches(correctCount, total, rules.twoStarPercent) ? 1
    : reaches(correctCount, total, rules.threeStarPercent) && complete && byTopic.every(t => reaches(t.correctCount, t.total, rules.topicPercent)) ? 3 : 2;
  return { correctCount, total, ratio, byTopic, victory, stars,
    correctReinforcements: attempt.questions.filter(p => p.reinforcement && p.correct).length };
}
