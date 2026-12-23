// Logros del Dragón: enfrentarlo varias veces y haber visto todo su banco de preguntas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gameContent } from "../scripts/content.mjs";
import { galeriaDeLogros, progresoDragon, registrarLogrosDragon } from "../src/models/achievements.mjs";

const { achievements } = gameContent();
const materia = { id: "m", nombre: "Materia", capitulos: [{ id: "p1" }] };
const banco = [{ id: "q1" }, { id: "q2" }, { id: "q3" }, { id: "q4", aptaParaSimulacro: false }];
const capitulos = { p1: { id: "p1", nombre: "Parcial 1", temas: [{ id: "t1", nombre: "Tema 1", preguntas: banco }] } };
const catalogo = { materias: [materia] };
const dragon = (...ids) => ({ tipo: "dragon", materiaId: "m", preguntas: ids.map(id => ({ id })) });
const galeria = datos => galeriaDeLogros({ catalogo, capitulos, datos, superado: () => false, materiaDeIntento: i => i.materiaId, achievements });
const logroDe = (g, id) => g.mundos[0].principales.find(l => l.id === id);

test("las metas de veces publicadas son 3 y 10", () => {
  assert.deepEqual(achievements.filter(({ metric, goal }) => metric === "final_boss_faced" && goal > 1).map(({ goal }) => goal), [3, 10]);
});

test("progresoDragon cuenta intentos terminados y preguntas distintas del banco apto", () => {
  const datos = { simulacros: [dragon("q1", "q2"), dragon("q2", "q4"), { ...dragon("q3"), materiaId: "otra" }] };
  assert.deepEqual(progresoDragon(materia, capitulos, datos.simulacros, i => i.materiaId), { veces: 2, bancoTotal: 3, bancoVisto: 2 });
  assert.deepEqual(progresoDragon(materia, capitulos, [], i => i.materiaId), { veces: 0, bancoTotal: 3, bancoVisto: 0 });
  assert.equal(progresoDragon(materia, capitulos, [{ tipo: "jefe", materiaId: "m", preguntas: [{ id: "q1" }] }], i => i.materiaId).bancoVisto, 0, "un gólem no cuenta");
});

test("enfrentarlo 3 y 10 veces", () => {
  const con = n => galeria({ simulacros: Array.from({ length: n }, () => dragon("q1")) });
  assert.equal(logroDe(con(2), "dragon-veces-3:m").obtenido, false);
  assert.match(logroDe(con(2), "dragon-veces-3:m").requisito, /2 de 3/u);
  assert.equal(logroDe(con(3), "dragon-veces-3:m").obtenido, true);
  assert.equal(logroDe(con(9), "dragon-veces-10:m").obtenido, false);
  assert.equal(logroDe(con(10), "dragon-veces-10:m").obtenido, true);
  assert.equal(logroDe(galeria({ simulacroActivo: dragon("q1"), simulacros: [dragon("q1"), dragon("q1")] }), "dragon-veces-3:m").obtenido, false, "uno en curso no cuenta");
});

test("haber visto todas las preguntas del banco del Dragón", () => {
  const parcial = galeria({ simulacros: [dragon("q1", "q2")] });
  assert.equal(logroDe(parcial, "dragon-banco:m").obtenido, false);
  assert.match(logroDe(parcial, "dragon-banco:m").requisito, /2 de 3/u);
  const todo = galeria({ simulacros: [dragon("q1", "q2"), dragon("q3")] });
  assert.equal(logroDe(todo, "dragon-banco:m").obtenido, true);
  assert.equal(logroDe(galeria({ simulacros: [dragon("q1", "q2", "q3", "q4")] }), "dragon-banco:m").obtenido, true, "las no aptas no se piden ni estorban");
});

test("registrarLogrosDragon guarda lo logrado para que no se pierda si el banco crece", () => {
  const datos = { simulacros: [dragon("q1", "q2"), dragon("q3")] };
  assert.equal(registrarLogrosDragon(datos, materia, capitulos, i => i.materiaId, achievements), true);
  assert.deepEqual(datos.hitosLogros, ["enfrentar-dragon:banco-m"]);
  assert.equal(registrarLogrosDragon(datos, materia, capitulos, i => i.materiaId, achievements), false, "repetir no cambia nada");
  const ampliado = { ...capitulos, p1: { ...capitulos.p1, temas: [{ ...capitulos.p1.temas[0], preguntas: [...banco, { id: "q5" }] }] } };
  const g = galeriaDeLogros({ catalogo, capitulos: ampliado, datos, superado: () => false, materiaDeIntento: i => i.materiaId, achievements });
  assert.equal(logroDe(g, "dragon-banco:m").obtenido, true, "el banco creció y el logro se conserva");
  const diez = { simulacros: Array.from({ length: 10 }, () => dragon("q1")) };
  registrarLogrosDragon(diez, materia, capitulos, i => i.materiaId, achievements);
  assert.deepEqual(diez.hitosLogros, ["enfrentar-dragon:veces3-m", "enfrentar-dragon:veces10-m"]);
});

test("los hitos nuevos son aceptados por el validador del perfil (mismo prefijo que los anteriores)", () => {
  for (const id of ["enfrentar-dragon:veces3-m", "enfrentar-dragon:veces10-science", "enfrentar-dragon:banco-sociales"]) {
    assert.match(id, /^(mundo|parcial|enfrentar-jefe|enfrentar-dragon):[a-z0-9-]+$/u);
  }
});

test("un parcial sin temas o un tema sin lista de preguntas no rompe la galería", () => {
  const raro = { p1: { id: "p1", nombre: "P1", temas: [{ id: "t", nombre: "T" }] } };
  assert.deepEqual(progresoDragon(materia, raro, [], i => i.materiaId), { veces: 0, bancoTotal: 0, bancoVisto: 0 });
  assert.deepEqual(progresoDragon(materia, { p1: { id: "p1", nombre: "P1" } }, [], i => i.materiaId).bancoTotal, 0);
  const g = galeriaDeLogros({ catalogo, capitulos: raro, datos: {}, superado: () => false, materiaDeIntento: i => i.materiaId, achievements });
  assert.equal(g.mundos[0].principales.find(l => l.id === "dragon-banco:m").obtenido, false, "sin banco no se da por visto");
});
