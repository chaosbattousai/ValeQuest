// Rules of a boss fight, without screen or storage.
import assert from "node:assert/strict";
import test from "node:test";
import { abandonAttempt, answerQuestion, attemptScore, battleStatus, canChallenge, closeAttempt, createDragonAttempt, createGolemAttempt, endWithVictory,
  keepFighting, pauseAttempt, questionOf, resumeAttempt, resumeOther, startAttempt, subjectIdOf } from "../src/models/boss-attempt.mjs";
import { draftFromControl, moveCard } from "../src/controllers/answer-draft.mjs";

const question = (topic, n) => ({ id: `${topic}-p${n}`, conceptoId: `${topic}-c${n}`, tipo: "opcion-multiple", dificultad: 1, enunciado: `Pregunta ${n}`,
  opciones: [{ id: "a", texto: "A" }, { id: "b", texto: "B" }], respuesta: "a" });
const topic = id => ({ id, nombre: id, preguntas: Array.from({ length: 12 }, (_, i) => question(id, i + 1)) });
const term = (id, topics) => ({ id, nombre: id, temas: topics.map(topic), conceptos: [] });
const terms = { p1: term("p1", ["t1", "t2"]), p2: term("p2", ["t3"]) };
const subject = { id: "math", nombre: "Matemáticas", capitulos: [{ id: "p1" }, { id: "p2" }] };
const topics = new Map(Object.values(terms).flatMap(t => t.temas.map(tema => [tema.id, { materia: subject, capitulo: t, tema }])));
const subjectOf = attempt => subjectIdOf(attempt, topics);
const newGame = () => ({ xpIds: [], premios: [], simulacros: [], simulacroActivo: null });
const answer = (game, right) => {
  const attempt = game.simulacroActivo, record = attempt.preguntas[attempt.indice];
  record.borrador = right ? "a" : "b";
  return answerQuestion(game, attempt, { evaluation: { estado: right ? "correcta" : "incorrecta" }, topic: topics.get(record.temaId).tema });
};
const golemGame = () => {
  const game = newGame();
  startAttempt(game, createGolemAttempt({ subjectId: "math", term: terms.p1 }));
  return game;
};

test("a locked challenge cannot start, even when asked directly", () => {
  const base = { subject, term: terms.p1, attempts: [], subjectOf };
  assert.equal(canChallenge({ ...base, type: "jefe", topicIds: null, passed: () => false }), false);
  assert.equal(canChallenge({ ...base, type: "jefe", topicIds: null, passed: () => true }), true);
  assert.equal(canChallenge({ ...base, type: "jefe", topicIds: ["t1"], passed: id => id === "t1" }), true);
  assert.equal(canChallenge({ ...base, type: "jefe", topicIds: ["t1", "t2"], passed: id => id === "t1" }), false);
  assert.equal(canChallenge({ ...base, type: "jefe", topicIds: [], passed: () => true }), false);
  assert.equal(canChallenge({ ...base, type: "dragon", passed: () => true }), false);
});

test("a golem of chosen topics only asks about them", () => {
  const attempt = createGolemAttempt({ subjectId: "math", term: terms.p1, topicIds: ["t2"] });
  assert.deepEqual([...new Set(attempt.preguntas.map(p => p.temaId))], ["t2"]);
  assert.deepEqual(attempt.temasElegidos, ["t2"]);
  assert.ok(attempt.vidas > 0);
  assert.equal(createGolemAttempt({ subjectId: "math", term: { ...terms.p1, temas: [{ id: "t9", nombre: "", preguntas: [] }] } }), null);
});

test("the dragon covers every topic of the chosen terms without repeating questions", () => {
  const attempt = createDragonAttempt({ subjectId: "math", termIds: ["p1", "p2"], terms });
  const ids = attempt.preguntas.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...new Set(attempt.preguntas.map(p => p.temaId))].sort(), ["t1", "t2", "t3"]);
  assert.ok(attempt.preguntas.every(p => questionOf(terms, p)));
});

