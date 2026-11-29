import {readFileSync,writeFileSync} from 'node:fs';
const cap=JSON.parse(readFileSync('contenido/science/parcial1.json','utf8'));
const borrador=JSON.parse(readFileSync('contenido/science/traducciones-borrador-es.json','utf8'));
const material=JSON.parse(readFileSync('material/science/science.json','utf8'));
const html=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const conceptos=new Map(material.topics.flatMap(t=>t.glossary.map(g=>[g.id,g])));
const porDefinicion=new Map([...conceptos.values()].map(c=>[c.definition,borrador.conceptos[c.id].definicion]));
const porTermino=new Map([...conceptos.values()].map(c=>[c.term,borrador.conceptos[c.id].termino]));
const porTema=new Map(cap.temas.map(t=>[t.nombre,borrador.temas[t.id]]));
const dominio={
 'science-asexual-dominio-1':'La reproducción asexual necesita un progenitor y puede producir muchas crías rápidamente.',
 'science-sexual-dominio-1':'La fecundación forma un cigoto; este se divide y se desarrolla hasta formar un embrión.',
 'science-development-dominio-1':'En el desarrollo ovovivíparo, el huevo permanece dentro de la madre y aporta nutrientes al embrión.',
 'science-intraspecific-dominio-1':'Una sociedad estatal tiene funciones especializadas; una asociación gregaria puede ser temporal y ayudar a desplazarse.',
 'science-interspecific-dominio-1':'En el parasitismo, el parásito se beneficia y el huésped resulta perjudicado.',
 'science-ecosystems-dominio-1':'Las especies introducidas pueden competir con especies nativas y afectar el equilibrio de un ecosistema.',
 'science-coast-dominio-1':'Los manglares toleran condiciones salinas y ofrecen refugio y zonas de reproducción a muchos animales.',
 'science-insular-dominio-1':'Una especie endémica se encuentra de manera natural en una zona geográfica determinada.',
 'science-andes-dominio-1':'Los bosques nublados crecen en laderas andinas, tienen vegetación abundante y albergan plantas como las orquídeas.',
 'science-amazon-dominio-1':'El bosque amazónico muy húmedo presenta lluvias abundantes, mucha humedad y una gran biodiversidad.'
};
function pista(s){
 if(porDefinicion.has(s))return porDefinicion.get(s);
 if(s==='Compare all the clues in the question with the lesson.')return 'Compara todas las pistas de la pregunta con la lección.';
 for(const [inicio,prefijo,tabla] of [['Review the lesson section: ','Repasa la sección de la lección: ',porTema],['Review the lesson about ','Repasa la lección sobre ',porTema],['Think about ','Piensa en ',porTermino]]){
  if(s.startsWith(inicio)&&s.endsWith('.')){const nombre=s.slice(inicio.length,-1);if(!tabla.has(nombre))throw Error(`Pista sin traducción: ${s}`);return prefijo+tabla.get(nombre)+'.';}
 }
 throw Error(`Pista sin traducción: ${s}`);
}
const tablas={
 'science-development':'<p>Ciclo de vida de la mariposa: huevo → larva → pupa → adulto.</p><table><tr><th>Tipo</th><th>Ubicación del embrión</th><th>Alimentación</th></tr><tr><td>Ovíparo</td><td>Huevo fuera de la madre</td><td>Nutrientes del huevo</td></tr><tr><td>Ovovivíparo</td><td>Huevo dentro de la madre</td><td>Nutrientes del huevo</td></tr><tr><td>Vivíparo</td><td>Dentro de la madre</td><td>Madre</td></tr></table>',
 'science-interspecific':'<table><thead><tr><th>Relación</th><th>Efecto en A</th><th>Efecto en B</th></tr></thead><tbody><tr><td>Competencia</td><td>−</td><td>−</td></tr><tr><td>Mutualismo</td><td>+</td><td>+</td></tr><tr><td>Parasitismo</td><td>+</td><td>−</td></tr><tr><td>Amensalismo</td><td>−</td><td>0</td></tr><tr><td>Comensalismo</td><td>+</td><td>0</td></tr><tr><td>Depredación</td><td>+</td><td>−</td></tr></tbody></table>'
};
const temas={}; const preguntas={};
for(const tema of cap.temas){
 const original=material.topics.find(t=>t.id===tema.id);
 const glosario=original.glossary.map(g=>borrador.conceptos[g.id]);
 if(glosario.some(g=>!g))throw Error(`Concepto sin traducción en ${tema.id}`);
 const leccion=`<p><b>${html(borrador.temas[tema.id])}</b></p>`+glosario.map(g=>`<p><b>${html(g.termino)}</b></p><p>${html(g.definicion)}</p>`).join('')+(tablas[tema.id]??'');
 temas[tema.id]={nombre:borrador.temas[tema.id],resumen:`Comprender y aplicar: ${glosario[0].termino}`,objetivos:glosario.map(g=>`Comprender y aplicar: ${g.termino}`),explicacionHtml:leccion,ejemploHtml:`<p>${html(glosario[0].definicion)}</p>`};
 for(const q of tema.preguntas){
  const enunciado=borrador.enunciados[q.id];
  const opciones=Object.fromEntries(q.opciones.map(o=>[o.id,borrador.opcionesPorTexto[o.texto]]));
  const pistas=q.pistas.map(pista);
  const explicacion=dominio[q.id]??porDefinicion.get(q.explicacion);
  if(!enunciado||Object.values(opciones).some(x=>!x)||!explicacion)throw Error(`Falta contenido: ${q.id}`);
  preguntas[q.id]={enunciado,opciones,pistas,explicacion};
 }
}
borrador.temasCompletos=temas;borrador.preguntas=preguntas;
writeFileSync('contenido/science/traducciones-borrador-es.json',JSON.stringify(borrador,null,2)+'\n');
console.log(`${Object.keys(temas).length} temas y ${Object.keys(preguntas).length} preguntas con traducción`);
