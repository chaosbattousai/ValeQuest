// Starts the game: reads the content and the saved game, connects the controllers and sends each click to its action.
// Rules live in the domain modules, HTML in the views, and each area in its own controller.
import { createAchievements } from "./achievements-controller.mjs";
import { createDialog, createGlossary } from "../views/dialogs.mjs";
import { createBackupController } from "./backup-controller.mjs";
import { createBossController } from "./boss-controller.mjs";
import { createCloudSession } from "./cloud-session.mjs";
import { currentContent } from "../models/content-store.mjs";
import { createCompanion } from "./companion.mjs";
import { gameKey, gameSpace } from "../data/player-storage.mjs";
import { createHelpController } from "./help-controller.mjs";
import { allowsTranslation } from "../models/translations.mjs";
import { createMissionController } from "./mission-controller.mjs";
import { restoreSubjectSessions, topicPassed, xpFromHistory } from "../models/mission-flow.mjs";
import { createNavigation } from "./navigation-controller.mjs";
import { openGameStorage } from "../data/game-storage.mjs";
import { createScreens } from "./screens.mjs";
import { createSheetController } from "./sheet-controller.mjs";
import { createStoreController } from "./store-controller.mjs";
import { saveWarning } from "../views/backup-view.mjs";

const $ = selector => document.querySelector(selector);
const { sprites, avatar, dragon, golem, battle, haru, supabase } =
  JSON.parse($("#valequest-data").textContent);
const { catalogue: catalog, terms, achievements: achievementList } = currentContent();
const topics = new Map(catalog.subjects.flatMap(subject => subject.terms.flatMap(({ id }) =>
  terms[id].topics.map(topic => [topic.id, { subject, term: terms[id], topic }]))));

const { gameProfile: profile, playerName: givenName, offline: startedOffline } = document.body.dataset;
const playerName = givenName || "Vale";
const offline = startedOffline === "true";
const storage = gameSpace(profile);
const earlierCopy = storage.getItem(gameKey);
let saveNotice = "";
const store = openGameStorage({
  storage: () => storage,
  topics: new Map([...topics].map(([id, { topic }]) => [id, topic])),
  report(text) {
    saveNotice = text;
    const inFight = $("#notice-save-exam");
    if (inFight) inFight.textContent = text;
    const notice = $("#notice-save");
    notice.innerHTML = saveWarning(text);
    notice.hidden = false;
  }
});

const dialogBox = $("#lookup");
const glossary = createGlossary(() => app.help.recordHelp("glossary"));
// What every controller can use. Each one adds itself, so they can call each other.
const app = {
  root: $("#game"), screen: $("#rpg-screen"), mapView: $("#map-global"), scroll: $("#scroller"),
  dialogBox, glossary, dialog: createDialog({ dialog: dialogBox, title: $("#title-lookup"), body: $("#body-lookup"), glossary }),
  narrow: matchMedia("(max-width: 800px), (max-height: 655px)"),
  catalog, terms, topics, achievementList, avatar, playerName, pets: { haru, loki: sprites }, accessories: [],
  // Where the player is. `subject`, `term`, `topic` and `mission` are the open mission; the map can be showing another term.
  session: { atHome: false, onMap: false, subject: null, term: null, topic: null, mission: null, bank: null, glossary: null, mapSubject: null, mapTerm: null, mapChoice: null },
  game: () => store.data,
  save() {
    app.achievements.claimRewards();
    const saved = store.save();
    if (saved) app.cloud?.saved();
    return saved;
  },
  passed: id => topicPassed(store.data, topics.get(id).topic),
  subjectOf: attempt => app.bosses.subjectOf(attempt),
  translating: (term, activity) => allowsTranslation(term, activity) && Boolean(store.data.preferences.languages?.[term.id]),
  toggleTranslation(term) {
    const languages = store.data.preferences.languages ??= {};
    languages[term.id] = !languages[term.id];
    app.save();
  },
  // Completes a game just read: XP list of older versions.
  prepareGame() {
    if (Array.isArray(store.data.xpIds)) return;
    store.data.xpIds = xpFromHistory(store.data, topics.keys());
    app.save();
  },
  openLastTopic(focus) {
    app.companion.restorePreference();
    app.missions.open(topics.get(store.data.activeTopicId) ?? topics.values().next().value, focus);
  }
};
app.achievements = createAchievements(app);
app.screens = createScreens(app);
app.companion = createCompanion(app);
app.store = createStoreController(app);
app.sheet = createSheetController(app);
app.navigation = createNavigation(app);
app.missions = createMissionController(app);
app.help = createHelpController(app);
app.backup = createBackupController(app, { store, storage, profile });
app.bosses = createBossController({
  screen: app.screen, terms, topics, achievementList, battle, art: { dragon, golem }, playerName, lokiPortrait: app.companion.portrait, dialog: app.dialog, dialogOpen: () => dialogBox.open,
  game: app.game, save: app.save, saveNotice: () => saveNotice, passed: app.passed, withAchievements: app.achievements.during, show: app.screens.show, goHome: app.navigation.goHome,
  place: () => { const { atHome, onMap, subject, term, mapSubject, mapTerm } = app.session; return { atHome, onMap, subject: onMap ? mapSubject : subject, term: onMap ? mapTerm : term }; },
  study(entry) {
    app.dialog.close(false);
    app.missions.open(entry, true);
    app.companion.loki.changeContext("after-fight", "Repasemos juntos lo que falló y volvemos más fuertes.");
    app.companion.loki.react("celebrate", "¡Muy buena decisión! Repasemos juntos lo que falló.");
  }
});

