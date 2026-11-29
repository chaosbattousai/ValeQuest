import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearMision, restaurarMision, resultadoMision } from '../juego/misiones.mjs';
import { evaluar } from '../juego/ejercicios.mjs';
const cap=JSON.parse(readFileSync(new URL('../contenido/lenguaje/parcial1.json',import.meta.url),'utf8'));
assert.equal(cap.temas.length,13);
assert.equal(cap.temas.reduce((n,t)=>n+t.preguntas.length,0),275);
for(const tema of cap.temas){
  const mision=crearMision(tema);
  assert.equal(resultadoMision(mision).total,tema.preguntasPorSeccionOriginal);
  assert.ok(restaurarMision(tema,JSON.parse(JSON.stringify(mision))));
  for(const p of tema.preguntas){
    const r=p.respuesta;
    const correcta=p.tipo==='opcion-multiple'?r.opcionId:p.tipo==='escrita'?r.aceptadas[0]:p.tipo==='ordenar'?r.orden:r.asignaciones;
    assert.equal(evaluar(p,correcta).estado,'correcta',p.id);
  }
}
console.log('Lenguaje: 275 preguntas, cantidades por misión y restauración verificadas.');
