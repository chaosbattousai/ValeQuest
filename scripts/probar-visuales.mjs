import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {mostrarVisuales,mostrarIlustraciones} from '../juego/visuales.mjs';
const cap=JSON.parse(readFileSync(new URL('../contenido/science/parcial1.json',import.meta.url),'utf8'));
test('Los recursos de Science son locales, tienen texto alternativo y cubren los temas',()=>{
 assert.equal(Object.keys(cap.recursosVisuales).length,9);
 for(const [id,r] of Object.entries(cap.recursosVisuales)){
  assert.ok(existsSync(new URL('../'+r.archivo,import.meta.url)),id);assert.ok(r.alt.length>30,id);assert.ok(r.traducciones.es.titulo&&r.traducciones.es.descripcion,id);
 }
 for(const tema of cap.temas)assert.ok(tema.visuales?.length,tema.id);
});
test('El recurso ausente o externo se omite y el válido se puede ampliar',()=>{
 const r={ok:{tipo:'imagen',src:'data:image/png;base64,YQ==',titulo:'Diagram',descripcion:'A diagram',alt:'A diagram',traducciones:{es:{titulo:'Diagrama',descripcion:'Un diagrama'}}},ext:{tipo:'imagen',src:'https://example.com/a.png',alt:'No'}};
 assert.equal(mostrarVisuales(['ausente','ext'],r),'');
 const html=mostrarVisuales(['ok'],r,true);assert.match(html,/data-action="ampliar-visual"/);assert.match(html,/alt="A diagram"/);assert.match(html,/Diagrama/);
 assert.doesNotMatch(mostrarVisuales(['ok'],r,false),/Un diagrama/);
});
test('La ilustración de pregunta se ve directa, sin título ni resumen que delaten la respuesta',()=>{
 const r={ok:{tipo:'imagen',src:'data:image/svg+xml;base64,YQ==',titulo:'screen',descripcion:'screen',alt:'Un rectángulo con un paisaje'},ext:{tipo:'imagen',src:'https://example.com/a.png',alt:'No'}};
 const html=mostrarIlustraciones(['ok','ext','ausente'],r);
 assert.match(html,/<img src="data:image\/svg\+xml;base64,YQ=="/);assert.match(html,/alt="Un rectángulo con un paisaje"/);
 assert.doesNotMatch(html,/screen|<details|<summary|figcaption/);assert.equal(mostrarIlustraciones(['ext'],r),'');assert.equal(mostrarIlustraciones(undefined,r),'');
});
