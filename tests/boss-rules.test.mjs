import { gameContent } from "../scripts/content.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseTopicQuestions, selectBoss, scheduleReinforcement, bossResult } from "../src/models/boss-rules.mjs";

const shuffle = list => [...list].reverse();
const prepare = (p, t) => ({ id: p.id, topicId: t.id, correct: null });
const topic = (id, n) => ({ id, questions: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}` })) });

test("el simulacro selecciona tres preguntas diferentes o todas las disponibles", () => {
  const bank = topic("a", 5).questions;
  assert.equal(chooseTopicQuestions(bank, new Set(), null).length, 3);
  assert.equal(chooseTopicQuestions([...bank.slice(0, 2), bank[0]], new Set(), null).length, 2);
  assert.ok(!chooseTopicQuestions(bank, new Set(["a-0"]), null).some(p => p.id === "a-0"));
});

test("cada tema publicado aporta tres preguntas al combate y al simulacro", () => {
  const { catalogue, terms } = gameContent();
  for (const subject of catalogue.subjects) for (const term of subject.terms) {
    const data = terms[term.id];
    const fight = selectBoss(data, shuffle, prepare);
    assert.deepEqual(fight.insufficient, [], term.id);
    for (const t of data.topics) {
      assert.equal(fight.questions.filter(p => p.topicId === t.id).length, 3, t.id);
      assert.equal(chooseTopicQuestions(shuffle(t.questions), new Set(), null).length, 3, t.id);
    }
  }
});

test("cobertura de tres por tema sin repetir y aviso de banco insuficiente", () => {
  const chosen = selectBoss({ topics: [topic("a", 5), topic("b", 2)] }, shuffle, prepare);
  assert.equal(chosen.questions.length, 5);
  assert.equal(new Set(chosen.questions.map(p => p.id)).size, 5);
  assert.deepEqual(chosen.insufficient, [{ topicId: "b", available: 2 }]);
});

test("el refuerzo usa otra pregunta y respeta el límite", () => {
  const t = topic("a", 6), attempt = { questions: t.questions.slice(0, 3).map(p => prepare(p, t)) };
  assert.equal(scheduleReinforcement(attempt, t, prepare, shuffle, { maxQuestions: 60, maxReinforcements: 1 }), true);
  assert.equal(scheduleReinforcement(attempt, t, prepare, shuffle, { maxQuestions: 60, maxReinforcements: 1 }), false);
  assert.equal(new Set(attempt.questions.map(p => p.id)).size, 4);
});

test("la victoria exige terminar y las estrellas no ocultan temas débiles", () => {
  const questions = [...Array.from({ length: 20 }, (_, i) => ({ topicId: "a", correct: true })),
    { topicId: "b", correct: false }, { topicId: "a", correct: true, reinforcement: true }];
  const attempt = { questions, index: 1, insufficient: [] };
  assert.equal(bossResult(attempt).victory, false);
  attempt.index = questions.length;
  assert.equal(bossResult(attempt).stars, 2);
  assert.equal(bossResult(attempt).correctReinforcements, 1);
});
