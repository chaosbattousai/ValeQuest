// The open mission: lesson, questions, reinforcement, attempts and training.
import { draftFromControl, moveCard } from "./answer-draft.mjs";
import { usefulHelps } from "../models/useful-hints.mjs";
import { evaluate } from "../models/exercises.mjs";
import { earnedMessage } from "../views/stars-view.mjs";
import { evidenceOf } from "../models/evidence.mjs";
import { allowsTranslation } from "../models/translations.mjs";
import { pendingOf, missionResult } from "../models/missions.mjs";
import { checkAnswer, currentExercise, moveMission, nextLabel, openMission, shownStage, startAnother, startReinforcement, startReview, startTraining, swapAttempt,
  visibleStages } from "../models/mission-flow.mjs";
import { attemptsDialog, feedback, missionSelector, pauseDialog, routeButton, stageBar, subjectTitle, topicTitle, translationButton } from "../views/mission-view.mjs";
import { rewardReview } from "../models/rewards.mjs";
import { lesson, questionScreen, summary, orderBoard } from "../views/question-view.mjs";

const $ = selector => document.querySelector(selector);
const activityOf = exercise => exercise ? "practice" : "lesson";

export function createMissionController(app) {
  const { session, root, scroll, catalog, terms, topics } = app;
  const stage = $("#scene"), steps = $("#stages");
  const glossaries = new Map();
  const exercise = () => currentExercise(session.mission, session.bank);
  const evidence = () => evidenceOf(app.game(), topics);
  const nextTopic = () => session.term.topics[session.term.topics.indexOf(session.topic) + 1] ?? null;
  const translating = activity => app.translating(session.term, activity);

  function open(entry, focus = false) {
    app.screens.close();
    app.companion.paint();
    app.screens.markMap(false);
    app.screens.subjectNavigation(true);
    app.screens.showArea("study");
    const { subject, term, topic } = entry;
    if (!glossaries.has(term.id)) glossaries.set(term.id, app.glossary.forWords(term.glossary));
    Object.assign(session, { atHome: false, onMap: false, subject, term, topic, glossary: glossaries.get(term.id),
      bank: new Map(topic.questions.map(question => [question.id, question])), mission: openMission(app.game(), entry) });
    $("#term").innerHTML = subjectTitle(subject, term);
    scroll.scrollTop = 0;
    render(focus);
    if (session.mission.paused) pause($("[data-action='pause']"));
  }

  function render(focus = true) {
    app.glossary.hide();
    const { mission, term, topic } = session;
    const finished = mission.stage === "summary";
    if (finished && mission.review && mission.reviewGold === undefined && missionResult(mission).passed) {
      app.achievements.during(() => { mission.reviewGold = rewardReview(app.game()); });
    }
    const current = exercise(), translate = translating(activityOf(current));
    $("#current-route").innerHTML = routeButton({ term, topic, next: nextTopic(), passed: app.passed(topic.id) });
    steps.innerHTML = stageBar(visibleStages(mission), shownStage(mission));
    $("#topic").innerHTML = topicTitle(topic, translate);
    if (current) drawQuestion(current, translate);
    else drawText(finished, translate);
    if (!finished && allowsTranslation(term, activityOf(current))) stage.insertAdjacentHTML("afterbegin", translationButton("toggle-translation", translate));
    showHelps(current);
    if (focus) focusTitle();
    app.save();
  }
  function drawQuestion(current, translate) {
    const { mission, term, glossary } = session, { question } = current;
    stage.innerHTML = questionScreen({ ...current, next: nextLabel(mission, current), translate, resources: term.pictureResources });
    stage.dataset.question = question.id;
    stage.dataset.format = question.type;
    glossary.mark($("#text-question"));
    if (question.type === "order") glossary.mark($("#instruction-order"));
    glossary.supplement($("#exercise"), [...(question.options ?? []), ...(question.items ?? [])].map(item => item.text));
    drawFeedback(current);
    app.companion.loki.changeContext(question.id, "Si te atascas, podemos mirar una pista.");
  }
  function drawText(finished, translate) {
    const { mission, term, topic, bank } = session;
    if (finished) {
      const concepts = pendingOf(mission).map(id => term.concepts.find(concept => concept.id === bank.get(id).conceptId).name);
      stage.innerHTML = summary(mission, concepts, Boolean(app.game().history[topic.id]?.length), missionResult(mission), nextTopic());
    } else stage.innerHTML = lesson(topic, translate, term.pictureResources);
    delete stage.dataset.question;
    delete stage.dataset.format;
    if (!finished) session.glossary.mark($("#text-lesson"));
    app.companion.loki.changeContext(`${topic.id}/${mission.stage}`, finished ? "Podemos volver a practicar cuando quieras." : "¿Leemos el ejemplo antes de salir?");
  }
  function focusTitle() {
    const title = $("#title-scene");
    title.focus({ preventScroll: true });
    const region = scroll.getBoundingClientRect(), rect = title.getBoundingClientRect();
    if (rect.top < region.top + 8 || rect.bottom > region.bottom - 14) scroll.scrollTop += steps.getBoundingClientRect().top - region.top - 12;
  }
  const showHelps = current => app.companion.showHelps({ hint: Boolean(current), solution: Boolean(current?.card.check),
    tables: usefulHelps(session.term, session.topic, current?.question).length > 0 });

  // `notice` replaces the state of the last check, for an answer still incomplete.
  function drawFeedback({ question, card: record }, notice) {
    const unchanged = record.check && JSON.stringify(record.draft) === JSON.stringify(record.check.answer);
    const state = notice ?? (unchanged ? record.check.status : null);
    const area = $("#feedback");
    area.innerHTML = feedback({ question, record, state, translate: translating("practice"), visuals: session.term.pictureResources });
    if (state === "correct" && !record.solved) {
      const note = document.createElement("p");
      note.textContent = "Podrás confirmar lo aprendido con otra pregunta en el refuerzo.";
      area.firstElementChild.append(note);
    }
    session.glossary.mark(area);
    for (const mark of stage.querySelectorAll("[data-row]")) {
      const id = mark.dataset.row;
      const result = record.draft?.[id] === record.check?.answer?.[id] ? record.check?.rows?.[id] : undefined;
      mark.hidden = typeof result !== "boolean";
      if (mark.hidden) continue;
      mark.dataset.correct = result;
      mark.textContent = result ? "Correcta" : "Revisa esta fila";
    }
  }

  function move(step) {
    const { mission, topic } = session;
    moveMission(mission, step);
    render();
    if (mission.stage !== "summary") return;
    const raised = app.achievements.syncStars().find(item => item.topicId === topic.id);
    if (raised) app.companion.loki.react("celebrate", earnedMessage(topic.name, raised.from, raised.until));
    else app.companion.loki.react(missionResult(mission).passed ? "celebrate" : "encourage");
  }
  function goTo(name) { session.mission.stage = name; render(); }
  function reinforce() {
    if (startReinforcement(session.mission, session.bank)) { app.save(); return render(); }
    app.save();
    const notice = $("#notice-reinforcement");
    if (!notice) return;
    notice.hidden = false;
    notice.textContent = "Las preguntas que faltan se podrán repasar más adelante, cuando puedas intentarlas de nuevo.";
  }
  function train(topicId) {
    const entry = topics.get(topicId);
    if (!entry) return;
    startTraining(app.game(), entry.topic, evidence());
    open(entry, true);
  }
  function review() {
    const entry = startReview(app.game(), topics, evidence());
    if (!entry) return;
    app.save();
    app.dialog.close(false);
    open(entry, true);
  }
  function another() {
    session.mission = startAnother(app.game(), session.topic, session.term.id);
    scroll.scrollTop = 0;
    render();
  }

  function check() {
    const { mission, topic, subject } = session, current = exercise(), { question, card: record, baseId, index } = current;
    const evaluation = evaluate(question, record.draft);
    if (evaluation.status === "empty" || evaluation.status === "incomplete") return drawFeedback(current, evaluation.status);
    const before = app.achievements.earnedIds();
    checkAnswer(app.game(), mission, current, evaluation);
    if (record.solved && app.passed(topic.id)) app.achievements.registerProgress(subject);
    if (mission.questions[baseId ?? question.id].solved) {
      const mark = stage.querySelector(".mission-track [aria-current]");
      mark.classList.add("done");
      mark.firstElementChild.textContent = `Pregunta ${index + 1}, resuelta`;
    }
    drawFeedback(current);
    showHelps(current);
    app.companion.loki.react(evaluation.status === "correct" ? "happy" : "encourage");
    app.save();
    app.achievements.announceSince(before);
  }
  function order({ dataset: { card: id } }, add) {
    const current = exercise(), { question, card: record } = current;
    record.draft = moveCard(record.draft, id, add);
    record.editedAt = Date.now();
    const board = $("#board-cards");
    board.innerHTML = orderBoard(question, record);
    const focus = board.querySelector(add ? "[data-action='add-card']:not(:disabled)" : `[data-action='add-card'][data-card="${CSS.escape(id)}"]`);
    (focus ?? board.querySelector("[data-action='remove-card']"))?.focus({ preventScroll: true });
    drawFeedback(current);
    app.save();
  }
  root.addEventListener("input", ({ target }) => {
    const current = session.mission && target.form?.id === "exercise" ? exercise() : null;
    if (!current) return;
    const { question, card: record } = current, draft = draftFromControl(target, question, record.draft);
    if (draft === undefined) return;
    record.draft = draft;
    record.editedAt = Date.now();
    if (record.check || $("#feedback").firstElementChild) drawFeedback(current);
    app.save();
  });
  root.addEventListener("submit", event => {
    if (event.target.id !== "exercise") return;
    event.preventDefault();
    check();
  });

  function chooseMission(origin) {
    if (session.atHome) return;
    app.companion.giveBack();
    const groups = catalog.subjects.flatMap(subject => subject.terms.map(({ id, name }) => ({ subject: subject.name, term: name,
      missions: terms[id].topics.map(topic => ({ topic, mission: app.game().missions[topic.id], passed: app.passed(topic.id), current: topic.id === session.topic.id })) })));
    app.dialog.show("Selector de misiones", missionSelector(groups), origin);
  }
  function pause(origin) {
    const { mission, topic } = session;
    mission.paused = true;
    app.save();
    app.companion.loki.pause(true);
    app.dialog.show("Misión en pausa", pauseDialog(app.game().history[topic.id]?.length > 0), origin, {
      onClose() {
        mission.paused = false;
        app.save();
        app.companion.loki.pause(false);
      }
    });
  }
  function resumeAttempt(origin) {
    const entry = topics.get(session.topic.id);
    if (!swapAttempt(app.game(), entry.topic.id, Number(origin.dataset.id))) return;
    app.save();
    app.dialogBox.addEventListener("close", () => open(entry, true), { once: true });
    app.dialog.close(false);
  }
  function toggleTranslation() {
    app.toggleTranslation(session.term);
    render(false);
    stage.querySelector('[data-action="toggle-translation"]')?.focus({ preventScroll: true });
  }

  return {
    open, train, exercise,
    actions: {
      "stage-lesson": () => goTo("lesson"), "stage-practice": () => goTo("practice"), "stage-challenge": () => goTo("challenge"), "stage-reinforcement": reinforce,
      previous: () => move(-1), next: () => move(1), other: another, reinforce: () => train(session.topic.id),
      "toggle-translation": toggleTranslation,
      "add-card": origin => order(origin, true), "remove-card": origin => order(origin, false),
      "train-topic": origin => train(origin.dataset.id), "review-spaced": review,
      missions: chooseMission,
      "change-topic": origin => {
        const entry = topics.get(origin.dataset.id);
        if (!entry) return;
        app.dialog.close(false);
        open(entry, true);
      },
      "continue-campaign": () => { if (nextTopic() && missionResult(session.mission).passed) open(topics.get(nextTopic().id), true); },
      pause, resume: () => app.dialog.close(),
      attempts: origin => app.dialog.show("Intentos guardados", attemptsDialog(app.game().history[session.topic.id] ?? []), origin),
      "resume-attempt": resumeAttempt
    }
  };
}
