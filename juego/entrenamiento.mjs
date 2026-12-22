// Starts the game: reads the content and the saved game, connects the controllers and sends each click to its action.
// Rules live in the domain modules, HTML in the views, and each area in its own controller.
import { createAchievements } from "./achievements-controller.mjs";
import { crearDialogo, crearGlosario, escapar as e } from "./ayudas.mjs";
import { createBackupController } from "./backup-controller.mjs";
import { createBossController } from "./boss-controller.mjs";
import { createCloudSession } from "./cloud-session.mjs";
import { currentContent } from "./content-store.mjs";
import { createCompanion } from "./companion.mjs";
import { espacioPartida } from "./espacio-partida.mjs";
import { createHelpController } from "./help-controller.mjs";
import { permiteTraduccion } from "./idiomas.mjs";
import { createMissionController } from "./mission-controller.mjs";
import { restoreSubjectSessions, topicPassed, xpFromHistory } from "./mission-flow.mjs";
import { createNavigation } from "./navigation-controller.mjs";
import { abrirPerfil, clavePerfil } from "./perfil.mjs";
import { createScreens } from "./screens.mjs";
import { createSheetController } from "./sheet-controller.mjs";
import { createStoreController } from "./store-controller.mjs";
import { boton } from "./vista.mjs";

const $ = selector => document.querySelector(selector);
const { sprites, avatar, dragon, golem, batalla: battle, accesorios, haru, supabase } =
  JSON.parse($("#datos-valequest").textContent);
const { catalogo: catalog, capitulos: terms, achievements: achievementList } = currentContent();
const topics = new Map(catalog.materias.flatMap(materia => materia.capitulos.flatMap(({ id }) =>
  terms[id].temas.map(tema => [tema.id, { materia, capitulo: terms[id], tema }]))));

const { perfilJuego: profile, nombreJugador, sinConexion } = document.body.dataset;
const playerName = nombreJugador || "Vale";
const offline = sinConexion === "true";
const storage = espacioPartida(profile);
const earlierCopy = storage.getItem(clavePerfil);
let saveNotice = "";
const store = abrirPerfil({
  almacenamiento: () => storage,
  temas: new Map([...topics].map(([id, { tema }]) => [id, tema])),
  informar(text) {
    saveNotice = text;
    const inFight = $("#aviso-guardado-examen");
    if (inFight) inFight.textContent = text;
    const notice = $("#aviso-guardado");
    notice.innerHTML = `<p>${e(text)}</p>${boton("respaldo", "Copia de progreso", "secondary")}`;
    notice.hidden = false;
  }
});

const dialogBox = $("#consulta");
const glossary = crearGlosario(() => app.help.recordHelp("glosario"));
// What every controller can use. Each one adds itself, so they can call each other.
const app = {
  root: $("#juego"), screen: $("#pantalla-rpg"), mapView: $("#mapa-global"), scroll: $("#desplazamiento"),
  dialogBox, glossary, dialog: crearDialogo({ dialogo: dialogBox, titulo: $("#titulo-consulta"), cuerpo: $("#cuerpo-consulta"), glosario: glossary }),
  narrow: matchMedia("(max-width: 800px), (max-height: 655px)"),
  catalog, terms, topics, achievementList, avatar, playerName, pets: { haru, loki: sprites }, accessories: [...accesorios],
  // Where the player is. `subject`, `term`, `topic` and `mission` are the open mission; the map can be showing another term.
  session: { atHome: false, onMap: false, subject: null, term: null, topic: null, mission: null, bank: null, glossary: null, mapSubject: null, mapTerm: null, mapChoice: null },
  game: () => store.datos,
  save() {
    app.achievements.claimRewards();
    const saved = store.guardar();
    if (saved) app.cloud?.saved();
    return saved;
  },
  passed: id => topicPassed(store.datos, topics.get(id).tema),
  subjectOf: attempt => app.bosses.subjectOf(attempt),
  translating: (term, activity) => permiteTraduccion(term, activity) && Boolean(store.datos.preferencias.idiomas?.[term.id]),
  toggleTranslation(term) {
    const languages = store.datos.preferencias.idiomas ??= {};
    languages[term.id] = !languages[term.id];
    app.save();
  },
  // Completes a game just read: XP list of older versions.
  prepareGame() {
    if (Array.isArray(store.datos.xpIds)) return;
    store.datos.xpIds = xpFromHistory(store.datos, topics.keys());
    app.save();
  },
  openLastTopic(focus) {
    app.companion.restorePreference();
    app.missions.open(topics.get(store.datos.temaActivo) ?? topics.values().next().value, focus);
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
    app.dialog.cerrar(false);
    app.missions.open(entry, true);
    app.companion.loki.cambiarContexto("tras-combate", "Repasemos juntos lo que falló y volvemos más fuertes.");
    app.companion.loki.reaccionar("celebrate", "¡Muy buena decisión! Repasemos juntos lo que falló.");
  }
});

const actions = Object.assign({
  "ampliar-visual": origin => {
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
  if (app.game().simulacroActivo && app.screen.dataset.vista === "encuentro" && action !== "exportar" && !app.bosses.allowedDuringBattle(action)) return;
  if (action && Object.hasOwn(actions, action)) actions[action](origin);
});
document.addEventListener("error", ({ target }) => {
  if (target instanceof HTMLImageElement) target.closest(".recurso-visual")?.setAttribute("hidden", "");
}, true);

app.prepareGame();
app.achievements.syncStars();
app.companion.start();
const neverPlayed = !app.game().temaActivo;
restoreSubjectSessions(app.game(), catalog.materias, topics);
app.openLastTopic(false);
if (neverPlayed) { // opening the first mission is only to draw it: nothing has started yet
  const { topic, subject } = app.session, game = app.game();
  delete game.misiones[topic.id];
  delete game.preferencias.sesionesMateria[subject.id];
  game.temaActivo = null;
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
