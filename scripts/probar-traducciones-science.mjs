import { firstTerm } from "./content.mjs";
import {test} from 'node:test';
import assert from 'node:assert/strict';
const cap=firstTerm('science');
const valido=x=>typeof x==='string' && x.trim().length>0;
test('La traducción cubre todos los temas, conceptos y palabras',()=>{
 for(const concepto of cap.conceptos){assert.ok(valido(concepto.traducciones?.es.nombre),concepto.id);assert.ok(valido(concepto.traducciones.es.definicion),concepto.id)}
 for(const palabra of Object.keys(cap.glosario))assert.ok(valido(cap.glosarioTraducciones.es[palabra]?.definicion),palabra);
 for(const tema of cap.temas){const t=tema.traducciones?.es;assert.ok([t?.nombre,t?.resumen,t?.explicacionHtml,t?.ejemploHtml].every(valido),tema.id);assert.equal(t.objetivos.length,tema.objetivos.length,tema.id)}
});
test('Cada pregunta traduce enunciado, opciones por ID, dos pistas y explicación',()=>{
 for(const p of cap.temas.flatMap(t=>t.preguntas)){const t=p.traducciones?.es;assert.ok(valido(t?.enunciado),p.id);assert.ok(valido(t?.explicacion),p.id);assert.equal(t.pistas.length,2,p.id);assert.ok(t.pistas.every(valido),p.id);assert.deepEqual(Object.keys(t.opciones).sort(),p.opciones.map(o=>o.id).sort(),p.id)}
});
test('El texto traducido no contiene caracteres de sustitución ni tildes dañadas',()=>{
 assert.doesNotMatch(JSON.stringify(cap.temas.map(t=>[t.traducciones,t.preguntas.map(p=>p.traducciones)])),/\uFFFD|[A-Za-zÁÉÍÓÚáéíóúñÑ]\?[A-Za-zÁÉÍÓÚáéíóúñÑ]/u);
});
test('La traducción ayuda a estudiar y se desactiva en jefes y simulacros',()=>{
 assert.deepEqual(cap.asistenciaIdiomas.es,{leccion:true,practica:true,revision:true,simulacro:false,jefe:false});
});
