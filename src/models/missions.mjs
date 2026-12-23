import { askable } from "./content-model.mjs";
import { shuffle, evaluate, optionSequence } from "./exercises.mjs";
import { currentRules, neededFor, originalRules, validPassPercent } from "./game-rules.mjs";

const formats = ["single_choice", "multiple_choice", "true_false", "match", "classify", "written", "order"];
const stages = ["lesson", "practice", "challenge", "summary", "reinforcement"];
const hour = 60 * 60 * 1000;
export const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
export const newAttemptId = () => Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)),
  number => number.toString(16).padStart(8, "0")).join("");

function createCard(question, random) {
  return { order: optionSequence(question, random), draft: null, check: null,
    solved: false, hintsSeen: 0, helps: [], helpedAt: 0, checks: [] };
}

function choose(candidates, count, seenConcepts = new Set()) {
  const chosen = [];
  const used = new Set();
  for (const question of candidates) {
    if (chosen.length >= count) break;
    if (seenConcepts.has(question.conceptId)) continue;
    seenConcepts.add(question.conceptId);
    chosen.push(question);
    used.add(question.id);
  }
  chosen.push(...candidates.filter(question => !used.has(question.id)).slice(0, count - chosen.length));
  return chosen;
}

export function createMission(topic, previous = [], random = Math.random, priorities = []) {
  const candidates = shuffle(askable(topic), random);
  const used = new Set(previous);
  const preferred = candidates.filter(question => !used.has(question.id));
  const byFormat = formats.map(type => preferred.find(question => question.type === type)).filter(Boolean);
  const practiceCount = Math.max(1, Math.min(topic.missionSize ?? 8, candidates.length) - 2);
  const priority = priorities.map(concept => preferred.find(question => question.conceptId === concept)).filter(Boolean);
  const practice = [...new Map([...priority, ...byFormat].map(question => [question.id, question])).values()].slice(0, practiceCount);
  const practiceIds = new Set(practice.map(question => question.id));
  const concepts = new Set(practice.map(question => question.conceptId));
  function select(count) {
    const available = candidates.filter(question => !practiceIds.has(question.id));
    const fresh = choose(available.filter(question => !used.has(question.id)), count, concepts);
    const repeated = choose(available.filter(question => used.has(question.id)), count - fresh.length, concepts);
    return [...fresh, ...repeated];
  }
  practice.push(...select(practiceCount - practice.length));
  for (const question of practice) practiceIds.add(question.id);
  const challenge = select(2);
  const byDifficulty = (a, b) => a.difficulty - b.difficulty || formats.indexOf(a.type) - formats.indexOf(b.type);

  return {
    id: newAttemptId(),
    review: false,
    passPercent: currentRules().missionPassPercent, // the mission keeps the goal it started with
    phases: { practice: practice.sort(byDifficulty).map(p => p.id), challenge: challenge.sort(byDifficulty).map(p => p.id) },
    indexes: { practice: 0, challenge: 0 },
    stage: "lesson",
    paused: false,
    questions: Object.fromEntries([...practice, ...challenge].map(question => [question.id, createCard(question, random)])),
    reinforcement: null,
    previousReinforcements: [],
    helps: []
  };
}

export function noteHelp(target, help, now = Date.now()) {
  if (!target.helps.includes(help)) target.helps.push(help);
  if (Object.hasOwn(target, "helpedAt")) target.helpedAt = now;
}

export function recordCheck(mission, question, card, right, baseId, now = Date.now()) {
  const answer = card.draft;
  const helps = [...card.helps];
  const previous = card.checks.at(-1);
  card.check = { ...right, answer };
  if (right.status === "correct") {
    if (!baseId && !card.checks.some(r => r.status === "incorrect") && !helps.includes("solution")) {
      card.solved = true;
    } else if (baseId && !previous && helps.length === 0) {
      card.solved = true;
      mission.questions[baseId].solved = true;
    }
  }
  if (previous?.status !== right.status || JSON.stringify(previous.answer) !== JSON.stringify(answer)
    || JSON.stringify(previous.helps) !== JSON.stringify(helps)) {
    card.checks.push({ ...card.check, helps, moment: now });
  }
  if (right.status === "incorrect" && question.showSolutionOnMiss) noteHelp(card, "solution", now);
}

