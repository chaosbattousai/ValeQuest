// Boss fights: receives the player's actions, asks the domain to apply them, saves and shows the next screen.
import { draftFromControl, moveCard } from "./answer-draft.mjs";
import { abandonAttempt, answerQuestion, battleStatus, bestGolemScore, canChallenge, closeAttempt, createDragonAttempt, createGolemAttempt, endWithVictory,
  firstWinReward, keepFighting, pauseAttempt, questionOf, resumeAttempt, resumeOther, startAttempt, subjectIdOf } from "../models/boss-attempt.mjs";
import { defeatScreen, historyScreen, resultScreen, victoryScreen } from "../views/boss-result-view.mjs";
import { abandonDialog, battleScreen, challengeRoom, lockedDialog, pauseDialog, turnAnimation } from "../views/boss-view.mjs";
import { finalBossState, golemStateOf, eligibleTopics } from "../models/unlocks.mjs";
import { evaluate } from "../models/exercises.mjs";
import { playTurn } from "../views/battle-scene.mjs";
import { currentRules } from "../models/game-rules.mjs";
import { goldPerTopic } from "../models/rewards.mjs";
import { orderBoard } from "../views/question-view.mjs";

const bossScreens = ["challenges", "encounter", "result", "history"];
const modeOf = attempt => attempt.type === "dragon" ? "dragon" : "golem";

