import { firstTerm } from "../scripts/content.mjs";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {picturesHtml,illustrationsHtml} from '../src/views/pictures-view.mjs';
const cap=firstTerm('science');
test('Los recursos de Science son locales, tienen texto alternativo y cubren los temas',()=>{
 assert.equal(Object.keys(cap.pictureResources).length,9);
 for(const [id,r] of Object.entries(cap.pictureResources)){
  assert.ok(r.src,id);assert.ok(r.alt.length>30,id);assert.ok(r.translations.es.title&&r.translations.es.description,id);
 }
 for(const topic of cap.topics)assert.ok(topic.pictures?.length,topic.id);
});
test('El recurso ausente o externo se omite y el válido se puede ampliar',()=>{
 const r={ok:{type:'image',src:'data:image/png;base64,YQ==',title:'Diagram',description:'A diagram',alt:'A diagram',translations:{es:{title:'Diagrama',description:'Un diagrama'}}},ext:{type:'image',src:'https://example.com/a.png',alt:'No'}};
 assert.equal(picturesHtml(['ausente','ext'],r),'');
 const html=picturesHtml(['ok'],r,true);assert.match(html,/data-action="enlarge-picture"/);assert.match(html,/alt="A diagram"/);assert.match(html,/Diagrama/);
 assert.doesNotMatch(picturesHtml(['ok'],r,false),/Un diagrama/);
});
test('La ilustración de pregunta se ve directa, sin título ni resumen que delaten la respuesta',()=>{
 const r={ok:{type:'image',src:'data:image/svg+xml;base64,YQ==',title:'screen',description:'screen',alt:'Un rectángulo con un paisaje'},ext:{type:'image',src:'https://example.com/a.png',alt:'No'}};
 const html=illustrationsHtml(['ok','ext','ausente'],r);
 assert.match(html,/<img src="data:image\/svg\+xml;base64,YQ=="/);assert.match(html,/alt="Un rectángulo con un paisaje"/);
 assert.doesNotMatch(html,/screen|<details|<summary|figcaption/);assert.equal(illustrationsHtml(['ext'],r),'');assert.equal(illustrationsHtml(undefined,r),'');
});
