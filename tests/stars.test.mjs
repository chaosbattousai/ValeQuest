// Estrellas por tema: cuántas preguntas distintas del banco ha acertado Vale (70 %, 85 %, 100 %).
import { firstTerm } from "../scripts/content.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { originalRules } from "../src/models/game-rules.mjs";
import { estrellasDe, estrellasDeTema, exitosDelTema, faltanParaSiguiente, preguntasParaEstrella, registrarEstrellas } from "../src/models/stars.mjs";

const banco = n => Array.from({ length: n }, (_, i) => ({ id: `q${i}` }));
const ids = (desde, hasta) => Array.from({ length: hasta - desde }, (_, i) => `q${desde + i}`);

test("umbrales y redondeo hacia arriba", () => {
  assert.deepEqual([originalRules.topicOneStarPercent, originalRules.topicTwoStarPercent, originalRules.topicThreeStarPercent], [70, 85, 100]);
  assert.deepEqual([1, 2, 3].map(n => preguntasParaEstrella(16, n)), [12, 14, 16]);
  assert.deepEqual([1, 2, 3].map(n => preguntasParaEstrella(100, n)), [70, 85, 100]);
});

test("estrellasDe: bordes y bancos pequeños", () => {
  assert.equal(estrellasDe(11, 16), 0);
  assert.equal(estrellasDe(12, 16), 1);
  assert.equal(estrellasDe(14, 16), 2);
  assert.equal(estrellasDe(16, 16), 3);
  assert.equal(estrellasDe(0, 0), 0, "banco vacío");
  assert.equal(estrellasDe(1, 1), 3, "una pregunta acertada es el tema completo");
});

test("faltanParaSiguiente", () => {
  assert.equal(faltanParaSiguiente(0, 16), 12);
  assert.equal(faltanParaSiguiente(12, 16), 2);
  assert.equal(faltanParaSiguiente(14, 16), 2);
  assert.equal(faltanParaSiguiente(16, 16), null);
  assert.equal(faltanParaSiguiente(0, 0), null);
});

test("exitosDelTema cuenta solo ids del banco, sin repetir", () => {
  assert.equal(exitosDelTema(["a", "b", "b", "z"], { preguntas: [{ id: "a" }, { id: "b" }, { id: "c" }] }), 2);
});

test("estrellasDeTema: calculado, guardado y valores inválidos", () => {
  const tema = { id: "t", preguntas: banco(16) };
  assert.deepEqual(estrellasDeTema({ xpIds: ids(0, 14) }, tema), { estrellas: 2, exitos: 14, total: 16, faltan: 2 });
  assert.equal(estrellasDeTema({ xpIds: [], estrellasTema: { t: 2 } }, { id: "t", preguntas: banco(20) }).estrellas, 2, "la guardada no baja");
  for (const malo of [9, "x", -1, 1.5, null]) {
    assert.equal(estrellasDeTema({ xpIds: ids(0, 12), estrellasTema: { t: malo } }, tema).estrellas, 1, `valor ${malo} ignorado`);
  }
  assert.equal(estrellasDeTema({ xpIds: ids(0, 12), estrellasTema: "x" }, tema).estrellas, 1);
  assert.equal(estrellasDeTema({}, tema).estrellas, 0, "sin xpIds ni estrellas guardadas");
});

test("faltan se calcula para la siguiente a la mostrada cuando la guardada es mayor", () => {
  // 2 guardadas, pero con el banco ampliado solo 5 de 40 acertadas: la siguiente es la tercera.
  const info = estrellasDeTema({ xpIds: ids(0, 5), estrellasTema: { t: 2 } }, { id: "t", preguntas: banco(40) });
  assert.equal(info.estrellas, 2);
  assert.equal(info.faltan, 40 - 5);
});

test("registrarEstrellas sube en silencio lo guardado y no baja", () => {
  const datos = { xpIds: ids(0, 14) };
  const tema = { id: "t", preguntas: banco(16) };
  assert.deepEqual(registrarEstrellas(datos, [tema]), [{ temaId: "t", desde: 0, hasta: 2 }]);
  assert.equal(datos.estrellasTema.t, 2);
  assert.deepEqual(registrarEstrellas(datos, [tema]), []);
  assert.deepEqual(registrarEstrellas(datos, [{ id: "t", preguntas: banco(32) }]), [], "el banco crece y la estrella no baja");
  assert.equal(datos.estrellasTema.t, 2);
  datos.xpIds = ids(0, 16);
  assert.deepEqual(registrarEstrellas(datos, [tema]), [{ temaId: "t", desde: 2, hasta: 3 }]);
});

test("registrarEstrellas ignora basura previa y no inventa temas", () => {
  const datos = { xpIds: ids(0, 16), estrellasTema: { t: 7, viejo: 2 } };
  assert.deepEqual(registrarEstrellas(datos, [{ id: "t", preguntas: banco(16) }]), [{ temaId: "t", desde: 0, hasta: 3 }]);
  assert.equal(datos.estrellasTema.t, 3);
  assert.equal(datos.estrellasTema.viejo, 2, "no se borran claves de temas que ya no se ven");
  const vacio = {};
  assert.deepEqual(registrarEstrellas(vacio, [{ id: "n", preguntas: [] }]), []);
  assert.equal(vacio.estrellasTema, undefined, "sin cambios no se crea el campo");
});

// --- Fusión entre dispositivos y validación del perfil ---
import { fusionarPartidas } from "../src/models/game-merge.mjs";
import { abrirPerfil, clavePerfil } from "../src/data/game-storage.mjs";

