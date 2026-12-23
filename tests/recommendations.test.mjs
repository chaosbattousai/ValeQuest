import { firstTerm } from "../scripts/content.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateTopic, trainingPriority, compareTrainings } from "../src/models/recommendations.mjs";
import { noteHelp, createMission, recordCheck, restoreMission, missionResult } from "../src/models/missions.mjs";
import { evaluate } from "../src/models/exercises.mjs";

const sample = (conceptId, status, moment) => ({ conceptId, status, moment, helps: [] });
test("un tema sin evidencia no se presenta como una dificultad", () => {
  const status = evaluateTopic([], 0, 1000);
  assert.equal(status.knowledge, "Sin evaluar");
  assert.equal(status.difficulty, false);
  assert.equal(status.mastered, false);
});
test("un error recomienda entrenamiento y la evidencia posterior puede corregirlo", () => {
  const error = sample("a", "incorrect", 1);
  assert.equal(evaluateTopic([error], 0, 3).difficulty, true);
  assert.equal(evaluateTopic([error, sample("a", "correct", 2)], 0, 3).difficulty, false);
  assert.equal(evaluateTopic([sample("a", "correct", 2)], 1, 3).difficulty, true);
});
test("el dominio suficiente y la práctica antigua se distinguen de una dificultad", () => {
  const data = [sample("a", "correct", 1), sample("b", "correct", 2), sample("c", "correct", 3)];
  const status = evaluateTopic(data, 0, 8 * 86400000);
  assert.equal(status.mastered, true);
  assert.equal(status.review, true);
  assert.equal(status.difficulty, false);
});

test("un entrenamiento breve se recupera con el tema completo", () => {
  const term = firstTerm("ingles");
  const topic = term.topics[0];
  const mission = createMission({ ...topic, missionSize: 3 });
  mission.stage = "practice";
  assert.equal(mission.phases.practice.length + mission.phases.challenge.length, 3);
  assert.ok(restoreMission(topic, JSON.parse(JSON.stringify(mission))));
});

test("en la quinta pregunta de una misión de 13, el avance y el dominio se calculan por separado", () => {
  const { topics: [topic] } = firstTerm("ingles");
  const mission = createMission(topic);
  const bank = new Map(topic.questions.map(p => [p.id, p]));
  mission.stage = "practice";
  mission.indexes.practice = 4;
  for (const [i, id] of mission.phases.practice.slice(0, 4).entries()) {
    const question = bank.get(id);
    const card = mission.questions[id];
    noteHelp(card, "hint-1", i + 1);
    card.draft = question.answer.optionId;
    recordCheck(mission, question, card, evaluate(question, card.draft), undefined, i + 1);
  }
  const fifth = bank.get(mission.phases.practice[4]);
  mission.questions[fifth.id].draft = fifth.answer.optionId;
  assert.deepEqual(missionResult(mission), { total: 13, answered: 4, rightCount: 4, goal: 11, passed: false });
  const samples = mission.phases.practice.slice(0, 4).map(id => ({
    ...mission.questions[id].checks[0], conceptId: bank.get(id).conceptId
  }));
  assert.equal(evaluateTopic(samples).knowledge, "50 %");
  const card = mission.questions[fifth.id];
  recordCheck(mission, fifth, card, evaluate(fifth, card.draft), undefined, 5);
  assert.equal(missionResult(mission).answered, 5);
});

test("el tablón prioriza dificultades, errores y menor dominio sin cambiar su cálculo", () => {
  const create = (name, knowledge, difficulty, statuses) => {
    const info = { knowledge, difficulty, review: false, mastered: !difficulty };
    return { topic: { name }, priority: trainingPriority(info, statuses.map(status => ({ status }))) };
  };
  const rows = [create("Dominado", "100 %", false, ["correct"]), create("Débil", "40 %", true, ["incorrect"]),
    create("Refuerzo", "75 %", true, ["incorrect"])].sort(compareTrainings);
  assert.deepEqual(rows.map(f => f.topic.name), ["Débil", "Refuerzo", "Dominado"]);
  assert.deepEqual(rows.map(f => f.priority.category), ["Entrenamiento prioritario", "Reforzar habilidad", "Habilidad dominada"]);
});