export function pendingOf(mission) {
  return [...mission.phases.practice, ...mission.phases.challenge].filter(id => !mission.questions[id].solved);
}

export function countAnswered(mission, ids = [...mission.phases.practice, ...mission.phases.challenge]) {
  return ids.filter(id => {
    const card = mission.questions[id];
    return card.solved || card.checks.length > 0;
  }).length;
}

export function missionResult(mission) {
  const total = mission.phases.practice.length + mission.phases.challenge.length;
  const rightCount = total - pendingOf(mission).length;
  const goal = neededFor(total, mission.passPercent ?? originalRules.missionPassPercent);
  return { total, answered: countAnswered(mission), rightCount, goal, passed: total > 0 && rightCount >= goal };
}

// A short review does not replace the whole mission. The ones saved before they were marked
// as reviews are recognised because they are shorter and about a single concept.
export function countsForCampaign(mission, topic) {
  if (typeof mission.review === "boolean") return !mission.review;
  const ids = [...mission.phases.practice, ...mission.phases.challenge];
  const expected = topic.legacyMissionSize ?? Math.min(topic.missionSize ?? 8, topic.questions.length);
  return ids.length >= expected
    || new Set(ids.map(id => topic.questions.find(p => p.id === id)?.conceptId)).size > 1;
}

export const topicBeaten = (topic, attempts) =>
  attempts.some(attempt => countsForCampaign(attempt, topic) && missionResult(attempt).passed);

export function prepareReinforcement(mission, bank, now = Date.now(), random = Math.random, onlyIds = null) {
  if (mission.reinforcement && !mission.reinforcement.finished) return mission.reinforcement;
  const pending = onlyIds ? -1 : mission.previousReinforcements.findIndex(round => !round.finished);
  if (pending >= 0) {
    const [round] = mission.previousReinforcements.splice(pending, 1);
    if (mission.reinforcement) mission.previousReinforcements.push(mission.reinforcement);
    mission.reinforcement = round;
    return round;
  }
  const seen = new Map();
  const goOn = (id, card) => {
    const moment = Math.max(card.helpedAt, card.checks.at(-1)?.moment ?? 0);
    if (moment) seen.set(id, Math.max(seen.get(id) ?? 0, moment));
  };
  for (const [id, card] of Object.entries(mission.questions)) goOn(id, card);
  for (const round of [...mission.previousReinforcements, mission.reinforcement].filter(Boolean)) {
    for (const exercise of round.exercises) goOn(exercise.questionId, exercise.card);
  }

  const available = askable({ questions: [...bank.values()] });
  const used = new Set();
  const exercises = [];
  for (const baseId of pendingOf(mission).filter(id => !onlyIds || onlyIds.includes(id))) {
    const concept = bank.get(baseId).conceptId;
    const options = shuffle(available.filter(p => p.conceptId === concept
      && !used.has(p.id) && (!mission.questions[p.id]?.solved)
      && (!seen.has(p.id) || now - seen.get(p.id) >= currentRules().retryAfterHours * hour)), random);
    let question = options.find(p => p.id !== baseId && !Object.hasOwn(mission.questions, p.id) && !seen.has(p.id))
      ?? options.find(p => p.id !== baseId && !seen.has(p.id))
      ?? options.find(p => p.id !== baseId)
      ?? options.find(p => p.id === baseId);
    // If the mission already covers the whole bank, another question that was answered without help
    // can be used to check, but the failed one is never repeated right away.
    if (!question && available.every(p => Object.hasOwn(mission.questions, p.id))) {
      question = shuffle(available.filter(p => {
        const card = mission.questions[p.id];
        return p.id !== baseId && p.conceptId === concept && !used.has(p.id)
          && card?.solved && card.helps.length === 0
          && card.checks.length > 0 && card.checks.every(r => r.status === "correct" && r.helps.length === 0);
      }), random)[0];
    }
    if (!question) continue;
    used.add(question.id);
    exercises.push({ baseId, questionId: question.id, card: createCard(question, random) });
  }
  if (exercises.length === 0) return null;
  if (mission.reinforcement) mission.previousReinforcements.push(mission.reinforcement);
  mission.reinforcement = { id: newAttemptId(), exercises, index: 0, finished: false };
  return mission.reinforcement;
}

