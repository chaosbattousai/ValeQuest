import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {existsSync} from 'node:fs';
import {evaluar, solucion} from '../juego/ejercicios.mjs';
import {crearMision, restaurarMision} from '../juego/misiones.mjs';
const cap=JSON.parse(readFileSync(new URL('../contenido/science/parcial1.json',import.meta.url)));
test('Science conserva respuestas y exige la selección completa sin distractores',()=>{
 for(const p of cap.temas.flatMap(t=>t.preguntas)) {
  const correcta=p.tipo==='seleccion-multiple'?p.respuesta.opcionesIds:p.respuesta.opcionId;
  assert.equal(evaluar(p,correcta).estado,'correcta',p.id);
  if(p.tipo==='seleccion-multiple') {
   assert.equal(evaluar(p,correcta.slice(0,-1)).estado,'incorrecta');
   assert.equal(evaluar(p,[...correcta,p.opciones.find(o=>!correcta.includes(o.id)).id]).estado,'incorrecta');
   assert.equal(solucion(p).length,correcta.length);
  }
 }
});
test('Una selección múltiple se conserva al validar la misión',()=>{
 const tema=cap.temas.find(t=>t.preguntas.some(p=>p.tipo==='seleccion-multiple'));
 const m=crearMision(tema,[],()=>0.5); const p=tema.preguntas.find(p=>p.tipo==='seleccion-multiple');
 assert.ok(m.preguntas[p.id]); m.preguntas[p.id].borrador=[p.respuesta.opcionesIds[0]];
 assert.ok(restaurarMision(tema,m));
});

import {seleccionarJefe} from '../juego/jefes.mjs';
import {validarCapitulo} from './validar-contenido.mjs';
test('El jefe incluye comprensión, aplicación y dominio distintos en cada tema',()=>{
 const mezcla=lista=>[...lista].reverse();
 const resultado=seleccionarJefe(cap,mezcla,(p,t)=>({id:p.id,temaId:t.id}));
 assert.deepEqual(resultado.insuficientes,[]);
 assert.equal(resultado.preguntas.length,30);
 assert.equal(new Set(resultado.preguntas.map(p=>p.id)).size,30);
 for(const tema of cap.temas) {
  const ids=resultado.preguntas.filter(p=>p.temaId===tema.id).map(p=>p.id);
  assert.deepEqual(new Set(ids.map(id=>tema.preguntas.find(p=>p.id===id).nivelPedagogico)),new Set(['comprension','aplicacion','dominio']),tema.id);
  const dominio=tema.preguntas.find(p=>p.id===`${tema.id}-dominio-1`);
  assert.ok(dominio && dominio.nivelPedagogico==='dominio');
  assert.equal(evaluar(dominio,dominio.respuesta.opcionId).estado,'correcta');
  for(const opcion of dominio.opciones.filter(o=>o.id!==dominio.respuesta.opcionId)) assert.equal(evaluar(dominio,opcion.id).estado,'incorrecta',dominio.id);
 }
 validarCapitulo(cap,{id:cap.id,nombre:cap.nombre},'science');
});
test('La importación conserva todas las preguntas e identificadores de origen', {skip: !existsSync(new URL('../material/science/science.json',import.meta.url))},()=>{
 const fuente=JSON.parse(readFileSync(new URL('../material/science/science.json',import.meta.url)));
 for(const tema of fuente.topics) {
  const importado=cap.temas.find(t=>t.id===tema.id);
  assert.ok(importado);
  for(const p of tema.questions) assert.equal(importado.preguntas.find(q=>q.id===p.id)?.conceptoId,p.conceptId,p.id);
 }
});
import {agruparParadas} from '../juego/mapa.mjs';
test('El mapa agrupa todos los temas de Science en el orden de las dos unidades',()=>{
 const grupos=agruparParadas(cap.gruposOriginales,cap.temas);
 assert.equal(grupos.length,2);
 assert.deepEqual(grupos.map(g=>g.paradas.length),[6,4]);
 assert.deepEqual(grupos.flatMap(g=>g.paradas.map(t=>t.id)),cap.temas.map(t=>t.id));
});
import {prepararRefuerzo, registrarRevision, pendientesDe, resultadoMision} from '../juego/misiones.mjs';
import {abrirPerfil} from '../juego/perfil.mjs';
test('Science guarda el refuerzo y recupera un acierto sin alterar los anteriores',()=>{
 const tema=cap.temas[0], banco=new Map(tema.preguntas.map(p=>[p.id,p]));
 const m=crearMision(tema,[],()=>0.5); const ids=[...m.fases.practica,...m.fases.reto];
 for(const [i,id] of ids.entries()) {
  const p=banco.get(id),f=m.preguntas[id];
  const correcta=p.tipo==='seleccion-multiple'?p.respuesta.opcionesIds:p.respuesta.opcionId;
  f.borrador=i===0?(p.tipo==='seleccion-multiple'?[p.opciones.find(o=>!correcta.includes(o.id)).id]:p.opciones.find(o=>o.id!==correcta).id):correcta;
  registrarRevision(m,p,f,evaluar(p,f.borrador),null,1000);
 }
 assert.deepEqual(pendientesDe(m),[ids[0]]); const antes=resultadoMision(m).aciertos;
 const refuerzo=prepararRefuerzo(m,banco,2000,()=>0.5); assert.equal(refuerzo.ejercicios.length,1);
 const intento=refuerzo.ejercicios[0], pregunta=banco.get(intento.preguntaId);
 assert.notEqual(intento.preguntaId,intento.baseId);m.etapa='refuerzo';
 const datos=new Map(),almacenamiento=()=>({getItem:k=>datos.get(k)??null,setItem:(k,v)=>datos.set(k,v)}),temas=new Map(cap.temas.map(t=>[t.id,t]));
 const perfil=abrirPerfil({almacenamiento,temas,informar:assert.fail});perfil.datos.misiones[tema.id]=m;perfil.datos.temaActivo=tema.id;assert.equal(perfil.guardar(),true);
 const restaurado=abrirPerfil({almacenamiento,temas,informar:assert.fail}).datos.misiones[tema.id];
 assert.deepEqual(restaurado.refuerzo,refuerzo);
 const recuperada=restaurado.refuerzo.ejercicios[0];recuperada.ficha.borrador=pregunta.respuesta.opcionId;
 registrarRevision(restaurado,pregunta,recuperada.ficha,evaluar(pregunta,recuperada.ficha.borrador),recuperada.baseId,3000);
 assert.equal(resultadoMision(restaurado).aciertos,antes+1);assert.deepEqual(pendientesDe(restaurado),[]);
});
