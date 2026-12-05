// Que cada pregunta diga qué hay que hacer. Guarda la auditoría de claridad del 2026-12-04 contra regresiones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
