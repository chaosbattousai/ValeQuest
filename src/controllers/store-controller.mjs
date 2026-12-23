// Haru's store: catalogue, trying on and buying.
import { compraPara, saldoTienda, tieneAccesorio } from "../models/purchases.mjs";
import { idIntento } from "../models/missions.mjs";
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
    if (app.screens.isOpen("tienda")) return;
    if (app.screens.isOpen()) back = { view: screen.dataset.vista, content: [...screen.childNodes], position: scroll.scrollTop, origin };
    app.screens.show("tienda", storeScreen({ ...state(), haru: pets.haru, outfit: app.companion.outfit("haru"), notice }), origin);
    pose("welcome", 2400);
    app.cloud.refreshCatalogue();
  }
  function leave() {
    if (!back) return app.screens.close(true);
    const { view, content, position, origin } = back;
    back = null;
    screen.dataset.vista = view;
    screen.replaceChildren(...content);
    if (view === "ficha") app.sheet.refreshAfterStore();
    app.screens.markNavigation(view);
    scroll.scrollTop = position;
    (origin?.isConnected ? origin : $(".top-actions > [data-action='tienda']")).focus({ preventScroll: true });
  }
  function pose(name, duration = 0) {
    const portrait = $("#haru-tienda");
    if (!portrait) return;
    portrait.querySelector(".sprite-mascota").setAttribute("href", pets.haru.states[name].src);
    portrait.dataset.poseMascota = name;
    app.companion.paintPortrait(portrait);
    if (duration) setTimeout(() => { if (portrait.isConnected && portrait.dataset.poseMascota === name) pose("idle"); }, duration);
  }
  // Redraws only what changed, and keeps the focus.
  function refresh() {
    const showcase = $(".tienda-vitrina");
    if (!showcase) return;
    const game = app.game(), balance = $(".tienda-saldo"), message = $("#aviso-compra-tienda"), gold = saldoTienda(game);
    if (Number(balance.querySelector("[data-cobre]")?.dataset.cobre) !== gold) balance.innerHTML = balanceBadge(gold);
    if (message.textContent !== notice) message.textContent = notice;
    const drawn = JSON.stringify([gold, category, catalogueVersion, status(), (game.compras ?? []).map(item => [item.accesorio, isPending(item.id)])]);
    if (showcase.dataset.estado === drawn) return;
    const focused = showcase.contains(document.activeElement) ? document.activeElement.dataset : null;
    showcase.dataset.estado = drawn;
    showcase.innerHTML = storeShelves(state());
    if (focused?.action) showcase.querySelector(`[data-action="${CSS.escape(focused.action)}"][data-id="${CSS.escape(focused.id)}"]`)?.focus({ preventScroll: true });
  }

  function askPurchase(origin) {
    const item = findForSale(origin.dataset.id), balance = saldoTienda(app.game());
    if (!item || tieneAccesorio(app.game(), item.id) || balance < item.price) return;
    buying = item.id;
    pose("selling");
    app.dialog.mostrar("Confirmar compra", purchaseDialog(item, balance), origin, {
      alCerrar() { if ($("#haru-tienda")?.dataset.poseMascota === "selling") pose("idle"); }
    });
  }
  function buy({ dataset: { id } }) {
    if (!app.dialogBox.open || !$("#haru-tienda") || buying !== id) return;
    const game = app.game(), item = findForSale(buying), purchase = compraPara(game, item, idIntento(), Date.now());
    buying = null;
    if (!purchase) notice = "El saldo o la mochila cambiaron. Revisa el catálogo.";
    else {
      const before = game.compras;
      game.compras = [...(before ?? []), purchase];
      if (app.save()) {
        notice = `${item.name} está en tu mochila.`;
        pose("celebrate", 2400);
      } else {
        if (before) game.compras = before;
        else delete game.compras;
        notice = "No se pudo guardar la compra. Tu oro sigue disponible.";
      }
    }
    app.dialog.cerrar(false);
    refresh();
    const card = $(`.tienda-accesorio[data-accesorio="${CSS.escape(id)}"]`);
    (card?.querySelector(".tienda-estado-objeto[tabindex], [data-action='comprar-accesorio']") ?? $("[data-action='mochila-desde-tienda']")).focus({ preventScroll: true });
  }
  function tryOn(origin) {
    const item = find(origin.dataset.id);
    if (item) app.dialog.mostrar(item.name, fittingRoom(item, pets, app.companion.outfits(), accessories), origin);
  }

  function redrawFitting(room) {
    const item = find(room.dataset.accesorio), chosen = name => room.querySelector(`[name="${name}"]:checked`).value;
    if (!item) return;
    const pet = chosen("probador-mascota"), poses = room.querySelector('[name="probador-pose"]');
    if (poses.dataset.mascota !== pet) {
      const pose = posesOf(pets[pet]).includes(poses.value) ? poses.value : "idle";
      poses.dataset.mascota = pet;
      poses.innerHTML = poseOptions(pets[pet], pose);
    }
    const { portrait, medals, note } = fittingPreview(item, { pet, pose: poses.value, alone: chosen("probador-vista") === "solo" }, pets, app.companion.outfits(), accessories);
    room.querySelector(".probador-retrato").innerHTML = portrait;
    room.querySelector(".probador-vitrina").innerHTML = medals;
    room.querySelector(".probador-nota").textContent = note;
  }

  screen.addEventListener("change", ({ target }) => {
    if (target.id !== "categoria-tienda") return;
    category = target.value;
    refresh();
  });
  app.dialogBox.addEventListener("change", ({ target }) => {
    const fitting = target.closest(".probador");
    if (fitting) redrawFitting(fitting);
  });

  return {
    open, refresh,
    forgetReturn() { back = null; },
    catalogueChanged() {
      catalogueVersion++;
      const picker = $("#categoria-tienda");
      if (picker) picker.innerHTML = categoryOptions(state());
    },
    // Purchases undone because the same gold was spent on another device.
    warnUndone(count) {
      notice = count === 1 ? "Una compra quedó sin efecto porque el oro se gastó en otro dispositivo."
        : "Algunas compras quedaron sin efecto porque el oro se gastó en otro dispositivo.";
    },
    actions: { tienda: open, "volver-tienda": leave, "comprar-accesorio": askPurchase, "confirmar-compra": origin => app.achievements.during(() => buy(origin)),
      "cancelar-compra": () => app.dialog.cerrar(), "probar-accesorio": tryOn }
  };
}
