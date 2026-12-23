// The open mission: lesson, questions, reinforcement, attempts and training.
import { draftFromControl, moveCard } from "./answer-draft.mjs";
import { ayudasUtiles } from "../models/useful-hints.mjs";
import { evaluar } from "../models/exercises.mjs";
import { mensajeGanada } from "../views/stars-view.mjs";
import { evidenciasDe } from "../models/evidence.mjs";
import { permiteTraduccion } from "../models/translations.mjs";
import { pendientesDe, resultadoMision } from "../models/missions.mjs";
import { checkAnswer, currentExercise, moveMission, nextLabel, openMission, shownStage, startAnother, startReinforcement, startReview, startTraining, swapAttempt,
  visibleStages } from "../models/mission-flow.mjs";
import { attemptsDialog, feedback, missionSelector, pauseDialog, routeButton, stageBar, subjectTitle, topicTitle, translationButton } from "../views/mission-view.mjs";
import { premiarRepaso } from "../models/rewards.mjs";
import { leccion, pantallaPregunta, resumen, tableroOrden } from "../views/question-view.mjs";

const $ = selector => document.querySelector(selector);
const activityOf = exercise => exercise ? "practica" : "leccion";

export function createMissionController(app) {
  const { session, root, scroll, catalog, terms, topics } = app;
  const stage = $("#escena"), steps = $("#etapas");
  const glossaries = new Map();
  const exercise = () => currentExercise(session.mission, session.bank);
  const evidence = () => evidenciasDe(app.game(), topics);
  const nextTopic = () => session.term.temas[session.term.temas.indexOf(session.topic) + 1] ?? null;
  const translating = activity => app.translating(session.term, activity);

  function open(entry, focus = false) {
    app.screens.close();
    app.companion.paint();
    app.screens.markMap(false);
    app.screens.subjectNavigation(true);
    app.screens.showArea("study");
    const { materia: subject, capitulo: term, tema: topic } = entry;
    if (!glossaries.has(term.id)) glossaries.set(term.id, app.glossary.para(term.glosario));
    Object.assign(session, { atHome: false, onMap: false, subject, term, topic, glossary: glossaries.get(term.id),
      bank: new Map(topic.preguntas.map(question => [question.id, question])), mission: openMission(app.game(), entry) });
    $("#capitulo").innerHTML = subjectTitle(subject, term);
    scroll.scrollTop = 0;
    render(focus);
    if (session.mission.pausada) pause($("[data-action='pausa']"));
  }

  function render(focus = true) {
    app.glossary.ocultar();
    const { mission, term, topic } = session;
    const finished = mission.etapa === "resumen";
    if (finished && mission.repaso && mission.oroRepaso === undefined && resultadoMision(mission).superada) {
      app.achievements.during(() => { mission.oroRepaso = premiarRepaso(app.game()); });
    }
    const current = exercise(), translate = translating(activityOf(current));
    $("#ruta-actual").innerHTML = routeButton({ term, topic, next: nextTopic(), passed: app.passed(topic.id) });
    steps.innerHTML = stageBar(visibleStages(mission), shownStage(mission));
    $("#tema").innerHTML = topicTitle(topic, translate);
    if (current) drawQuestion(current, translate);
    else drawText(finished, translate);
    if (!finished && permiteTraduccion(term, activityOf(current))) stage.insertAdjacentHTML("afterbegin", translationButton("alternar-traduccion", translate));
    showHelps(current);
    if (focus) focusTitle();
    app.save();
  }
  function drawQuestion(current, translate) {
    const { mission, term, glossary } = session, { pregunta: question } = current;
    stage.innerHTML = pantallaPregunta({ ...current, siguiente: nextLabel(mission, current), traducir: translate, recursos: term.recursosVisuales });
    stage.dataset.pregunta = question.id;
    stage.dataset.formato = question.tipo;
    glossary.marcar($("#texto-pregunta"));
    if (question.tipo === "ordenar") glossary.marcar($("#instruccion-orden"));
    glossary.complementar($("#ejercicio"), [...(question.opciones ?? []), ...(question.elementos ?? [])].map(item => item.texto));
    drawFeedback(current);
    app.companion.loki.cambiarContexto(question.id, "Si te atascas, podemos mirar una pista.");
  }
  function drawText(finished, translate) {
    const { mission, term, topic, bank } = session;
    if (finished) {
      const concepts = pendientesDe(mission).map(id => term.conceptos.find(concept => concept.id === bank.get(id).conceptoId).nombre);
      stage.innerHTML = resumen(mission, concepts, Boolean(app.game().historial[topic.id]?.length), resultadoMision(mission), nextTopic());
    } else stage.innerHTML = leccion(topic, translate, term.recursosVisuales);
    delete stage.dataset.pregunta;
    delete stage.dataset.formato;
    if (!finished) session.glossary.marcar($("#texto-leccion"));
    app.companion.loki.cambiarContexto(`${topic.id}/${mission.etapa}`, finished ? "Podemos volver a practicar cuando quieras." : "¿Leemos el ejemplo antes de salir?");
  }
  function focusTitle() {
    const title = $("#titulo-escena");
    title.focus({ preventScroll: true });
    const region = scroll.getBoundingClientRect(), rect = title.getBoundingClientRect();
    if (rect.top < region.top + 8 || rect.bottom > region.bottom - 14) scroll.scrollTop += steps.getBoundingClientRect().top - region.top - 12;
  }
  const showHelps = current => app.companion.showHelps({ hint: Boolean(current), solution: Boolean(current?.ficha.revision),
    tables: ayudasUtiles(session.term, session.topic, current?.pregunta).length > 0 });

  // `notice` replaces the state of the last check, for an answer still incomplete.
  function drawFeedback({ pregunta: question, ficha: record }, notice) {
    const unchanged = record.revision && JSON.stringify(record.borrador) === JSON.stringify(record.revision.respuesta);
    const state = notice ?? (unchanged ? record.revision.estado : null);
    const area = $("#retroalimentacion");
    area.innerHTML = feedback({ question, record, state, translate: translating("practica"), visuals: session.term.recursosVisuales });
    if (state === "correcta" && !record.acertada) {
      const note = document.createElement("p");
      note.textContent = "Podrás confirmar lo aprendido con otra pregunta en el refuerzo.";
      area.firstElementChild.append(note);
    }
    session.glossary.marcar(area);
    for (const mark of stage.querySelectorAll("[data-fila]")) {
      const id = mark.dataset.fila;
      const result = record.borrador?.[id] === record.revision?.respuesta?.[id] ? record.revision?.filas?.[id] : undefined;
      mark.hidden = typeof result !== "boolean";
      if (mark.hidden) continue;
      mark.dataset.correcta = result;
      mark.textContent = result ? "Correcta" : "Revisa esta fila";
    }
  }

  function move(step) {
    const { mission, topic } = session;
    moveMission(mission, step);
    render();
    if (mission.etapa !== "resumen") return;
    const raised = app.achievements.syncStars().find(item => item.temaId === topic.id);
    if (raised) app.companion.loki.reaccionar("celebrate", mensajeGanada(topic.nombre, raised.desde, raised.hasta));
    else app.companion.loki.reaccionar(resultadoMision(mission).superada ? "celebrate" : "encourage");
  }
  function goTo(name) { session.mission.etapa = name; render(); }
  function reinforce() {
    if (startReinforcement(session.mission, session.bank)) { app.save(); return render(); }
    app.save();
    const notice = $("#aviso-refuerzo");
    if (!notice) return;
    notice.hidden = false;
    notice.textContent = "Las preguntas que faltan se podrán repasar más adelante, cuando puedas intentarlas de nuevo.";
  }
  function train(topicId) {
    const entry = topics.get(topicId);
    if (!entry) return;
    startTraining(app.game(), entry.tema, evidence());
    open(entry, true);
  }
  function review() {
    const entry = startReview(app.game(), topics, evidence());
    if (!entry) return;
    app.save();
    app.dialog.cerrar(false);
    open(entry, true);
  }
  function another() {
    session.mission = startAnother(app.game(), session.topic, session.term.id);
    scroll.scrollTop = 0;
    render();
  }

  function check() {
    const { mission, topic, subject } = session, current = exercise(), { pregunta: question, ficha: record, baseId, indice } = current;
    const evaluation = evaluar(question, record.borrador);
    if (evaluation.estado === "vacia" || evaluation.estado === "incompleta") return drawFeedback(current, evaluation.estado);
    const before = app.achievements.earnedIds();
    checkAnswer(app.game(), mission, current, evaluation);
    if (record.acertada && app.passed(topic.id)) app.achievements.registerProgress(subject);
    if (mission.preguntas[baseId ?? question.id].acertada) {
      const mark = stage.querySelector(".mission-track [aria-current]");
      mark.classList.add("hecha");
      mark.firstElementChild.textContent = `Pregunta ${indice + 1}, resuelta`;
    }
    drawFeedback(current);
    showHelps(current);
    app.companion.loki.reaccionar(evaluation.estado === "correcta" ? "happy" : "encourage");
    app.save();
    app.achievements.announceSince(before);
  }
  function order({ dataset: { ficha: id } }, add) {
    const current = exercise(), { pregunta: question, ficha: record } = current;
    record.borrador = moveCard(record.borrador, id, add);
    record.editadoEn = Date.now();
    const board = $("#tablero-fichas");
    board.innerHTML = tableroOrden(question, record);
    const focus = board.querySelector(add ? "[data-action='agregar-ficha']:not(:disabled)" : `[data-action='agregar-ficha'][data-ficha="${CSS.escape(id)}"]`);
    (focus ?? board.querySelector("[data-action='quitar-ficha']"))?.focus({ preventScroll: true });
    drawFeedback(current);
    app.save();
  }
  root.addEventListener("input", ({ target }) => {
    const current = session.mission && target.form?.id === "ejercicio" ? exercise() : null;
    if (!current) return;
    const { pregunta: question, ficha: record } = current, draft = draftFromControl(target, question, record.borrador);
    if (draft === undefined) return;
    record.borrador = draft;
    record.editadoEn = Date.now();
    if (record.revision || $("#retroalimentacion").firstElementChild) drawFeedback(current);
    app.save();
  });
  root.addEventListener("submit", event => {
    if (event.target.id !== "ejercicio") return;
    event.preventDefault();
    check();
  });

  function chooseMission(origin) {
    if (session.atHome) return;
    app.companion.giveBack();
    const groups = catalog.materias.flatMap(subject => subject.capitulos.map(({ id, nombre }) => ({ subject: subject.nombre, term: nombre,
      missions: terms[id].temas.map(topic => ({ topic, mission: app.game().misiones[topic.id], passed: app.passed(topic.id), current: topic.id === session.topic.id })) })));
    app.dialog.mostrar("Selector de misiones", missionSelector(groups), origin);
  }
  function pause(origin) {
    const { mission, topic } = session;
    mission.pausada = true;
    app.save();
    app.companion.loki.pausar(true);
    app.dialog.mostrar("Misión en pausa", pauseDialog(app.game().historial[topic.id]?.length > 0), origin, {
      alCerrar() {
        mission.pausada = false;
        app.save();
        app.companion.loki.pausar(false);
      }
    });
  }
  function resumeAttempt(origin) {
    const entry = topics.get(session.topic.id);
    if (!swapAttempt(app.game(), entry.tema.id, Number(origin.dataset.id))) return;
    app.save();
    app.dialogBox.addEventListener("close", () => open(entry, true), { once: true });
    app.dialog.cerrar(false);
  }
  function toggleTranslation() {
    app.toggleTranslation(session.term);
    render(false);
    stage.querySelector('[data-action="alternar-traduccion"]')?.focus({ preventScroll: true });
  }

  return {
    open, train, exercise,
    actions: {
      "etapa-leccion": () => goTo("leccion"), "etapa-practica": () => goTo("practica"), "etapa-reto": () => goTo("reto"), "etapa-refuerzo": reinforce,
      anterior: () => move(-1), siguiente: () => move(1), otra: another, reforzar: () => train(session.topic.id),
      "alternar-traduccion": toggleTranslation,
      "agregar-ficha": origin => order(origin, true), "quitar-ficha": origin => order(origin, false),
      "entrenar-tema": origin => train(origin.dataset.id), "repaso-espaciado": review,
      misiones: chooseMission,
      "cambiar-tema": origin => {
        const entry = topics.get(origin.dataset.id);
        if (!entry) return;
        app.dialog.cerrar(false);
        open(entry, true);
      },
      "continuar-campana": () => { if (nextTopic() && resultadoMision(session.mission).superada) open(topics.get(nextTopic().id), true); },
      pausa: pause, reanudar: () => app.dialog.cerrar(),
      intentos: origin => app.dialog.mostrar("Intentos guardados", attemptsDialog(app.game().historial[session.topic.id] ?? []), origin),
      "retomar-intento": resumeAttempt
    }
  };
}
