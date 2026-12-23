// Haru's store: catalogue, trying on and buying.
import { purchaseFor, storeBalance, hasAccessory } from "../models/purchases.mjs";
import { newAttemptId } from "../models/missions.mjs";
import { balanceBadge, categoryOptions, fittingPreview, fittingRoom, poseOptions, posesOf, purchaseDialog, storeScreen, storeShelves } from "../views/store-view.mjs";

const $ = selector => document.querySelector(selector);

export function createStoreController(app) {
  const { screen, scroll, pets, accessories } = app;
  let notice = "", buying = null, category = "", catalogueVersion = 0;
  let back = null; // screen to restore when leaving the store
  const find = id => accessories.find(item => item.id === id);
  const findForSale = id => accessories.find(item => item.id === id && item.forSale);
  const isPending = id => app.cloud.isPending(id);
  const status = () => app.cloud.catalogueStatus();
  const state = () => ({ slots: app.cloud.slots(), items: accessories, game: app.game(), isPending, category, status: status() });

  function open(origin) {
    if (app.screens.isOpen("store")) return;
    if (app.screens.isOpen()) back = { view: screen.dataset.view, content: [...screen.childNodes], position: scroll.scrollTop, origin };
    app.screens.show("store", storeScreen({ ...state(), haru: pets.haru, outfit: app.companion.outfit("haru"), notice }), origin);
    pose("welcome", 2400);
    app.cloud.refreshCatalogue();
  }
  function leave() {
    if (!back) return app.screens.close(true);
    const { view, content, position, origin } = back;
    back = null;
    screen.dataset.view = view;
    screen.replaceChildren(...content);
    if (view === "card") app.sheet.refreshAfterStore();
    app.screens.markNavigation(view);
    scroll.scrollTop = position;
    (origin?.isConnected ? origin : $(".top-actions > [data-action='store']")).focus({ preventScroll: true });
  }
  function pose(name, duration = 0) {
    const portrait = $("#haru-store");
    if (!portrait) return;
    portrait.querySelector(".sprite-pet").setAttribute("href", pets.haru.states[name].src);
    portrait.dataset.petPose = name;
    app.companion.paintPortrait(portrait);
    if (duration) setTimeout(() => { if (portrait.isConnected && portrait.dataset.petPose === name) pose("idle"); }, duration);
  }
  // Redraws only what changed, and keeps the focus.
  function refresh() {
    const showcase = $(".store-showcase");
    if (!showcase) return;
    const game = app.game(), balance = $(".store-balance"), message = $("#notice-purchase-store"), gold = storeBalance(game);
    if (Number(balance.querySelector("[data-copper]")?.dataset.copper) !== gold) balance.innerHTML = balanceBadge(gold);
    if (message.textContent !== notice) message.textContent = notice;
    const drawn = JSON.stringify([gold, category, catalogueVersion, status(), (game.purchases ?? []).map(item => [item.accessory, isPending(item.id)])]);
    if (showcase.dataset.status === drawn) return;
    const focused = showcase.contains(document.activeElement) ? document.activeElement.dataset : null;
    showcase.dataset.status = drawn;
    showcase.innerHTML = storeShelves(state());
    if (focused?.action) showcase.querySelector(`[data-action="${CSS.escape(focused.action)}"][data-id="${CSS.escape(focused.id)}"]`)?.focus({ preventScroll: true });
  }

  function askPurchase(origin) {
    const item = findForSale(origin.dataset.id), balance = storeBalance(app.game());
    if (!item || hasAccessory(app.game(), item.id) || balance < item.price) return;
    buying = item.id;
    pose("selling");
    app.dialog.show("Confirmar compra", purchaseDialog(item, balance), origin, {
      onClose() { if ($("#haru-store")?.dataset.petPose === "selling") pose("idle"); }
    });
  }
  function buy({ dataset: { id } }) {
    if (!app.dialogBox.open || !$("#haru-store") || buying !== id) return;
    const game = app.game(), item = findForSale(buying), purchase = purchaseFor(game, item, newAttemptId(), Date.now());
    buying = null;
    if (!purchase) notice = "El saldo o la mochila cambiaron. Revisa el catálogo.";
    else {
      const before = game.purchases;
      game.purchases = [...(before ?? []), purchase];
      if (app.save()) {
        notice = `${item.name} está en tu mochila.`;
        pose("celebrate", 2400);
      } else {
        if (before) game.purchases = before;
        else delete game.purchases;
        notice = "No se pudo guardar la compra. Tu oro sigue disponible.";
      }
    }
    app.dialog.close(false);
    refresh();
    const card = $(`.store-accessory[data-accessory="${CSS.escape(id)}"]`);
    (card?.querySelector(".store-status-item[tabindex], [data-action='buy-accessory']") ?? $("[data-action='backpack-from-store']")).focus({ preventScroll: true });
  }
  function tryOn(origin) {
    const item = find(origin.dataset.id);
    if (item) app.dialog.show(item.name, fittingRoom(item, pets, app.companion.outfits(), accessories), origin);
  }

  function redrawFitting(room) {
    const item = find(room.dataset.accessory), chosen = name => room.querySelector(`[name="${name}"]:checked`).value;
    if (!item) return;
    const pet = chosen("fitting-pet"), poses = room.querySelector('[name="fitting-pose"]');
    if (poses.dataset.pet !== pet) {
      const pose = posesOf(pets[pet]).includes(poses.value) ? poses.value : "idle";
      poses.dataset.pet = pet;
      poses.innerHTML = poseOptions(pets[pet], pose);
    }
    const { portrait, medals, note } = fittingPreview(item, { pet, pose: poses.value, alone: chosen("fitting-view") === "only" }, pets, app.companion.outfits(), accessories);
    room.querySelector(".fitting-portrait").innerHTML = portrait;
    room.querySelector(".fitting-showcase").innerHTML = medals;
    room.querySelector(".fitting-grade").textContent = note;
  }

  screen.addEventListener("change", ({ target }) => {
    if (target.id !== "category-store") return;
    category = target.value;
    refresh();
  });
  app.dialogBox.addEventListener("change", ({ target }) => {
    const fitting = target.closest(".fitting");
    if (fitting) redrawFitting(fitting);
  });

  return {
    open, refresh,
    forgetReturn() { back = null; },
    catalogueChanged() {
      catalogueVersion++;
      const picker = $("#category-store");
      if (picker) picker.innerHTML = categoryOptions(state());
    },
    // Purchases undone because the same gold was spent on another device.
    warnUndone(count) {
      notice = count === 1 ? "Una compra quedó sin efecto porque el oro se gastó en otro dispositivo."
        : "Algunas compras quedaron sin efecto porque el oro se gastó en otro dispositivo.";
    },
    actions: { store: open, "back-to-store": leave, "buy-accessory": askPurchase, "confirm-purchase": origin => app.achievements.during(() => buy(origin)),
      "cancelar-purchase": () => app.dialog.close(), "try-accessory": tryOn }
  };
}
