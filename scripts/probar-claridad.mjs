// Que cada pregunta diga qué hay que hacer. Guarda la auditoría de claridad del 2026-12-04 contra regresiones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { complementoDe, evaluar } from "../juego/ejercicios.mjs";
import { retroalimentacion } from "../juego/vista.mjs";

const cargar = materia => JSON.parse(readFileSync(new URL(`../contenido/${materia}/parcial1.json`, import.meta.url), "utf8").replace(/^﻿/u, ""));
const preguntas = materia => cargar(materia).temas.flatMap(tema => tema.preguntas.map(pregunta => ({ ...pregunta, tema: tema.id.split("-").at(-1) })));
const empiezaConOrden = /^\W*(?:[\u{1F300}-\u{1FAFF}☀-➿️‍\s]*)(elige|escribe|completa|une|ordena|clasifica|selecciona|marca|indica|relaciona|identifica|decide|lee|observa|copia|cambia|responde|encuentra|busca|di|se[ñn]ala)\b/iu;
const dice = pregunta => Boolean(pregunta.instruccion) || Boolean(pregunta.contexto) || pregunta.enunciado.includes("?") || empiezaConOrden.test(pregunta.enunciado);

test("Inglés: toda pregunta de completar o escribir dice qué hacer", () => {
  const sin = preguntas("ingles").filter(p => !dice(p)).map(p => p.id);
  assert.deepEqual(sin, []);
});

test("Lengua: ninguna pregunta se responde «tocando» si en realidad lleva desplegables", () => {
  const toca = preguntas("lenguaje").filter(p => p.tipo === "clasificar" && /^Toca /u.test(p.enunciado)).map(p => p.id);
  assert.deepEqual(toca, []);
  const clasificarSinInstruccion = preguntas("lenguaje").filter(p => p.tipo === "clasificar" && !dice(p)).map(p => p.id);
  assert.deepEqual(clasificarSinInstruccion, []);
});

test("Sociales: las afirmaciones y los espacios por completar dicen qué hacer", () => {
  const sin = preguntas("sociales").filter(p => ["verdadero-falso", "escrita"].includes(p.tipo) && !dice(p)).map(p => p.id);
  assert.deepEqual(sin, []);
});

test("las instrucciones son cortas y ninguna repite la respuesta", () => {
  for (const materia of ["ingles", "lenguaje", "sociales"]) for (const pregunta of preguntas(materia)) {
    if (!pregunta.instruccion) continue;
    assert.ok(pregunta.instruccion.length <= 120, `${pregunta.id}: demasiado larga`);
    const respuestas = pregunta.tipo === "escrita" ? pregunta.respuesta.aceptadas : [];
    for (const respuesta of respuestas) assert.ok(!pregunta.instruccion.toLowerCase().includes(String(respuesta).toLowerCase()) || respuesta.length < 3,
      `${pregunta.id}: la instrucción revela la respuesta`);
  }
});

test("«profe» se acepta como profesor o profesora", () => {
  const pregunta = preguntas("lenguaje").find(p => p.id === "lenguaje-parcial1-co-p15");
  assert.deepEqual(pregunta.respuesta.aceptadas, ["profesor", "profesora"]);
});

test("«laica y ___» acepta gratuita y obligatoria y dice cuál era la otra", () => {
  const pregunta = preguntas("sociales").find(p => p.id === "sociales-parcial1-lai-12");
  for (const respuesta of ["gratuita", "obligatoria", " Obligatoria. "]) assert.equal(evaluar(pregunta, respuesta).estado, "correcta", respuesta);
  assert.equal(evaluar(pregunta, "barata").estado, "incorrecta");
  assert.match(complementoDe(pregunta, "gratuita"), /También era obligatoria/u);
  assert.match(complementoDe(pregunta, "obligatoria"), /También era gratuita/u);
  assert.equal(complementoDe(pregunta, "barata"), null);
});

test("«García Moreno inició el ___» acepta ferrocarril y observatorio y nombra el otro", () => {
  const pregunta = preguntas("sociales").find(p => p.id === "sociales-parcial1-gm2-12");
  for (const respuesta of ["ferrocarril", "el tren", "observatorio", "El observatorio astronómico"]) assert.equal(evaluar(pregunta, respuesta).estado, "correcta", respuesta);
  assert.match(complementoDe(pregunta, "tren"), /observatorio astronómico/u);
  assert.match(complementoDe(pregunta, "observatorio"), /ferrocarril/u);
});

test("ninguna pregunta depende de un mapa o recurso que el juego no muestra", () => {
  const todas = preguntas("sociales");
  assert.equal(todas.length, 213);
  assert.deepEqual(todas.filter(p => /seg[uú]n el mapa|mapa del cuaderno/iu.test(`${p.enunciado} ${p.contexto ?? ""}`)).map(p => p.id), []);
  const burguesia = todas.find(p => p.id === "sociales-parcial1-plu1-09");
  assert.match(burguesia.enunciado, /comerciantes y empresarios con poder/u);
  assert.equal(burguesia.opciones.find(o => o.id === burguesia.respuesta.opcionId).texto, "La burguesía comercial");
});

test("al acertar con una respuesta válida, Vale lee cuál era la otra", () => {
  const pregunta = preguntas("sociales").find(p => p.id === "sociales-parcial1-lai-12");
  assert.match(retroalimentacion(pregunta, "correcta", false, "obligatoria"), /¡También era gratuita!/u);
  assert.match(retroalimentacion(pregunta, "correcta", false, "gratuita"), /¡También era obligatoria!/u);
  const comun = preguntas("ingles")[0];
  assert.match(retroalimentacion(comun, "correcta", false, "x"), new RegExp(comun.explicacion.slice(0, 6), "u"), "sin complementos se muestra la explicación de siempre");
});
