import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearMision, restaurarMision, resultadoMision } from '../juego/misiones.mjs';
import { evaluar } from '../juego/ejercicios.mjs';
const cap=JSON.parse(readFileSync(new URL('../contenido/ingles/parcial1.json',import.meta.url),'utf8'));
assert.equal(cap.temas.length,18);
assert.equal(cap.temas.reduce((n,t)=>n+t.preguntas.length,0),254);
for(const tema of cap.temas){
 const mision=crearMision(tema);
 const tam=Math.min(tema.cantidadPreguntasMision??8,tema.preguntas.length);
 assert.equal(resultadoMision(mision).total,tam,tema.id);
 assert.equal(new Set([...mision.fases.practica,...mision.fases.reto]).size,tam,tema.id);
 assert.ok(restaurarMision(tema,JSON.parse(JSON.stringify(mision))),tema.id);
 for(const p of tema.preguntas){
  const respuesta=p.tipo==='opcion-multiple'?p.respuesta.opcionId:p.respuesta.aceptadas[0];
  assert.equal(evaluar(p,respuesta).estado,'correcta',p.id);
  if(p.tipo==='escrita') for(const variante of p.respuesta.aceptadas) assert.equal(evaluar(p,variante).estado,'correcta',p.id);
 }
}
console.log('Inglés: 254 preguntas, misión del tamaño configurado, respuestas y restauración verificadas.');
