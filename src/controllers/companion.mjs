// Loki beside the mission: his dock, the help buttons, what he wears and his visit to the help dialog.
import { outfitOf } from "../models/purchases.mjs";
import { crearLoki } from "../views/loki-view.mjs";
import { outfitLayers, petPortrait } from "../views/pet-view.mjs";
import { boton } from "../views/question-view.mjs";

const $ = selector => document.querySelector(selector);

export function createCompanion(app) {
  const { root, pets, accessories, narrow } = app;
  const dock = $("#loki"), helps = $("#loki-ayudas"), control = $("#loki-control"), sprite = $("#loki-sprite"), visit = $("#loki-consulta");
  const layered = sprite.parentElement, home = layered.parentElement;
  const outfit = pet => outfitOf(app.game(), pet);

  function paint(pose = dock.dataset.pose ?? "idle") {
    const { behind, front } = outfitLayers(pets.loki, pose, outfit("loki"), accessories);
    layered.querySelector(".capas-loki-fondo").innerHTML = behind;
    layered.querySelector(".capas-loki").innerHTML = front;
  }
  function paintPortrait(portrait) {
    const { mascota: pet, poseMascota: pose } = portrait.dataset;
    const { behind, front } = outfitLayers(pets[pet], pose, outfit(pet), accessories);
    portrait.querySelector(".capas-mascota-fondo").innerHTML = behind;
    portrait.querySelector(".capas-mascota").innerHTML = front;
  }
  const loki = crearLoki({ raiz: dock, imagen: sprite, frase: $("#loki-frase"), recursos: pets.loki,
    movimientoReducido: matchMedia("(prefers-reduced-motion: reduce)"), alCambiarPose: paint });

  function resize() { root.style.setProperty("--loki-dock-space", `${Math.ceil(dock.getBoundingClientRect().height)}px`); }
  function expand(open) {
    helps.hidden = !open;
    control.setAttribute("aria-expanded", String(open));
    control.setAttribute("aria-label", open ? "Minimizar a Loki" : "Abrir ayudas de Loki");
    resize();
  }
  // Open or folded is remembered apart for phone and desktop.
  const preference = () => narrow.matches ? "lokiMovil" : "lokiEscritorio";
  const restorePreference = () => expand(app.game().preferencias[preference()] ?? !narrow.matches);

  return {
    loki, paint, restorePreference, outfit,
    outfits: () => ({ haru: outfit("haru"), loki: outfit("loki") }),
    portrait: (pose, options) => petPortrait(pets.loki, pose, outfit("loki"), accessories, options),
    paintPortrait,
    paintPortraits(selector) { for (const portrait of root.querySelectorAll(selector)) paintPortrait(portrait); },
    start() {
      helps.innerHTML = [boton("pista", "Dame una pista", "secondary", "bulb"), boton("concepto", "Explícame el concepto", "secondary", "book"),
        boton("tablas", "Ver regla o tabla", "secondary", "table"), boton("ejemplo", "Ver ejemplo parecido", "secondary", "spark"),
        boton("solucion", "Ver solución", "secondary", "check")].join("");
      restorePreference();
      narrow.addEventListener("change", restorePreference);
      new ResizeObserver(resize).observe(dock);
      control.addEventListener("click", () => {
        app.game().preferencias[preference()] = helps.hidden;
        expand(helps.hidden);
        app.save();
      });
      for (const event of ["pointerdown", "focusin", "keydown"]) document.addEventListener(event, () => loki.activar());
    },
    showHelps({ hint, solution, tables }) {
      for (const [action, visible] of [["pista", hint], ["solucion", solution], ["tablas", tables]]) helps.querySelector(`[data-action='${action}']`).hidden = !visible;
      resize();
    },
    visitDialog(isHint) {
      loki.abrirAyuda(isHint);
      if (!visit.hidden) return;
      visit.append(layered);
      visit.hidden = false;
    },
    giveBack() {
      if (visit.hidden) return;
      home.append(layered);
      visit.hidden = true;
      loki.cerrarAyuda();
    }
  };
}
