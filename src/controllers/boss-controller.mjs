// Boss fights: receives the player's actions, asks the domain to apply them, saves and shows the next screen.
import { draftFromControl, moveCard } from "./answer-draft.mjs";
import { abandonAttempt, answerQuestion, battleStatus, bestGolemScore, canChallenge, closeAttempt, createDragonAttempt, createGolemAttempt, endWithVictory,
  firstWinReward, keepFighting, pauseAttempt, questionOf, resumeAttempt, resumeOther, startAttempt, subjectIdOf } from "../models/boss-attempt.mjs";
import { defeatScreen, historyScreen, resultScreen, victoryScreen } from "../views/boss-result-view.mjs";
import { abandonDialog, battleScreen, challengeRoom, lockedDialog, pauseDialog, turnAnimation } from "../views/boss-view.mjs";
import { estadoDragon, estadoGolem, temasElegibles } from "../models/unlocks.mjs";
import { evaluar } from "../models/exercises.mjs";
import { jugarTurno } from "../views/battle-scene.mjs";
import { currentRules } from "../models/game-rules.mjs";
import { oroPorTema } from "../models/rewards.mjs";
import { tableroOrden } from "../views/question-view.mjs";

const bossScreens = ["desafios", "encuentro", "resultado", "historial"];
const modeOf = attempt => attempt.tipo === "dragon" ? "dragon" : "golem";

