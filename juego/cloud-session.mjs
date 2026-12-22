// Keeps the game of this browser and the one in the cloud in step, and loads the store catalogue.
import { earlierCopyKey } from "./backup-controller.mjs";
import { crearCatalogoTienda } from "./catalogo-tienda.mjs";
import { tieneAccesorio } from "./compras.mjs";
import { fusionarPartidas } from "./fusion.mjs";
import { crearNube } from "./nube.mjs";
import { VERSION_ECONOMIA } from "./premios.mjs";

// What the player did; grades and coin adjustments have their own tables.
const progressOf = ({ notasLocales, notasReales, ajustesOro, ...game }) => JSON.stringify(game);

// Purchases made here that the merged game no longer has.
export const undonePurchases = (local, merged) => (local.compras ?? []).filter(purchase => !tieneAccesorio(merged, purchase.accesorio));
// Grades written here that still have to reach the server.
export function pendingGrades(local, remote, currentProfile, profile) {
  const known = new Set((remote.notasReales ?? []).map(grade => grade.id));
  const earlier = currentProfile ? [] : local.notasReales ?? [];
  return [...local.notasLocales ?? [], ...earlier.filter(grade => !known.has(grade.id)).map(nota => ({ perfil: profile, nota }))];
}

export function createCloudSession(app, { store, storage, profile, supabase }) {
  const { accessories, topics } = app, included = accessories.length;
  let synced, catalogueShown;

  const cloud = crearNube({ almacenamiento: storage, fusionar: (local, remote) => fusionarPartidas(local, remote, app.subjectOf),
    preguntas: new Map([...topics.values()].flatMap(({ materia, tema }) => tema.preguntas.map(question => [question.id, materia.id]))),
    estado(text) {
      const status = document.querySelector("#estado-nube");
      status.textContent = text;
      status.classList.toggle("estado-nube-discreto", /^Progreso (guardado|cargado)/.test(text));
      status.classList.toggle("estado-nube-guardando", /^Guardando/.test(text));
      app.store.refresh();
    } });
  const catalogue = crearCatalogoTienda({ nube: cloud, almacenamiento: storage, espacio: `${supabase.entorno}:${cloud.usuarioSesion()}:${profile}`,
    url: supabase.url, raiz: document.body, actualizarVista: showCatalogue });
  function showCatalogue() {
    const items = catalogue.articulos(), current = JSON.stringify([items, [...catalogue.ajustes()]]);
    if (current !== catalogueShown) {
      catalogueShown = current;
      accessories.splice(included, Infinity, ...items);
      app.store.catalogueChanged();
      app.companion.paint();
      app.companion.paintPortraits(".retrato-mascota");
      app.sheet.drawBackpack();
    }
    app.store.refresh();
  }

  // Moving around saves here; only real changes go to the cloud.
  function saved() {
    const progress = progressOf(app.game());
    if (progress === synced) return;
    synced = progress;
    cloud.marcar(app.game);
  }
  function load(remote, remoteProfile, { fusion: merged = false } = {}) {
    const shopping = app.screens.isOpen("tienda"), position = app.scroll.scrollTop, local = app.game();
    const undone = merged ? undonePurchases(local, remote) : [];
    const copy = store.leerCopia(JSON.stringify({ ...remote, notasLocales: pendingGrades(local, remote, cloud.perfil(), remoteProfile) }));
    if (!store.importar(copy)) throw new Error("No se pudo guardar la partida en este navegador.");
    if (undone.length) app.store.warnUndone(undone.length);
    // A game of the earlier economy (already converted when read), or with rewards still to give, goes up right away.
    const rewarded = app.achievements.claimRewards();
    if (remote.economia !== VERSION_ECONOMIA || rewarded) setTimeout(() => { synced = null; app.save(); }, 0);
    app.prepareGame();
    app.achievements.syncStars();
    app.openLastTopic(true);
    app.navigation.goHome();
    if (app.game().simulacroActivo) app.bosses.showBattle();
    else if (shopping) {
      app.store.open(document.querySelector(".top-actions > [data-action='tienda']"));
      app.scroll.scrollTop = position;
    }
  }
  async function start({ offline, earlierCopy, saveNotice }) {
    if (!cloud.perfil() && earlierCopy && !storage.getItem(earlierCopyKey)) storage.setItem(earlierCopyKey, earlierCopy);
    if (offline) {
      if (saveNotice) throw new Error(saveNotice);
      void cloud.reanudar(load, app.game);
    } else await cloud.abrirPartida(profile, load, app.game, Boolean(earlierCopy) && !saveNotice);
  }

  return {
    saved, start, showCatalogue,
    begin() { synced = progressOf(app.game()); },
    isConnected: () => cloud.conectado(), isPending: id => cloud.compraPendiente(id), signOut: () => cloud.salir(),
    catalogueStatus: () => catalogue.estado(), refreshCatalogue: () => void catalogue.actualizar(),
    retry: () => cloud.reintentar(app.game)
  };
}
