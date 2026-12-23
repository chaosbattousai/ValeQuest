// HTML of the equipment editor.
import { escapar as e } from "./dialogs.mjs";
import { CANVAS } from "../models/item-fit.mjs";
import { petNames } from "../models/store-model.mjs";
import { kindLayers } from "../models/store-records.mjs";

const scopes = { item: "Este accesorio en esta pose", "item-always": "Este accesorio siempre", slot: "Toda la categoría en esta pose", "slot-always": "Toda la categoría siempre" };
export const options = (rows, selected) => rows.map(([value, label]) => `<option value="${e(value)}"${value === selected ? " selected" : ""}>${e(label)}</option>`).join("");
export const visibleSlots = (slots, off) => `<legend>Se ven</legend>${slots.map(({ id, name }) =>
  `<label><input type="checkbox" data-eq-slot="${id}"${off.has(id) ? "" : " checked"}> ${e(name)}</label>`).join("")}`;

export function equipmentShell({ pet, scope }) {
  const toggle = (id, label, pressed = false) => `<button type="button" data-eq="${id}" aria-pressed="${pressed}">${label}</button>`;
  return `<div class="eq">
    <div class="eq-vista">
      <div class="eq-barra" role="toolbar" aria-label="Vista previa">${toggle("dark", "Fondo oscuro")}${toggle("grid", "Cuadrícula")}${toggle("guides", "Puntos", true)}${toggle("alone", "Solo este")}
        <span class="eq-zoom"><button type="button" data-eq="zoom-out" aria-label="Alejar">−</button><output>100 %</output><button type="button" data-eq="zoom-in" aria-label="Acercar">+</button></span></div>
      <div class="eq-lienzo" tabindex="0" role="group" aria-label="Arrastra el accesorio o usa las flechas; con Mayús se mueve más."><div class="eq-escena"></div></div>
      <fieldset class="eq-categorias"></fieldset>
    </div>
    <div class="eq-panel">
      <p class="eq-estado" role="status"></p>
      <div class="eq-selectores adult-form">
        <fieldset class="eq-mascotas"><legend>Personaje</legend>${Object.entries(petNames).map(([id, name]) =>
          `<label><input type="radio" name="eq-pet" value="${id}"${id === pet ? " checked" : ""}> ${name}</label>`).join("")}</fieldset>
        <label>Pose <select data-eq-pick="pose"></select></label>
        <label>Categoría <select data-eq-pick="slot"></select></label>
        <label>Accesorio <select data-eq-pick="id"></select></label>
        <label>Se aplica a <select data-eq-pick="scope">${options(Object.entries(scopes), scope)}</select></label>
      </div>
      <div class="eq-controles"></div>
      <details class="eq-copiar"><summary>Copiar ajustes</summary><div class="adult-form">
        <label>De otro accesorio <select data-eq-pick="from-item"></select></label><button type="button" data-eq="copy-item">Copiar del accesorio</button>
        <label>De otra pose <select data-eq-pick="from-pose"></select></label><button type="button" data-eq="copy-pose">Copiar de la pose</button>
        <button type="button" data-eq="copy-pet"></button><button type="button" data-eq="copy-pet-poses"></button></div></details>
      <div class="eq-acciones">
        <button type="button" class="primary" data-eq="save">Guardar</button>
        <button type="button" data-eq="reset">Restablecer</button>
        <button type="button" data-eq="export">Exportar</button>
        <label class="eq-importar">Importar<input type="file" accept="application/json,.json" data-eq-pick="import"></label>
      </div>
    </div>
  </div>`;
}

const number = (label, field, min = -200, max = 200, step = 1, factor = 1) => `<div class="eq-campo"><label>${label}
    <input type="number" step="${step}" data-field="${field}" data-factor="${factor}" aria-label="${label} (valor)"></label>
    <input type="range" min="${min}" max="${max}" step="${step}" data-field="${field}" data-factor="${factor}" aria-label="${label}"></div>`;
const check = (label, field, inherited = false) => `<label class="eq-marca"><input type="checkbox" data-field="${field}" data-inherited="${inherited}"> ${label}</label>`;
const color = (label, field) => `<label class="eq-color">${label} <input type="color" data-field="${field}"></label>`;
const group = (title, fields, open = false) => `<details class="eq-grupo"${open ? " open" : ""}><summary>${title}</summary>${fields.join("")}</details>`;
const layerNames = { strap: "Correa", front: "Delante", back: "Detrás", body: "Bolso", left: "Ala izquierda", right: "Ala derecha" };

