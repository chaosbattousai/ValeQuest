// Draws a pet with what it wears.
import { escapar as e } from "./dialogs.mjs";
import { BOX, DEPTH, anchorOf, fitOf, layerDepth, neckOf, placement, round, shoulderOf, strapPath } from "../models/item-fit.mjs";
import { savedSlots } from "../models/equipment-slots.mjs";

// Where each particle of an aura floats, in its box.
const particlePlaces = [[10, 52], [84, 50], [20, 30], [76, 28], [30, 66], [66, 66]];
const picture = (path, box = `width="${BOX}" height="${BOX}"`) => `<image data-imagen-tienda="${e(path)}" ${box}/>`;

function layerTransform({ x = 0, y = 0, rotation = 0, scale = 1 } = {}) {
  return x || y || rotation || scale !== 1 ? `translate(${x} ${y}) translate(48 48) rotate(${rotation}) scale(${scale}) translate(-48 -48)` : "";
}
const wing = (fit, side, turn) => `translate(${fit[`${side}_wing_x`]} ${fit[`${side}_wing_y`]}) rotate(${round(fit[`${side}_wing_rotation`] + turn * fit.wing_spread)} ${fit[`${side}_wing_pivot_x`]} ${fit[`${side}_wing_pivot_y`]})`;

function strap(item, fit, start, end) {
  const { line, width, buckle } = strapPath(fit, start, end), size = fit.buckle_size;
  return `<g data-correa="${e(item.id)}" fill="none" stroke-linecap="round">
    <path d="${line}" stroke="${e(fit.strap_edge_color)}" stroke-width="${width + 2.4}"/>
    <path d="${line}" stroke="${e(fit.strap_color)}" stroke-width="${width}"/>${size ? `<rect x="${-size / 2}" y="${-(width + 3) / 2}" width="${size}" height="${width + 3}" rx="1.6"
      transform="translate(${round(buckle.x)} ${round(buckle.y)}) rotate(${round(buckle.turn)})"
      fill="none" stroke="${e(fit.buckle_color)}" stroke-width="1.8"/>` : ""}</g>`;
}

// The layers of one item: [{ depth, svg }], not yet in order.
export function itemLayers(item, pet, pose, fits) {
  const fit = fitOf(item, pet.character, pose, fits), anchor = fit.hidden ? null : anchorOf(pet, pose, fit);
  if (!anchor) return [];
  const { transform, pointAt } = placement(fit, anchor), drawn = [];
  const visible = role => fit.layers[role]?.visible !== false;
  const wrap = (role, content) => `<g data-capa-accesorio="${e(item.id)}" data-rol="${role}" transform="${transform}">${content}</g>`;
  const layer = (role, path, moved = layerTransform(fit.layers[role])) => {
    if (path && visible(role)) drawn.push({ depth: layerDepth(fit, role), svg: wrap(role, moved ? `<g transform="${moved}">${picture(path)}</g>` : picture(path)) });
  };
  const { layers } = item;
  if (item.kind === "wings") {
    layer("left", layers.left, wing(fit, "left", 1));
    layer("right", layers.right, wing(fit, "right", -1));
  } else if (item.kind === "bag") {
    const neck = neckOf(pet, pose);
    if (neck && visible("strap")) drawn.push({ depth: layerDepth(fit, "strap"), svg: strap(item, fit, shoulderOf(fit, neck), pointAt(fit.connection_x, fit.connection_y)) });
    layer("body", layers.body);
  } else if (item.kind === "aura") {
    layer("base", layers.base);
    // Soft particles around the circle, some behind the pet and some in front. CSS stops them with reduced motion.
    const count = layers.particle ? Math.min(particlePlaces.length, Math.round(fit.particle_count)) : 0;
    const seconds = round(6 / Math.max(.1, fit.particle_speed)), size = fit.particle_size;
    for (let i = 0; i < count; i++) {
      const [x, y] = particlePlaces[i];
      drawn.push({ depth: i % 2 ? DEPTH.frontAura : DEPTH.backAura + 1,
        svg: wrap("particula", `<g class="aura-particula" style="--dur:${seconds}s;--retraso:${round(-i * seconds / 5)}s;opacity:${fit.particle_opacity}">
            ${picture(layers.particle[i % layers.particle.length], `x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}"`)}</g>`) });
    }
  } else {
    layer("back", layers.back);
    layer("front", layers.front);
  }
  return drawn;
}

// What is behind the pet and what is in front of it. `outfit`: slot -> item id.
export function outfitLayers(pet, pose, outfit, items, fits) {
  const layers = Object.keys(savedSlots).filter(slot => slot !== "medal").flatMap(slot => {
    const item = outfit?.[slot] && items.find(({ id, slot: own }) => id === outfit[slot] && own === slot);
    return item ? itemLayers(item, pet, pose, fits) : [];
  }).sort((a, b) => a.depth - b.depth);
  const draw = behind => layers.filter(({ depth }) => depth < DEPTH.pet === behind).map(({ svg }) => svg).join("");
  return { behind: draw(true), front: draw(false) };
}

export function petPortrait(pet, pose, outfit, items, { alt = "", className = "", id = "", align = "xMidYMid", fits } = {}) {
  const { width, height } = pet, { behind, front } = outfitLayers(pet, pose, outfit, items, fits);
  return `<svg ${id ? `id="${id}"` : ""} class="retrato-mascota ${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="${align} meet"
    data-mascota="${pet.character}" data-pose-mascota="${pose}"
    ${alt ? `role="img" aria-label="${e(alt)}"` : 'aria-hidden="true"'}>
    <g class="capas-mascota-fondo">${behind}</g>
    <image class="sprite-mascota" href="${pet.states[pose].src}" width="${width}" height="${height}"/>
    <g class="capas-mascota">${front}</g>
  </svg>`;
}
