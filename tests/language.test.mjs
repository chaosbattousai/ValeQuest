import { firstTerm } from "../scripts/content.mjs";
import assert from 'node:assert/strict';
import { createMission, restoreMission, missionResult } from '../src/models/missions.mjs';
import { evaluate } from '../src/models/exercises.mjs';
const cap=firstTerm('lenguaje');
assert.equal(cap.topics.length,13);
assert.equal(cap.topics.reduce((n,t)=>n+t.questions.length,0),275);
for(const topic of cap.topics){
  const mission=createMission(topic);
  assert.equal(missionResult(mission).total,topic.missionSize);
  assert.ok(restoreMission(topic,JSON.parse(JSON.stringify(mission))));
  for(const p of topic.questions){
    const r=p.answer;
    const correct=p.type==='single_choice'?r.optionId:p.type==='written'?r.accepted[0]:p.type==='order'?r.order:r.matches;
    assert.equal(evaluate(p,correct).status,'correct',p.id);
  }
}
console.log('Lenguaje: 275 preguntas, cantidades por misión y restauración verificadas.');
