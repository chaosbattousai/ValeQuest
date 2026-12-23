import test from "node:test";
import assert from "node:assert/strict";
import { gameFrom, recordsOf } from "../src/models/game-records.mjs";
import { fullGame } from "./saved_game.mjs";

const sent = records => JSON.parse(JSON.stringify(records));

test("a game with everything comes back the same", () => {
  assert.deepEqual(gameFrom(sent(recordsOf(fullGame))), fullGame);
});

test("the records use the names of the tables: no field of the game is left inside", () => {
  const names = new Set();
  const walk = value => { if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === "object") for (const [name, inner] of Object.entries(value)) { names.add(name); walk(inner); } };
  walk(sent(recordsOf(fullGame)));
  assert.deepEqual([...names].filter(name => !/^[a-z]+(_[a-z]+)*$/u.test(name)), []);
  for (const spanish of ["preguntas", "respuesta", "borrador", "orden", "misiones", "fecha", "momento"]) assert.ok(!names.has(spanish), spanish);
});

test("an empty game, or one with only what an old version saved, gets its lists", () => {
  const game = gameFrom(sent(recordsOf({ version: 2 })));
  assert.deepEqual([game.xpIds, game.misiones, game.simulacroActivo, game.temaActivo, game.preferencias.equipoTienda], [[], {}, null, null, {}]);
  assert.deepEqual(gameFrom(sent(recordsOf(game))), game);
});

test("the records of the family and dead preferences are never sent", () => {
  const family = { notasReales: [{ id: "n" }], notasLocales: [{}], ajustesOro: [{ cantidad: 9 }] };
  assert.deepEqual(recordsOf({ ...fullGame, ...family, preferencias: { ...fullGame.preferencias, accesorioLoki: "x" } }), recordsOf(fullGame));
});

test("what it cannot understand stops instead of being lost", () => {
  assert.throws(() => recordsOf({ ...fullGame, premios: [{ id: "otro:1", cantidad: 1, momento: 1 }] }), /desconocido/u);
  assert.throws(() => gameFrom({ schema: 2 }), /Actualiza la página/u);
  assert.throws(() => gameFrom(null), /Actualiza la página/u);
});
