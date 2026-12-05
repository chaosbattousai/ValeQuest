// Añade la instrucción que falta a las preguntas que no dicen qué hay que hacer (auditoría del 2026-12-04).
// Solo agrega el campo `instruccion` a preguntas que no lo tienen; no cambia IDs, respuestas ni distractores.
// Única edición de enunciado: «Toca los SUSTANTIVOS…» pasa a «Marca los SUSTANTIVOS…», porque esas preguntas se
// responden con desplegables «Sí corresponde / No corresponde» y no tocando palabras.
// Uso: node scripts/aclarar-preguntas.mjs [--escribir]   (sin --escribir solo informa)
import { readFileSync, writeFileSync } from "node:fs";

const escribir = process.argv.includes("--escribir");
const iniciaConInstruccion = /^\W*(?:[\u{1F300}-\u{1FAFF}☀-➿️‍\s]*)(elige|escribe|completa|une|ordena|clasifica|selecciona|marca|indica|relaciona|identifica|decide|lee|observa|copia|cambia|responde|encuentra|busca|di|cu[aá]l|cu[aá]les|qu[eé]|qui[eé]n|c[oó]mo|cu[aá]ndo|d[oó]nde|por qu[eé]|se[ñn]ala)\b/iu;
const sinInstruccion = pregunta => !pregunta.instruccion && !pregunta.contexto && !pregunta.enunciado.includes("?") && !iniciaConInstruccion.test(pregunta.enunciado);

const categoria = { SUSTANTIVOS: "un sustantivo", ADJETIVOS: "un adjetivo", "ARTÍCULOS": "un artículo", ADVERBIO: "un adverbio",
  PREPOSICIONES: "una preposición", CONJUNCIONES: "una conjunción" };
const porPalabras = (nombre, pregunta) => {
  const [, palabra] = pregunta.enunciado.match(/^Toca (?:los|las|el) ([A-ZÁÉÍÓÚ]+):/u) ?? [];
  return palabra && categoria[palabra] ? { enunciado: pregunta.enunciado.replace(/^Toca /u, "Marca "),
    instruccion: `Para cada palabra, elige «Sí corresponde» si es ${categoria[palabra]} y «No corresponde» si no lo es.` } : null;
};

// Qué decir en cada tema; se aplica solo a las preguntas que hoy no dicen qué hacer.
const ingles = {
  s4: "Elige la palabra que completa la oración.",
  s5: "Elige am, is o are para completar la oración.",
  s6: "Elige will o going to para completar la oración.",
  s7: "Escribe el verbo en pasado (past simple).",
  s8: "Escribe en pasado el verbo del paréntesis (past simple).",
  s9: "Elige was o were para completar la oración.",
  s10: "Escribe el verbo del paréntesis con -ing.",
  s11: "Elige la forma correcta del verbo para completar la oración.",
  s12: "Elige la forma negativa correcta para completar la oración.",
  s14: "Cambia la oración a negativa y escríbela completa.",
  s15: "Elige can o can't para completar la oración.",
  s17: "Elige la palabra posesiva correcta para completar la oración.",
  s18: "Elige la opción correcta para completar la oración."
};
const lenguaje = (tema, pregunta) => {
  if (pregunta.tipo === "clasificar") return porPalabras(tema, pregunta);
  const e = pregunta.enunciado;
  if (tema === "mo") return { instruccion: "Completa la oración con la palabra bien escrita: con tilde o sin tilde." };
  if (tema === "sa") return { instruccion: "Elige la palabra que completa la oración." };
  if (tema === "de" && /^En «/u.test(e)) return { instruccion: "Elige si la palabra entre comillas es determinante o pronombre." };
  if (tema === "de") return { instruccion: "Completa la oración con el demostrativo correcto." };
  if (tema === "pc") return { instruccion: "Elige la interjección que usarías en esa situación." };
  return null;
};
const sociales = (tema, pregunta) => {
  if (pregunta.tipo === "verdadero-falso") return { instruccion: "Decide si la afirmación es verdadera o falsa." };
  if (pregunta.tipo === "escrita") return { instruccion: "Escribe la palabra o el dato que falta." };
  return null; // los enunciados que terminan en «…» ya se entienden como frase por completar
};
const reglas = {
  ingles: (tema, pregunta) => (ingles[tema] ? { instruccion: ingles[tema] } : null),
  lenguaje, sociales
};

let total = 0;
for (const materia of Object.keys(reglas)) {
  const ruta = new URL(`../contenido/${materia}/parcial1.json`, import.meta.url);
  const texto = readFileSync(ruta, "utf8");
  const datos = JSON.parse(texto.replace(/^﻿/u, ""));
  const lineas = texto.split("\n");
  let cambios = 0;
  for (const tema of datos.temas) {
    const sufijo = tema.id.split("-").at(-1);
    for (const pregunta of tema.preguntas) {
      const toca = pregunta.tipo === "clasificar" && /^Toca (?:los|las|el) /u.test(pregunta.enunciado);
      if (!toca && !sinInstruccion(pregunta)) continue;
      if (pregunta.instruccion) continue;
      const decision = reglas[materia](sufijo, pregunta);
      if (!decision) continue;
      const inicio = lineas.findIndex(linea => linea.includes(`"id": "${pregunta.id}"`));
      const lineaEnunciado = inicio < 0 ? -1 : lineas.findIndex((linea, i) => i > inicio && /^\s*"enunciado":/u.test(linea));
      if (lineaEnunciado < 0) throw new Error(`No encuentro el enunciado de ${pregunta.id}`);
      const sangria = lineas[lineaEnunciado].match(/^\s*/u)[0];
      const finLinea = lineas[lineaEnunciado].endsWith("\r") ? "\r" : "";
      if (decision.enunciado) lineas[lineaEnunciado] = `${sangria}"enunciado": ${JSON.stringify(decision.enunciado)},${finLinea}`;
      lineas.splice(lineaEnunciado + 1, 0, `${sangria}"instruccion": ${JSON.stringify(decision.instruccion)},${finLinea}`);
      cambios++;
    }
  }
  console.log(`${materia}: ${cambios} preguntas ${escribir ? "aclaradas" : "por aclarar"}`);
  total += cambios;
  if (escribir && cambios) {
    const nuevo = lineas.join("\n");
    JSON.parse(nuevo.replace(/^﻿/u, "")); // el archivo debe seguir siendo JSON válido
    writeFileSync(ruta, nuevo);
  }
}
console.log(`Total: ${total}`);
