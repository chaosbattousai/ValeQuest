import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translation, allowsTranslation, optionText } from '../src/models/translations.mjs';

test('las traducciones son opcionales y no alteran la identidad ni la clave', () => {
  const original = { id: 'p1', answer: { optionId: 'o2' }, translations: { es: { statement: 'Pregunta', options: { o1: 'Primera', o2: 'Segunda' } } } };
  const copy = structuredClone(original);
  assert.equal(translation(original).statement, 'Pregunta');
  assert.equal(optionText(original, 'o2'), 'Segunda');
  assert.equal(optionText(original, 'o3'), null);
  assert.deepEqual(original, copy);
  assert.equal(translation({}), null);
});

test('la asistencia es configurable por actividad y está desactivada por defecto', () => {
  const term = { languageSupport: { es: { practice: true, boss: false, exam: false, review: true } } };
  assert.equal(allowsTranslation(term, 'practice'), true);
  assert.equal(allowsTranslation(term, 'review'), true);
  assert.equal(allowsTranslation(term, 'boss'), false);
  assert.equal(allowsTranslation(term, 'exam'), false);
  assert.equal(allowsTranslation(term, 'lesson'), false);
  assert.equal(allowsTranslation({}, 'practice'), false);
});
import { controls, feedback } from '../src/views/question-view.mjs';
test('la traducción se muestra debajo de la opción por ID y no cambia los controles', () => {
 const p={type:'single_choice',options:[{id:'o1',text:'Flower'},{id:'o2',text:'Tree'}],answer:{optionId:'o2'},explanation:'A tree',hints:['Look'],translations:{es:{options:{o1:'Flor',o2:'Árbol'},explanation:'Un árbol',hints:['Observa']}}};
 const card={order:{options:['o2','o1']},draft:'o1'};
 const english=controls(p,card), bilingual=controls(p,card,'',true);
 assert.doesNotMatch(english,/Árbol|Flor/);
 assert.match(bilingual,/Tree[\s\S]*Árbol[\s\S]*Flower[\s\S]*Flor/);
 assert.match(bilingual,/value="o1" checked/);
 assert.match(feedback(p,'correct',true),/A tree[\s\S]*Un árbol/);
 assert.doesNotMatch(feedback(p,'correct'),/Un árbol/);
});
