// El Dragón mantiene su tope de preguntas (60), pero siempre cubre todos los temas de los parciales elegidos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { originalRules } from "../src/models/game-rules.mjs";
import { repartirDragon } from "../src/models/boss-rules.mjs";

// Un parcial de `temas` temas, cada uno con `preguntas` fichas elegidas (como las arma la sala de desafíos).
const parcial = (prefijo, temas, preguntas = 3) => Array.from({ length: temas }, (_, t) =>
  Array.from({ length: preguntas }, (_, p) => ({ id: `${prefijo}-t${t}-q${p}`, temaId: `${prefijo}-t${t}` })));

test("con el tope de 60 cubre todos los temas mientras no pasen de 60", () => {
  assert.equal(originalRules.maxQuestions, 60);
  for (const [parciales, temasPorParcial] of [[1, 12], [3, 12], [3, 18], [5, 12], [2, 30]]) {
    const grupos = Array.from({ length: parciales }, (_, i) => parcial(`p${i}`, temasPorParcial));
    const r = repartirDragon(grupos);
    assert.equal(r.temas, parciales * temasPorParcial);
    assert.equal(r.cubiertos, r.temas, `${parciales} × ${temasPorParcial}: todos los temas`);
    assert.ok(r.preguntas.length <= 60, "respeta el tope");
    assert.equal(r.limite, 60);
  }
});

test("si los temas superan el tope, el tope sube al número de temas para no dejar ninguno fuera", () => {
  const grupos = Array.from({ length: 8 }, (_, i) => parcial(`p${i}`, 13));
  const r = repartirDragon(grupos);
  assert.equal(r.temas, 104);
  assert.equal(r.limite, 104);
  assert.equal(r.cubiertos, 104);
  assert.equal(r.preguntas.length, 104, "una pregunta por tema, no más de las necesarias");
  const una = repartirDragon([parcial("a", 61, 1)]);
  assert.equal(una.limite, 61);
  assert.equal(una.cubiertos, 61);
});

test("los temas sin preguntas aptas no cuentan como temas y no rompen nada", () => {
  const grupos = [[...parcial("a", 3), [], []]];
  const r = repartirDragon(grupos);
  assert.equal(r.temas, 3);
  assert.equal(r.cubiertos, 3);
  assert.deepEqual(repartirDragon([[[], []]]), { preguntas: [], temas: 0, cubiertos: 0, limite: 60, reducida: false });
  assert.deepEqual(repartirDragon([]).preguntas, []);
});

test("la cobertura reducida solo avisa cuando se quedaron preguntas fuera, no temas", () => {
  const poco = repartirDragon([parcial("a", 5)]);
  assert.equal(poco.reducida, false, "15 preguntas caben");
  const mucho = repartirDragon([parcial("a", 30)]);
  assert.equal(mucho.reducida, true, "90 preguntas no caben en 60");
  assert.equal(mucho.cubiertos, mucho.temas, "pero todos los temas siguen cubiertos");
});

test("con otro tope de configuración se aplica la misma regla", () => {
  const r = repartirDragon([parcial("a", 4)], { ...originalRules, maxQuestions: 6 });
  assert.equal(r.limite, 6);
  assert.equal(r.cubiertos, 4);
  assert.equal(r.preguntas.length, 6);
  const r2 = repartirDragon([parcial("a", 9)], { ...originalRules, maxQuestions: 6 });
  assert.equal(r2.limite, 9);
  assert.equal(r2.cubiertos, 9);
});
