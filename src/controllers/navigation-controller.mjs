// Home and maps: where the player is and how to move between worlds, terms and missions.
import { startedAdventures, subjectMap, termMap, worldProgress } from "../models/adventure-summary.mjs";
import { homeScreen, suggestion } from "../views/home-view.mjs";
import { subjectPoints } from "../views/map-drawing.mjs";
import { currentRules } from "../models/game-rules.mjs";
import { golemText, landmark, lockIcon, termMapScreen } from "../views/term-map-view.mjs";
import { subjectMapHtml, travellers } from "../views/subject-map-view.mjs";

export function createNavigation(app) {
  const { session, catalog, terms, topics, scroll, mapView, avatar } = app;
  const homeArea = document.querySelector("#home-global");
  const inMap = selector => mapView.querySelector(selector);
  const focusOption = (action, id) => inMap(`[data-action="${action}"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  const lastTopicId = subjectId => app.game().preferences.subjectSessions?.[subjectId]?.topicId;
  // The last mission of a subject, or its first one.
  function lastEntry(subject) {
    const entry = topics.get(lastTopicId(subject?.id)) ?? topics.get(terms[subject?.terms[0]?.id]?.topics[0]?.id);
    return entry?.subject === subject ? entry : null;
  }

  function goHome() {
    app.screens.close();
    app.save();
    Object.assign(session, { atHome: true, onMap: false });
    app.screens.markMap(false);
    app.screens.subjectNavigation(false);
    app.screens.showArea("home");
    const game = app.game(), adventures = startedAdventures(game, catalog.subjects, topics), message = suggestion(adventures, catalog.subjects);
    homeArea.innerHTML = homeScreen({ playerName: app.playerName, avatar, xp: (game.xpIds ?? []).length * 10, adventures, message,
      worlds: catalog.subjects.map(subject => worldProgress(subject, terms, app.passed)), shelf: app.sheet.shelf(), lokiPortrait: app.companion.portrait });
    app.companion.loki.changeContext("home", message);
    scroll.scrollTop = 0;
  }

  // `chosen` is a term id or "dragon"; without it the last choice stays.
  function showSubjectMap(subject, chosen, moveToTop = true) {
    if (!subject) return;
    app.achievements.syncStars();
    const map = subjectMap({ game: app.game(), subject, terms, passed: app.passed, subjectOf: app.subjectOf, chosen: chosen ?? session.mapChoice });
    session.mapChoice = map.chosen;
    mapView.innerHTML = subjectMapHtml({ subject, terms: map.parts.map(part => ({ ...part, golemText: golemText(part.term, part.golem) })),
      dragon: { ...map.dragon, names: map.dragon.missing.map(id => terms[id].name) }, selected: map.chosen, points: subjectPoints(map.parts.length),
      drawing: landmark, padlock: lockIcon, companions: travellers(avatar, app.companion.portrait("idle")) });
    Object.assign(session, { mapSubject: subject, onMap: true });
    app.screens.showArea("map");
    if (!moveToTop) return;
    scroll.scrollTop = 0;
    inMap("#map-title")?.focus({ preventScroll: true });
  }
  function showTermMap(chosenId = session.topic.id) {
    const { mapSubject: subject, mapTerm: term } = session;
    if (!subject || !term) return;
    app.achievements.syncStars();
    const map = termMap({ game: app.game(), subject, term, terms, topics, passed: app.passed, chosenId });
    if (!map) return;
    mapView.innerHTML = termMapScreen(map, { avatar, lokiPortrait: app.companion.portrait, passPercent: currentRules().missionPassPercent });
    app.screens.showArea("map");
    scroll.scrollTop = 0;
  }
  // On the stop where the player left the subject, when it is in this term.
  function openTermMap(term) {
    session.mapTerm = term;
    const last = lastTopicId(session.mapSubject.id);
    showTermMap(term.topics.some(topic => topic.id === last) ? last : term.topics[0]?.id);
  }

  function enterSubject(id) {
    const entry = lastEntry(catalog.subjects.find(subject => subject.id === id));
    if (!entry) return;
    app.screens.close();
    Object.assign(session, { atHome: false, onMap: true, subject: entry.subject, term: entry.term, topic: entry.topic,
      mapSubject: entry.subject, mapTerm: entry.term, mapChoice: null });
    app.screens.subjectNavigation(true);
    showSubjectMap(entry.subject);
  }
  function continueSubject(id) {
    const entry = lastEntry(catalog.subjects.find(subject => subject.id === id));
    if (!entry) return;
    app.missions.open(entry, true);
    app.bosses.continuePaused(id);
  }
  function openMap() {
    if (session.atHome) return;
    app.screens.close();
    app.companion.giveBack();
    app.save();
    Object.assign(session, { onMap: true, mapSubject: session.subject, mapTerm: session.term });
    showTermMap();
    app.screens.markMap(true);
  }
  function backToMission() {
    session.onMap = false;
    app.screens.showArea("study");
    app.screens.markMap(false);
    scroll.scrollTop = 0;
  }
  // From the challenge room or a result to the map it belongs to.
  function mapFromChallenge() {
    const { subject, term, mode } = app.bosses.destination();
    const sameSubject = session.onMap && session.mapSubject.id === subject.id;
    app.screens.close();
    Object.assign(session, { atHome: false, onMap: true, mapSubject: subject, mapTerm: sameSubject ? session.mapTerm : term });
    app.screens.subjectNavigation(true);
    if (mode === "dragon") return showSubjectMap(subject, "dragon");
    showTermMap();
    app.screens.markMap(true);
  }

  // Opens a mission from the map: a finished one starts as training.
  function openStop(entry) {
    app.dialog.close(false);
    const { id } = entry.topic, mission = app.game().missions[id];
    if (mission?.stage === "summary" || (!mission && app.passed(id))) app.missions.train(id);
    else app.missions.open(entry, true);
  }
  function filterTraining(termId) {
    const rows = [...mapView.querySelectorAll(".board-list-complete [data-training-term]")];
    for (const row of rows) row.hidden = Boolean(termId && row.dataset.trainingTerm !== termId);
    const empty = inMap(".board-no-filter");
    if (empty) empty.hidden = rows.some(row => !row.hidden);
  }
  mapView.addEventListener("change", ({ target }) => {
    if (target.id === "filter-trainings") filterTraining(target.value);
    else if (target.id === "selector-term-map" && session.onMap && terms[target.value]) openTermMap(terms[target.value]);
  });

  return {
    goHome,
    actions: {
      home: goHome, map: openMap, "map-challenge": mapFromChallenge, "back-to-adventure": backToMission,
      "open-world": origin => enterSubject(origin.dataset.id),
      "continue-subject": origin => continueSubject(origin.dataset.id),
      "map-subject": () => showSubjectMap(session.mapSubject, session.mapTerm?.id),
      "select-term": ({ dataset: { id } }) => { showSubjectMap(session.mapSubject, id, false); focusOption("select-term", id); },
      "enter-term": origin => { if (terms[origin.dataset.id] && session.mapSubject) openTermMap(terms[origin.dataset.id]); },
      "go-golem": origin => { session.mapTerm = terms[origin.dataset.id]; app.bosses.openRoom(origin, "golem"); },
      "select-stop": ({ dataset: { id } }) => { showTermMap(id); focusOption("select-stop", id); },
      "go-board": () => {
        const board = inMap("#board-training");
        board?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
        board?.focus({ preventScroll: true });
      },
      "open-mission-board": origin => { const entry = topics.get(origin.dataset.id); if (entry) openStop(entry); },
      "go-stop": origin => {
        const entry = topics.get(origin.dataset.id);
        if (entry?.term === (session.onMap ? session.mapTerm : session.term)) openStop(entry);
      }
    }
  };
}
