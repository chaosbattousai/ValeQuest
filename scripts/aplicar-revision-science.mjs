// Aplica la revisión al capítulo y a sus traducciones. Se puede ejecutar varias veces.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { pistas, hoja, preguntas, textos } from './science-revision.mjs';

const leer = ruta => readFileSync(ruta, 'utf8').replace(/^﻿/, '');
const rutaCap = 'contenido/science/parcial1.json', rutaEs = 'contenido/science/traducciones-borrador-es.json';
const corregir = valor => typeof valor === 'string' ? textos.reduce((s, [a, b]) => s.replaceAll(a, b), valor)
  : Array.isArray(valor) ? valor.map(corregir)
    : valor && typeof valor === 'object' ? Object.fromEntries(Object.entries(valor).map(([k, v]) => [corregir(k), corregir(v)])) : valor;
const cap = corregir(JSON.parse(leer(rutaCap))), es = corregir(JSON.parse(leer(rutaEs)));
const pendientes = new Set(Object.keys(preguntas));

for (const q of cap.temas.flatMap(t => t.preguntas)) {
  const id = q.id.replace(/^science-/, '');
  const clave = id.startsWith('worksheet-') ? hoja[id.slice(10)] : id.replace(/-q\d$/, '');
  const p = pistas[clave];
  assert.ok(p, `Sin pistas: ${id}`);
  const t = es.preguntas[q.id];
  q.pistas = [p[0], p[1]];
  t.pistas = [p[2], p[3]];
  const cambio = preguntas[id];
  if (cambio) {
    pendientes.delete(id);
    if (cambio.q) [q.enunciado, t.enunciado] = cambio.q;
    if (cambio.o) {
      assert.equal(cambio.o.length, q.opciones.length, id);
      // La clave no puede cambiar de ID: invalidaría respuestas ya guardadas.
      assert.equal(q.opciones[cambio.o.findIndex(o => o.startsWith('*'))]?.id, q.respuesta.opcionId, `Clave distinta: ${id}`);
      cambio.o.forEach((texto, i) => {
        const [en, traducida] = texto.replace(/^\*/, '').split('|');
        q.opciones[i].texto = en;
        t.opciones[q.opciones[i].id] = traducida;
      });
    }
    if (cambio.e) [q.explicacion, t.explicacion] = cambio.e;
  }
  if (id === 'worksheet-q06') {
    q.explicacion = 'With only one parent and no gametes joining, offspring inherit that parent\'s genes. Your lesson says "very similar" and the worksheet says "identical".';
    t.explicacion = 'Con un solo progenitor y sin unión de gametos, las crías heredan sus genes. La lección dice «muy parecidas» y la hoja de trabajo, «idénticas».';
  }
  q.traducciones = { es: structuredClone(t) };
}
assert.equal(pendientes.size, 0, `Revisiones sin pregunta: ${[...pendientes]}`);
writeFileSync(rutaCap, JSON.stringify(cap, null, 2) + '\n');
writeFileSync(rutaEs, JSON.stringify(es, null, 2) + '\n');
console.log('Revisión de Science aplicada.');
