// Aplica la revisión al capítulo y a sus traducciones. Se puede ejecutar varias veces.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { pistas, hoja, preguntas, textos } from './science-revision.mjs';
import { ejemplos, lecciones, nuevas } from './science-libro.mjs';

const leer = ruta => readFileSync(ruta, 'utf8').replace(/^﻿/, '');
const rutaCap = 'contenido/science/parcial1.json', rutaEs = 'contenido/science/traducciones-borrador-es.json';
const corregir = valor => typeof valor === 'string' ? textos.reduce((s, [a, b]) => s.replaceAll(a, b), valor)
  : Array.isArray(valor) ? valor.map(corregir)
    : valor && typeof valor === 'object' ? Object.fromEntries(Object.entries(valor).map(([k, v]) => [corregir(k), corregir(v)])) : valor;
const cap = corregir(JSON.parse(leer(rutaCap))), es = corregir(JSON.parse(leer(rutaEs)));
const pendientes = new Set(Object.keys(preguntas));

for (const q of cap.temas.flatMap(t => t.preguntas).filter(q => !q.id.includes('-libro-'))) {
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
// Contenido del libro: se vuelve a generar completo en cada ejecución.
const marca = ['From your book', 'De tu libro'];
const conLibro = (html, parrafos, i) => html.split(`<p><b>${marca[i]}</b></p>`)[0]
  + `<p><b>${marca[i]}</b></p>` + parrafos.map(p => p[i].startsWith('<table>') ? p[i] : `<p>${p[i]}</p>`).join('');
const tabla = (filas, i) => '<table><thead><tr>' + [['Forest', 'Bosque'], ['Plant examples', 'Ejemplos de plantas'], ['Animal examples', 'Ejemplos de animales']]
  .map(c => `<th>${c[i]}</th>`).join('') + '</tr></thead><tbody>' + filas.map(f => '<tr>' + f.map(c => `<td>${c[i]}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
for (const tema of cap.temas.filter(t => lecciones[t.id])) {
  const parrafos = [...lecciones[tema.id], [tabla(ejemplos[tema.id], 0), tabla(ejemplos[tema.id], 1)]], traducido = es.temasCompletos[tema.id];
  tema.explicacionHtml = conLibro(tema.explicacionHtml, parrafos, 0);
  traducido.explicacionHtml = conLibro(traducido.explicacionHtml, parrafos, 1);
  tema.traducciones.es = structuredClone(traducido);
  for (const id of tema.ayudas) {
    const ayuda = cap.ayudas[id];
    ayuda.html = conLibro(ayuda.html, parrafos, 0);
    ayuda.traducciones.es.html = traducido.explicacionHtml;
  }
  tema.preguntas = tema.preguntas.filter(q => !q.id.includes('-libro-'));
  nuevas.filter(n => n.tema === tema.id).forEach((n, k) => {
    const id = `${tema.id}-libro-${k + 1}`;
    const partes = n.opciones.map((texto, i) => ({ id: `o${i + 1}`, clave: texto.startsWith('*'), textos: texto.replace(/^[*]/, '').split('|') }));
    const traduccion = { enunciado: n.enunciado[1], opciones: Object.fromEntries(partes.map(o => [o.id, o.textos[1]])),
      pistas: n.pistas.map(p => p[1]), explicacion: n.explicacion[1] };
    es.preguntas[id] = traduccion;
    const claves = partes.filter(o => o.clave).map(o => o.id);
    tema.preguntas.push({ id, conceptoId: n.concepto, tipo: claves.length > 1 ? 'seleccion-multiple' : 'opcion-multiple', dificultad: n.nivel === 'comprension' ? 1 : 2,
      nivelPedagogico: n.nivel, enunciado: n.enunciado[0], opciones: partes.map(o => ({ id: o.id, texto: o.textos[0] })),
      respuesta: claves.length > 1 ? { opcionesIds: claves } : { opcionId: claves[0] }, pistas: n.pistas.map(p => p[0]), explicacion: n.explicacion[0],
      ayudas: tema.ayudas, fuenteId: 'science-material', traducciones: { es: structuredClone(traduccion) } });
  });
  tema.cantidadPreguntasMision = tema.preguntas.length;
}
writeFileSync(rutaCap, JSON.stringify(cap, null, 2) + '\n');
writeFileSync(rutaEs, JSON.stringify(es, null, 2) + '\n');
console.log('Revisión de Science aplicada.');
