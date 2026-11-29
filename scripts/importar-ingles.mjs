import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
const ruta='material/ingles/guia_estudio_vale.html';
const bytes=readFileSync(ruta), source=bytes.toString('utf8');
const script=source.match(/<script>([\s\S]*?)<\/script>/u)[1];
const diccionario=JSON.parse(runInNewContext(script.slice(script.indexOf('const D='),script.indexOf('/* ===== tooltips ===== */'))+'\nJSON.stringify(D)',{}, {timeout:1000}));
const inicio=script.indexOf('const TECH='), fin=script.lastIndexOf('upd();');
const datos=JSON.parse(runInNewContext(`const grupos=[]; let grupo; function topic(t){grupo={titulo:t,secciones:[]};grupos.push(grupo)} function sec(title,expl,items,o,grid){grupo.secciones.push({title,expl,items,o,grid})}\n${script.slice(inicio,fin)}\nJSON.stringify(grupos)`,{}, {timeout:1000}));
const limpiar=s=>String(s??'').replace(/<br\s*\/?\s*>/giu,' ').replace(/<[^>]*>/gu,'').replace(/&nbsp;/gu,' ').replace(/&amp;/gu,'&').replace(/\s+/gu,' ').trim();
const html=s=>String(s).replace(/<h3>/gu,'<p><b>').replace(/<\/h3>/gu,'</b></p>').replace(/<div class='key'>/gu,'<div class="key">').replace(/&nbsp;/gu,' ');
const escapar=s=>String(s).replace(/[&<>]/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
delete diccionario.o; Object.assign(diccionario,{feathers:'plumas',left:'salió / salió de (pasado de leave)',pool:'piscina',sandwich:'sándwich',legs:'piernas',scales:'escamas',head:'cabeza',heavy:'pesado',ticket:'boleto',first:'primero',team:'equipo',sun:'sol',saturday:'sábado',hates:'odia',drive:'conducir',babies:'bebés',maybe:'tal vez',please:'por favor',plays:'juega / reproduce',lost:'perdió',taking:'tomando',started:'comenzó'});
const capitulos=[], grupos=[], ayudas={}, conceptos=[]; let contador=0;
for (const grupo of datos) {
 const ids=[];
 for(const seccion of grupo.secciones){
  contador++; const id=`ingles-parcial1-s${contador}`, titulo=limpiar(seccion.title), concepto=id+'-concepto'; ids.push(id); conceptos.push({id:concepto,nombre:titulo});
  const explicacion=seccion.expl ? html(seccion.expl) : `<p>Practica ${escapar(titulo)} usando los dibujos y las palabras de la guía.</p>`;
  const aid=id+'-reglas'; ayudas[aid]={titulo,etiqueta:'Ver explicación y reglas',tipo:'html',html:explicacion};
  const preguntas=seccion.items.map((q,i)=>{
   const texto=limpiar(q.s); const icono=q.e||'';
   const enunciado=texto==='___' ? `${icono} ${seccion.o ? 'Elige la palabra que corresponde al dibujo.' : 'Escribe en inglés la palabra que corresponde al dibujo.'}` : `${icono ? icono+' ' : ''}${texto}`;
   const respuesta=[].concat(q.a); const explicacionRespuesta=limpiar(q.h)||`La respuesta de la guía es: ${respuesta[0]}.`;
   const p={id:`${id}-p${i+1}`,conceptoId:concepto,dificultad:seccion.o?1:2,enunciado,pistas:[`Revisa la explicación de ${titulo} y piensa en el contexto antes de responder.`,explicacionRespuesta],explicacion:explicacionRespuesta,ayudas:[aid],fuenteId:'guia-ingles'};
   if(seccion.o){p.tipo='opcion-multiple'; const opciones=q.o||seccion.o; p.opciones=opciones.map((texto,j)=>({id:`o${j+1}`,texto})); const pos=opciones.findIndex(x=>x.toLocaleLowerCase('en')===respuesta[0].toLocaleLowerCase('en')); if(pos<0)throw Error(`${p.id}: respuesta fuera de opciones`); p.respuesta={opcionId:`o${pos+1}`};}
   else {p.tipo='escrita';p.respuesta={aceptadas:respuesta,ignorarTildes:false};if(q.show)p.mostrarSolucionAlFallar=true;}
   return p;
  });
  capitulos.push({id,nombre:titulo,resumen:limpiar(seccion.expl)||`Practica ${titulo} con los ejercicios de la guía.`,objetivos:[`Practicar ${titulo}.`],explicacionHtml:explicacion,ejemploHtml:'<p>Consulta la explicación y sus ejemplos antes de practicar.</p>',ayudas:[aid],preguntasPorSeccionOriginal:preguntas.length,cantidadPreguntasMision:preguntas.length,preguntas});
 }
 grupos.push({titulo:limpiar(grupo.titulo),color:'#6a3fb5',temaIds:ids});
}
const capitulo={versionEsquema:1,materiaId:'ingles',id:'ingles-parcial1',nombre:'Primer parcial',descripcion:'Vocabulario, futuro, pasado, formas negativas, habilidades y posesivos en inglés.',fuentes:[{id:'guia-ingles',titulo:'Guía de estudio de Inglés',archivo:ruta,sha256:createHash('sha256').update(bytes).digest('hex')}],conceptos,glosario:diccionario,ayudas,temas:capitulos,gruposOriginales:grupos};
mkdirSync('contenido/ingles',{recursive:true});writeFileSync('contenido/ingles/parcial1.json',JSON.stringify(capitulo,null,2)+'\n');
const catalogo=JSON.parse(readFileSync('contenido/catalogo.json','utf8'));catalogo.materias=catalogo.materias.filter(m=>m.id!=='ingles');catalogo.materias.push({id:'ingles',nombre:'Inglés',capitulos:[{id:capitulo.id,nombre:capitulo.nombre,archivo:'ingles/parcial1.json'}]});writeFileSync('contenido/catalogo.json',JSON.stringify(catalogo,null,2)+'\n');
console.log(`${capitulos.length} secciones, ${capitulos.reduce((n,t)=>n+t.preguntas.length,0)} preguntas`);