// `app` is what the rest of the game offers: the saved game (`game()`, `save()`), the content (`terms`, `topics`), and the navigation.
export function createBossController(app) {
  const { screen, terms, topics, achievementList, battle, art, playerName, lokiPortrait, dialog } = app;
  const $ = selector => screen.querySelector(selector);
  const subjectOf = attempt => subjectIdOf(attempt, topics);
  const creatureOf = attempt => attempt.tipo === "dragon" ? subject.finalBoss : term.boss;
  let subject, term;    // the ones of the room or the fight on screen
  let mode = "golem";   // room of the term (whole golem and chosen topics) or of the Dragon
  let pendingTurn = null; // last turn still to animate; never saved

  function follow(attempt, record = attempt.preguntas[0]) {
    mode = modeOf(attempt);
    const entry = topics.get(record.temaId);
    subject = entry.materia;
    term = terms[attempt.seleccion[0]] ?? entry.capitulo;
    return entry;
  }

  function openRoom(origin, requestedMode) {
    const place = app.place();
    if (place.atHome && screen.hidden) return;
    if (requestedMode === "golem" || requestedMode === "dragon") mode = requestedMode;
    if (screen.hidden || !bossScreens.includes(screen.dataset.vista)) ({ subject, term } = place);
    const game = app.game();
    app.show("desafios", challengeRoom({ subject, term, terms, mode, art, lokiPortrait,
      active: game.simulacroActivo ?? game.simulacrosMateria?.[subject.id],
      others: (game.simulacrosAlternativos ?? []).map((attempt, index) => ({ attempt, index })).filter(({ attempt }) => subjectOf(attempt) === subject.id),
      dragonState: estadoDragon(subject, game.simulacros, subjectOf), golemState: estadoGolem(term, app.passed, game.simulacros),
      availableTopics: temasElegibles(term, app.passed), rules: currentRules(), topicReward: oroPorTema(term.temas.length), backLabel: place.onMap ? "Volver al mapa" : "Volver" }), origin);
  }

  // Returns false when the challenge is locked.
  function start(type, { termIds, topicIds = null } = {}) {
    const game = app.game();
    if (game.simulacroActivo) return showBattle();
    if (!canChallenge({ type, subject, term, topicIds, passed: app.passed, attempts: game.simulacros, subjectOf })) return false;
    let attempt;
    if (type === "jefe") attempt = createGolemAttempt({ subjectId: subject.id, term, topicIds });
    else {
      const chosen = termIds ?? [...screen.querySelectorAll('[name="parcial-examen"]:checked')].map(input => input.value);
      if (!chosen.length) { $("#aviso-seleccion").textContent = "Elige al menos un parcial."; return; }
      attempt = createDragonAttempt({ subjectId: subject.id, termIds: chosen, terms, previousAttempt: game.simulacros?.at(-1) });
    }
    if (!attempt) return;
    startAttempt(game, attempt);
    app.save();
    showBattle();
  }
  function startChosenTopics() {
    const topicIds = [...screen.querySelectorAll('[name="tema-elegido"]:checked')].map(input => input.value);
    if (!topicIds.length) { $("#aviso-temas-elegidos").textContent = "Elige al menos un tema."; return; }
    app.withAchievements(() => start("jefe", { topicIds }));
  }

  function showBattle() {
    const attempt = app.game().simulacroActivo;
    if (!attempt) return;
    const record = attempt.preguntas[attempt.indice];
    const question = questionOf(terms, record);
    if (!question) { mode = modeOf(attempt); return; }
    const entry = follow(attempt, record);
    const creature = creatureOf(attempt), status = battleStatus(attempt, pendingTurn, creature.phases.length);
    pendingTurn = null;
    const review = attempt.combate && status.previous && !status.previous.correcta ? questionOf(terms, status.previous) : null;
    app.show("encuentro", battleScreen({ attempt, status, record, question, review, termName: entry.capitulo.nombre, art, battle, creature, playerName,
      saveNotice: app.saveNotice(), lokiPortrait }), null);
    if (status.animated) animate(turnAnimation({ attempt, status, battle }));
  }
  function animate(turn) {
    const answers = $("#formulario-examen, .decision-combate");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    answers.inert = !reduced;
    jugarTurno($(".escena-batalla"), turn, { reducirMovimiento: reduced, alTerminar: () => { answers.inert = false; } });
  }

  function currentQuestion() {
    const attempt = app.game().simulacroActivo;
    const record = attempt?.preguntas[attempt.indice];
    return record ? { attempt, record, question: questionOf(terms, record) } : null;
  }
  function answer() {
    const current = currentQuestion();
    if (!current) return;
    const { attempt, record, question } = current;
    const evaluation = evaluar(question, record.borrador ?? null);
    if (evaluation.estado === "vacia" || evaluation.estado === "incompleta") {
      $("#aviso-examen").textContent = "Completa tu respuesta para continuar.";
      return;
    }
    const { turn, finished } = answerQuestion(app.game(), attempt, { evaluation, topic: topics.get(record.temaId).tema });
    pendingTurn = turn;
    if (finished) return finish(attempt);
    app.save();
    showBattle();
  }
  function finish(attempt) {
    closeAttempt(app.game(), attempt, { subject: topics.get(attempt.preguntas[0].temaId).materia, terms, subjectOf, achievements: achievementList });
    app.save();
    if (!(attempt.vidas > 0)) return showResult(attempt, true);
    follow(attempt);
    const creature = creatureOf(attempt);
    app.show("resultado", attempt.caido ? defeatScreen({ attempt, creature, subject })
      : victoryScreen({ attempt, creature, subject, firstWin: firstWinReward(app.game().premios, attempt) }), null);
  }
  function endEarly() {
    const attempt = app.game().simulacroActivo;
    if (endWithVictory(attempt)) finish(attempt);
  }
  function goOn() {
    if (!keepFighting(app.game().simulacroActivo)) return;
    app.save();
    showBattle();
  }

  const pause = () => dialog.mostrar("Simulacro en pausa", pauseDialog(app.save()), null);
  function leave() {
    if (!app.game().simulacroActivo) return;
    pauseAttempt(app.game(), subject.id);
    app.save();
    dialog.cerrar(false);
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

  const lastAttempt = () => app.game().simulacros?.at(-1);
  function retry(origin) {
    const last = lastAttempt();
    if (!last || app.game().simulacroActivo) return;
    let started;
    app.withAchievements(() => { started = start(last.tipo, { termIds: last.seleccion, topicIds: Array.isArray(last.temasElegidos) ? last.temasElegidos : null }); });
    if (started === false) dialog.mostrar("Todavía no se puede repetir", lockedDialog(last.tipo), origin);
  }
  function study() {
    const last = lastAttempt();
    const entry = topics.get(last?.preguntas.find(p => !p.correcta)?.temaId);
    if (entry) return app.study(entry);
    if (last) showResult(last, true);
  }

  function showResult(attempt, justFinished = false) {
    if (!attempt) return;
    follow(attempt);
    const attempts = app.game().simulacros ?? [];
    app.show("resultado", resultScreen({ attempt, subject, terms, topics, best: attempt.combate ? bestGolemScore(attempts, attempt) : null,
      attemptNumber: attempts.indexOf(attempt) + 1, justFinished, playerName, lokiPortrait }), null);
  }
  function toggleTranslation(origin) {
    const on = origin.getAttribute("aria-pressed") !== "true";
    origin.setAttribute("aria-pressed", String(on));
    origin.textContent = on ? "Ocultar traducción" : "Traducir al español";
    for (const block of screen.querySelectorAll(".traduccion-resultado")) block.hidden = !on;
  }

  function saveDraft(record, draft) {
    record.borrador = draft;
    record.editadoEn = Date.now();
  }
  function order(origin, add) {
    const { record, question } = currentQuestion();
    saveDraft(record, moveCard(record.borrador, origin.dataset.ficha, add));
    const board = $("#examen-tablero-fichas");
    board.innerHTML = tableroOrden(question, { orden: { elementos: record.elementos }, borrador: record.borrador }, "examen-");
    (board.querySelector("[data-action='examen-agregar-ficha']:not(:disabled)") ?? board.querySelector("[data-action='examen-quitar-ficha']"))?.focus();
    app.save();
  }
  screen.addEventListener("input", event => {
    if (!event.target.closest("#controles-examen")) return;
    const current = currentQuestion();
    if (!current) return;
    const draft = draftFromControl(event.target, current.question, current.record.borrador);
    if (draft === undefined) return;
    saveDraft(current.record, draft);
    app.save();
  });
  screen.addEventListener("submit", event => {
    if (event.target.id !== "formulario-examen") return;
    event.preventDefault();
    app.withAchievements(answer);
  });
  screen.addEventListener("keydown", event => {
    if (screen.dataset.vista === "encuentro" && event.key === "Escape" && !app.dialogOpen()) {
      event.preventDefault();
      pause();
    }
  });

  // During a fight only these work; anything else on screen is ignored.
  const duringBattle = { "pausar-simulacro": pause, "reanudar-simulacro": resume, "simulacro-inicio": leave,
    "confirmar-abandono": () => dialog.mostrar("Abandonar simulacro", abandonDialog(), null), "abandonar-simulacro": abandon,
    "examen-agregar-ficha": origin => order(origin, true), "examen-quitar-ficha": origin => order(origin, false),
    "terminar-combate": () => app.withAchievements(endEarly), "seguir-combate": goOn };
  return {
    openRoom, showBattle, continuePaused, subjectOf,
    // Where the map should open when leaving the room or a result.
    destination: () => ({ subject, term, mode }),
    allowedDuringBattle: action => Object.hasOwn(duringBattle, action),
    actions: { ...duringBattle,
      jefes: origin => openRoom(origin, origin?.dataset?.modo),
      "iniciar-jefe": () => app.withAchievements(() => start("jefe")),
      "iniciar-jefe-elegido": startChosenTopics,
      "iniciar-dragon": () => app.withAchievements(() => start("dragon")),
      "ver-resultado-cierre": () => showResult(lastAttempt(), true),
      "otra-vez-combate": retry,
      "estudiar-tras-combate": study,
      "reanudar-alternativo": resumeAnother,
      "historial-simulacros": origin => app.show("historial", historyScreen({ attempts: app.game().simulacros ?? [], topics }), origin),
      "resultado-simulacro": origin => showResult(app.game().simulacros[Number(origin.dataset.id)]),
      "alternar-traduccion-resultado": toggleTranslation }
  };
}
