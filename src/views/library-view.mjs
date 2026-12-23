// Library and help texts: lessons, tables, glossary, hints and examples. They only draw what they receive.
import { escapar as e } from "./dialogs.mjs";
import { permiteTraduccion, traduccion } from "../models/translations.mjs";
import { translated, translationButton } from "./mission-view.mjs";
import { boton, icono, textoSolucion } from "./question-view.mjs";
import { mostrarVisuales } from "./pictures-view.mjs";

const goals = list => `<ul>${list.map(goal => `<li>${e(goal)}</li>`).join("")}</ul>`;

export function glossaryCards(term) {
  const entries = Object.entries(term.glosario).sort(([a], [b]) => a.localeCompare(b, "es"));
  return `<dl class="biblioteca-glosario">${entries.map(([word, meaning]) => {
    const t = term.glosarioTraducciones?.es?.[word];
    const concept = term.conceptos.find(c => c.nombre === word);
    return `<div><dt>${e(word)}</dt><dd>${e(meaning)}</dd>${t ? `<dd class="traduccion" lang="es"><b>${e(t.termino)}</b> · ${e(t.definicion)}</dd>` : ""}${concept?.visuales ? `<dd>${mostrarVisuales(concept.visuales, term.recursosVisuales, true)}</dd>` : ""}</div>`;
  }).join("")}</dl>`;
}

// ---- Help beside the question
export function hintHelp({ question, number, translate, term }) {
  const t = translate ? traduccion(question)?.pistas?.[number - 1] : null;
  const another = number < question.pistas.length ? boton("otra-pista", "Dame otra pista", "secondary", "bulb") : "";
  return `<p>${e(question.pistas[number - 1])}</p>${t ? `<p class="traduccion" lang="es">${e(t)}</p>` : ""}${mostrarVisuales(question.visualesPistas?.[number - 1], term.recursosVisuales, Boolean(t))}${another}`;
}
export function conceptHelp({ concept, topic, term, translate }) {
  const t = translate ? traduccion(topic) : null;
  const inSpanish = t ? translated(`${t.objetivos ? goals(t.objetivos) : ""}${t.explicacionHtml}`) : "";
  return `${goals(topic.objetivos)}${topic.explicacionHtml}${inSpanish}${mostrarVisuales(concept?.visuales ?? topic.visuales, term.recursosVisuales, Boolean(t))}`;
}
// A similar question already solved; without one, the example of the lesson.
export function exampleHelp({ similar, topic, term, translate }) {
  if (!similar) return topic.ejemploHtml + (translate ? translated(traduccion(topic)?.ejemploHtml) : "");
  const t = translate ? traduccion(similar)?.enunciado : null;
  return `${similar.contexto ? `<p>${e(similar.contexto)}</p>` : ""}<p><b>${e(similar.enunciado)}</b></p>${t ? translated(e(t)) : ""}${textoSolucion(similar, translate, term.recursosVisuales)}`;
}
export function tableHelp({ help, term, translate }) {
  const t = translate ? traduccion(help) : null;
  return help.html + translated(t?.html) + mostrarVisuales(help.visuales, term.recursosVisuales, Boolean(t));
}
export const tablesHelp = (helps, term, translate) =>
  helps.map(help => `<section><h3>${e(help.titulo)}</h3>${tableHelp({ help, term, translate })}</section>`).join("");

// ---- Library
// Resources of a term, by kind. `help` is how each one counts as help while studying.
export function termResources(term, translate) {
  const helps = Object.entries(term.ayudas).map(([id, help]) => {
    const glossary = help.tipo === "glosario";
    return { id, titulo: help.titulo.replace(/^[^\p{L}\p{N}]+/u, ""), tipo: glossary ? "Glosario" : "Material de consulta", icono: glossary ? "book" : "table",
      contenido: glossary ? glossaryCards(term) : help.html, contenidoTraducido: glossary ? null : traduccion(help)?.html, ayuda: glossary ? "glosario" : `tabla-${id}`, modulo: term };
  });
  const lessons = term.temas.map(topic => {
    const t = traduccion(topic), example = "<h3>Ejemplo resuelto</h3>";
    return { id: topic.id, titulo: topic.nombre, tipo: "Lección", icono: "book", ayuda: "concepto", modulo: term,
      contenido: `${goals(topic.objetivos)}${topic.explicacionHtml}
          ${example}${topic.ejemploHtml}${mostrarVisuales(topic.visuales, term.recursosVisuales, translate)}`,
      contenidoTraducido: t ? `${goals(t.objetivos)}${t.explicacionHtml}${example}${t.ejemploHtml}` : null };
  });
  return { helps, lessons };
}
export const resourceKey = resource => `${resource.modulo.id}:${resource.id}`;

const resourceLink = resource => `<button type="button" class="biblioteca-enlace" data-action="leer-biblioteca" data-id="${e(resourceKey(resource))}">
      ${icono(resource.icono)}<span>${e(resource.titulo)}</span></button>`;

// `shelves` has the terms of each subject with their resources; `openTermId` is the one shown open.
export function libraryScreen({ shelves, openTermId, openLessons, fromStudy, lokiPortrait }) {
  const index = shelves.map(({ subject, terms }) => `<section><h2>${e(subject)}</h2>
    ${terms.map(({ term, helps, lessons }) => `<details ${term.id === openTermId ? "open" : ""}><summary>${e(term.nombre)}</summary>
        <div class="biblioteca-enlaces">${helps.map(resourceLink).join("")}<details class="biblioteca-temas" ${openLessons && term.id === openTermId ? "open" : ""}>
          <summary>Lecciones del parcial</summary>${lessons.map(resourceLink).join("")}</details></div></details>`).join("")}</section>`).join("");
  return `<header class="rpg-hero biblioteca-portada"><div class="shell encabezado-rpg">
    <div><h1 id="titulo-rpg" tabindex="-1">Biblioteca del conocimiento</h1></div>
    ${boton("volver-rpg", fromStudy ? "Volver a la misión" : "Volver", "secundario-oscuro", "back")}</div></header>
    <div class="shell biblioteca-cuerpo"><nav class="biblioteca-indice" aria-label="Recursos de la biblioteca">${index}</nav>
      <article class="biblioteca-lectura" id="lectura-biblioteca" aria-labelledby="titulo-lectura"></article>
      <aside class="loki-desafio biblioteca-loki">${lokiPortrait("explaining")}<div><b>Loki</b>
        <p>Elige una lección o consulta el glosario y las tablas del parcial.</p></div></aside></div>`;
}
export const readingPage = (resource, translate) => `<p class="rpg-antetitulo">${e(resource.modulo.nombre)} · ${resource.tipo}</p>
    <h2 id="titulo-lectura" tabindex="-1">${e(resource.titulo)}</h2>
    ${resource.contenidoTraducido && permiteTraduccion(resource.modulo, "leccion") ? translationButton("alternar-traduccion-biblioteca", translate) : ""}
    <div class="biblioteca-texto">${resource.contenido}${translate ? translated(resource.contenidoTraducido) : ""}</div>`;
