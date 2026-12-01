import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {retos} from './science-dominio.mjs';
const ruta='material/science/science.json';
const bytes=readFileSync(ruta); const datos=JSON.parse(bytes);
if(datos.schemaVersion!==1 || datos.subjectId!=='science') throw Error('Esquema de Science incompatible');
const capId='science-parcial1';
const sanitizar=s=>String(s).replace(/<[^>]*>/g, etiqueta=>{if(!/^<\/?(?:h2|dl|dt|dd|p|table|thead|tbody|tr|th|td)>$/.test(etiqueta)) throw Error(`HTML no permitido: ${etiqueta}`);return etiqueta.replace(/^<h2>$/,'<p><b>').replace(/^<\/h2>$/,'</b></p>').replace(/^<\/?(?:dl|dt|dd)>$/, m=>m.startsWith('</')?'</p>':'<p>');});
const conceptos=datos.topics.flatMap(t=>t.glossary.map(c=>({id:c.id,nombre:c.term})));
const glosario=Object.fromEntries(datos.topics.flatMap(t=>t.glossary.map(c=>[c.term,c.definition])));
const ayudas=Object.fromEntries(datos.topics.flatMap(t=>t.resources.map(r=>[r.id,{titulo:r.title,etiqueta:r.title,tipo:'html',html:sanitizar(r.html)}])));
const temas=datos.topics.map(t=>({id:t.id,nombre:t.title,resumen:t.objectives[0],objetivos:t.objectives,explicacionHtml:sanitizar(t.lessonHtml),ejemploHtml:`<p>${t.glossary[0].definition.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</p>`,ayudas:t.resources.map(r=>r.id),preguntas:t.questions.map(q=>{
 const opciones=q.options.map((texto,i)=>({id:`o${i+1}`,texto}));
 const claves=q.acceptedAnswers.map(a=>opciones.find(o=>o.texto===a)?.id);
 if(claves.some(x=>!x)||new Set(claves).size!==claves.length) throw Error(`Clave inválida ${q.id}`);
 if(!['multiple_choice','multiple_select'].includes(q.type)) throw Error(`Tipo desconocido ${q.type}`);
 return {id:q.id,conceptoId:q.conceptId,tipo:q.type==='multiple_select'?'seleccion-multiple':'opcion-multiple',dificultad:q.difficultyLevel,nivelPedagogico:q.difficulty==='comprehension'?'comprension':'aplicacion',enunciado:q.prompt,opciones,respuesta:q.type==='multiple_select'?{opcionesIds:claves}:{opcionId:claves[0]},pistas:q.hints,explicacion:q.explanation,ayudas:[q.helpResourceId],fuenteId:'science-material'};
})}));
for (const tema of temas) {
 const reto=retos[tema.id];
 if (!reto || !tema.preguntas.some(p=>p.conceptoId===reto[0])) throw Error(`Reto de dominio inv?lido: ${tema.id}`);
 const [conceptoId,enunciado,textos,explicacion]=reto;
 tema.preguntas.push({id:`${tema.id}-dominio-1`,conceptoId,tipo:'opcion-multiple',dificultad:3,nivelPedagogico:'dominio',enunciado,opciones:textos.map((texto,i)=>({id:`o${i+1}`,texto})),respuesta:{opcionId:'o1'},pistas:[`Review the lesson about ${tema.nombre}.`,'Compare all the clues in the question with the lesson.'],explicacion,ayudas:tema.ayudas,fuenteId:'science-material'});
 tema.cantidadPreguntasMision = tema.preguntas.length;
}
if (Object.keys(retos).length!==temas.length) throw Error('Hay retos sin tema');
const preguntas=datos.topics.flatMap(t=>t.questions);
const prioridades=[...new Set(datos.recommendedReinforcementQuestionIds.map(id=>{const q=preguntas.find(q=>q.id===id); if(!q) throw Error(`Prioridad desconocida ${id}`);return q.conceptId;}))].map(conceptoId=>({conceptoId,fuenteId:'science-material',motivo:'Recomendación inicial del material entregado.'}));
const cap={versionEsquema:1,materiaId:'science',id:capId,nombre:'Primer parcial',descripcion:'Reproduction, living things and biodiversity.',fuentes:[{id:'science-material',titulo:'Material de Science',archivo:ruta,sha256:createHash('sha256').update(bytes).digest('hex')}],conceptos,glosario,ayudas,temas,gruposOriginales:datos.groups.map((g,i)=>({titulo:g.title,color:i?'#417d78':'#7061a8',temaIds:g.topicIds})),prioridades};
mkdirSync('contenido/science',{recursive:true});writeFileSync('contenido/science/parcial1.json',JSON.stringify(cap,null,2)+'\n');
const cat=JSON.parse(readFileSync('contenido/catalogo.json'));cat.materias=cat.materias.filter(m=>m.id!=='science');cat.materias.push({id:'science',nombre:'Science',capitulos:[{id:capId,nombre:cap.nombre,archivo:'science/parcial1.json'}]});writeFileSync('contenido/catalogo.json',JSON.stringify(cat,null,2)+'\n');
await import('./integrar-traducciones-science.mjs');
await import('./crear-visuales-science.mjs');
await import('./aplicar-revision-science.mjs');
