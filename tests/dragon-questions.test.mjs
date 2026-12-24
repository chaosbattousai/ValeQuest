// The Dragon keeps its limit of questions (60), but always covers every topic of the chosen terms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { originalRules } from "../src/models/game-rules.mjs";
import { dealDragon } from "../src/models/boss-rules.mjs";

// A term of `topics` topics, each with `questions` chosen cards (as the challenge room builds them).
const term = (prefix, topics, questions = 3) => Array.from({ length: topics }, (_, t) =>
  Array.from({ length: questions }, (_, p) => ({ id: `${prefix}-t${t}-q${p}`, topicId: `${prefix}-t${t}` })));

test("con el tope de 60 cubre todos los temas mientras no pasen de 60", () => {
  assert.equal(originalRules.maxQuestions, 60);
  for (const [terms, topicsByTerm] of [[1, 12], [3, 12], [3, 18], [5, 12], [2, 30]]) {
    const groups = Array.from({ length: terms }, (_, i) => term(`p${i}`, topicsByTerm));
    const r = dealDragon(groups);
    assert.equal(r.topics, terms * topicsByTerm);
    assert.equal(r.covered, r.topics, `${terms} × ${topicsByTerm}: todos los temas`);
    assert.ok(r.questions.length <= 60, "respeta el tope");
    assert.equal(r.limit, 60);
  }
});

test("si los temas superan el tope, el tope sube al número de temas para no dejar ninguno fuera", () => {
  const groups = Array.from({ length: 8 }, (_, i) => term(`p${i}`, 13));
  const r = dealDragon(groups);
  assert.equal(r.topics, 104);
  assert.equal(r.limit, 104);
  assert.equal(r.covered, 104);
  assert.equal(r.questions.length, 104, "una pregunta por tema, no más de las necesarias");
  const one = dealDragon([term("a", 61, 1)]);
  assert.equal(one.limit, 61);
  assert.equal(one.covered, 61);
});

test("los temas sin preguntas aptas no cuentan como temas y no rompen nada", () => {
  const groups = [[...term("a", 3), [], []]];
  const r = dealDragon(groups);
  assert.equal(r.topics, 3);
  assert.equal(r.covered, 3);
  assert.deepEqual(dealDragon([[[], []]]), { questions: [], topics: 0, covered: 0, limit: 60, reduced: false });
  assert.deepEqual(dealDragon([]).questions, []);
});

test("la cobertura reducida solo avisa cuando se quedaron preguntas fuera, no temas", () => {
  const poco = dealDragon([term("a", 5)]);
  assert.equal(poco.reduced, false, "15 preguntas caben");
  const many = dealDragon([term("a", 30)]);
  assert.equal(many.reduced, true, "90 preguntas no caben en 60");
  assert.equal(many.covered, many.topics, "pero todos los temas siguen cubiertos");
});

test("con otro tope de configuración se aplica la misma regla", () => {
  const r = dealDragon([term("a", 4)], { ...originalRules, maxQuestions: 6 });
  assert.equal(r.limit, 6);
  assert.equal(r.covered, 4);
  assert.equal(r.questions.length, 6);
  const r2 = dealDragon([term("a", 9)], { ...originalRules, maxQuestions: 6 });
  assert.equal(r2.limit, 9);
  assert.equal(r2.covered, 9);
});
