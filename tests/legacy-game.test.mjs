// What browsers and copies kept before version 1.8.0, with Spanish names, must open the same.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { openGameStorage } from "../src/data/game-storage.mjs";
import { accessKey, earlierCopyKey, gameKey, gameSpace, moveAccount, sessionKey, syncKey } from "../src/data/player-storage.mjs";
import { gameFrom } from "../src/models/game-records.mjs";
import { currentCopy, currentGame } from "../src/models/legacy-game.mjs";
import { read } from "../src/models/saved-game.mjs";
import { firstTerm } from "../scripts/content.mjs";

const { old, current } = JSON.parse(readFileSync(new URL("legacy_game.json", import.meta.url), "utf8"));
const browser = saved => {
  const values = new Map(Object.entries(saved).map(([key, value]) => [key, typeof value === "string" ? value : JSON.stringify(value)]));
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
};
const open = (space, topics = new Map()) => {
  const notices = [];
  return { ...openGameStorage({ storage: () => space, topics, report: text => notices.push(text) }), notices };
};

test("a game with everything gets the current names, and one that has them stays as it is", () => {
  assert.deepEqual(currentGame(old), current);
  assert.equal(currentGame(current), current);
  const family = { notasReales: [{ id: "n", materiaId: "m", capituloId: "c", fecha: "2026-12-01", nota: 8, maximo: 10, formato: "f", observaciones: "o", conceptos: ["k"], revision: 2 }],
    notasLocales: [{ perfil: "p", nota: { id: "n", nota: 9 }, anterior: { id: "n", nota: 8 } }], ajustesOro: [{ id: "a", cantidad: 5, motivo: "x", momento: 1, revision: 1 }] };
  const { schoolGrades, localGrades, coinAdjustments } = currentGame({ ...old, ...family });
  assert.deepEqual(schoolGrades, [{ id: "n", subjectId: "m", termId: "c", date: "2026-12-01", grade: 8, max: 10, format: "f", remarks: "o", concepts: ["k"], revision: 2 }]);
  assert.deepEqual(localGrades, [{ profile: "p", grade: { id: "n", grade: 9 }, previous: { id: "n", grade: 8 } }]);
  assert.deepEqual(coinAdjustments, [{ id: "a", count: 5, reason: "x", moment: 1, revision: 1 }]);
});

test("a copy file downloaded with an older version can be restored, and only by its owner", () => {
  const copy = { formato: "valequest-progreso", perfilId: "p", perfil: { version: 2, temaActivo: null, misiones: {}, historial: {}, preferencias: {},
    premios: [{ id: "repaso:2026-12-01", cantidad: 5, momento: 1 }] } };
  assert.deepEqual(currentCopy({ ...copy, perfil: old }), { format: "valequest-progress", profileId: "p", profile: current });
  assert.deepEqual(read(JSON.stringify(copy), new Map(), 0, "p").rewards, [{ id: "review:2026-12-01", count: 50, moment: 1 }], "and the older economy is converted");
  assert.throws(() => read(JSON.stringify(copy), new Map(), 0, "other"), /otra cuenta/u);
});

test("the first version of the saved game still opens", () => {
  const topic = firstTerm("sociales").topics[0], [question, other] = topic.questions;
  const order = ({ options = [], items = [] }) => ({ opciones: options.map(({ id }) => id), elementos: items.map(({ id }) => id) });
  const card = (entry, seen) => ({ orden: order(entry), borrador: null, revision: null, acertada: false, pistasVistas: seen });
  const first = { version: 1, temaActivo: topic.id, misiones: { [topic.id]: { fases: { practica: [question.id], reto: [other.id] }, indices: { practica: 0, reto: 0 },
    etapa: "practica", pausada: false, preguntas: { [question.id]: card(question, 2), [other.id]: card(other, 0) } } } };
  const space = gameSpace("p", browser({ "valequest.entrenamiento:p": first }));
  const { data, notices } = open(space, new Map([[topic.id, topic]]));
  assert.deepEqual(notices, []);
  assert.deepEqual(data.missions[topic.id].questions[question.id].helps, ["hint-1", "hint-2"]);
});

test("the game, its pending changes and the earlier copy move once; the old game stays as a safety copy", () => {
  const sync = { perfil: "p", revision: 4, pendiente: true, comprasConfirmadas: ["c"], envio: { revision: 4, datos: old } };
  const storage = browser({ "valequest.perfil:p": old, "valequest.estado.nube:p": sync, "valequest.perfil.antes-del-acceso:p": old, "valequest.partida.migrada:p": "1" });
  const space = gameSpace("p", storage);
  assert.deepEqual(JSON.parse(space.getItem(gameKey)), current);
  assert.deepEqual(JSON.parse(space.getItem(syncKey)), { profile: "p", revision: 4, pending: true, confirmedPurchases: ["c"], sending: { revision: 4, data: current } });
  assert.deepEqual(JSON.parse(space.getItem(earlierCopyKey)), current);
  assert.deepEqual(JSON.parse(storage.getItem("valequest.perfil:p")), old);
  space.setItem(gameKey, "later");
  assert.equal(gameSpace("p", storage).getItem(gameKey), "later", "the old game never comes back over the new one");
  assert.equal(gameSpace("other", storage).getItem(gameKey), null);
});

test("who was signed in stays signed in, and signing out is for good", () => {
  const storage = browser({ "valequest.sesion.nube": { access_token: "a" }, "valequest.acceso-jugadora": { perfil: "p", usuario: "u", nombre: "n" } });
  moveAccount(storage);
  assert.deepEqual(JSON.parse(storage.getItem(sessionKey)), { access_token: "a" });
  assert.deepEqual(JSON.parse(storage.getItem(accessKey)), { profile: "p", username: "u", name: "n" });
  storage.removeItem(sessionKey);
  moveAccount(storage);
  assert.equal(storage.getItem(sessionKey), null);
});

test("a game that cannot be read is not lost: it stays and the warning shows", () => {
  const storage = browser({ "valequest.perfil:p": "{broken" });
  const game = open(gameSpace("p", storage));
  assert.equal(game.notices.length, 1);
  assert.equal(game.save(), false);
  assert.equal(storage.getItem("valequest.perfil:p"), "{broken");
});

test("the helps written by a device that has not updated yet are read with the current codes", () => {
  const helps = ["pista-1", "solucion", "tabla-t1", "hint-2"];
  const game = gameFrom({ schema: 1, mission_attempts: [{ topic_id: "t", is_current: true, stage: "lesson", helps, questions: [], practice_index: 0, challenge_index: 0 }] });
  assert.deepEqual(game.missions.t.helps, ["hint-1", "solution", "table-t1", "hint-2"]);
});