export function fitControls(item, keepRatio) {
  const box = [0, 96, .5], wing = (side, name) => [number(`${name}: horizontal`, `${side}_wing_x`), number(`${name}: vertical`, `${side}_wing_y`), number(`${name}: giro (°)`, `${side}_wing_rotation`, -90, 90)];
  const pivot = (side, name) => [number(`${name}: pivote horizontal`, `${side}_wing_pivot_x`, ...box), number(`${name}: pivote vertical`, `${side}_wing_pivot_y`, ...box)];
  const own = {
    bag: () => group("Correa", [number("Hombro: horizontal", "shoulder_x"), number("Hombro: vertical", "shoulder_y"),
      number("Unión: horizontal", "connection_x", ...box), number("Unión: vertical", "connection_y", ...box),
      number("Curvatura", "strap_curve", -1, 1, .01), number("Grosor", "strap_width", 1, 20, .5),
      number("Hebilla: lugar", "buckle_position", 0, 1, .01), number("Hebilla: tamaño", "buckle_size", 0, 20, .5),
      color("Correa", "strap_color"), color("Borde", "strap_edge_color"), color("Hebilla", "buckle_color")], true),
    wings: () => group("Alas", [number("Apertura (°)", "wing_spread", -40, 90), ...wing("left", "Izquierda"), ...wing("right", "Derecha"), ...pivot("left", "Izquierda"), ...pivot("right", "Derecha")], true),
    aura: () => group("Partículas", [number("Cantidad", "particle_count", 0, 6), number("Intensidad", "particle_opacity", 0, 1, .05),
      number("Velocidad", "particle_speed", .2, 3, .1), number("Tamaño", "particle_size", 4, 30)], true)
  }[item.kind]?.() ?? "";
  const roles = item.kind === "aura" ? [] : [...(item.kind === "bag" ? ["strap"] : []), ...kindLayers[item.kind].map(({ role }) => role).filter(role => item.layers[role])];
  const layers = roles.length < 2 ? "" : group("Capas", roles.map(role => group(layerNames[role], [check("Visible", `layers.${role}.visible`, true),
    number("Horizontal", `layers.${role}.x`), number("Vertical", `layers.${role}.y`), number("Escala", `layers.${role}.scale`, .2, 3, .01),
    number("Giro (°)", `layers.${role}.rotation`, -180, 180), number("Profundidad", `layers.${role}.depth`, -60, 80)])), true);
  return group("Posición y tamaño", [number("Horizontal", "x"), number("Vertical", "y"), number("Escala", "scale", .05, 5, .01),
    number("Ancho (%)", "width", 10, 300, 1, 100), number("Alto (%)", "height", 10, 300, 1, 100),
    `<label class="eq-marca"><input type="checkbox" data-eq="ratio"${keepRatio ? " checked" : ""}> Mantener proporción</label>`,
    number("Rotación (°)", "rotation", -180, 180), check("Voltear", "flipped")], true)
    + group("Pivote y profundidad", [number("Pivote horizontal", "pivot_x", ...box), number("Pivote vertical", "pivot_y", ...box), number("Profundidad", "depth", -60, 80), check("Ocultar", "hidden")])
    + own + layers;
}

const guideNames = { anchor: "Anclaje", pivot: "Pivote", shoulder: "Hombro", connection: "Unión", left_wing: "Ala izquierda", right_wing: "Ala derecha" };
export function previewMarks({ grid, dark, points }) {
  const line = (path, stroke, opacity, width) => `<path d="${path}" stroke="${stroke}" stroke-opacity="${opacity}" stroke-width="${width}"/>`;
  const steps = Array.from({ length: CANVAS / 32 + 1 }, (_, i) => i * 32), middle = CANVAS / 2;
  return `<g class="eq-guias" pointer-events="none">${grid ? line(steps.map(at => `M${at} 0V${CANVAS}M0 ${at}H${CANVAS}`).join(""), dark ? "#fff" : "#000", .16, .6)
    + line(`M${middle} 0V${CANVAS}M0 ${middle}H${CANVAS}`, "#d6336c", .35, .8) : ""}${points.map(({ id, x, y }, i) =>
    `<circle cx="${x}" cy="${y}" r="4" fill="#fff" stroke="#d6336c" stroke-width="1.6"/>
      <text x="${x + 6}" y="${y - 5 + i * 3}" font-size="9" fill="#d6336c" stroke="#fff" stroke-width=".4" paint-order="stroke">${guideNames[id]}</text>`).join("")}</g>`;
}

export const emptyControls = status => `<p>${status === "loading" ? "Cargando…" : "Nada por aquí."}</p>`;
