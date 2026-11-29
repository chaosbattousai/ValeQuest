import { readFileSync, writeFileSync } from 'node:fs';
const ruta='contenido/science/parcial1.json';
const cap=JSON.parse(readFileSync(ruta,'utf8'));
const es=JSON.parse(readFileSync('contenido/science/traducciones-borrador-es.json','utf8'));
cap.asistenciaIdiomas={es:{leccion:true,practica:true,revision:true,jefe:false,simulacro:false}};
cap.glosarioTraducciones={es:{}};
for(const c of cap.conceptos){const t=es.conceptos[c.id];if(!t)throw Error(c.id);c.traducciones={es:{nombre:t.termino,definicion:t.definicion}};cap.glosarioTraducciones.es[c.nombre]={termino:t.termino,definicion:t.definicion};}
for(const g of cap.gruposOriginales){if(!es.unidades[g.titulo])throw Error(g.titulo);g.traducciones={es:{titulo:es.unidades[g.titulo]}};}
for(const tema of cap.temas){
 const t=es.temasCompletos[tema.id];if(!t)throw Error(tema.id);tema.traducciones={es:t};
 for(const aid of tema.ayudas){const a=cap.ayudas[aid];a.traducciones={es:{titulo:t.nombre,etiqueta:t.nombre,html:t.explicacionHtml}};}
 for(const q of tema.preguntas){const traduccion=es.preguntas[q.id];if(!traduccion)throw Error(q.id);q.traducciones={es:traduccion};}
}
cap.ayudas['science-glosario']={titulo:'Glossary',etiqueta:'Glosario bilingüe',tipo:'glosario'};
writeFileSync(ruta,JSON.stringify(cap,null,2)+'\n');
