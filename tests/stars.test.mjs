// Stars of a topic: how many different questions of the bank were answered right (70 %, 85 %, 100 %).
import { firstTerm } from "../scripts/content.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { originalRules } from "../src/models/game-rules.mjs";
import { starsOf, topicStarsOf, topicSuccesses, missingForNext, questionsForStar, recordStars } from "../src/models/stars.mjs";

const bank = n => Array.from({ length: n }, (_, i) => ({ id: `q${i}` }));
const ids = (from, until) => Array.from({ length: until - from }, (_, i) => `q${from + i}`);

test("umbrales y redondeo hacia arriba", () => {
  assert.deepEqual([originalRules.topicOneStarPercent, originalRules.topicTwoStarPercent, originalRules.topicThreeStarPercent], [70, 85, 100]);
  assert.deepEqual([1, 2, 3].map(n => questionsForStar(16, n)), [12, 14, 16]);
  assert.deepEqual([1, 2, 3].map(n => questionsForStar(100, n)), [70, 85, 100]);
});

test("estrellasDe: bordes y bancos pequeños", () => {
  assert.equal(starsOf(11, 16), 0);
  assert.equal(starsOf(12, 16), 1);
  assert.equal(starsOf(14, 16), 2);
  assert.equal(starsOf(16, 16), 3);
  assert.equal(starsOf(0, 0), 0, "banco vacío");
  assert.equal(starsOf(1, 1), 3, "una pregunta acertada es el tema completo");
});

test("missingForNext", () => {
  assert.equal(missingForNext(0, 16), 12);
  assert.equal(missingForNext(12, 16), 2);
  assert.equal(missingForNext(14, 16), 2);
  assert.equal(missingForNext(16, 16), null);
  assert.equal(missingForNext(0, 0), null);
});

test("exitosDelTema cuenta solo ids del banco, sin repetir", () => {
  assert.equal(topicSuccesses(["a", "b", "b", "z"], { questions: [{ id: "a" }, { id: "b" }, { id: "c" }] }), 2);
});

test("estrellasDeTema: calculado, guardado y valores inválidos", () => {
  const topic = { id: "t", questions: bank(16) };
  assert.deepEqual(topicStarsOf({ xpIds: ids(0, 14) }, topic), { stars: 2, successes: 14, total: 16, missing: 2 });
  assert.equal(topicStarsOf({ xpIds: [], topicStars: { t: 2 } }, { id: "t", questions: bank(20) }).stars, 2, "la guardada no baja");
  for (const bad of [9, "x", -1, 1.5, null]) {
    assert.equal(topicStarsOf({ xpIds: ids(0, 12), topicStars: { t: bad } }, topic).stars, 1, `valor ${bad} ignorado`);
  }
  assert.equal(topicStarsOf({ xpIds: ids(0, 12), topicStars: "x" }, topic).stars, 1);
  assert.equal(topicStarsOf({}, topic).stars, 0, "sin xpIds ni estrellas guardadas");
});

test("faltan se calcula para la siguiente a la mostrada cuando la guardada es mayor", () => {
  // 2 saved, but with the larger bank only 5 of 40 are right: the next one is the third.
  const info = topicStarsOf({ xpIds: ids(0, 5), topicStars: { t: 2 } }, { id: "t", questions: bank(40) });
  assert.equal(info.stars, 2);
  assert.equal(info.missing, 40 - 5);
});

test("registrarEstrellas sube en silencio lo guardado y no baja", () => {
  const data = { xpIds: ids(0, 14) };
  const topic = { id: "t", questions: bank(16) };
  assert.deepEqual(recordStars(data, [topic]), [{ topicId: "t", from: 0, until: 2 }]);
  assert.equal(data.topicStars.t, 2);
  assert.deepEqual(recordStars(data, [topic]), []);
  assert.deepEqual(recordStars(data, [{ id: "t", questions: bank(32) }]), [], "el banco crece y la estrella no baja");
  assert.equal(data.topicStars.t, 2);
  data.xpIds = ids(0, 16);
  assert.deepEqual(recordStars(data, [topic]), [{ topicId: "t", from: 2, until: 3 }]);
});

test("registrarEstrellas ignora basura previa y no inventa temas", () => {
  const data = { xpIds: ids(0, 16), topicStars: { t: 7, old: 2 } };
  assert.deepEqual(recordStars(data, [{ id: "t", questions: bank(16) }]), [{ topicId: "t", from: 0, until: 3 }]);
  assert.equal(data.topicStars.t, 3);
  assert.equal(data.topicStars.old, 2, "no se borran claves de temas que ya no se ven");
  const empty = {};
  assert.deepEqual(recordStars(empty, [{ id: "n", questions: [] }]), []);
  assert.equal(empty.topicStars, undefined, "sin cambios no se crea el campo");
});

// --- Merge between devices and validation of the saved game ---
import { mergeGames } from "../src/models/game-merge.mjs";
import { openGameStorage } from "../src/data/game-storage.mjs";
import { gameKey } from "../src/data/player-storage.mjs";

