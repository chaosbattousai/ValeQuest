// Boss fights: how an attempt starts, advances, pauses and ends. No screen, storage or network here.
// `game` is the saved game; these functions change it and the caller saves it.
import { finalBossState, golemStateOf, eligibleTopics } from "./unlocks.mjs";
import { shuffle, optionSequence } from "./exercises.mjs";
import { reaches, rulesForAttempt, rulesOf } from "./game-rules.mjs";
import { closeByDefeat, closeByVictory, chooseTopicQuestions, scheduleReinforcement, bossShield, dealDragon, bossResult,
  selectBoss, initialLives, remainingLives, victorySecured } from "./boss-rules.mjs";
import { recordEncounter, recordFinalBossAchievements } from "./achievements.mjs";
import { newAttemptId } from "./missions.mjs";
import { rewardDragon, rewardRepeats } from "./rewards.mjs";

const usable = question => question.inExams !== false;
const questionFormats = ["single_choice", "true_false", "written", "match", "classify", "order"];

export const questionOf = (terms, record) =>
  terms[record.termId]?.topics.find(t => t.id === record.topicId)?.questions.find(p => p.id === record.id);
// `topics` maps a topic id to { materia, capitulo, tema }.
export const subjectIdOf = (attempt, topics) => attempt.subjectId ?? topics.get(attempt.questions[0]?.topicId)?.subject.id;

function newRecord(question, termId, topicId, phase) {
  const { options, items } = optionSequence(question);
  return { id: question.id, termId, topicId, ...(phase ? { phase } : {}), options, items,
    draft: null, answer: null, correct: null };
}

// The same locks the room shows, checked again before starting: hiding a button is not enough.
export function canChallenge({ type, subject, term, topicIds, passed, attempts, subjectOf }) {
  if (type === "dragon") return finalBossState(subject, attempts, subjectOf).can;
  if (!topicIds) return golemStateOf(term, passed, attempts).can;
  const available = new Set(eligibleTopics(term, passed).map(t => t.id));
  return topicIds.length > 0 && topicIds.every(id => available.has(id));
}

// Golem of a whole term, or of the chosen topics. Null when there is nothing to ask.
export function createGolemAttempt({ subjectId, term, topicIds = null }) {
  const scope = topicIds ? { ...term, topics: term.topics.filter(t => topicIds.includes(t.id)) } : term;
  const chosen = selectBoss(scope, shuffle, (question, topic) => newRecord(question, term.id, topic.id));
  if (!chosen.questions.length) return null;
  const attempt = { id: newAttemptId(), subjectId, type: "boss", selection: [term.id], ...chosen,
    index: 0, fight: true, starRules: 2, rules: rulesForAttempt(), ...(topicIds ? { chosenTopics: [...topicIds] } : {}) };
  attempt.lives = initialLives(attempt.questions);
  return attempt;
}

// Dragon: every topic of the chosen terms, varied formats, and questions other than the ones of the previous attempt.
export function createDragonAttempt({ subjectId, termIds, terms, previousAttempt }) {
  const previous = new Set(previousAttempt?.questions.map(p => p.id) ?? []);
  const usedFormats = new Set();
  const groupsByTerm = termIds.map(id => {
    const { name, topics } = terms[id];
    const frequency = Object.fromEntries(questionFormats.map(format => [format,
      topics.filter(topic => topic.questions.some(p => usable(p) && p.type === format)).length]));
    return shuffle([...topics]).map(topic => {
      const bank = shuffle(topic.questions.filter(usable));
      const wanted = questionFormats.filter(format => !usedFormats.has(format) && bank.some(p => p.type === format))
        .sort((a, b) => frequency[a] - frequency[b])[0];
      return chooseTopicQuestions(bank, previous, wanted).map(question => {
        usedFormats.add(question.type);
        return newRecord(question, id, topic.id, name);
      });
    });
  });
  const share = dealDragon(groupsByTerm);
  const questions = share.questions.sort((a, b) => termIds.indexOf(a.termId) - termIds.indexOf(b.termId));
  if (termIds.length > 1) addMixedPhase(questions, { termIds, terms, limit: share.limit });
  if (!questions.length) return null;
  return { id: newAttemptId(), subjectId, type: "dragon", selection: termIds, questions, index: 0, rules: rulesForAttempt(),
    reducedCoverage: share.reduced, coverage: { topics: share.topics, covered: share.covered }, lives: initialLives(questions) };
}

