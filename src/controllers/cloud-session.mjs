// Keeps the game of this browser and the one in the cloud in step, and loads the store catalogue.
import { earlierCopyKey } from "../data/player-storage.mjs";
import { undonePurchases } from "../models/purchases.mjs";
import { mergeGames, pendingGrades } from "../models/game-merge.mjs";
import { createCloud } from "../data/cloud.mjs";
import { ECONOMY_VERSION } from "../models/rewards.mjs";
import { createStoreCatalogue } from "./store-catalogue.mjs";

// What the player did; grades and coin adjustments have their own tables.
const progressOf = ({ localGrades, schoolGrades, coinAdjustments, ...game }) => JSON.stringify(game);

export function createCloudSession(app, { store, storage, profile, supabase }) {
  const { accessories, topics } = app;
  let synced, catalogueShown;

  const cloud = createCloud({ storage, merge: (local, remote) => mergeGames(local, remote, app.subjectOf),
    status(text) {
      const status = document.querySelector("#status-cloud");
      status.textContent = text;
      status.classList.toggle("status-cloud-quiet", /^Progreso (guardado|cargado)/.test(text));
      status.classList.toggle("status-cloud-saving", /^Guardando/.test(text));
      app.store.refresh();
    } });
  const catalogue = createStoreCatalogue({ data: cloud.store, storage, space: `${supabase.environment}:${cloud.sessionUserId()}:${profile}`,
    url: supabase.url, root: document.body, onChange: showCatalogue });
  function showCatalogue() {
    const current = JSON.stringify(catalogue.rows());
    if (current !== catalogueShown) {
      catalogueShown = current;
      accessories.splice(0, Infinity, ...catalogue.items());
      app.store.catalogueChanged();
      app.companion.paint();
      app.companion.paintPortraits(".portrait-pet");
      app.sheet.drawBackpack();
    }
    app.store.refresh();
  }

  // Moving around saves here; only real changes go to the cloud.
  function saved() {
    const progress = progressOf(app.game());
    if (progress === synced) return;
    synced = progress;
    cloud.mark(app.game);
  }
  function load(remote, remoteProfile, { merge: merged = false } = {}) {
    const shopping = app.screens.isOpen("store"), position = app.scroll.scrollTop, local = app.game();
    const undone = merged ? undonePurchases(local, remote) : [];
    const copy = store.readCopy(JSON.stringify({ ...remote, localGrades: pendingGrades(local, remote, cloud.profile(), remoteProfile) }));
    if (!store.importGame(copy)) throw new Error("No se pudo guardar la partida en este navegador.");
    if (undone.length) app.store.warnUndone(undone.length);
    // A game of the earlier economy (already converted when read), or with rewards still to give, goes up right away.
    const rewarded = app.achievements.claimRewards();
    if (remote.economy !== ECONOMY_VERSION || rewarded) setTimeout(() => { synced = null; app.save(); }, 0);
    app.prepareGame();
    app.achievements.syncStars();
    app.openLastTopic(true);
    app.navigation.goHome();
    if (app.game().activeExam) app.bosses.showBattle();
    else if (shopping) {
      app.store.open(document.querySelector(".top-actions > [data-action='store']"));
      app.scroll.scrollTop = position;
    }
  }
  async function start({ offline, earlierCopy, saveNotice }) {
    if (!cloud.profile() && earlierCopy && !storage.getItem(earlierCopyKey)) storage.setItem(earlierCopyKey, earlierCopy);
    if (offline) {
      if (saveNotice) throw new Error(saveNotice);
      void cloud.resume(load, app.game);
    } else await cloud.openGame(profile, load, app.game, Boolean(earlierCopy) && !saveNotice);
  }

  return {
    saved, start, showCatalogue,
    begin() { synced = progressOf(app.game()); },
    isConnected: () => cloud.connected(), isPending: id => cloud.pendingPurchase(id), signOut: () => cloud.signOut(),
    catalogueStatus: () => catalogue.status(), slots: () => catalogue.slots(), refreshCatalogue: () => void catalogue.refresh(),
    retry: () => cloud.retry(app.game)
  };
}
