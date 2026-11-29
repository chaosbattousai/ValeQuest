import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const cap=JSON.parse(readFileSync(new URL('../contenido/science/parcial1.json',import.meta.url),'utf8'));
const es=JSON.parse(readFileSync(new URL('../contenido/science/traducciones-borrador-es.json',import.meta.url),'utf8'));
const valido=x=>typeof x==='string' && x.trim().length>0;
test('El borrador cubre todos los temas, conceptos y grupos',()=>{
 assert.equal(Object.keys(es.conceptos).length,cap.conceptos.length);
 for(const concepto of cap.conceptos){assert.ok(valido(es.conceptos[concepto.id]?.termino),concepto.id);assert.ok(valido(es.conceptos[concepto.id]?.definicion),concepto.id)}
 for(const grupo of cap.gruposOriginales)assert.ok(valido(es.unidades[grupo.titulo]),grupo.titulo);
 for(const tema of cap.temas){const t=es.temasCompletos[tema.id];assert.ok(valido(t?.nombre),tema.id);assert.ok(valido(t?.resumen),tema.id);assert.ok(valido(t?.explicacionHtml),tema.id);assert.ok(valido(t?.ejemploHtml),tema.id);assert.equal(t.objetivos.length,tema.objetivos.length,tema.id)}
 for(const id of ['science-development','science-interspecific'])assert.match(es.temasCompletos[id].explicacionHtml,/<table>/);
});
test('Cada pregunta tiene enunciado, opciones por ID, dos pistas y explicación',()=>{
 const preguntas=cap.temas.flatMap(t=>t.preguntas);
 assert.equal(Object.keys(es.preguntas).length,preguntas.length);
 for(const p of preguntas){const t=es.preguntas[p.id];assert.ok(valido(t?.enunciado),p.id);assert.ok(valido(t?.explicacion),p.id);assert.equal(t.pistas.length,2,p.id);assert.ok(t.pistas.every(valido),p.id);assert.deepEqual(Object.keys(t.opciones).sort(),p.opciones.map(o=>o.id).sort(),p.id);assert.ok(Object.values(t.opciones).every(valido),p.id);if(p.enunciado.includes('___'))assert.ok(t.enunciado.includes('___'),p.id)}
});
test('El texto traducido no contiene caracteres de sustitución ni tildes dañadas',()=>{
 const texto=JSON.stringify({conceptos:es.conceptos,preguntas:es.preguntas,temas:es.temasCompletos,unidades:es.unidades});
 assert.doesNotMatch(texto,/�|[A-Za-zÁÉÍÓÚáéíóúñÑ]\?[A-Za-zÁÉÍÓÚáéíóúñÑ]/u);
});
test('Las traducciones integradas conservan IDs y desactivan la ayuda durante evaluaciones',()=>{
 assert.equal(cap.asistenciaIdiomas.es.practica,true);
 assert.equal(cap.asistenciaIdiomas.es.jefe,false);
 assert.equal(cap.asistenciaIdiomas.es.simulacro,false);
 assert.equal(cap.asistenciaIdiomas.es.revision,true);
 for(const tema of cap.temas){assert.equal(tema.traducciones.es.nombre,es.temasCompletos[tema.id].nombre);for(const p of tema.preguntas)assert.deepEqual(p.traducciones.es,es.preguntas[p.id],p.id)}
 for(const concepto of cap.conceptos)assert.equal(cap.glosarioTraducciones.es[concepto.nombre].definicion,es.conceptos[concepto.id].definicion);
});