// With several terms, one extra question of each while there is room.
function addMixedPhase(questions, { termIds, terms, limit }) {
  const used = new Set(questions.map(p => p.id));
  const concepts = new Set();
  for (const id of termIds) {
    if (questions.length >= limit) break;
    const [chosen] = shuffle(terms[id].topics.flatMap(topic => topic.questions.map(question => ({ topic, question })))
      .filter(({ question }) => usable(question) && !used.has(question.id) && !concepts.has(question.conceptId)));
    if (!chosen) continue;
    questions.push(newRecord(chosen.question, id, chosen.topic.id, "Fase mixta"));
    used.add(chosen.question.id);
    concepts.add(chosen.question.conceptId);
  }
}

export function startAttempt(game, attempt) {
  game.activeExam = attempt;
  recordEncounter(game, attempt, attempt.subjectId);
}

// Marks the current question and moves on. Returns the turn to animate and whether the fight is over.
export function answerQuestion(game, attempt, { evaluation, topic, now = new Date() }) {
  const record = attempt.questions[attempt.index];
  const healthBefore = attempt.lives > 0 ? bossShield(attempt).remaining : null;
  record.answer = record.draft;
  record.correct = evaluation.status === "correct";
  if (attempt.fight) {
    record.date = now.toISOString();
    if (record.correct && !game.xpIds.includes(record.id)) {
      game.xpIds.push(record.id);
      attempt.xpEarned = (attempt.xpEarned ?? 0) + 10;
    } else if (record.correct) attempt.repeatedCopper = (attempt.repeatedCopper ?? 0) + 1; // repeated: 1 copper at the end
    if (!record.correct) scheduleReinforcement(attempt, topic, (p, t) => newRecord(p, record.termId, t.id), shuffle);
  }
  const turn = healthBefore === null ? null : { key: `${record.id}:${attempt.index}`,
    final: healthBefore > 0 && bossShield(attempt).remaining === 0 };
  attempt.index++;
  // Attempts from before hearts existed (no `vidas`) run to the last question.
  const fallen = attempt.lives > 0 && remainingLives(attempt) === 0;
  if (fallen) closeByDefeat(attempt);
  return { turn, finished: fallen || attempt.index === attempt.questions.length };
}

// Closes an attempt that was finished, lost, or ended once victory was certain: rewards and history.
export function closeAttempt(game, attempt, { subject, terms, subjectOf, achievements, now = new Date() }) {
  attempt.date = now.toISOString();
  if (attempt.type === "dragon") {
    // The Dragon pays at the end, so it does not reveal which answers were right.
    const right = attempt.questions.filter(p => p.correct);
    attempt.repeatedCopper = right.filter(p => game.xpIds.includes(p.id)).length;
    const fresh = right.filter(p => !game.xpIds.includes(p.id)).map(p => p.id);
    game.xpIds.push(...fresh);
    attempt.xpEarned = fresh.length * 10;
    attempt.bonusGold = rewardDragon(game, subject.id, attempt);
  }
  rewardRepeats(game, attempt);
  (game.exams ??= []).push(attempt);
  if (attempt.type === "dragon") recordFinalBossAchievements(game, subject, terms, subjectOf, achievements);
  game.activeExam = null;
}

// Only once victory is certain; only what was answered counts.
export function endWithVictory(attempt) {
  if (!attempt || !victorySecured(attempt)) return false;
  closeByVictory(attempt);
  return true;
}
export function keepFighting(attempt) {
  if (!attempt || !victorySecured(attempt)) return false;
  attempt.following = true;
  return true;
}

