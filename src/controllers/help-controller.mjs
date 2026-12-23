// Help beside the question (hints, concept, tables, example, solution) and the library.
import { askable } from "../models/content-model.mjs";
import { usefulHelps } from "../models/useful-hints.mjs";
import { prepareTables } from "../views/dialogs.mjs";
import { solution as solutionOf } from "../models/exercises.mjs";
import { conceptHelp, exampleHelp, glossaryCards, hintHelp, libraryScreen, readingPage, resourceKey, tableHelp, tablesHelp, termResources } from "../views/library-view.mjs";
import { noteHelp } from "../models/missions.mjs";
import { solutionText } from "../views/question-view.mjs";

export function createHelpController(app) {
  const { session, screen, catalog, terms } = app;
  let library = null; // resources by key, the one being read, and whether it was opened from a mission
  const exercise = () => app.missions.exercise();
  const translating = activity => app.translating(session.term, activity);

  // Used helps are kept with the question (or the mission): they count in the estimated mastery.
  function recordHelp(kind) {
    if (session.atHome || !session.mission || !kind) return;
    noteHelp(exercise()?.card ?? session.mission, kind);
    app.save();
  }
  function open(title, html, origin, { kind, isHint = false, withGlossary = true } = {}) {
    recordHelp(kind);
    app.companion.visitDialog(isHint);
    app.dialog.show(title, html, origin, { dictionary: withGlossary ? session.glossary : null, onClose: app.companion.giveBack });
  }

  function hint(origin, advance = false) {
    const current = exercise();
    if (!current) return;
    const { card: record, question } = current, total = question.hints.length;
    if (!record.hintsSeen || advance) record.hintsSeen = Math.min(total, record.hintsSeen + 1);
    const number = record.hintsSeen;
    open(`Pista ${number} de ${total}`, hintHelp({ question, number, translate: translating("practice"), term: session.term }), origin, { isHint: true, kind: `hint-${number}` });
  }
  function concept(origin) {
    const { term, topic } = session, own = term.concepts.find(item => item.id === exercise()?.question.conceptId);
    open(own?.name ?? topic.name, conceptHelp({ concept: own, topic, term, translate: translating("lesson") }), origin, { kind: "concept" });
  }
  function example(origin) {
    const { term, topic, mission } = session, question = exercise()?.question;
    // Same type, not in this mission and with another answer, so it does not give this one away.
    const candidates = question ? askable(topic).filter(p => p.type === question.type && !Object.hasOwn(mission.questions, p.id)
      && solutionOf(p).join("\n") !== solutionOf(question).join("\n")) : [];
    const similar = candidates.find(p => p.conceptId === question.conceptId) ?? candidates[0];
    open("Ejemplo resuelto", exampleHelp({ similar, topic, term, translate: translating(question ? "practice" : "lesson") }), origin, { kind: "example" });
  }
  function tables(origin) {
    const { term, topic } = session, ids = usefulHelps(term, topic, exercise()?.question), translate = translating("lesson");
    if (ids.length === 1) {
      const help = term.helps[ids[0]];
      if (help?.type === "glossary") open(help.title, glossaryCards(term), origin, { withGlossary: false, kind: "glossary" });
      else if (help) open(help.title, tableHelp({ help, term, translate }), origin, { kind: `table-${ids[0]}` });
      return;
    }
    for (const id of ids) recordHelp(`table-${id}`);
    open("Reglas y tablas", tablesHelp(ids.map(id => term.helps[id]), term, translate), origin);
  }
  function solution(origin) {
    const current = exercise();
    if (current?.card.check) open("Solución razonada", solutionText(current.question, translating("practice"), session.term.pictureResources), origin, { kind: "solution" });
  }

  function openLibrary(origin) {
    const { atHome, onMap } = session;
    const term = onMap ? session.mapTerm : atHome ? terms[catalog.subjects[0]?.terms[0]?.id] : session.term;
    if (!term) return;
    const fromStudy = !atHome && !onMap && app.screens.openedFromStudy();
    const shelves = catalog.subjects.map(subject => ({ subject: subject.name,
      terms: subject.terms.map(({ id }) => ({ term: terms[id], ...termResources(terms[id], app.translating(terms[id], "lesson")) })) }));
    const resources = new Map(shelves.flatMap(shelf => shelf.terms).flatMap(({ helps, lessons }) => [...helps, ...lessons]).map(resource => [resourceKey(resource), resource]));
    library = { resources, fromStudy, reading: null };
    app.screens.show("library", libraryScreen({ shelves, openTermId: term.id, openLessons: fromStudy && !app.narrow.matches, fromStudy, lokiPortrait: app.companion.portrait }), origin);
    read(fromStudy ? `${term.id}:${session.topic.id}` : [...resources.keys()].find(key => key.startsWith(`${term.id}:`)), false);
  }
  function read(key, focus = true) {
    const resource = library?.resources.get(key);
    if (!resource) return;
    if (library.fromStudy && resource.module.id === session.term.id) recordHelp(resource.help);
    app.glossary.hide();
    library.reading = key;
    const page = screen.querySelector("#reading-library");
    page.innerHTML = readingPage(resource, app.translating(resource.module, "lesson"));
    prepareTables(page);
    if (resource.type !== "Glosario") app.glossary.forWords(resource.module.glossary).mark(page);
    for (const link of screen.querySelectorAll(".library-link")) {
      if (link.dataset.id === key) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    if (!focus) return;
    if (app.narrow.matches) {
      for (const list of screen.querySelectorAll(".library-topics[open]")) list.open = false;
      page.scrollIntoView({ block: "start" });
    }
    page.querySelector("#title-reading").focus({ preventScroll: true });
  }
  function toggleTranslation() {
    const resource = library?.resources.get(library.reading);
    if (!resource) return;
    app.toggleTranslation(resource.module);
    read(library.reading, false);
    screen.querySelector('[data-action="toggle-translation-library"]')?.focus({ preventScroll: true });
  }

  return {
    recordHelp,
    actions: { hint: origin => hint(origin), "other-hint": origin => hint(origin, true), concept, tables, example, solution,
      library: openLibrary, "read-library": origin => read(origin.dataset.id), "toggle-translation-library": toggleTranslation }
  };
}
