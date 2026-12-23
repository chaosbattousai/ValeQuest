import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traduccion, permiteTraduccion, textoOpcion } from '../src/models/translations.mjs';

test('las traducciones son opcionales y no alteran la identidad ni la clave', () => {
  const original = { id: 'p1', respuesta: { opcionId: 'o2' }, traducciones: { es: { enunciado: 'Pregunta', opciones: { o1: 'Primera', o2: 'Segunda' } } } };
  const copia = structuredClone(original);
  assert.equal(traduccion(original).enunciado, 'Pregunta');
  assert.equal(textoOpcion(original, 'o2'), 'Segunda');
  assert.equal(textoOpcion(original, 'o3'), null);
  assert.deepEqual(original, copia);
  assert.equal(traduccion({}), null);
});

test('la asistencia es configurable por actividad y está desactivada por defecto', () => {
  const capitulo = { asistenciaIdiomas: { es: { practica: true, jefe: false, simulacro: false, revision: true } } };
  assert.equal(permiteTraduccion(capitulo, 'practica'), true);
  assert.equal(permiteTraduccion(capitulo, 'revision'), true);
  assert.equal(permiteTraduccion(capitulo, 'jefe'), false);
  assert.equal(permiteTraduccion(capitulo, 'simulacro'), false);
  assert.equal(permiteTraduccion(capitulo, 'leccion'), false);
  assert.equal(permiteTraduccion({}, 'practica'), false);
});
import { controles, retroalimentacion } from '../src/views/question-view.mjs';
test('la traducción se muestra debajo de la opción por ID y no cambia los controles', () => {
 const p={tipo:'opcion-multiple',opciones:[{id:'o1',texto:'Flower'},{id:'o2',texto:'Tree'}],respuesta:{opcionId:'o2'},explicacion:'A tree',pistas:['Look'],traducciones:{es:{opciones:{o1:'Flor',o2:'Árbol'},explicacion:'Un árbol',pistas:['Observa']}}};
 const ficha={orden:{opciones:['o2','o1']},borrador:'o1'};
 const ingles=controles(p,ficha), bilingue=controles(p,ficha,'',true);
 assert.doesNotMatch(ingles,/Árbol|Flor/);
 assert.match(bilingue,/Tree[\s\S]*Árbol[\s\S]*Flower[\s\S]*Flor/);
 assert.match(bilingue,/value="o1" checked/);
 assert.match(retroalimentacion(p,'correcta',true),/A tree[\s\S]*Un árbol/);
 assert.doesNotMatch(retroalimentacion(p,'correcta'),/Un árbol/);
});
