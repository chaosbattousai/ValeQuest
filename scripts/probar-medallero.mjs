// Medallero de Vale: hasta 3 medallas elegidas, solo las poseídas, claves estables.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_LUCIDAS, alternarLucida, claveMedalla, normalizarLucidas } from "../juego/medallero.mjs";

test("claves: id simple o id#numero de parcial", () => {
  assert.equal(MAX_LUCIDAS, 3);
  assert.equal(claveMedalla("medals-english", 2), "medals-english#2");
  assert.equal(claveMedalla("medals-dragon-victory"), "medals-dragon-victory");
});

test("normalizar descarta duplicados, no poseídas y recorta a 3", () => {
  const poseidas = new Set(["a", "b", "c", "d"]);
  assert.deepEqual(normalizarLucidas(["a", "a", "b", "x", "c", "d"], poseidas), ["a", "b", "c"]);
  for (const entrada of [undefined, null, "texto", 5, {}]) assert.deepEqual(normalizarLucidas(entrada, poseidas), []);
});

test("alternar: quita, agrega con cupo, avisa si está lleno e ignora las no poseídas", () => {
  const poseidas = new Set(["a", "b", "c", "d"]);
  assert.deepEqual(alternarLucida(["a"], "a", poseidas), { lista: [], lleno: false });
  assert.deepEqual(alternarLucida(["a"], "b", poseidas), { lista: ["a", "b"], lleno: false });
  assert.deepEqual(alternarLucida(["a", "b", "c"], "d", poseidas), { lista: ["a", "b", "c"], lleno: true });
  assert.deepEqual(alternarLucida(["a", "b", "c"], "b", poseidas), { lista: ["a", "c"], lleno: false });
  assert.deepEqual(alternarLucida([], "z", poseidas), { lista: [], lleno: false });
});