const base = { version: 2, xpIds: [], premios: [], misiones: {}, historial: {}, simulacros: [] };

test("la fusión conserva el máximo de estrellas por tema", () => {
  const unida = fusionarPartidas({ ...base, estrellasTema: { a: 1, b: 3 } }, { ...base, estrellasTema: { a: 2, c: 1 } });
  assert.deepEqual(unida.estrellasTema, { a: 2, b: 3, c: 1 });
  assert.equal(Object.hasOwn(fusionarPartidas(base, base), "estrellasTema"), false, "sin el campo en ningún lado no se inventa");
  assert.deepEqual(fusionarPartidas({ ...base, estrellasTema: { a: 3 } }, base).estrellasTema, { a: 3 });
  assert.deepEqual(fusionarPartidas(base, { ...base, estrellasTema: { a: 2 } }).estrellasTema, { a: 2 });
  assert.deepEqual(fusionarPartidas({ ...base, estrellasTema: { a: 9, b: "x" } }, { ...base, estrellasTema: { a: 1 } }).estrellasTema, { a: 1 }, "valores inválidos no ganan");
});

test("el perfil acepta estrellasTema como objeto y rechaza otra forma", () => {
  const { temas } = firstTerm("sociales");
  const cargar = estrellasTema => {
    const valores = new Map();
    const avisos = [];
    const almacenamiento = () => ({ getItem: k => valores.get(k) ?? null, setItem: (k, v) => valores.set(k, v) });
    const opciones = { almacenamiento, temas: new Map(temas.map(t => [t.id, t])), informar: m => avisos.push(m) };
    const inicial = abrirPerfil(opciones);
    valores.set(clavePerfil, JSON.stringify({ ...inicial.datos, estrellasTema }));
    const abierto = abrirPerfil({ ...opciones, informar: m => avisos.push(m) });
    return { avisos, datos: abierto.datos };
  };
  for (const bueno of [undefined, {}, { a: 3 }, { a: 9 }]) assert.deepEqual(cargar(bueno).avisos, [], `forma ${JSON.stringify(bueno)} debe cargar`);
  for (const malo of [[], "x", 5, null]) assert.notDeepEqual(cargar(malo).avisos, [], `forma ${JSON.stringify(malo)} debe rechazarse`);
});

// --- Vista ---
import { etiquetaEstrellas, textoEstrellas } from "../src/views/stars-view.mjs";
import { fichaAventurera } from "../src/views/sheet-view.mjs";

test("textos de estrellas: símbolos y etiqueta accesible", () => {
  assert.deepEqual([0, 1, 2, 3].map(textoEstrellas), ["☆☆☆", "★☆☆", "★★☆", "★★★"]);
  assert.equal(etiquetaEstrellas(0), "0 de 3 estrellas");
  assert.equal(etiquetaEstrellas(1), "1 de 3 estrellas");
  assert.equal(etiquetaEstrellas(3), "3 de 3 estrellas");
});

test("la Ficha muestra las estrellas de cada tema con texto accesible", () => {
  const modulo = { id: "cap", nombre: "Primer parcial", conceptos: [{ id: "c1", nombre: "Concepto" }],
    temas: [{ id: "t1", nombre: "Tema uno", preguntas: [{ id: "q0", conceptoId: "c1" }] }] };
  const html = fichaAventurera({ catalogo: { materias: [{ id: "m", nombre: "Materia", capitulos: [{ id: "cap" }] }] }, capitulos: { cap: modulo },
    evidencias: [], xpIds: new Set(), oro: 0, avatar: "", sprites: { width: 10, height: 10, character: "loki", states: { idle: { src: "x.png" } } },
    equipoLoki: {}, accesorios: [], mochilaCompras: "", superado: () => false, errores: () => 0, logros: { generales: [], mundos: [] },
    repaso: false, recomendaciones: [], medallero: "", repisa: "", estrellasDe: id => id === "t1" ? 2 : 0 });
  assert.match(html, /aria-label="2 de 3 estrellas"/u);
  assert.ok(html.includes('estrella-llena">★★</span><span class="estrella-vacia">☆</span>'));
});

// --- Mensajes ---
import { mensajeFaltan, mensajeGanada } from "../src/views/stars-view.mjs";

test("el aviso de Loki dice cuántas estrellas se ganaron", () => {
  assert.equal(mensajeGanada("Tema", 0, 1), "¡Ganaste una estrella en Tema!");
  assert.equal(mensajeGanada("Tema", 1, 2), "¡Ganaste una estrella en Tema!");
  assert.equal(mensajeGanada("Tema", 0, 3), "¡Ganaste 3 estrellas en Tema!");
  assert.equal(mensajeGanada("Tema", 0, 2), "¡Ganaste 2 estrellas en Tema!");
});

test("mensajeFaltan no miente: banco vacío, 3 estrellas con banco ampliado y tema completo", () => {
  assert.equal(mensajeFaltan({ exitos: 14, total: 16, faltan: 2 }), "Te faltan 2 preguntas nuevas para la siguiente estrella.");
  assert.equal(mensajeFaltan({ exitos: 15, total: 16, faltan: 1 }), "Te falta 1 pregunta nueva para la siguiente estrella.");
  assert.equal(mensajeFaltan({ exitos: 16, total: 16, faltan: null }), "¡Ya acertaste todas las preguntas de este tema!");
  assert.equal(mensajeFaltan({ exitos: 16, total: 20, faltan: null }), "Tienes las 3 estrellas de este tema.", "banco ampliado tras ganar 3");
  assert.equal(mensajeFaltan({ exitos: 0, total: 0, faltan: null }), "Este tema todavía no tiene preguntas.");
});
