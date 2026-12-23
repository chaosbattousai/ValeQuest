// The screens over the game (sheet, store, library, fights) and which area is behind them.
import { cancelarTurno } from "../views/battle-scene.mjs";

const $ = selector => document.querySelector(selector);

export function createScreens(app) {
  const { screen, scroll } = app;
  let back = null; // where the player was before the first screen opened

  function markNavigation(type) {
    for (const view of ["mapa", "ficha", "tienda", "biblioteca"]) {
      const control = $(`.top-actions > [data-action="${view}"]`);
      if (type === view) control.setAttribute("aria-current", "page");
      else control.removeAttribute("aria-current");
    }
  }
  function show(type, html, origin) {
    cancelarTurno();
    if (type !== "tienda") app.store.forgetReturn();
    if (screen.hidden) {
      const base = $("#principal > :not([hidden]):not(#pantalla-rpg)");
      back = { base, origin, position: scroll.scrollTop };
      if (base) base.hidden = true;
    }
    if (app.dialogBox.open) app.dialog.cerrar(false);
    app.companion.giveBack();
    app.glossary.ocultar();
    screen.dataset.vista = type;
    screen.hidden = false;
    screen.innerHTML = html;
    const fighting = type === "encuentro";
    $(".topbar").inert = fighting;
    $(".top-actions").hidden = fighting;
    markNavigation(type);
    scroll.scrollTop = 0;
    $("#titulo-rpg")?.focus({ preventScroll: true });
  }
  function close(goBack = false) {
    if (screen.hidden) return;
    const { base, origin, position } = back;
    screen.hidden = true;
    screen.replaceChildren();
    $(".topbar").inert = false;
    $(".top-actions").hidden = false;
    markNavigation(base === app.mapView ? "mapa" : null);
    if (base) base.hidden = false;
    back = null;
    app.store.forgetReturn();
    if (!goBack) return;
    scroll.scrollTop = position;
    const focus = origin?.isConnected && !origin.closest("[hidden], details:not([open])") ? origin
      : origin?.closest("details")?.querySelector("summary") ?? $(".wordmark");
    focus?.focus({ preventScroll: true });
  }

  const areas = { home: $("#inicio-global"), map: app.mapView, study: $("#aventura-global") };
  return {
    show, close, markNavigation,
    isOpen: type => !screen.hidden && (!type || screen.dataset.vista === type),
    openedFromStudy: () => screen.hidden || back?.base === areas.study,
    showArea(name) { for (const [area, element] of Object.entries(areas)) element.hidden = area !== name; },
    // Buttons that only make sense inside a subject.
    subjectNavigation(visible) { for (const button of document.querySelectorAll("[data-requiere-mundo]")) button.hidden = !visible; },
    markMap(current) {
      const button = $("[data-action='mapa']");
      if (current) button?.setAttribute("aria-current", "page");
      else button?.removeAttribute("aria-current");
    },
    actions: { "volver-rpg": () => close(true) }
  };
}
