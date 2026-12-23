// Loki beside the mission: his dock, the help buttons, what he wears and his visit to the help dialog.
import { outfitOf } from "../models/purchases.mjs";
import { createLoki } from "../views/loki-view.mjs";
import { outfitLayers, petPortrait } from "../views/pet-view.mjs";
import { button } from "../views/question-view.mjs";

const $ = selector => document.querySelector(selector);

export function createCompanion(app) {
  const { root, pets, accessories, narrow } = app;
  const dock = $("#loki"), helps = $("#loki-helps"), control = $("#loki-control"), sprite = $("#loki-sprite"), visit = $("#loki-lookup");
  const layered = sprite.parentElement, home = layered.parentElement;
  const outfit = pet => outfitOf(app.game(), pet);

  function paint(pose = dock.dataset.pose ?? "idle") {
    const { behind, front } = outfitLayers(pets.loki, pose, outfit("loki"), accessories);
    layered.querySelector(".layers-loki-background").innerHTML = behind;
    layered.querySelector(".layers-loki").innerHTML = front;
  }
  function paintPortrait(portrait) {
    const { pet, petPose: pose } = portrait.dataset;
    const { behind, front } = outfitLayers(pets[pet], pose, outfit(pet), accessories);
    portrait.querySelector(".layers-pet-background").innerHTML = behind;
    portrait.querySelector(".layers-pet").innerHTML = front;
  }
  const loki = createLoki({ root: dock, image: sprite, phrase: $("#loki-phrase"), resources: pets.loki,
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)"), onPoseChange: paint });

  function resize() { root.style.setProperty("--loki-dock-space", `${Math.ceil(dock.getBoundingClientRect().height)}px`); }
  function expand(open) {
    helps.hidden = !open;
    control.setAttribute("aria-expanded", String(open));
    control.setAttribute("aria-label", open ? "Minimizar a Loki" : "Abrir ayudas de Loki");
    resize();
  }
  // Open or folded is remembered apart for phone and desktop.
  const preference = () => narrow.matches ? "lokiPhone" : "lokiDesktop";
  const restorePreference = () => expand(app.game().preferences[preference()] ?? !narrow.matches);

  return {
    loki, paint, restorePreference, outfit,
    outfits: () => ({ haru: outfit("haru"), loki: outfit("loki") }),
    portrait: (pose, options) => petPortrait(pets.loki, pose, outfit("loki"), accessories, options),
    paintPortrait,
    paintPortraits(selector) { for (const portrait of root.querySelectorAll(selector)) paintPortrait(portrait); },
    start() {
      helps.innerHTML = [button("hint", "Dame una pista", "secondary", "bulb"), button("concept", "Explícame el concepto", "secondary", "book"),
        button("tables", "Ver regla o tabla", "secondary", "table"), button("example", "Ver ejemplo parecido", "secondary", "spark"),
        button("solution", "Ver solución", "secondary", "check")].join("");
      restorePreference();
      narrow.addEventListener("change", restorePreference);
      new ResizeObserver(resize).observe(dock);
      control.addEventListener("click", () => {
        app.game().preferences[preference()] = helps.hidden;
        expand(helps.hidden);
        app.save();
      });
      for (const event of ["pointerdown", "focusin", "keydown"]) document.addEventListener(event, () => loki.activate());
    },
    showHelps({ hint, solution, tables }) {
      for (const [action, visible] of [["hint", hint], ["solution", solution], ["tables", tables]]) helps.querySelector(`[data-action='${action}']`).hidden = !visible;
      resize();
    },
    visitDialog(isHint) {
      loki.openHelp(isHint);
      if (!visit.hidden) return;
      visit.append(layered);
      visit.hidden = false;
    },
    giveBack() {
      if (visit.hidden) return;
      home.append(layered);
      visit.hidden = true;
      loki.closeHelp();
    }
  };
}