// `app` is what the rest of the game offers: the saved game (`game()`, `save()`), the content (`terms`, `topics`), and the navigation.
export function createBossController(app) {
  const { screen, terms, topics, achievementList, battle, art, playerName, lokiPortrait, dialog } = app;
  const $ = selector => screen.querySelector(selector);
  const subjectOf = attempt => subjectIdOf(attempt, topics);
  const creatureOf = attempt => attempt.type === "dragon" ? subject.finalBoss : term.boss;
  let subject, term;    // the ones of the room or the fight on screen
  let mode = "golem";   // room of the term (whole golem and chosen topics) or of the Dragon
  let pendingTurn = null; // last turn still to animate; never saved

  function follow(attempt, record = attempt.questions[0]) {
    mode = modeOf(attempt);
    const entry = topics.get(record.topicId);
    subject = entry.subject;
    term = terms[attempt.selection[0]] ?? entry.term;
    return entry;
  }

  function openRoom(origin, requestedMode) {
    const place = app.place();
    if (place.atHome && screen.hidden) return;
    if (requestedMode === "golem" || requestedMode === "dragon") mode = requestedMode;
    if (screen.hidden || !bossScreens.includes(screen.dataset.view)) ({ subject, term } = place);
    const game = app.game();
    app.show("challenges", challengeRoom({ subject, term, terms, mode, art, lokiPortrait,
      active: game.activeExam ?? game.examsBySubject?.[subject.id],
      others: (game.otherExams ?? []).map((attempt, index) => ({ attempt, index })).filter(({ attempt }) => subjectOf(attempt) === subject.id),
      dragonState: finalBossState(subject, game.exams, subjectOf), golemState: golemStateOf(term, app.passed, game.exams),
      availableTopics: eligibleTopics(term, app.passed), rules: currentRules(), topicReward: goldPerTopic(term.topics.length), backLabel: place.onMap ? "Volver al mapa" : "Volver" }), origin);
  }

  // Returns false when the challenge is locked.
  function start(type, { termIds, topicIds = null } = {}) {
    const game = app.game();
    if (game.activeExam) return showBattle();
    if (!canChallenge({ type, subject, term, topicIds, passed: app.passed, attempts: game.exams, subjectOf })) return false;
    let attempt;
    if (type === "boss") attempt = createGolemAttempt({ subjectId: subject.id, term, topicIds });
    else {
      const chosen = termIds ?? [...screen.querySelectorAll('[name="term-exam"]:checked')].map(input => input.value);
      if (!chosen.length) { $("#notice-selection").textContent = "Elige al menos un parcial."; return; }
      attempt = createDragonAttempt({ subjectId: subject.id, termIds: chosen, terms, previousAttempt: game.exams?.at(-1) });
    }
    if (!attempt) return;
    startAttempt(game, attempt);
    app.save();
    showBattle();
  }
  function startChosenTopics() {
    const topicIds = [...screen.querySelectorAll('[name="topic-chosen"]:checked')].map(input => input.value);
    if (!topicIds.length) { $("#notice-topics-chosen").textContent = "Elige al menos un tema."; return; }
    app.withAchievements(() => start("boss", { topicIds }));
  }

  function showBattle() {
    const attempt = app.game().activeExam;
    if (!attempt) return;
    const record = attempt.questions[attempt.index];
    const question = questionOf(terms, record);
    if (!question) { mode = modeOf(attempt); return; }
    const entry = follow(attempt, record);
    const creature = creatureOf(attempt), status = battleStatus(attempt, pendingTurn, creature.phases.length);
    pendingTurn = null;
    const review = attempt.fight && status.previous && !status.previous.correct ? questionOf(terms, status.previous) : null;
    app.show("encounter", battleScreen({ attempt, status, record, question, review, termName: entry.term.name, art, battle, creature, playerName,
      saveNotice: app.saveNotice(), lokiPortrait }), null);
    if (status.animated) animate(turnAnimation({ attempt, status, battle }));
  }
  function animate(turn) {
    const answers = $("#form-exam, .decision-fight");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    answers.inert = !reduced;
    playTurn($(".scene-battle"), turn, { reduceMotion: reduced, onFinish: () => { answers.inert = false; } });
  }

  function currentQuestion() {
    const attempt = app.game().activeExam;
    const record = attempt?.questions[attempt.index];
    return record ? { attempt, record, question: questionOf(terms, record) } : null;
  }
  function answer() {
    const current = currentQuestion();
    if (!current) return;
    const { attempt, record, question } = current;
    const evaluation = evaluate(question, record.draft ?? null);
    if (evaluation.status === "empty" || evaluation.status === "incomplete") {
      $("#notice-exam").textContent = "Completa tu respuesta para continuar.";
      return;
    }
    const { turn, finished } = answerQuestion(app.game(), attempt, { evaluation, topic: topics.get(record.topicId).topic });
    pendingTurn = turn;
    if (finished) return finish(attempt);
    app.save();
    showBattle();
  }
  function finish(attempt) {
    closeAttempt(app.game(), attempt, { subject: topics.get(attempt.questions[0].topicId).subject, terms, subjectOf, achievements: achievementList });
    app.save();
    if (!(attempt.lives > 0)) return showResult(attempt, true);
    follow(attempt);
    const creature = creatureOf(attempt);
    app.show("result", attempt.fallen ? defeatScreen({ attempt, creature, subject })
      : victoryScreen({ attempt, creature, subject, firstWin: firstWinReward(app.game().rewards, attempt) }), null);
  }
  function endEarly() {
    const attempt = app.game().activeExam;
    if (endWithVictory(attempt)) finish(attempt);
  }
  function goOn() {
    if (!keepFighting(app.game().activeExam)) return;
    app.save();
    showBattle();
  }

  const pause = () => dialog.show("Simulacro en pausa", pauseDialog(app.save()), null);
  function leave() {
    if (!app.game().activeExam) return;
    pauseAttempt(app.game(), subject.id);
    app.save();
    dialog.close(false);
    app.goHome();
  }
  function resume() {
    if (resumeAttempt(app.game(), subject?.id)) app.save();
    showBattle();
  }
  // Opening a subject goes on with its paused fight.
  function continuePaused(subjectId) {
    if (!resumeAttempt(app.game(), subjectId)) return;
    app.save();
    showBattle();
  }
  function resumeAnother(origin) {
    if (!resumeOther(app.game(), Number(origin.dataset.id))) return;
    app.save();
    showBattle();
  }
  function abandon() {
    abandonAttempt(app.game(), subjectOf);
    app.save();
    openRoom(null);
  }

  const lastAttempt = () => app.game().exams?.at(-1);
  function retry(origin) {
    const last = lastAttempt();
    if (!last || app.game().activeExam) return;
    let started;
    app.withAchievements(() => { started = start(last.type, { termIds: last.selection, topicIds: Array.isArray(last.chosenTopics) ? last.chosenTopics : null }); });
    if (started === false) dialog.show("Todavía no se puede repetir", lockedDialog(last.type), origin);
  }
  function study() {
    const last = lastAttempt();
    const entry = topics.get(last?.questions.find(p => !p.correct)?.topicId);
    if (entry) return app.study(entry);
    if (last) showResult(last, true);
  }

  function showResult(attempt, justFinished = false) {
    if (!attempt) return;
    follow(attempt);
    const attempts = app.game().exams ?? [];
    app.show("result", resultScreen({ attempt, subject, terms, topics, best: attempt.fight ? bestGolemScore(attempts, attempt) : null,
      attemptNumber: attempts.indexOf(attempt) + 1, justFinished, playerName, lokiPortrait }), null);
  }
  function toggleTranslation(origin) {
    const on = origin.getAttribute("aria-pressed") !== "true";
    origin.setAttribute("aria-pressed", String(on));
    origin.textContent = on ? "Ocultar traducción" : "Traducir al español";
    for (const block of screen.querySelectorAll(".translation-result")) block.hidden = !on;
  }

  function saveDraft(record, draft) {
    record.draft = draft;
    record.editedAt = Date.now();
  }
  function order(origin, add) {
    const { record, question } = currentQuestion();
    saveDraft(record, moveCard(record.draft, origin.dataset.card, add));
    const board = $("#exam-board-cards");
    board.innerHTML = orderBoard(question, { order: { items: record.items }, draft: record.draft }, "exam-");
    (board.querySelector("[data-action='exam-add-card']:not(:disabled)") ?? board.querySelector("[data-action='exam-remove-card']"))?.focus();
    app.save();
  }
  screen.addEventListener("input", event => {
    if (!event.target.closest("#controls-exam")) return;
    const current = currentQuestion();
    if (!current) return;
    const draft = draftFromControl(event.target, current.question, current.record.draft);
    if (draft === undefined) return;
    saveDraft(current.record, draft);
    app.save();
  });
  screen.addEventListener("submit", event => {
    if (event.target.id !== "form-exam") return;
    event.preventDefault();
    app.withAchievements(answer);
  });
  screen.addEventListener("keydown", event => {
    if (screen.dataset.view === "encounter" && event.key === "Escape" && !app.dialogOpen()) {
      event.preventDefault();
      pause();
    }
  });

  // During a fight only these work; anything else on screen is ignored.
  const duringBattle = { "pause-exam": pause, "resume-exam": resume, "exam-home": leave,
    "confirm-abandon": () => dialog.show("Abandonar simulacro", abandonDialog(), null), "abandon-exam": abandon,
    "exam-add-card": origin => order(origin, true), "exam-remove-card": origin => order(origin, false),
    "finish-fight": () => app.withAchievements(endEarly), "continue-fight": goOn };
  return {
    openRoom, showBattle, continuePaused, subjectOf,
    // Where the map should open when leaving the room or a result.
    destination: () => ({ subject, term, mode }),
    allowedDuringBattle: action => Object.hasOwn(duringBattle, action),
    actions: { ...duringBattle,
      bosses: origin => openRoom(origin, origin?.dataset?.mode),
      "start-boss": () => app.withAchievements(() => start("boss")),
      "start-boss-chosen": startChosenTopics,
      "start-dragon": () => app.withAchievements(() => start("dragon")),
      "see-result": () => showResult(lastAttempt(), true),
      "fight-again": retry,
      "study-after-fight": study,
      "resume-alternative": resumeAnother,
      "history-exams": origin => app.show("history", historyScreen({ attempts: app.game().exams ?? [], topics }), origin),
      "result-exam": origin => showResult(app.game().exams[Number(origin.dataset.id)]),
      "toggle-translation-result": toggleTranslation }
  };
}
