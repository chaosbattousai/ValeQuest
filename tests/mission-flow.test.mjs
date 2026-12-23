// How missions advance and what home and the map show, without screen or storage.
import assert from "node:assert/strict";
import test from "node:test";
import { startedAdventures, subjectMap, termMap, topicsToReinforce, worldProgress } from "../src/models/adventure-summary.mjs";
import { pendingGrades } from "../src/models/game-merge.mjs";
import { undonePurchases } from "../src/models/purchases.mjs";
import { checkAnswer, currentExercise, moveMission, nextLabel, openMission, restoreSubjectSessions, reviewDue, startAnother, startReinforcement, startReview, startTraining,
  swapAttempt, topicPassed, visibleStages, xpFromHistory } from "../src/models/mission-flow.mjs";

const question = (topic, n) => ({ id: `${topic}-p${n}`, conceptId: `${topic}-c${n % 3}`, type: "true_false", difficulty: 1, statement: `Pregunta ${n}`, answer: { value: true } });
const topic = id => ({ id, name: id, goals: [], questions: Array.from({ length: 30 }, (_, i) => question(id, i + 1)) });
const term = (id, topics) => ({ id, name: id, topics: topics.map(topic), concepts: topics.flatMap(t => [0, 1, 2].map(n => ({ id: `${t}-c${n}`, name: `${t} concepto ${n}` }))) });
const terms = { p1: term("p1", ["t1", "t2"]), p2: term("p2", ["t3"]) };
const subject = { id: "math", name: "Matemáticas", terms: [{ id: "p1" }, { id: "p2" }] };
const topics = new Map(Object.values(terms).flatMap(t => t.topics.map(topic => [topic.id, { subject, term: t, topic }])));
const newGame = () => ({ missions: {}, history: {}, preferences: {}, xpIds: [], activeTopicId: null, exams: [] });
const passedIn = game => id => topicPassed(game, topics.get(id).topic);
const bankOf = id => new Map(topics.get(id).topic.questions.map(q => [q.id, q]));

// Answers the whole mission; `right` decides each answer from its position.
function play(game, id, right) {
  const mission = openMission(game, topics.get(id), 1000);
  if (mission.stage === "lesson") moveMission(mission, 1);
  for (let i = 0; mission.stage !== "summary"; i++) {
    const exercise = currentExercise(mission, bankOf(id)), good = right(i);
    exercise.card.draft = good;
    checkAnswer(game, mission, exercise, { status: good ? "correct" : "incorrect", answer: good });
    moveMission(mission, 1);
  }
  return mission;
}

test("a mission goes from lesson to summary and back, stage by stage", () => {
  const game = newGame(), mission = openMission(game, topics.get("t1"), 1000), bank = bankOf("t1");
  assert.equal(game.activeTopicId, "t1");
  assert.deepEqual(game.preferences.subjectSessions.math, { topicId: "t1", updated: 1000 });
  assert.equal(currentExercise(mission, bank), null, "a lesson has no question");
  moveMission(mission, 1); assert.equal(mission.stage, "practice");
  moveMission(mission, -1); assert.equal(mission.stage, "lesson");
  moveMission(mission, 1);
  while (mission.stage === "practice") moveMission(mission, 1);
  assert.equal(mission.stage, visibleStages(mission).at(-1) === "challenge" ? "challenge" : "summary");
  while (mission.stage !== "summary") {
    const exercise = currentExercise(mission, bank);
    assert.equal(nextLabel(mission, exercise), exercise.index + 1 < exercise.ids.length ? "Siguiente" : "Ver resumen");
    moveMission(mission, 1);
  }
  moveMission(mission, -1); assert.notEqual(mission.stage, "summary");
});

test("a right answer gives XP once and the topic passes at 80 %", () => {
  const game = newGame();
  play(game, "t1", () => true);
  assert.equal(new Set(game.xpIds).size, game.xpIds.length);
  assert.equal(passedIn(game)("t1"), true);
  assert.equal(passedIn(game)("t2"), false);
  play(game, "t2", i => i % 2 === 0);
  assert.equal(passedIn(game)("t2"), false);
});

