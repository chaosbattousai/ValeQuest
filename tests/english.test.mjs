import { firstTerm } from "../scripts/content.mjs";
import assert from 'node:assert/strict';
import { crearMision, restaurarMision, resultadoMision } from '../src/models/missions.mjs';
import { evaluar } from '../src/models/exercises.mjs';
const cap=firstTerm('ingles');
assert.equal(cap.temas.length,18);
for(const [id,r] of Object.entries(cap.recursosVisuales)){assert.ok(r.src,id);assert.ok(r.alt.length>20,id);assert.ok(['Ilustración de vocabulario','Ilustración con partes numeradas'].includes(r.titulo),id);}
for(const p of cap.temas.flatMap(t=>t.preguntas).filter(p=>p.ilustraciones))assert.ok(p.ilustraciones.every(i=>cap.recursosVisuales[i]),p.id);
assert.equal(cap.temas.reduce((n,t)=>n+t.preguntas.length,0),403);
for(const tema of cap.temas){
 const mision=crearMision(tema);
 const tam=Math.min(tema.cantidadPreguntasMision??8,tema.preguntas.length);
 assert.equal(resultadoMision(mision).total,tam,tema.id);
 assert.equal(new Set([...mision.fases.practica,...mision.fases.reto]).size,tam,tema.id);
 assert.ok(restaurarMision(tema,JSON.parse(JSON.stringify(mision))),tema.id);
 for(const p of tema.preguntas){
  const r=p.respuesta;const respuesta=r.aceptadas?r.aceptadas[0]:(r.opcionId??r.valor??r.asignaciones);
  assert.equal(evaluar(p,respuesta).estado,'correcta',p.id);
  if(p.tipo==='escrita') for(const variante of p.respuesta.aceptadas) assert.equal(evaluar(p,variante).estado,'correcta',p.id);
 }
}
console.log('Inglés: 403 preguntas, misión del tamaño configurado, respuestas y restauración verificadas.');
