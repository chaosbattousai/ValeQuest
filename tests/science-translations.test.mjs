import { firstTerm } from "../scripts/content.mjs";
import {test} from 'node:test';
import assert from 'node:assert/strict';
const cap=firstTerm('science');
const valid=x=>typeof x==='string' && x.trim().length>0;
test('La traducción cubre todos los temas, conceptos y palabras',()=>{
 for(const concept of cap.concepts){assert.ok(valid(concept.translations?.es.name),concept.id);assert.ok(valid(concept.translations.es.definition),concept.id)}
 for(const word of Object.keys(cap.glossary))assert.ok(valid(cap.glossaryTranslations.es[word]?.definition),word);
 for(const topic of cap.topics){const t=topic.translations?.es;assert.ok([t?.name,t?.summary,t?.explanationHtml,t?.exampleHtml].every(valid),topic.id);assert.equal(t.goals.length,topic.goals.length,topic.id)}
});
test('Cada pregunta traduce enunciado, opciones por ID, dos pistas y explicación',()=>{
 for(const p of cap.topics.flatMap(t=>t.questions)){const t=p.translations?.es;assert.ok(valid(t?.statement),p.id);assert.ok(valid(t?.explanation),p.id);assert.equal(t.hints.length,2,p.id);assert.ok(t.hints.every(valid),p.id);assert.deepEqual(Object.keys(t.options).sort(),p.options.map(o=>o.id).sort(),p.id)}
});
test('El texto traducido no contiene caracteres de sustitución ni tildes dañadas',()=>{
 assert.doesNotMatch(JSON.stringify(cap.topics.map(t=>[t.translations,t.questions.map(p=>p.translations)])),/\uFFFD|[A-Za-zÁÉÍÓÚáéíóúñÑ]\?[A-Za-zÁÉÍÓÚáéíóúñÑ]/u);
});
test('La traducción ayuda a estudiar y se desactiva en jefes y simulacros',()=>{
 assert.deepEqual(cap.languageSupport.es,{lesson:true,practice:true,review:true,exam:false,boss:false});
});
