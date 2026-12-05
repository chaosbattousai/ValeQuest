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

// --- Vista: piezas, vitrina interactiva y repisa ---
import { piezasMedallero, repisaMedallas, vitrinaMedallas } from "../juego/accesorios.mjs";

const catalogo = [
  { id: "m1", nombre: "Estrella", ranura: "medalla", imagen: "medals/shop/m1.png" },
  { id: "medals-english", nombre: "Inglés", ranura: "medalla", imagen: "medals/academic/medal_english.png" },
  { id: "medals-math", nombre: "Matemáticas", ranura: "medalla", imagen: "medals/academic/medal_math.png" }
];
const logros = [
  { id: "medals-english", veces: 2, requisito: "Completa el parcial 1.", unidad: ["parcial", "parciales"],
    ganadas: [{ numero: 1, texto: "parcial 1" }, { numero: 2, texto: "parcial 2" }] },
  { id: "medals-math", veces: 0, requisito: "Completa el parcial 1 de Matemáticas.", unidad: ["parcial", "parciales"], ganadas: [] }
];
const compradas = [catalogo[0]];

test("piezas: claves por parcial y solo poseídas las ganadas o compradas", () => {
  const piezas = piezasMedallero(compradas, logros, catalogo);
  assert.deepEqual(piezas.map(p => p.clave), ["m1", "medals-english#1", "medals-english#2", "medals-math#1"]);
  assert.deepEqual(piezas.map(p => p.poseida), [true, true, true, false]);
});

test("vitrina interactiva: botones solo para poseídas y estado en aria-pressed", () => {
  const html = vitrinaMedallas(compradas, undefined, logros, catalogo, { lucidas: ["m1"], interactivo: true });
  assert.match(html, /data-action="lucir-medalla"[^>]*data-clave="m1"[^>]*aria-pressed="true"|data-clave="m1"[^>]*aria-pressed="true"/u);
  assert.match(html, /data-clave="medals-english#2"[^>]*aria-pressed="false"/u);
  assert.doesNotMatch(html, /data-clave="medals-math#1"/u);
  assert.match(html, />Quitar</u);
  assert.match(html, />Lucir</u);
});

test("la vitrina sin opciones no cambia (probador de la tienda)", () => {
  assert.doesNotMatch(vitrinaMedallas(compradas, undefined, logros, catalogo), /lucir-medalla/u);
});

test("repisa: miniaturas en el orden elegido y vacía sin elegidas", () => {
  const piezas = piezasMedallero(compradas, logros, catalogo);
  const html = repisaMedallas(piezas, ["medals-english#2", "m1"]);
  assert.equal((html.match(/<li/gu) ?? []).length, 2);
  assert.ok(html.indexOf("Inglés") < html.indexOf("Estrella"));
  assert.equal(repisaMedallas(piezas, []), "");
  assert.equal(repisaMedallas(piezas, ["no-existe"]), "");
});

// --- Ficha y mochila sin las insignias de Loki ---
import { fichaAventurera } from "../juego/pantallas-rpg.mjs";
import { mochilaTienda } from "../juego/tienda.mjs";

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
  const medalla = { id: "m1", nombre: "Estrella", ranura: "medalla", imagen: "medals/shop/m1.png", capa: true };
  const sombrero = { id: "s1", nombre: "Gorro", ranura: "cabeza", capa: true };
  const datos = { compras: [{ id: "m1" }, { id: "s1" }] };
  const html = mochilaTienda("loki", { loki: { states: {} }, haru: { states: {} } }, { loki: {}, haru: {} }, [medalla, sombrero], datos, []);
  assert.doesNotMatch(html, /Destacar|vitrina-medallas|Estrella/u);
});

test("las medallas del Gólem de dos materias con el mismo parcial tienen claves distintas", () => {
  assert.equal(claveMedalla("medals-boss-victory", 1, "ingles"), "medals-boss-victory#ingles:1");
  const cat = [{ id: "medals-boss-victory", nombre: "Gólem", ranura: "medalla", imagen: "medals/boss/medal_boss_victory.png" }];
  const lg = [{ id: "medals-boss-victory", veces: 2, requisito: "x", unidad: ["v", "v"],
    ganadas: [{ numero: 1, texto: "Inglés, parcial 1", mundo: "ingles" }, { numero: 1, texto: "Science, parcial 1", mundo: "science" }] }];
  const claves = piezasMedallero([], lg, cat).map(p => p.clave);
  assert.deepEqual(claves, ["medals-boss-victory#ingles:1", "medals-boss-victory#science:1"]);
  const html = vitrinaMedallas([], undefined, lg, cat, { lucidas: [claves[0]], interactivo: true });
  assert.equal((html.match(/aria-pressed="true"/gu) ?? []).length, 1, "solo debe estar elegida una");
});
