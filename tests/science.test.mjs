import { firstTerm } from "../scripts/content.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {existsSync} from 'node:fs';
import {evaluate, solution} from '../src/models/exercises.mjs';
import {createMission, restoreMission} from '../src/models/missions.mjs';
const cap=firstTerm('science');
test('Science conserva respuestas y exige la selección completa sin distractores',()=>{
 for(const p of cap.topics.flatMap(t=>t.questions)) {
  const correct=p.type==='multiple_choice'?p.answer.optionIds:p.answer.optionId;
  assert.equal(evaluate(p,correct).status,'correct',p.id);
  if(p.type==='multiple_choice') {
   assert.equal(evaluate(p,correct.slice(0,-1)).status,'incorrect');
   assert.equal(evaluate(p,[...correct,p.options.find(o=>!correct.includes(o.id)).id]).status,'incorrect');
   assert.equal(solution(p).length,correct.length);
  }
 }
});
test('Una selección múltiple se conserva al validar la misión',()=>{
 const topic=cap.topics.find(t=>t.questions.some(p=>p.type==='multiple_choice'));
 const m=createMission(topic,[],()=>0.5); const p=topic.questions.find(p=>p.type==='multiple_choice');
 assert.ok(m.questions[p.id]); m.questions[p.id].draft=[p.answer.optionIds[0]];
 assert.ok(restoreMission(topic,m));
});

import {selectBoss} from '../src/models/boss-rules.mjs';
import {validateTerm} from '../scripts/check-content.mjs';
test('El jefe incluye comprensión, aplicación y dominio distintos en cada tema',()=>{
 const mix=list=>[...list].reverse();
 const result=selectBoss(cap,mix,(p,t)=>({id:p.id,topicId:t.id}));
 assert.deepEqual(result.insufficient,[]);
 assert.equal(result.questions.length,30);
 assert.equal(new Set(result.questions.map(p=>p.id)).size,30);
 for(const topic of cap.topics) {
  const ids=result.questions.filter(p=>p.topicId===topic.id).map(p=>p.id);
  assert.deepEqual(new Set(ids.map(id=>topic.questions.find(p=>p.id===id).teachingLevel)),new Set(['comprehension','application','mastery']),topic.id);
  const mastery=topic.questions.find(p=>p.id===`${topic.id}-dominio-1`);
  assert.ok(mastery && mastery.teachingLevel==='mastery');
  assert.equal(evaluate(mastery,mastery.answer.optionId).status,'correct');
  for(const option of mastery.options.filter(o=>o.id!==mastery.answer.optionId)) assert.equal(evaluate(mastery,option.id).status,'incorrect',mastery.id);
 }
 validateTerm(cap,{id:cap.id,name:cap.name},'science');
});
test('La importación conserva todas las preguntas e identificadores de origen', {skip: !existsSync(new URL('../material/science/science.json',import.meta.url))},()=>{
 const source=JSON.parse(readFileSync(new URL('../material/science/science.json',import.meta.url)));
 for(const topic of source.topics) {
  const imported=cap.topics.find(t=>t.id===topic.id);
  assert.ok(imported);
  for(const p of topic.questions) assert.equal(imported.questions.find(q=>q.id===p.id)?.conceptId,p.conceptId,p.id);
 }
});
import {prepareReinforcement, recordCheck, pendingOf, missionResult} from '../src/models/missions.mjs';
import {openGameStorage} from '../src/data/game-storage.mjs';
test('Science guarda el refuerzo y recupera un acierto sin alterar los anteriores',()=>{
 const topic=cap.topics[0], bank=new Map(topic.questions.map(p=>[p.id,p]));
 // An earlier mission of eight questions can still be opened after the bank of each mission grew.
 const m=createMission({...topic,missionSize:8},[],()=>0.5); const ids=[...m.phases.practice,...m.phases.challenge];
 const failed=ids.find(id=>bank.get(id).type==='single_choice' && [...bank.values()]
  .some(p=>p.conceptId===bank.get(id).conceptId && !ids.includes(p.id)));
 assert.ok(failed);
 for(const id of ids) {
  const p=bank.get(id),f=m.questions[id];
  const correct=p.type==='multiple_choice'?p.answer.optionIds:p.answer.optionId;
  f.draft=id===failed?p.options.find(o=>o.id!==correct).id:correct;
  recordCheck(m,p,f,evaluate(p,f.draft),null,1000);
 }
 assert.deepEqual(pendingOf(m),[failed]); const before=missionResult(m).rightCount;
 const reinforcement=prepareReinforcement(m,bank,2000,()=>0.5); assert.equal(reinforcement.exercises.length,1);
 const attempt=reinforcement.exercises[0], question=bank.get(attempt.questionId);
 assert.notEqual(attempt.questionId,attempt.baseId);m.stage='reinforcement';
 const data=new Map(),storage=()=>({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}),topics=new Map(cap.topics.map(t=>[t.id,t]));
 const profile=openGameStorage({storage,topics,report:assert.fail});profile.data.missions[topic.id]=m;profile.data.activeTopicId=topic.id;assert.equal(profile.save(),true);
 const restored=openGameStorage({storage,topics,report:assert.fail}).data.missions[topic.id];
 assert.deepEqual(restored.reinforcement,reinforcement);
 const recovered=restored.reinforcement.exercises[0];recovered.card.draft=question.answer.optionIds??question.answer.optionId;
 recordCheck(restored,question,recovered.card,evaluate(question,recovered.card.draft),recovered.baseId,3000);
 assert.equal(missionResult(restored).rightCount,before+1);assert.deepEqual(pendingOf(restored),[]);
});