test("right answers give XP once and repeated ones give copper", () => {
  const game = golemGame(), first = game.simulacroActivo.preguntas[0].id;
  game.xpIds.push(game.simulacroActivo.preguntas[1].id);
  answer(game, true); answer(game, true);
  assert.equal(game.xpIds.filter(id => id === first).length, 1);
  assert.equal(game.simulacroActivo.xpGanada, 10);
  assert.equal(game.simulacroActivo.cobreRepetido, 1);
});

test("a miss costs a heart, is shown from the state before it, and brings reinforcement", () => {
  const game = golemGame(), attempt = game.simulacroActivo, before = attempt.preguntas.length;
  const { turn } = answer(game, false);
  const status = battleStatus(attempt, turn);
  assert.equal(status.hit, "vale");
  assert.equal(status.before.hearts.restantes, status.hearts.restantes + 1);
  assert.ok(attempt.preguntas.length > before);
  assert.equal(battleStatus(attempt).before.hearts.restantes, status.hearts.restantes, "without a pending turn nothing moves");
});

test("losing every heart ends the fight and keeps it in the history", () => {
  const game = golemGame(), attempt = game.simulacroActivo;
  let finished = false;
  while (!finished) ({ finished } = answer(game, false));
  closeAttempt(game, attempt, { subject, terms, subjectOf, achievements: [] });
  assert.equal(attempt.caido, true);
  assert.equal(attemptScore(attempt).passed, false);
  assert.deepEqual(game.simulacros, [attempt]);
  assert.equal(game.simulacroActivo, null);
});

test("the fight can only end early once 80 % is certain", () => {
  const game = golemGame(), attempt = game.simulacroActivo;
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
  const attempt = game.simulacroActivo;
  let finished = false;
  while (!finished) {
    assert.deepEqual(game.xpIds, []);
    ({ finished } = answer(game, true));
  }
  closeAttempt(game, attempt, { subject, terms, subjectOf, achievements: [] });
  assert.equal(attempt.xpGanada, attempt.preguntas.length * 10);
  assert.equal(game.xpIds.length, attempt.preguntas.length);
});

test("pausing never loses another paused attempt, and abandoning gives no grade", () => {
  const game = golemGame(), first = game.simulacroActivo;
  pauseAttempt(game, "math");
  startAttempt(game, createGolemAttempt({ subjectId: "math", term: terms.p1 }));
  const second = game.simulacroActivo;
  assert.equal(resumeAttempt(game, "math"), false, "one fight at a time");
  assert.equal(resumeOther(game, 0), false);
  pauseAttempt(game, "math");
  assert.equal(game.simulacrosMateria.math, second);
  assert.deepEqual(game.simulacrosAlternativos, [first]);
  assert.equal(resumeOther(game, 0), true);
  assert.equal(game.simulacroActivo, first);
  abandonAttempt(game, subjectOf);
  assert.deepEqual(game.simulacrosAbandonados, [first.id]);
  assert.deepEqual(game.simulacros, []);
  assert.equal(resumeAttempt(game, "math"), true);
  assert.equal(game.simulacroActivo, second);
});

test("drafts read each kind of control", () => {
  assert.equal(draftFromControl({ type: "radio", value: "true" }, { tipo: "verdadero-falso" }), true);
  assert.equal(draftFromControl({ type: "radio", value: "a" }, { tipo: "opcion-multiple" }), "a");
  assert.equal(draftFromControl({ type: "text", value: " x" }, { tipo: "escrita" }), " x");
  assert.deepEqual(draftFromControl({ type: "select-one", tagName: "SELECT", name: "b", value: "2" }, { tipo: "unir" }, { a: "1" }), { a: "1", b: "2" });
  assert.equal(draftFromControl({ type: "button", tagName: "BUTTON" }, { tipo: "unir" }), undefined);
  assert.deepEqual(moveCard(null, "a", true), ["a"]);
  assert.deepEqual(moveCard(["a", "b"], "a", false), ["b"]);
});