test("reinforcement only asks what is pending", () => {
  const game = newGame();
  assert.equal(startReinforcement(play(game, "t1", () => true), bankOf("t1")), false);
  const mission = play(game, "t2", i => i > 1);
  assert.equal(startReinforcement(mission, bankOf("t2")), true);
  assert.equal(mission.stage, "reinforcement");
  assert.equal(currentExercise(mission, bankOf("t2")).ids.length, 2);
  while (mission.stage === "reinforcement") moveMission(mission, 1);
  assert.equal(mission.reinforcement.finished, true);
});

test("training, review and new attempts keep the earlier ones", () => {
  const game = newGame(), first = play(game, "t1", i => i > 0);
  startTraining(game, topics.get("t1").topic, []);
  assert.deepEqual(game.history.t1, [first]);
  const training = game.missions.t1;
  startTraining(game, topics.get("t1").topic, []);
  assert.equal(game.missions.t1, training, "an unfinished training continues");
  const another = startAnother(game, topics.get("t1").topic, "p1");
  assert.deepEqual(game.history.t1, [first, training]);
  assert.equal(swapAttempt(game, "t1", 0), true);
  assert.equal(game.missions.t1, first);
  assert.ok(game.history.t1.includes(another));
  assert.equal(swapAttempt(game, "t1", 9), false);
});

test("a concept not seen for a week is due for review, once", () => {
  const game = newGame(), day = 86400000;
  const evidence = [1, 2, 3].map(n => ({ topicId: "t1", conceptId: "t1-c1", questionId: `t1-p${n}`, status: "correct", helps: [], moment: day }));
  assert.equal(reviewDue(game, evidence, 2 * day), false);
  assert.equal(startReview(game, topics, evidence, 2 * day), null);
  assert.equal(startReview(game, topics, evidence, 20 * day), topics.get("t1"));
  assert.equal(game.missions.t1.review, true);
  assert.ok(Object.keys(game.missions.t1.questions).every(id => bankOf("t1").get(id).conceptId === "t1-c1"));
  assert.equal(reviewDue(game, evidence, 20 * day), false);
});

test("games of older versions get their XP list and a session per subject", () => {
  const game = newGame();
  play(game, "t1", i => i < 3);
  assert.deepEqual(xpFromHistory(game, topics.keys()).sort(), [...game.xpIds].sort());
  delete game.preferences.subjectSessions;
  restoreSubjectSessions(game, [subject], topics);
  assert.deepEqual(game.preferences.subjectSessions, { math: { topicId: "t1", updated: 0 } });
});

test("home and maps show the real progress", () => {
  const game = newGame(), passed = passedIn(game);
  assert.deepEqual(startedAdventures(game, [subject], topics), []);
  play(game, "t1", () => true);
  play(game, "t2", i => i > 3);
  const [adventure] = startedAdventures(game, [subject], topics);
  assert.deepEqual([adventure.topic.id, adventure.finished, adventure.toReinforce], ["t2", true, true]);
  assert.deepEqual(worldProgress(subject, terms, passed), { subject, terms: 2, missions: 3, done: 1 });
  const map = termMap({ game, subject, term: terms.p1, terms, topics, passed, chosenId: "t1" });
  assert.deepEqual(map.stops.map(stop => stop.info.passed), [true, false]);
  assert.equal(map.chosen.topic.id, "t1");
  assert.equal(map.board.length, 3);
  assert.equal(map.board[0].topic.id, "t2", "what needs work goes first");
  assert.deepEqual(topicsToReinforce(game, topics).map(t => t.id), ["t2"]);
  assert.equal(termMap({ game, subject, term: { ...terms.p1, topics: [] }, terms, topics, passed }), null);
  const world = subjectMap({ game, subject, terms, passed, subjectOf: attempt => attempt.subjectId });
  assert.equal(world.chosen, "p1");
  assert.equal(world.dragon.can, false);
});

test("a merge keeps grades still to send and tells which purchases were undone", () => {
  const purchase = id => ({ id, accessory: id, price: 1, moment: 1 });
  assert.deepEqual(undonePurchases({ purchases: [purchase("a"), purchase("b")] }, { purchases: [purchase("a")] }).map(p => p.id), ["b"]);
  const local = { localGrades: [{ profile: "p", grade: { id: "1" } }], schoolGrades: [{ id: "2" }, { id: "3" }] };
  assert.deepEqual(pendingGrades(local, { schoolGrades: [{ id: "3" }] }, null, "p").map(item => item.grade.id), ["1", "2"]);
  assert.deepEqual(pendingGrades(local, {}, "p", "p").map(item => item.grade.id), ["1"]);
});
