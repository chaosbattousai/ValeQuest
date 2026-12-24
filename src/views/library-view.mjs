// Library and help texts: lessons, tables, glossary, hints and examples. They only draw what they receive.
import { escape as e } from "./dialogs.mjs";
import { allowsTranslation, translation } from "../models/translations.mjs";
import { translated, translationButton } from "./mission-view.mjs";
import { button, icon, solutionText } from "./question-view.mjs";
import { picturesHtml } from "./pictures-view.mjs";

const goals = list => `<ul>${list.map(goal => `<li>${e(goal)}</li>`).join("")}</ul>`;

export function glossaryCards(term) {
  const entries = Object.entries(term.glossary).sort(([a], [b]) => a.localeCompare(b, "es"));
  return `<dl class="library-glossary">${entries.map(([word, meaning]) => {
    const t = term.glossaryTranslations?.es?.[word];
    const concept = term.concepts.find(c => c.name === word);
    return `<div><dt>${e(word)}</dt><dd>${e(meaning)}</dd>${t ? `<dd class="translation" lang="es"><b>${e(t.word)}</b> · ${e(t.definition)}</dd>` : ""}${concept?.pictures ? `<dd>${picturesHtml(concept.pictures, term.pictureResources, true)}</dd>` : ""}</div>`;
  }).join("")}</dl>`;
}

// ---- Help beside the question
export function hintHelp({ question, number, translate, term }) {
  const t = translate ? translation(question)?.hints?.[number - 1] : null;
  const another = number < question.hints.length ? button("other-hint", "Dame otra pista", "secondary", "bulb") : "";
  return `<p>${e(question.hints[number - 1])}</p>${t ? `<p class="translation" lang="es">${e(t)}</p>` : ""}${picturesHtml(question.hintPictures?.[number - 1], term.pictureResources, Boolean(t))}${another}`;
}
export function conceptHelp({ concept, topic, term, translate }) {
  const t = translate ? translation(topic) : null;
  const inSpanish = t ? translated(`${t.goals ? goals(t.goals) : ""}${t.explanationHtml}`) : "";
  return `${goals(topic.goals)}${topic.explanationHtml}${inSpanish}${picturesHtml(concept?.pictures ?? topic.pictures, term.pictureResources, Boolean(t))}`;
}
// A similar question already solved; without one, the example of the lesson.
export function exampleHelp({ similar, topic, term, translate }) {
  if (!similar) return topic.exampleHtml + (translate ? translated(translation(topic)?.exampleHtml) : "");
  const t = translate ? translation(similar)?.statement : null;
  return `${similar.context ? `<p>${e(similar.context)}</p>` : ""}<p><b>${e(similar.statement)}</b></p>${t ? translated(e(t)) : ""}${solutionText(similar, translate, term.pictureResources)}`;
}
export function tableHelp({ help, term, translate }) {
  const t = translate ? translation(help) : null;
  return help.html + translated(t?.html) + picturesHtml(help.pictures, term.pictureResources, Boolean(t));
}
export const tablesHelp = (helps, term, translate) =>
  helps.map(help => `<section><h3>${e(help.title)}</h3>${tableHelp({ help, term, translate })}</section>`).join("");

// ---- Library
// Resources of a term, by kind. `help` is how each one counts as help while studying.
export function termResources(term, translate) {
  const helps = Object.entries(term.helps).map(([id, help]) => {
    const glossary = help.type === "glossary";
    return { id, title: help.title.replace(/^[^\p{L}\p{N}]+/u, ""), type: glossary ? "Glosario" : "Material de consulta", icon: glossary ? "book" : "table",
      content: glossary ? glossaryCards(term) : help.html, translatedContent: glossary ? null : translation(help)?.html, help: glossary ? "glossary" : `table-${id}`, module: term };
  });
  const lessons = term.topics.map(topic => {
    const t = translation(topic), example = "<h3>Ejemplo resuelto</h3>";
    return { id: topic.id, title: topic.name, type: "Lección", icon: "book", help: "concept", module: term,
      content: `${goals(topic.goals)}${topic.explanationHtml}
          ${example}${topic.exampleHtml}${picturesHtml(topic.pictures, term.pictureResources, translate)}`,
      translatedContent: t ? `${goals(t.goals)}${t.explanationHtml}${example}${t.exampleHtml}` : null };
  });
  return { helps, lessons };
}
export const resourceKey = resource => `${resource.module.id}:${resource.id}`;

const resourceLink = resource => `<button type="button" class="library-link" data-action="read-library" data-id="${e(resourceKey(resource))}">
      ${icon(resource.icon)}<span>${e(resource.title)}</span></button>`;

// `shelves` has the terms of each subject with their resources; `openTermId` is the one shown open.
export function libraryScreen({ shelves, openTermId, openLessons, fromStudy, lokiPortrait }) {
  const index = shelves.map(({ subject, terms }) => `<section><h2>${e(subject)}</h2>
    ${terms.map(({ term, helps, lessons }) => `<details ${term.id === openTermId ? "open" : ""}><summary>${e(term.name)}</summary>
        <div class="library-links">${helps.map(resourceLink).join("")}<details class="library-topics" ${openLessons && term.id === openTermId ? "open" : ""}>
          <summary>Lecciones del parcial</summary>${lessons.map(resourceLink).join("")}</details></div></details>`).join("")}</section>`).join("");
  return `<header class="rpg-hero library-cover"><div class="shell header-rpg">
    <div><h1 id="title-rpg" tabindex="-1">Biblioteca del conocimiento</h1></div>
    ${button("back-to-rpg", fromStudy ? "Volver a la misión" : "Volver", "secondary-dark", "back")}</div></header>
    <div class="shell library-body"><nav class="library-index" aria-label="Recursos de la biblioteca">${index}</nav>
      <article class="library-reading" id="reading-library" aria-labelledby="title-reading"></article>
      <aside class="loki-challenge library-loki">${lokiPortrait("explaining")}<div><b>Loki</b>
        <p>Elige una lección o consulta el glosario y las tablas del parcial.</p></div></aside></div>`;
}
export const readingPage = (resource, translate) => `<p class="rpg-eyebrow">${e(resource.module.name)} · ${resource.type}</p>
    <h2 id="title-reading" tabindex="-1">${e(resource.title)}</h2>
    ${resource.translatedContent && allowsTranslation(resource.module, "lesson") ? translationButton("toggle-translation-library", translate) : ""}
    <div class="library-text">${resource.content}${translate ? translated(resource.translatedContent) : ""}</div>`;
