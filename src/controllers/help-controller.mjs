// Help beside the question (hints, concept, tables, example, solution) and the library.
import { askable } from "../models/content-model.mjs";
import { ayudasUtiles } from "../models/useful-hints.mjs";
import { prepararTablas } from "../views/dialogs.mjs";
import { solucion } from "../models/exercises.mjs";
import { conceptHelp, exampleHelp, glossaryCards, hintHelp, libraryScreen, readingPage, resourceKey, tableHelp, tablesHelp, termResources } from "../views/library-view.mjs";
import { anotarAyuda } from "../models/missions.mjs";
import { textoSolucion } from "../views/question-view.mjs";

export function createHelpController(app) {
  const { session, screen, catalog, terms } = app;
  let library = null; // resources by key, the one being read, and whether it was opened from a mission
  const exercise = () => app.missions.exercise();
  const translating = activity => app.translating(session.term, activity);

  // Used helps are kept with the question (or the mission): they count in the estimated mastery.
  function recordHelp(kind) {
    if (session.atHome || !session.mission || !kind) return;
    anotarAyuda(exercise()?.ficha ?? session.mission, kind);
    app.save();
  }
  function open(title, html, origin, { kind, isHint = false, withGlossary = true } = {}) {
    recordHelp(kind);
    app.companion.visitDialog(isHint);
    app.dialog.mostrar(title, html, origin, { diccionario: withGlossary ? session.glossary : null, alCerrar: app.companion.giveBack });
  }

  function hint(origin, advance = false) {
    const current = exercise();
    if (!current) return;
    const { ficha: record, pregunta: question } = current, total = question.pistas.length;
    if (!record.pistasVistas || advance) record.pistasVistas = Math.min(total, record.pistasVistas + 1);
    const number = record.pistasVistas;
    open(`Pista ${number} de ${total}`, hintHelp({ question, number, translate: translating("practica"), term: session.term }), origin, { isHint: true, kind: `pista-${number}` });
  }
  function concept(origin) {
    const { term, topic } = session, own = term.conceptos.find(item => item.id === exercise()?.pregunta.conceptoId);
    open(own?.nombre ?? topic.nombre, conceptHelp({ concept: own, topic, term, translate: translating("leccion") }), origin, { kind: "concepto" });
  }
  function example(origin) {
    const { term, topic, mission } = session, question = exercise()?.pregunta;
    // Same type, not in this mission and with another answer, so it does not give this one away.
    const candidates = question ? askable(topic).filter(p => p.tipo === question.tipo && !Object.hasOwn(mission.preguntas, p.id)
      && solucion(p).join("\n") !== solucion(question).join("\n")) : [];
    const similar = candidates.find(p => p.conceptoId === question.conceptoId) ?? candidates[0];
    open("Ejemplo resuelto", exampleHelp({ similar, topic, term, translate: translating(question ? "practica" : "leccion") }), origin, { kind: "ejemplo" });
  }
  function tables(origin) {
    const { term, topic } = session, ids = ayudasUtiles(term, topic, exercise()?.pregunta), translate = translating("leccion");
    if (ids.length === 1) {
      const help = term.ayudas[ids[0]];
      if (help?.tipo === "glosario") open(help.titulo, glossaryCards(term), origin, { withGlossary: false, kind: "glosario" });
      else if (help) open(help.titulo, tableHelp({ help, term, translate }), origin, { kind: `tabla-${ids[0]}` });
      return;
    }
    for (const id of ids) recordHelp(`tabla-${id}`);
    open("Reglas y tablas", tablesHelp(ids.map(id => term.ayudas[id]), term, translate), origin);
  }
  function solution(origin) {
    const current = exercise();
    if (current?.ficha.revision) open("Solución razonada", textoSolucion(current.pregunta, translating("practica"), session.term.recursosVisuales), origin, { kind: "solucion" });
  }

  function openLibrary(origin) {
    const { atHome, onMap } = session;
    const term = onMap ? session.mapTerm : atHome ? terms[catalog.materias[0]?.capitulos[0]?.id] : session.term;
    if (!term) return;
    const fromStudy = !atHome && !onMap && app.screens.openedFromStudy();
    const shelves = catalog.materias.map(subject => ({ subject: subject.nombre,
      terms: subject.capitulos.map(({ id }) => ({ term: terms[id], ...termResources(terms[id], app.translating(terms[id], "leccion")) })) }));
    const resources = new Map(shelves.flatMap(shelf => shelf.terms).flatMap(({ helps, lessons }) => [...helps, ...lessons]).map(resource => [resourceKey(resource), resource]));
    library = { resources, fromStudy, reading: null };
    app.screens.show("biblioteca", libraryScreen({ shelves, openTermId: term.id, openLessons: fromStudy && !app.narrow.matches, fromStudy, lokiPortrait: app.companion.portrait }), origin);
    read(fromStudy ? `${term.id}:${session.topic.id}` : [...resources.keys()].find(key => key.startsWith(`${term.id}:`)), false);
  }
  function read(key, focus = true) {
    const resource = library?.resources.get(key);
    if (!resource) return;
    if (library.fromStudy && resource.modulo.id === session.term.id) recordHelp(resource.ayuda);
    app.glossary.ocultar();
    library.reading = key;
    const page = screen.querySelector("#lectura-biblioteca");
    page.innerHTML = readingPage(resource, app.translating(resource.modulo, "leccion"));
    prepararTablas(page);
    if (resource.tipo !== "Glosario") app.glossary.para(resource.modulo.glosario).marcar(page);
    for (const link of screen.querySelectorAll(".biblioteca-enlace")) {
      if (link.dataset.id === key) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    if (!focus) return;
    if (app.narrow.matches) {
      for (const list of screen.querySelectorAll(".biblioteca-temas[open]")) list.open = false;
      page.scrollIntoView({ block: "start" });
    }
    page.querySelector("#titulo-lectura").focus({ preventScroll: true });
  }
  function toggleTranslation() {
    const resource = library?.resources.get(library.reading);
    if (!resource) return;
    app.toggleTranslation(resource.modulo);
    read(library.reading, false);
    screen.querySelector('[data-action="alternar-traduccion-biblioteca"]')?.focus({ preventScroll: true });
  }

  return {
    recordHelp,
    actions: { pista: origin => hint(origin), "otra-pista": origin => hint(origin, true), concepto: concept, tablas: tables, ejemplo: example, solucion: solution,
      biblioteca: openLibrary, "leer-biblioteca": origin => read(origin.dataset.id), "alternar-traduccion-biblioteca": toggleTranslation }
  };
}
