// Haru's store: catalogue, trying on and buying.
import { accesorioEquipable } from "./accesorios.mjs";
import { compraPara, saldoTienda, tieneAccesorio } from "./compras.mjs";
import { idIntento } from "./misiones.mjs";
import { actualizarProbador, confirmarAccesorio, indicadorTienda, listaTienda, pantallaTienda, probadorAccesorio } from "./tienda.mjs";

const $ = selector => document.querySelector(selector);

export function createStoreController(app) {
  const { screen, scroll, pets, accessories } = app;
  let notice = "", buying = null, category = "", catalogueVersion = 0;
  let back = null; // screen to restore when leaving the store
  const find = (id, valid) => accessories.find(item => item.id === id && valid(item));
  const forSale = item => item.en_venta;
  const isPending = id => app.cloud.isPending(id);
  const status = () => app.cloud.catalogueStatus();

  function open(origin) {
    if (app.screens.isOpen("tienda")) return;
    if (app.screens.isOpen()) back = { view: screen.dataset.vista, content: [...screen.childNodes], position: scroll.scrollTop, origin };
    app.screens.show("tienda", pantallaTienda({ accesorios: accessories, datos: app.game(), haru: pets.haru, equipo: app.companion.outfit("haru"),
      pendiente: isPending, aviso: notice, categoria: category, estado: status() }), origin);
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
    if (Number(balance.querySelector("[data-cobre]")?.dataset.cobre) !== gold) balance.innerHTML = indicadorTienda(gold);
    if (message.textContent !== notice) message.textContent = notice;
    const state = JSON.stringify([gold, category, catalogueVersion, status(), (game.compras ?? []).map(item => [item.accesorio, isPending(item.id)])]);
    if (showcase.dataset.estado === state) return;
    const focused = showcase.contains(document.activeElement) ? document.activeElement.dataset : null;
    showcase.dataset.estado = state;
    showcase.innerHTML = listaTienda(game, accessories, isPending, category, status());
    if (focused?.action) showcase.querySelector(`[data-action="${CSS.escape(focused.action)}"][data-id="${CSS.escape(focused.id)}"]`)?.focus({ preventScroll: true });
  }

  function askPurchase(origin) {
    const item = find(origin.dataset.id, forSale), balance = saldoTienda(app.game());
    if (!item || tieneAccesorio(app.game(), item.id) || balance < item.precio) return;
    buying = item.id;
    pose("selling");
    app.dialog.mostrar("Confirmar compra", confirmarAccesorio(item, balance), origin, {
      alCerrar() { if ($("#haru-tienda")?.dataset.poseMascota === "selling") pose("idle"); }
    });
  }
  function buy({ dataset: { id } }) {
    if (!app.dialogBox.open || !$("#haru-tienda") || buying !== id) return;
    const game = app.game(), item = find(buying, forSale), purchase = compraPara(game, item, idIntento(), Date.now());
    buying = null;
    if (!purchase) notice = "El saldo o la mochila cambiaron. Revisa el catálogo.";
    else {
      const before = game.compras;
      game.compras = [...(before ?? []), purchase];
      if (app.save()) {
        notice = `${item.nombre} está en tu mochila.`;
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
    const item = find(origin.dataset.id, accesorioEquipable);
    if (item) app.dialog.mostrar(item.nombre, probadorAccesorio(item, pets, app.companion.outfits(), accessories), origin);
  }

  screen.addEventListener("change", ({ target }) => {
    if (target.id !== "categoria-tienda") return;
    category = target.value;
    refresh();
  });
  app.dialogBox.addEventListener("change", ({ target }) => {
    const fitting = target.closest(".probador"), item = fitting && accessories.find(accessory => accessory.id === fitting.dataset.accesorio);
    if (item) actualizarProbador(fitting, item, pets, app.companion.outfits(), accessories);
  });

  return {
    open, refresh,
    forgetReturn() { back = null; },
    catalogueChanged() { catalogueVersion++; },
    // Purchases undone because the same gold was spent on another device.
    warnUndone(count) {
      notice = count === 1 ? "Una compra quedó sin efecto porque el oro se gastó en otro dispositivo."
        : "Algunas compras quedaron sin efecto porque el oro se gastó en otro dispositivo.";
    },
    actions: { tienda: open, "volver-tienda": leave, "comprar-accesorio": askPurchase, "confirmar-compra": origin => app.achievements.during(() => buy(origin)),
      "cancelar-compra": () => app.dialog.cerrar(), "probar-accesorio": tryOn }
  };
}
