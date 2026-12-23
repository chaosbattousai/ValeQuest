// Rules of a boss fight, without screen or storage.
import assert from "node:assert/strict";
import test from "node:test";
import { abandonAttempt, answerQuestion, attemptScore, battleStatus, canChallenge, closeAttempt, createDragonAttempt, createGolemAttempt, endWithVictory,
  keepFighting, pauseAttempt, questionOf, resumeAttempt, resumeOther, startAttempt, subjectIdOf } from "../src/models/boss-attempt.mjs";
import { draftFromControl, moveCard } from "../src/controllers/answer-draft.mjs";

const question = (topic, n) => ({ id: `${topic}-p${n}`, conceptId: `${topic}-c${n}`, type: "single_choice", difficulty: 1, statement: `Pregunta ${n}`,
  options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], answer: "a" });
const topic = id => ({ id, name: id, questions: Array.from({ length: 12 }, (_, i) => question(id, i + 1)) });
const term = (id, topics) => ({ id, name: id, topics: topics.map(topic), concepts: [] });
const terms = { p1: term("p1", ["t1", "t2"]), p2: term("p2", ["t3"]) };
const subject = { id: "math", name: "Matemáticas", terms: [{ id: "p1" }, { id: "p2" }] };
const topics = new Map(Object.values(terms).flatMap(t => t.topics.map(topic => [topic.id, { subject, term: t, topic }])));
const subjectOf = attempt => subjectIdOf(attempt, topics);
const newGame = () => ({ xpIds: [], rewards: [], exams: [], activeExam: null });
const answer = (game, right) => {
  const attempt = game.activeExam, record = attempt.questions[attempt.index];
  record.draft = right ? "a" : "b";
  return answerQuestion(game, attempt, { evaluation: { status: right ? "correct" : "incorrect" }, topic: topics.get(record.topicId).topic });
};
const golemGame = () => {
  const game = newGame();
  startAttempt(game, createGolemAttempt({ subjectId: "math", term: terms.p1 }));
  return game;
};

test("a locked challenge cannot start, even when asked directly", () => {
  const base = { subject, term: terms.p1, attempts: [], subjectOf };
  assert.equal(canChallenge({ ...base, type: "boss", topicIds: null, passed: () => false }), false);
  assert.equal(canChallenge({ ...base, type: "boss", topicIds: null, passed: () => true }), true);
  assert.equal(canChallenge({ ...base, type: "boss", topicIds: ["t1"], passed: id => id === "t1" }), true);
  assert.equal(canChallenge({ ...base, type: "boss", topicIds: ["t1", "t2"], passed: id => id === "t1" }), false);
  assert.equal(canChallenge({ ...base, type: "boss", topicIds: [], passed: () => true }), false);
  assert.equal(canChallenge({ ...base, type: "dragon", passed: () => true }), false);
});

test("a golem of chosen topics only asks about them", () => {
  const attempt = createGolemAttempt({ subjectId: "math", term: terms.p1, topicIds: ["t2"] });
  assert.deepEqual([...new Set(attempt.questions.map(p => p.topicId))], ["t2"]);
  assert.deepEqual(attempt.chosenTopics, ["t2"]);
  assert.ok(attempt.lives > 0);
  assert.equal(createGolemAttempt({ subjectId: "math", term: { ...terms.p1, topics: [{ id: "t9", name: "", questions: [] }] } }), null);
});

test("the dragon covers every topic of the chosen terms without repeating questions", () => {
  const attempt = createDragonAttempt({ subjectId: "math", termIds: ["p1", "p2"], terms });
  const ids = attempt.questions.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...new Set(attempt.questions.map(p => p.topicId))].sort(), ["t1", "t2", "t3"]);
  assert.ok(attempt.questions.every(p => questionOf(terms, p)));
});

test("right answers give XP once and repeated ones give copper", () => {
  const game = golemGame(), first = game.activeExam.questions[0].id;
  game.xpIds.push(game.activeExam.questions[1].id);
  answer(game, true); answer(game, true);
  assert.equal(game.xpIds.filter(id => id === first).length, 1);
  assert.equal(game.activeExam.xpEarned, 10);
  assert.equal(game.activeExam.repeatedCopper, 1);
});