const actions = Object.assign({
  "enlarge-picture": origin => {
    const large = origin.getAttribute("aria-pressed") !== "true";
    origin.setAttribute("aria-pressed", String(large));
    origin.setAttribute("aria-label", `${large ? "Reducir" : "Ampliar"} imagen: ${origin.closest("figure")?.querySelector("figcaption b")?.textContent ?? ""}`);
  }
}, ...[app.bosses, app.screens, app.navigation, app.missions, app.help, app.store, app.sheet, app.backup].map(controller => controller.actions));
document.addEventListener("click", ({ target }) => {
  const origin = target.closest?.("[data-action]");
  if (!target.closest?.(".nav-more")) $(".nav-more")?.removeAttribute("open");
  origin?.closest(".nav-more")?.removeAttribute("open");
  const action = origin?.dataset.action;
  if (app.game().activeExam && app.screen.dataset.view === "encounter" && action !== "export" && !app.bosses.allowedDuringBattle(action)) return;
  if (action && Object.hasOwn(actions, action)) actions[action](origin);
});
document.addEventListener("error", ({ target }) => {
  if (target instanceof HTMLImageElement) target.closest(".resource-picture")?.setAttribute("hidden", "");
}, true);

app.prepareGame();
app.achievements.syncStars();
app.companion.start();
const neverPlayed = !app.game().activeTopicId;
restoreSubjectSessions(app.game(), catalog.subjects, topics);
app.openLastTopic(false);
if (neverPlayed) { // opening the first mission is only to draw it: nothing has started yet
  const { topic, subject } = app.session, game = app.game();
  delete game.missions[topic.id];
  delete game.preferences.subjectSessions[subject.id];
  game.activeTopicId = null;
}
app.navigation.goHome();
app.bosses.showBattle();

app.cloud = createCloudSession(app, { store, storage, profile, supabase });
app.cloud.showCatalogue();
app.cloud.begin();
app.root.inert = true;
try {
  await app.cloud.start({ offline, earlierCopy, saveNotice });
  if (app.cloud.isConnected()) {
    app.navigation.goHome();
    app.bosses.showBattle();
  }
} finally { app.root.inert = false; }
if (app.achievements.claimRewards()) app.save();
if (!offline) app.cloud.refreshCatalogue();
window.addEventListener("online", () => {
  app.cloud.retry();
  app.cloud.refreshCatalogue();
});
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") app.cloud.retry(); });
