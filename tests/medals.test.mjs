// Medallero de Vale: hasta 3 medallas elegidas, solo las poseídas, claves estables.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_LUCIDAS, alternarLucida, claveMedalla, normalizarLucidas } from "../src/models/medals.mjs";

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

// --- Vista: piezas, vitrina interactiva y repisa ---
import { medalCase, medalShelf } from "../src/views/medal-case-view.mjs";
import { medalPieces } from "../src/models/medals.mjs";

const catalogo = [
  { id: "m1", name: "Estrella", slot: "medal", icon: "m1.png" },
  { id: "medals-english", name: "Inglés", slot: "medal", icon: "english.png", earnedBy: "term_passed", subject: "ingles", numberAt: [128, 187] },
  { id: "medals-math", name: "Matemáticas", slot: "medal", icon: "math.png", earnedBy: "term_passed", subject: "matematicas" }
];
const logros = [
  { id: "medals-english", times: 2, requirement: "Completa el parcial 1.", unit: ["parcial", "parciales"],
    won: [{ number: 1, text: "parcial 1" }, { number: 2, text: "parcial 2" }] },
  { id: "medals-math", times: 0, requirement: "Completa el parcial 1 de Matemáticas.", unit: ["parcial", "parciales"], won: [] }
];
const compradas = [catalogo[0]];

test("piezas: claves por parcial y solo poseídas las ganadas o compradas", () => {
  const piezas = medalPieces(compradas, logros, catalogo);
  assert.deepEqual(piezas.map(p => p.key), ["m1", "medals-english#1", "medals-english#2", "medals-math#1"]);
  assert.deepEqual(piezas.map(p => p.owned), [true, true, true, false]);
});

test("vitrina interactiva: botones solo para poseídas y estado en aria-pressed", () => {
  const html = medalCase(compradas, undefined, logros, catalogo, { shown: ["m1"], interactive: true });
  assert.match(html, /data-action="lucir-medalla"[^>]*data-clave="m1"[^>]*aria-pressed="true"|data-clave="m1"[^>]*aria-pressed="true"/u);
  assert.match(html, /data-clave="medals-english#2"[^>]*aria-pressed="false"/u);
  assert.doesNotMatch(html, /data-clave="medals-math#1"/u);
  assert.match(html, />Quitar</u);
  assert.match(html, />Lucir</u);
});

test("la vitrina sin opciones no cambia (probador de la tienda)", () => {
  assert.doesNotMatch(medalCase(compradas, undefined, logros, catalogo), /lucir-medalla/u);
});

test("repisa: miniaturas en el orden elegido y vacía sin elegidas", () => {
  const piezas = medalPieces(compradas, logros, catalogo);
  const html = medalShelf(piezas, ["medals-english#2", "m1"]);
  assert.equal((html.match(/<li/gu) ?? []).length, 2);
  assert.ok(html.indexOf("Inglés") < html.indexOf("Estrella"));
  assert.equal(medalShelf(piezas, []), "");
  assert.equal(medalShelf(piezas, ["no-existe"]), "");
});

// --- Ficha y mochila sin las insignias de Loki ---
import { fichaAventurera } from "../src/views/sheet-view.mjs";
import { backpack } from "../src/views/store-view.mjs";

test("la ficha usa el medallero de Vale y ya no tiene insignias de Loki", () => {
  const html = fichaAventurera({ catalogo: { materias: [] }, capitulos: {}, evidencias: [], xpIds: new Set(), oro: 0, avatar: "",
    sprites: { width: 10, height: 10, character: "loki", states: { idle: { src: "x.png" } } }, equipoLoki: {}, accesorios: [], mochilaCompras: "", superado: () => false, errores: () => 0,
    logros: { generales: [], mundos: [] }, repaso: false, recomendaciones: [],
    medallero: '<p id="m">medallero</p>', repisa: '<ul id="r"></ul>' });
  assert.match(html, /id="m"/u);
  assert.match(html, /id="r"/u);
  assert.doesNotMatch(html, /Insignias de Loki|insignia-equipada-rpg|mochila-rpg/u);
});

test("la mochila de accesorios ya no destaca medallas ni incluye la vitrina", () => {
  const medalla = { id: "m1", name: "Estrella", slot: "medal", icon: "m1.png" };
  const sombrero = { id: "s1", name: "Gorro", slot: "head", icon: "s1.png", kind: "simple", layers: { front: "s1.png" } };
  const datos = { compras: [{ accesorio: "m1" }, { accesorio: "s1" }] };
  const html = backpack("loki", { loki: { character: "loki", states: { idle: { src: "x.png" } } } }, { loki: {} }, [medalla, sombrero], datos);
  assert.match(html, /Gorro/u);
  assert.doesNotMatch(html, /Destacar|vitrina-medallas|Estrella/u);
});

test("las medallas del Gólem de dos materias con el mismo parcial tienen claves distintas", () => {
  assert.equal(claveMedalla("medals-boss-victory", 1, "ingles"), "medals-boss-victory#ingles:1");
  const cat = [{ id: "medals-boss-victory", name: "Gólem", slot: "medal", icon: "boss.png", earnedBy: "boss_beaten" }];
  const lg = [{ id: "medals-boss-victory", times: 2, requirement: "x", unit: ["v", "v"],
    won: [{ number: 1, text: "Inglés, parcial 1", subject: "ingles" }, { number: 1, text: "Science, parcial 1", subject: "science" }] }];
  const claves = medalPieces([], lg, cat).map(p => p.key);
  assert.deepEqual(claves, ["medals-boss-victory#ingles:1", "medals-boss-victory#science:1"]);
  const html = medalCase([], undefined, lg, cat, { shown: [claves[0]], interactive: true });
  assert.equal((html.match(/aria-pressed="true"/gu) ?? []).length, 1, "solo debe estar elegida una");
});
