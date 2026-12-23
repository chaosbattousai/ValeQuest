import { firstTerm } from "../scripts/content.mjs";
import assert from 'node:assert/strict';
import { createMission, restoreMission, missionResult } from '../src/models/missions.mjs';
import { evaluate } from '../src/models/exercises.mjs';
const cap=firstTerm('ingles');
assert.equal(cap.topics.length,18);
for(const [id,r] of Object.entries(cap.pictureResources)){assert.ok(r.src,id);assert.ok(r.alt.length>20,id);assert.ok(['Ilustración de vocabulario','Ilustración con partes numeradas'].includes(r.title),id);}
for(const p of cap.topics.flatMap(t=>t.questions).filter(p=>p.illustrations))assert.ok(p.illustrations.every(i=>cap.pictureResources[i]),p.id);
assert.equal(cap.topics.reduce((n,t)=>n+t.questions.length,0),403);
for(const topic of cap.topics){
 const mission=createMission(topic);
 const tam=Math.min(topic.missionSize??8,topic.questions.length);
 assert.equal(missionResult(mission).total,tam,topic.id);
 assert.equal(new Set([...mission.phases.practice,...mission.phases.challenge]).size,tam,topic.id);
 assert.ok(restoreMission(topic,JSON.parse(JSON.stringify(mission))),topic.id);
 for(const p of topic.questions){
  const r=p.answer;const answer=r.accepted?r.accepted[0]:(r.optionId??r.value??r.matches);
  assert.equal(evaluate(p,answer).status,'correct',p.id);
  if(p.type==='written') for(const variant of p.answer.accepted) assert.equal(evaluate(p,variant).status,'correct',p.id);
 }
}
console.log('Inglés: 403 preguntas, misión del tamaño configurado, respuestas y restauración verificadas.');
