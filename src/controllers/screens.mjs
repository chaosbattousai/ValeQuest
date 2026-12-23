// The screens over the game (sheet, store, library, fights) and which area is behind them.
import { cancelTurn } from "../views/battle-scene.mjs";

const $ = selector => document.querySelector(selector);

export function createScreens(app) {
  const { screen, scroll } = app;
  let back = null; // where the player was before the first screen opened

  function markNavigation(type) {
    for (const view of ["map", "card", "store", "library"]) {
      const control = $(`.top-actions > [data-action="${view}"]`);
      if (type === view) control.setAttribute("aria-current", "page");
      else control.removeAttribute("aria-current");
    }
  }
  function show(type, html, origin) {
    cancelTurn();
    if (type !== "store") app.store.forgetReturn();
    if (screen.hidden) {
      const base = $("#main > :not([hidden]):not(#rpg-screen)");
      back = { base, origin, position: scroll.scrollTop };
      if (base) base.hidden = true;
    }
    if (app.dialogBox.open) app.dialog.close(false);
    app.companion.giveBack();
    app.glossary.hide();
    screen.dataset.view = type;
    screen.hidden = false;
    screen.innerHTML = html;
    const fighting = type === "encounter";
    $(".topbar").inert = fighting;
    $(".top-actions").hidden = fighting;
    markNavigation(type);
    scroll.scrollTop = 0;
    $("#title-rpg")?.focus({ preventScroll: true });
  }
  function close(goBack = false) {
    if (screen.hidden) return;
    const { base, origin, position } = back;
    screen.hidden = true;
    screen.replaceChildren();
    $(".topbar").inert = false;
    $(".top-actions").hidden = false;
    markNavigation(base === app.mapView ? "map" : null);
    if (base) base.hidden = false;
    back = null;
    app.store.forgetReturn();
    if (!goBack) return;
    scroll.scrollTop = position;
    const focus = origin?.isConnected && !origin.closest("[hidden], details:not([open])") ? origin
      : origin?.closest("details")?.querySelector("summary") ?? $(".wordmark");
    focus?.focus({ preventScroll: true });
  }

  const areas = { home: $("#home-global"), map: app.mapView, study: $("#adventure-global") };
  return {
    show, close, markNavigation,
    isOpen: type => !screen.hidden && (!type || screen.dataset.view === type),
    openedFromStudy: () => screen.hidden || back?.base === areas.study,
    showArea(name) { for (const [area, element] of Object.entries(areas)) element.hidden = area !== name; },
    // Buttons that only make sense inside a subject.
    subjectNavigation(visible) { for (const button of document.querySelectorAll("[data-needs-world]")) button.hidden = !visible; },
    markMap(current) {
      const button = $("[data-action='map']");
      if (current) button?.setAttribute("aria-current", "page");
      else button?.removeAttribute("aria-current");
    },
    actions: { "back-to-rpg": () => close(true) }
  };
}
