// The medals the player shows: up to 3, only owned ones, stable keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_DISPLAYED, toggleDisplayedMedal, medalKey, normalizeDisplayed } from "../src/models/medals.mjs";

test("claves: id simple o id#number de parcial", () => {
  assert.equal(MAX_DISPLAYED, 3);
  assert.equal(medalKey("medals-english", 2), "medals-english#2");
  assert.equal(medalKey("medals-dragon-victory"), "medals-dragon-victory");
});

test("normalizar descarta duplicados, no poseídas y recorta a 3", () => {
  const owned = new Set(["a", "b", "c", "d"]);
  assert.deepEqual(normalizeDisplayed(["a", "a", "b", "x", "c", "d"], owned), ["a", "b", "c"]);
  for (const entry of [undefined, null, "text", 5, {}]) assert.deepEqual(normalizeDisplayed(entry, owned), []);
});

test("alternar: quita, agrega con cupo, avisa si está lleno e ignora las no poseídas", () => {
  const owned = new Set(["a", "b", "c", "d"]);
  assert.deepEqual(toggleDisplayedMedal(["a"], "a", owned), { list: [], full: false });
  assert.deepEqual(toggleDisplayedMedal(["a"], "b", owned), { list: ["a", "b"], full: false });
  assert.deepEqual(toggleDisplayedMedal(["a", "b", "c"], "d", owned), { list: ["a", "b", "c"], full: true });
  assert.deepEqual(toggleDisplayedMedal(["a", "b", "c"], "b", owned), { list: ["a", "c"], full: false });
  assert.deepEqual(toggleDisplayedMedal([], "z", owned), { list: [], full: false });
});

// --- Vista: piezas, vitrina interactiva y repisa ---
import { medalCase, medalShelf } from "../src/views/medal-case-view.mjs";
import { medalPieces } from "../src/models/medals.mjs";

const catalogue = [
  { id: "m1", name: "Estrella", slot: "medal", icon: "m1.png" },
  { id: "medals-english", name: "Inglés", slot: "medal", icon: "english.png", earnedBy: "term_passed", subject: "ingles", numberAt: [128, 187] },
  { id: "medals-math", name: "Matemáticas", slot: "medal", icon: "math.png", earnedBy: "term_passed", subject: "matematicas" }
];
const achievements = [
  { id: "medals-english", times: 2, requirement: "Completa el parcial 1.", unit: ["parcial", "parciales"],
    won: [{ number: 1, text: "parcial 1" }, { number: 2, text: "parcial 2" }] },
  { id: "medals-math", times: 0, requirement: "Completa el parcial 1 de Matemáticas.", unit: ["parcial", "parciales"], won: [] }
];
const bought = [catalogue[0]];

test("piezas: claves por parcial y solo poseídas las ganadas o compradas", () => {
  const pieces = medalPieces(bought, achievements, catalogue);
  assert.deepEqual(pieces.map(p => p.key), ["m1", "medals-english#1", "medals-english#2", "medals-math#1"]);
  assert.deepEqual(pieces.map(p => p.owned), [true, true, true, false]);
});

test("vitrina interactiva: botones solo para poseídas y estado en aria-pressed", () => {
  const html = medalCase(bought, undefined, achievements, catalogue, { shown: ["m1"], interactive: true });
  assert.match(html, /data-action="display-medal"[^>]*data-key="m1"[^>]*aria-pressed="true"|data-key="m1"[^>]*aria-pressed="true"/u);
  assert.match(html, /data-key="medals-english#2"[^>]*aria-pressed="false"/u);
  assert.doesNotMatch(html, /data-key="medals-math#1"/u);
  assert.match(html, />Quitar</u);
  assert.match(html, />Lucir</u);
});

test("la vitrina sin opciones no cambia (probador de la tienda)", () => {
  assert.doesNotMatch(medalCase(bought, undefined, achievements, catalogue), /display-medal/u);
});

test("repisa: miniaturas en el orden elegido y vacía sin elegidas", () => {
  const pieces = medalPieces(bought, achievements, catalogue);
  const html = medalShelf(pieces, ["medals-english#2", "m1"]);
  assert.equal((html.match(/<li/gu) ?? []).length, 2);
  assert.ok(html.indexOf("Inglés") < html.indexOf("Estrella"));
  assert.equal(medalShelf(pieces, []), "");
  assert.equal(medalShelf(pieces, ["no-existe"]), "");
});

// --- Sheet and backpack without the badges of Loki ---
import { characterSheet } from "../src/views/sheet-view.mjs";
import { backpack } from "../src/views/store-view.mjs";

test("la ficha usa el medallero de Vale y ya no tiene insignias de Loki", () => {
  const html = characterSheet({ catalogue: { subjects: [] }, terms: {}, evidence: [], xpIds: new Set(), gold: 0, avatar: "",
    sprites: { width: 10, height: 10, character: "loki", states: { idle: { src: "x.png" } } }, lokiOutfit: {}, accessories: [], backpackPurchases: "", passed: () => false, errors: () => 0,
    achievements: { general: [], worlds: [] }, review: false, recommendations: [],
    medals: '<p id="m">medallero</p>', shelf: '<ul id="r"></ul>' });
  assert.match(html, /id="m"/u);
  assert.match(html, /id="r"/u);
  assert.doesNotMatch(html, /Insignias de Loki|badge-equipada-rpg|backpack-rpg/u);
});

test("la mochila de accesorios ya no destaca medallas ni incluye la vitrina", () => {
  const medal = { id: "m1", name: "Estrella", slot: "medal", icon: "m1.png" };
  const hat = { id: "s1", name: "Gorro", slot: "head", icon: "s1.png", kind: "simple", layers: { front: "s1.png" } };
  const data = { purchases: [{ accessory: "m1" }, { accessory: "s1" }] };
  const html = backpack("loki", { loki: { character: "loki", states: { idle: { src: "x.png" } } } }, { loki: {} }, [medal, hat], data);
  assert.match(html, /Gorro/u);
  assert.doesNotMatch(html, /Destacar|showcase-medals|Estrella/u);
});

test("las medallas del Gólem de dos materias con el mismo parcial tienen claves distintas", () => {
  assert.equal(medalKey("medals-boss-victory", 1, "ingles"), "medals-boss-victory#ingles:1");
  const cat = [{ id: "medals-boss-victory", name: "Gólem", slot: "medal", icon: "boss.png", earnedBy: "boss_beaten" }];
  const lg = [{ id: "medals-boss-victory", times: 2, requirement: "x", unit: ["v", "v"],
    won: [{ number: 1, text: "Inglés, parcial 1", subject: "ingles" }, { number: 1, text: "Science, parcial 1", subject: "science" }] }];
  const keys = medalPieces([], lg, cat).map(p => p.key);
  assert.deepEqual(keys, ["medals-boss-victory#ingles:1", "medals-boss-victory#science:1"]);
  const html = medalCase([], undefined, lg, cat, { shown: [keys[0]], interactive: true });
  assert.equal((html.match(/aria-pressed="true"/gu) ?? []).length, 1, "solo debe estar elegida una");
});