test('Cada misión nueva de Science cubre todas las preguntas del tema sin repetir',()=>{
 for(const topic of cap.topics){
  for(const previous of [[],topic.questions.slice(0,8).map(p=>p.id)]){
   const m=createMission(topic,previous,()=>0.5);
   const ids=[...m.phases.practice,...m.phases.challenge];
   assert.equal(ids.length,topic.questions.length,topic.id);
   assert.equal(new Set(ids).size,ids.length,topic.id);
   assert.deepEqual(new Set(ids),new Set(topic.questions.map(p=>p.id)),topic.id);
   assert.equal(missionResult(m).goal,Math.ceil(ids.length*0.8),topic.id);
  }
 }
});

test('El refuerzo de una misión completa usa una variante distinta resuelta sin ayuda',()=>{
 const topic=cap.topics[0], bank=new Map(topic.questions.map(p=>[p.id,p]));
 const m=createMission(topic,[],()=>0.5), ids=[...m.phases.practice,...m.phases.challenge];
 const failed=ids.find(id=>bank.get(id).type==='single_choice' && topic.questions.filter(p=>p.conceptId===bank.get(id).conceptId).length>1);
 for(const id of ids){
  const p=bank.get(id),f=m.questions[id];
  f.draft=p.type==='multiple_choice'?p.answer.optionIds:p.answer.optionId;
  if(id===failed)f.draft=p.options.find(o=>o.id!==p.answer.optionId).id;
  recordCheck(m,p,f,evaluate(p,f.draft),null,1000);
 }
 const before=missionResult(m).rightCount;
 const round=prepareReinforcement(m,bank,2000,()=>0.5);
 assert.ok(round); assert.equal(round.exercises.length,1);
 const {baseId,questionId,card}=round.exercises[0], variant=bank.get(questionId);
 assert.equal(baseId,failed);assert.notEqual(questionId,baseId);
 assert.equal(variant.conceptId,bank.get(baseId).conceptId);
 assert.equal(card.checks.length,0);
 card.draft=variant.type==='multiple_choice'?variant.answer.optionIds:variant.answer.optionId;
 recordCheck(m,variant,card,evaluate(variant,card.draft),baseId,3000);
 assert.equal(missionResult(m).rightCount,before+1);
});

test('Las pistas orientan sin repetir la respuesta ni la explicación, en los dos idiomas',()=>{
 const flat=s=>` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()} `;
 for(const p of cap.topics.flatMap(t=>t.questions)){
  const keys=p.answer.optionIds??[p.answer.optionId], es=p.translations.es;
  for(const [hints,explanation,option] of [[p.hints,p.explanation,id=>p.options.find(o=>o.id===id).text],[es.hints,es.explanation,id=>es.options[id]]]){
   assert.equal(hints.length,2,p.id);
   for(const hint of hints){
    assert.notEqual(hint,explanation,p.id);
    for(const id of keys) assert.ok(!flat(hint).includes(flat(option(id))),`${p.id}: la pista contiene «${option(id)}»`);
   }
  }
  assert.doesNotMatch(p.statement,/___|best matches/u,p.id);
  assert.equal(new Set(p.options.map(o=>o.text)).size,p.options.length,p.id);
 }
});