const base = { version: 2, xpIds: [], rewards: [], missions: {}, history: {}, exams: [] };

test("la fusión conserva el máximo de estrellas por tema", () => {
  const joined = mergeGames({ ...base, topicStars: { a: 1, b: 3 } }, { ...base, topicStars: { a: 2, c: 1 } });
  assert.deepEqual(joined.topicStars, { a: 2, b: 3, c: 1 });
  assert.equal(Object.hasOwn(mergeGames(base, base), "topicStars"), false, "sin el campo en ningún lado no se inventa");
  assert.deepEqual(mergeGames({ ...base, topicStars: { a: 3 } }, base).topicStars, { a: 3 });
  assert.deepEqual(mergeGames(base, { ...base, topicStars: { a: 2 } }).topicStars, { a: 2 });
  assert.deepEqual(mergeGames({ ...base, topicStars: { a: 9, b: "x" } }, { ...base, topicStars: { a: 1 } }).topicStars, { a: 1 }, "valores inválidos no ganan");
});

test("el perfil acepta estrellasTema como objeto y rechaza otra forma", () => {
  const { topics } = firstTerm("sociales");
  const load = topicStars => {
    const values = new Map();
    const notices = [];
    const storage = () => ({ getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) });
    const options = { storage, topics: new Map(topics.map(t => [t.id, t])), report: m => notices.push(m) };
    const initial = openGameStorage(options);
    values.set(gameKey, JSON.stringify({ ...initial.data, topicStars }));
    const open = openGameStorage({ ...options, report: m => notices.push(m) });
    return { notices, data: open.data };
  };
  for (const good of [undefined, {}, { a: 3 }, { a: 9 }]) assert.deepEqual(load(good).notices, [], `forma ${JSON.stringify(good)} debe cargar`);
  for (const bad of [[], "x", 5, null]) assert.notDeepEqual(load(bad).notices, [], `forma ${JSON.stringify(bad)} debe rechazarse`);
});

// --- Vista ---
import { starsLabel, starsText } from "../src/views/stars-view.mjs";
import { characterSheet } from "../src/views/sheet-view.mjs";

test("textos de estrellas: símbolos y etiqueta accesible", () => {
  assert.deepEqual([0, 1, 2, 3].map(starsText), ["☆☆☆", "★☆☆", "★★☆", "★★★"]);
  assert.equal(starsLabel(0), "0 de 3 estrellas");
  assert.equal(starsLabel(1), "1 de 3 estrellas");
  assert.equal(starsLabel(3), "3 de 3 estrellas");
});

test("la Ficha muestra las estrellas de cada tema con texto accesible", () => {
  const module = { id: "cap", name: "Primer parcial", concepts: [{ id: "c1", name: "Concepto" }],
    topics: [{ id: "t1", name: "Tema uno", questions: [{ id: "q0", conceptId: "c1" }] }] };
  const html = characterSheet({ catalogue: { subjects: [{ id: "m", name: "Materia", terms: [{ id: "cap" }] }] }, terms: { cap: module },
    evidence: [], xpIds: new Set(), gold: 0, avatar: "", sprites: { width: 10, height: 10, character: "loki", states: { idle: { src: "x.png" } } },
    lokiOutfit: {}, accessories: [], backpackPurchases: "", passed: () => false, errors: () => 0, achievements: { general: [], worlds: [] },
    review: false, recommendations: [], medals: "", shelf: "", starsOf: id => id === "t1" ? 2 : 0 });
  assert.match(html, /aria-label="2 de 3 estrellas"/u);
  assert.ok(html.includes('star-full">★★</span><span class="star-empty">☆</span>'));
});

// --- Mensajes ---
import { missingMessage, earnedMessage } from "../src/views/stars-view.mjs";

test("el aviso de Loki dice cuántas estrellas se ganaron", () => {
  assert.equal(earnedMessage("Tema", 0, 1), "¡Ganaste una estrella en Tema!");
  assert.equal(earnedMessage("Tema", 1, 2), "¡Ganaste una estrella en Tema!");
  assert.equal(earnedMessage("Tema", 0, 3), "¡Ganaste 3 estrellas en Tema!");
  assert.equal(earnedMessage("Tema", 0, 2), "¡Ganaste 2 estrellas en Tema!");
});

test("mensajeFaltan no miente: banco vacío, 3 estrellas con banco ampliado y tema completo", () => {
  assert.equal(missingMessage({ successes: 14, total: 16, missing: 2 }), "Te faltan 2 preguntas nuevas para la siguiente estrella.");
  assert.equal(missingMessage({ successes: 15, total: 16, missing: 1 }), "Te falta 1 pregunta nueva para la siguiente estrella.");
  assert.equal(missingMessage({ successes: 16, total: 16, missing: null }), "¡Ya acertaste todas las preguntas de este tema!");
  assert.equal(missingMessage({ successes: 16, total: 20, missing: null }), "Tienes las 3 estrellas de este tema.", "banco ampliado tras ganar 3");
  assert.equal(missingMessage({ successes: 0, total: 0, missing: null }), "Este tema todavía no tiene preguntas.");
});
