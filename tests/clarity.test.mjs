// Every question says what has to be done. It keeps the clarity audit of 2026-12-04 from going back.
import { firstTerm } from "../scripts/content.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { supplementOf, evaluate } from "../src/models/exercises.mjs";
import { feedback } from "../src/views/question-view.mjs";

const load = firstTerm;
const questions = subject => load(subject).topics.flatMap(topic => topic.questions.map(question => ({ ...question, topic: topic.id.split("-").at(-1) })));
const startsWithOrder = /^\W*(?:[\u{1F300}-\u{1FAFF}☀-➿️‍\s]*)(elige|escribe|completa|une|ordena|clasifica|selecciona|marca|indica|relaciona|identifica|decide|lee|observa|copia|cambia|responde|encuentra|busca|di|se[ñn]ala)\b/iu;
const says = question => Boolean(question.instruction) || Boolean(question.context) || question.statement.includes("?") || startsWithOrder.test(question.statement);

test("Inglés: toda pregunta de completar o escribir dice qué hacer", () => {
  const without = questions("ingles").filter(p => !says(p)).map(p => p.id);
  assert.deepEqual(without, []);
});

test("Lengua: ninguna pregunta se responde «tocando» si en realidad lleva desplegables", () => {
  const touches = questions("lenguaje").filter(p => p.type === "classify" && /^Toca /u.test(p.statement)).map(p => p.id);
  assert.deepEqual(touches, []);
  const classifyWithoutInstruction = questions("lenguaje").filter(p => p.type === "classify" && !says(p)).map(p => p.id);
  assert.deepEqual(classifyWithoutInstruction, []);
});

test("Sociales: las afirmaciones y los espacios por completar dicen qué hacer", () => {
  const without = questions("sociales").filter(p => ["true_false", "written"].includes(p.type) && !says(p)).map(p => p.id);
  assert.deepEqual(without, []);
});

test("las instrucciones son cortas y ninguna repite la respuesta", () => {
  for (const subject of ["ingles", "lenguaje", "sociales"]) for (const question of questions(subject)) {
    if (!question.instruction) continue;
    assert.ok(question.instruction.length <= 120, `${question.id}: demasiado larga`);
    const answers = question.type === "written" ? question.answer.accepted : [];
    for (const answer of answers) assert.ok(!question.instruction.toLowerCase().includes(String(answer).toLowerCase()) || answer.length < 3,
      `${question.id}: la instrucción revela la respuesta`);
  }
});

test("«profe» se acepta como profesor o profesora", () => {
  const question = questions("lenguaje").find(p => p.id === "lenguaje-parcial1-co-p15");
  assert.deepEqual(question.answer.accepted, ["profesor", "profesora"]);
});

test("«laica y ___» acepta gratuita y obligatoria y dice cuál era la otra", () => {
  const question = questions("sociales").find(p => p.id === "sociales-parcial1-lai-12");
  for (const answer of ["gratuita", "obligatoria", " Obligatoria. "]) assert.equal(evaluate(question, answer).status, "correct", answer);
  assert.equal(evaluate(question, "barata").status, "incorrect");
  assert.match(supplementOf(question, "gratuita"), /También era obligatoria/u);
  assert.match(supplementOf(question, "obligatoria"), /También era gratuita/u);
  assert.equal(supplementOf(question, "barata"), null);
});

test("«García Moreno inició el ___» acepta ferrocarril y observatorio y nombra el otro", () => {
  const question = questions("sociales").find(p => p.id === "sociales-parcial1-gm2-12");
  for (const answer of ["ferrocarril", "el tren", "observatorio", "El observatorio astronómico"]) assert.equal(evaluate(question, answer).status, "correct", answer);
  assert.match(supplementOf(question, "tren"), /observatorio astronómico/u);
  assert.match(supplementOf(question, "observatorio"), /ferrocarril/u);
});

test("ninguna pregunta depende de un mapa o recurso que el juego no muestra", () => {
  const all = questions("sociales");
  assert.equal(all.length, 213);
  assert.deepEqual(all.filter(p => /seg[uú]n el mapa|mapa del cuaderno/iu.test(`${p.statement} ${p.context ?? ""}`)).map(p => p.id), []);
  const burguesia = all.find(p => p.id === "sociales-parcial1-plu1-09");
  assert.match(burguesia.statement, /comerciantes y empresarios con poder/u);
  assert.equal(burguesia.options.find(o => o.id === burguesia.answer.optionId).text, "La burguesía comercial");
});

test("al acertar con una respuesta válida, Vale lee cuál era la otra", () => {
  const question = questions("sociales").find(p => p.id === "sociales-parcial1-lai-12");
  assert.match(feedback(question, "correct", false, "obligatoria"), /¡También era gratuita!/u);
  assert.match(feedback(question, "correct", false, "gratuita"), /¡También era obligatoria!/u);
  const common = questions("ingles")[0];
  assert.match(feedback(common, "correct", false, "x"), new RegExp(common.explanation.slice(0, 6), "u"), "sin complementos se muestra la explicación de siempre");
});