function validateIds(ids, expected) {
  return Array.isArray(ids) && ids.length === expected.length &&
    new Set(ids).size === ids.length && ids.every(id => expected.includes(id));
}

function validateDraft(question, value) {
  if (value === null) return true;
  const { type, options, items } = question;
  if (type === "written") return typeof value === "string";
  if (type === "true_false") return typeof value === "boolean";
  if (type === "single_choice") return options.some(option => option.id === value);
  if (type === "multiple_choice") return Array.isArray(value) && new Set(value).size === value.length && value.every(id => options.some(option => option.id === id));
  if (type === "order") {
    return Array.isArray(value) && new Set(value).size === value.length
      && value.every(id => items.some(item => item.id === id));
  }
  return typeof value === "object" && !Array.isArray(value) && Object.entries(value).every(([id, option]) =>
    items.some(item => item.id === id) && (option === "" || options.some(candidate => candidate.id === option)));
}

const validMoment = value => Number.isSafeInteger(value) && value >= 0;
const validHelps = list => Array.isArray(list) && list.every(help => typeof help === "string");

function validateCheck(question, check) {
  return record(check) && ["correct", "incorrect"].includes(check.status)
    && validateDraft(question, check.answer) && evaluate(question, check.answer).status === check.status;
}

function validateCard(question, card) {
  return card?.order && validateIds(card.order.options, (question.options ?? []).map(p => p.id))
    && validateIds(card.order.items, (question.items ?? []).map(p => p.id))
    && Number.isInteger(card.hintsSeen) && card.hintsSeen >= 0 && card.hintsSeen <= question.hints.length
    && typeof card.solved === "boolean" && validateDraft(question, card.draft)
    && (card.editedAt === undefined || validMoment(card.editedAt))
    && (card.check === null || validateCheck(question, card.check))
    && validHelps(card.helps) && validMoment(card.helpedAt)
    && Array.isArray(card.checks) && card.checks.every(r => validateCheck(question, r)
      && validHelps(r.helps) && validMoment(r.moment));
}

export function restoreMission(topic, mission) {
  const practice = mission?.phases?.practice;
  const challenge = mission?.phases?.challenge;
  if (!Array.isArray(practice) || !practice.length || !Array.isArray(challenge)) return null;
  const ids = [...practice, ...challenge];
  const bank = new Map(topic.questions.map(question => [question.id, question]));
  if (new Set(ids).size !== ids.length || ids.some(id => !bank.has(id))) return null;
  if (!stages.includes(mission.stage) || (mission.stage === "challenge" && !challenge.length)
    || typeof mission.paused !== "boolean" || !validHelps(mission.helps)
    || (mission.id !== undefined && typeof mission.id !== "string")
    || !validPassPercent(mission.passPercent)
    || (mission.review !== undefined && typeof mission.review !== "boolean")
    || (mission.stage === "reinforcement" && !mission.reinforcement)) return null;
  if (!["practice", "challenge"].every(stage => {
    const index = mission.indexes?.[stage];
    return Number.isInteger(index) && index >= 0 && index < Math.max(1, mission.phases[stage].length);
  })) return null;
  if (!record(mission.questions) || Object.keys(mission.questions).length !== ids.length
    || !ids.every(id => validateCard(bank.get(id), mission.questions[id]))) return null;
  if (!Array.isArray(mission.previousReinforcements)) return null;
  const validateRound = round => Array.isArray(round?.exercises) && Number.isInteger(round.index)
    && round.index >= 0 && round.index < round.exercises.length && typeof round.finished === "boolean"
    && new Set(round.exercises.map(example => example?.baseId)).size === round.exercises.length
    && round.exercises.every(example => {
      const question = bank.get(example?.questionId);
      return ids.includes(example?.baseId) && question?.conceptId === bank.get(example.baseId).conceptId
        && validateCard(question, example.card);
    });
  if (!mission.previousReinforcements.every(validateRound) || (mission.reinforcement !== null && !validateRound(mission.reinforcement))) return null;
  return mission;
}