// One paused attempt per subject; a second one goes to the list of others.
export function pauseAttempt(game, subjectId) {
  const paused = game.examsBySubject ??= {};
  if (paused[subjectId]) (game.otherExams ??= []).push(paused[subjectId]);
  paused[subjectId] = game.activeExam;
  game.activeExam = null;
}
export function resumeAttempt(game, subjectId) {
  const paused = game.examsBySubject?.[subjectId];
  if (game.activeExam || !paused) return false;
  game.activeExam = paused;
  delete game.examsBySubject[subjectId];
  return true;
}
export function resumeOther(game, index) {
  if (game.activeExam) return false;
  const [attempt] = game.otherExams.splice(index, 1);
  if (!attempt) return false;
  game.activeExam = attempt;
  return true;
}
export function abandonAttempt(game, subjectOf) {
  const attempt = game.activeExam;
  if (attempt) recordEncounter(game, attempt, subjectOf(attempt));
  if (attempt?.id) (game.abandonedExams ??= []).push(attempt.id);
  game.activeExam = null;
}

const phaseOf = (attempt, phases) => attempt.fight ? Math.min(phases - 1,
  Math.floor(attempt.index * phases / Math.max(1, attempt.questions.filter(p => !p.reinforcement).length))) : 0;

// What the fight looks like now. `turn` is the last one, when its animation is still due: then `before` holds the state it starts from.
// `phases` is how many the creature has.
export function battleStatus(attempt, turn = null, phases = 1) {
  const previous = attempt.index > 0 ? attempt.questions[attempt.index - 1] : null;
  const withHearts = attempt.lives > 0;
  const animated = turn && previous && turn.key === `${previous.id}:${attempt.index - 1}` ? turn : null;
  const status = { previous, withHearts, animated, phase: phaseOf(attempt, phases), secured: victorySecured(attempt),
    copper: attempt.fight ? (attempt.xpEarned ?? 0) / 10 + (attempt.repeatedCopper ?? 0) : null };
  if (!withHearts) return status;
  const health = bossShield(attempt), hearts = { remaining: remainingLives(attempt), total: attempt.lives };
  const hitBoss = previous?.correct && !previous.reinforcement;
  // Reinforcement questions cost no hearts.
  const hitTeam = previous?.correct === false && !previous.reinforcement;
  return { ...status, health, hearts, hit: !previous ? "" : previous.correct ? "boss" : previous.reinforcement ? "" : "vale", before: {
    health: animated && hitBoss ? { ...health, remaining: Math.min(health.total, health.remaining + 1) } : health,
    hearts: animated && hitTeam ? { ...hearts, remaining: Math.min(hearts.total, hearts.remaining + 1) } : hearts } };
}

// Score of a closed attempt. `golem` has the stars and topics; null for the Dragon and for older attempts.
export function attemptScore(attempt) {
  const golem = attempt.fight ? bossResult(attempt) : null;
  const right = golem?.correctCount ?? attempt.questions.filter(p => p.correct).length;
  return { golem, right, total: golem?.total ?? attempt.planned ?? attempt.questions.length,
    passed: golem?.victory ?? (!attempt.fallen && reaches(right, attempt.questions.length, rulesOf(attempt).winPercent)) };
}
// Best golem result among the attempts of the same term and kind (whole term, or chosen topics).
export function bestGolemScore(attempts, attempt) {
  return attempts.filter(i => i.fight && i.selection[0] === attempt.selection[0] && Boolean(i.chosenTopics) === Boolean(attempt.chosenTopics))
    .map(i => bossResult(i)).sort((a, b) => b.stars - a.stars || b.ratio - a.ratio)[0] ?? attemptScore(attempt).golem;
}
export const copperOf = attempt => (attempt.xpEarned ?? 0) / 10 + (attempt.repeatedCopper ?? 0) + (attempt.bonusGold ?? 0);
export const firstWinReward = (rewards, attempt) =>
  (rewards ?? []).find(p => p.id === `golem:${attempt.selection[0]}` && p.moment >= Date.parse(attempt.date));
