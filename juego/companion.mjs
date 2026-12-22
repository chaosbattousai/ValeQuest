// Loki beside the mission: his dock, the help buttons, what he wears and his visit to the help dialog.
import { capasMascota, equipoMascota, retratoMascota } from "./accesorios.mjs";
import { crearLoki } from "./loki.mjs";
import { boton } from "./vista.mjs";

const $ = selector => document.querySelector(selector);

export function createCompanion(app) {
  const { root, pets, accessories, narrow } = app;
  const dock = $("#loki"), helps = $("#loki-ayudas"), control = $("#loki-control"), sprite = $("#loki-sprite"), visit = $("#loki-consulta");
  const layered = sprite.parentElement, home = layered.parentElement;
  const outfit = pet => equipoMascota(app.game(), pet);

  function paint(pose = dock.dataset.pose ?? "idle") {
    layered.querySelector(".capas-loki-fondo").innerHTML = capasMascota(pets.loki, pose, outfit("loki"), accessories, true);
    layered.querySelector(".capas-loki").innerHTML = capasMascota(pets.loki, pose, outfit("loki"), accessories);
  }
  function paintPortrait(portrait) {
    const { mascota: pet, poseMascota: pose } = portrait.dataset;
    portrait.querySelector(".capas-mascota-fondo").innerHTML = capasMascota(pets[pet], pose, outfit(pet), accessories, true);
    portrait.querySelector(".capas-mascota").innerHTML = capasMascota(pets[pet], pose, outfit(pet), accessories);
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
    portrait: (pose, options) => retratoMascota(pets.loki, pose, outfit("loki"), accessories, options),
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