test("a miss costs a heart, is shown from the state before it, and brings reinforcement", () => {
  const game = golemGame(), attempt = game.activeExam, before = attempt.questions.length;
  const { turn } = answer(game, false);
  const status = battleStatus(attempt, turn);
  assert.equal(status.hit, "vale");
  assert.equal(status.before.hearts.remaining, status.hearts.remaining + 1);
  assert.ok(attempt.questions.length > before);
  assert.equal(battleStatus(attempt).before.hearts.remaining, status.hearts.remaining, "without a pending turn nothing moves");
});

test("losing every heart ends the fight and keeps it in the history", () => {
  const game = golemGame(), attempt = game.activeExam;
  let finished = false;
  while (!finished) ({ finished } = answer(game, false));
  closeAttempt(game, attempt, { subject, terms, subjectOf, achievements: [] });
  assert.equal(attempt.fallen, true);
  assert.equal(attemptScore(attempt).passed, false);
  assert.deepEqual(game.exams, [attempt]);
  assert.equal(game.activeExam, null);
});

test("the fight can only end early once 80 % is certain", () => {
  const game = golemGame(), attempt = game.activeExam;
  assert.equal(endWithVictory(attempt), false);
  assert.equal(keepFighting(attempt), false);
  while (!battleStatus(attempt).secured) answer(game, true);
  assert.equal(keepFighting(attempt), true);
  assert.equal(endWithVictory(attempt), true);
  closeAttempt(game, attempt, { subject, terms, subjectOf, achievements: [] });
  assert.equal(attemptScore(attempt).passed, true);
});

test("the dragon pays only at the end", () => {
  const game = newGame();
  startAttempt(game, createDragonAttempt({ subjectId: "math", termIds: ["p1"], terms }));
  const attempt = game.activeExam;
  let finished = false;
  while (!finished) {
    assert.deepEqual(game.xpIds, []);
    ({ finished } = answer(game, true));
  }
  closeAttempt(game, attempt, { subject, terms, subjectOf, achievements: [] });
  assert.equal(attempt.xpEarned, attempt.questions.length * 10);
  assert.equal(game.xpIds.length, attempt.questions.length);
});

test("pausing never loses another paused attempt, and abandoning gives no grade", () => {
  const game = golemGame(), first = game.activeExam;
  pauseAttempt(game, "math");
  startAttempt(game, createGolemAttempt({ subjectId: "math", term: terms.p1 }));
  const second = game.activeExam;
  assert.equal(resumeAttempt(game, "math"), false, "one fight at a time");
  assert.equal(resumeOther(game, 0), false);
  pauseAttempt(game, "math");
  assert.equal(game.examsBySubject.math, second);
  assert.deepEqual(game.otherExams, [first]);
  assert.equal(resumeOther(game, 0), true);
  assert.equal(game.activeExam, first);
  abandonAttempt(game, subjectOf);
  assert.deepEqual(game.abandonedExams, [first.id]);
  assert.deepEqual(game.exams, []);
  assert.equal(resumeAttempt(game, "math"), true);
  assert.equal(game.activeExam, second);
});

test("drafts read each kind of control", () => {
  assert.equal(draftFromControl({ type: "radio", value: "true" }, { type: "true_false" }), true);
  assert.equal(draftFromControl({ type: "radio", value: "a" }, { type: "single_choice" }), "a");
  assert.equal(draftFromControl({ type: "text", value: " x" }, { type: "written" }), " x");
  assert.deepEqual(draftFromControl({ type: "select-one", tagName: "SELECT", name: "b", value: "2" }, { type: "match" }, { a: "1" }), { a: "1", b: "2" });
  assert.equal(draftFromControl({ type: "button", tagName: "BUTTON" }, { type: "match" }), undefined);
  assert.deepEqual(moveCard(null, "a", true), ["a"]);
  assert.deepEqual(moveCard(["a", "b"], "a", false), ["b"]);
});
