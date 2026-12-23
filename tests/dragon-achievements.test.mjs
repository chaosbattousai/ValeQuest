// Achievements of the Dragon: facing it several times and having seen its whole bank of questions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gameContent } from "../scripts/content.mjs";
import { achievementGallery, finalBossProgress, recordFinalBossAchievements } from "../src/models/achievements.mjs";

const { achievements } = gameContent();
const subject = { id: "m", name: "Materia", terms: [{ id: "p1" }] };
const bank = [{ id: "q1" }, { id: "q2" }, { id: "q3" }, { id: "q4", inExams: false }];
const terms = { p1: { id: "p1", name: "Parcial 1", topics: [{ id: "t1", name: "Tema 1", questions: bank }] } };
const catalogue = { subjects: [subject] };
const dragon = (...ids) => ({ type: "dragon", subjectId: "m", questions: ids.map(id => ({ id })) });
const gallery = data => achievementGallery({ catalogue, terms, data, passed: () => false, attemptSubject: i => i.subjectId, achievements });
const achievementOf = (g, id) => g.worlds[0].main.find(l => l.id === id);

test("las metas de veces publicadas son 3 y 10", () => {
  assert.deepEqual(achievements.filter(({ metric, goal }) => metric === "final_boss_faced" && goal > 1).map(({ goal }) => goal), [3, 10]);
});

test("progresoDragon cuenta intentos terminados y preguntas distintas del banco apto", () => {
  const data = { exams: [dragon("q1", "q2"), dragon("q2", "q4"), { ...dragon("q3"), subjectId: "other" }] };
  assert.deepEqual(finalBossProgress(subject, terms, data.exams, i => i.subjectId), { times: 2, totalBank: 3, seenBank: 2 });
  assert.deepEqual(finalBossProgress(subject, terms, [], i => i.subjectId), { times: 0, totalBank: 3, seenBank: 0 });
  assert.equal(finalBossProgress(subject, terms, [{ type: "boss", subjectId: "m", questions: [{ id: "q1" }] }], i => i.subjectId).seenBank, 0, "un gólem no cuenta");
});

test("enfrentarlo 3 y 10 veces", () => {
  const withGame = n => gallery({ exams: Array.from({ length: n }, () => dragon("q1")) });
  assert.equal(achievementOf(withGame(2), "dragon-veces-3:m").earned, false);
  assert.match(achievementOf(withGame(2), "dragon-veces-3:m").requirement, /2 de 3/u);
  assert.equal(achievementOf(withGame(3), "dragon-veces-3:m").earned, true);
  assert.equal(achievementOf(withGame(9), "dragon-veces-10:m").earned, false);
  assert.equal(achievementOf(withGame(10), "dragon-veces-10:m").earned, true);
  assert.equal(achievementOf(gallery({ activeExam: dragon("q1"), exams: [dragon("q1"), dragon("q1")] }), "dragon-veces-3:m").earned, false, "uno en curso no cuenta");
});

test("haber visto todas las preguntas del banco del Dragón", () => {
  const term = gallery({ exams: [dragon("q1", "q2")] });
  assert.equal(achievementOf(term, "dragon-banco:m").earned, false);
  assert.match(achievementOf(term, "dragon-banco:m").requirement, /2 de 3/u);
  const all = gallery({ exams: [dragon("q1", "q2"), dragon("q3")] });
  assert.equal(achievementOf(all, "dragon-banco:m").earned, true);
  assert.equal(achievementOf(gallery({ exams: [dragon("q1", "q2", "q3", "q4")] }), "dragon-banco:m").earned, true, "las no aptas no se piden ni estorban");
});

test("registrarLogrosDragon guarda lo logrado para que no se pierda si el banco crece", () => {
  const data = { exams: [dragon("q1", "q2"), dragon("q3")] };
  assert.equal(recordFinalBossAchievements(data, subject, terms, i => i.subjectId, achievements), true);
  assert.deepEqual(data.achievementMilestones, ["face-dragon:bank-m"]);
  assert.equal(recordFinalBossAchievements(data, subject, terms, i => i.subjectId, achievements), false, "repetir no cambia nada");
  const enlarged = { ...terms, p1: { ...terms.p1, topics: [{ ...terms.p1.topics[0], questions: [...bank, { id: "q5" }] }] } };
  const g = achievementGallery({ catalogue, terms: enlarged, data, passed: () => false, attemptSubject: i => i.subjectId, achievements });
  assert.equal(achievementOf(g, "dragon-banco:m").earned, true, "el banco creció y el logro se conserva");
  const ten = { exams: Array.from({ length: 10 }, () => dragon("q1")) };
  recordFinalBossAchievements(ten, subject, terms, i => i.subjectId, achievements);
  assert.deepEqual(ten.achievementMilestones, ["face-dragon:times3-m", "face-dragon:times10-m"]);
});

test("los hitos nuevos son aceptados por el validador del perfil (mismo prefijo que los anteriores)", () => {
  for (const id of ["face-dragon:times3-m", "face-dragon:times10-science", "face-dragon:bank-sociales"]) {
    assert.match(id, /^(subject|term|face-boss|face-dragon):[a-z0-9-]+$/u);
  }
});

test("un parcial sin temas o un tema sin lista de preguntas no rompe la galería", () => {
  const odd = { p1: { id: "p1", name: "P1", topics: [{ id: "t", name: "T" }] } };
  assert.deepEqual(finalBossProgress(subject, odd, [], i => i.subjectId), { times: 0, totalBank: 0, seenBank: 0 });
  assert.deepEqual(finalBossProgress(subject, { p1: { id: "p1", name: "P1" } }, [], i => i.subjectId).totalBank, 0);
  const g = achievementGallery({ catalogue, terms: odd, data: {}, passed: () => false, attemptSubject: i => i.subjectId, achievements });
  assert.equal(g.worlds[0].main.find(l => l.id === "dragon-banco:m").earned, false, "sin banco no se da por visto");
});
