// How an item sits on a pet: which values apply and where they place it. Pure geometry; pet-view.mjs draws it.
// Measures are in the 384 x 384 drawing of the pets; every item is drawn in a 96 x 96 box.
export const CANVAS = 384;
export const BOX = 96;

// From back to front. Everything below 0 goes behind the pet.
export const DEPTH = Object.freeze({
  backAura: -50, wings: -40, backLayer: -20, pet: 0, strap: 10, bag: 20, shield: 30, neck: 40, head: 50, frontAura: 60
});
const roleDepth = { back: DEPTH.backLayer, left: DEPTH.wings, right: DEPTH.wings };
const ground = [192, 324, 1, 0];

// What the drawing uses while nobody adjusts it. The adjustments are rows of store_fits, with the same names.
const place = (anchor, values) => ({ anchor, x: 0, y: 0, scale: 1, rotation: 0, flipped: false, follows_scale: false, follows_turn: false, pivot_x: 48, pivot_y: 48, ...values });
const slotDefaults = {
  head: place("cabeza", { pivot_y: 70, follows_scale: true, follows_turn: true, depth: DEPTH.head }),
  neck: place("cuello", { pivot_y: 24, scale: 1.6, follows_scale: true, follows_turn: true, depth: DEPTH.neck }),
  backpack: place("cuello", { x: -72, y: 48, rotation: -6, depth: DEPTH.bag }),
  shield: place("cuello", { x: 28, y: 52, scale: .95, rotation: 6, depth: DEPTH.shield }),
  wings: place("cuello", { x: -42, y: 6, scale: 2.3, depth: DEPTH.wings }),
  medal: place("cuello", { x: 5, y: 37, scale: .37, follows_turn: true, depth: DEPTH.bag }),
  aura: place("ground", { pivot_y: 70, scale: 3.1, depth: DEPTH.backAura })
};
const kindDefaults = {
  aura: { particle_count: 4, particle_opacity: .85, particle_speed: 1, particle_size: 12 },
  bag: { connection_x: 56, connection_y: 12, shoulder_x: 40, shoulder_y: -4, strap_curve: .32, strap_width: 6,
    strap_color: "#7a5230", strap_edge_color: "#3a2412", buckle_position: .55, buckle_size: 7, buckle_color: "#d9b45a" },
  wings: { wing_spread: 14, left_wing_pivot_x: 52, left_wing_pivot_y: 58, right_wing_pivot_x: 44, right_wing_pivot_y: 58,
    left_wing_x: 0, left_wing_y: 0, left_wing_rotation: 0, right_wing_x: 0, right_wing_y: 0, right_wing_rotation: 0 }
};
// Hidden is not taken off: it comes back in the next pose.
const hiddenAsleep = new Set(["neck", "backpack", "wings", "shield"]);

// Levels ----------------------------------------------------------------------------------------------------
// A level is a slot or an item, in general or in one pose of one pet.
export const levelKey = ({ slot_id: slot, item_id: item, pet, pose }) => `${item ? `item:${item}` : `slot:${slot}`}${pet ? `|${pet}|${pose}` : ""}`;
const poseOfFit = pose => pose === "blink" ? "idle" : pose;
const isLevel = name => ["id", "slot_id", "item_id", "pet", "pose", "revision", "layers"].includes(name);

function apply(fit, level) {
  if (!level) return fit;
  const layers = { ...fit.layers };
  for (const { role, ...values } of level.layers ?? []) layers[role] = { ...layers[role], ...values };
  return { ...fit, ...Object.fromEntries(Object.entries(level).filter(([name, value]) => !isLevel(name) && value !== null && value !== undefined)), layers };
}
// `fits`: Map from level key to its row. From the general to the particular.
export function fitOf(item, pet, pose, fits = item.fits) {
  const at = poseOfFit(pose), { slot, id } = item, find = level => fits?.get(levelKey(level));
  return [find({ slot_id: slot }), find({ slot_id: slot, pet, pose: at }), find({ item_id: id }), find({ item_id: id, pet, pose: at })]
    .reduce(apply, { ...slotDefaults[slot], ...kindDefaults[item.kind], ...(at === "sleep" && hiddenAsleep.has(slot) ? { hidden: true } : {}), layers: {} });
}
export const layerDepth = (fit, role) => fit.layers[role]?.depth ?? (role === "strap" ? DEPTH.strap : roleDepth[role] ?? fit.depth);

// Places ----------------------------------------------------------------------------------------------------
export const round = value => Math.round(value * 100) / 100;
export const neckOf = (pet, pose) => pet.anclajes?.[poseOfFit(pose)]?.cuello ?? null;
export function anchorOf(pet, pose, fit) {
  if (fit.anchor !== "ground") return pet.anclajes?.[poseOfFit(pose)]?.[fit.anchor] ?? null;
  return pose === "sleep" ? [ground[0], ground[1] - 18, ground[2], ground[3]] : ground;
}
// Puts the box of the item on the drawing: the SVG transform, and where a point of the box ends up.
export function placement(fit, [anchorX, anchorY, anchorScale, anchorTurn]) {
  const scale = (fit.follows_scale ? anchorScale : 1) * fit.scale, turn = (fit.follows_turn ? anchorTurn : 0) + fit.rotation;
  const x = anchorX + fit.x, y = anchorY + fit.y, { pivot_x: pivotX, pivot_y: pivotY } = fit;
  const scaleX = scale * (fit.width ?? 1) * (fit.flipped ? -1 : 1), scaleY = scale * (fit.height ?? 1);
  const angle = turn * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  return {
    transform: `translate(${round(x)} ${round(y)}) rotate(${round(turn)}) scale(${round(scaleX)} ${round(scaleY)}) translate(${-pivotX} ${-pivotY})`,
    pointAt(boxX, boxY) {
      const dx = (boxX - pivotX) * scaleX, dy = (boxY - pivotY) * scaleY;
      return [x + dx * cos - dy * sin, y + dx * sin + dy * cos];
    }
  };
}

// The strap is a curve from the shoulder to the bag. The buckle sits on it, turned like the curve at that point.
export function strapPath(fit, [startX, startY], [endX, endY]) {
  const dx = endX - startX, dy = endY - startY, length = Math.hypot(dx, dy) || 1;
  let normalX = -dy / length, normalY = dx / length;
  if (normalY < 0) { normalX = -normalX; normalY = -normalY; }
  const bend = fit.strap_curve * length, middleX = (startX + endX) / 2 + normalX * bend, middleY = (startY + endY) / 2 + normalY * bend;
  const t = Math.min(1, Math.max(0, fit.buckle_position)), u = 1 - t;
  return {
    line: `M${round(startX)} ${round(startY)}Q${round(middleX)} ${round(middleY)} ${round(endX)} ${round(endY)}`,
    width: Math.max(1, fit.strap_width),
    buckle: { x: u * u * startX + 2 * u * t * middleX + t * t * endX, y: u * u * startY + 2 * u * t * middleY + t * t * endY,
      turn: Math.atan2(2 * u * (middleY - startY) + 2 * t * (endY - middleY), 2 * u * (middleX - startX) + 2 * t * (endX - middleX)) * 180 / Math.PI }
  };
}
export const shoulderOf = (fit, neck) => [neck[0] + fit.shoulder_x, neck[1] + fit.shoulder_y];

// What the editor marks on the drawing.
export function guidePoints(item, pet, pose, fits) {
  const fit = fitOf(item, pet.character, pose, fits), anchor = anchorOf(pet, pose, fit);
  if (!anchor) return [];
  const { pointAt } = placement(fit, anchor), neck = neckOf(pet, pose);
  return [["anchor", [anchor[0], anchor[1]]], ["pivot", pointAt(fit.pivot_x, fit.pivot_y)],
    ...(item.kind === "bag" && neck ? [["shoulder", shoulderOf(fit, neck)], ["connection", pointAt(fit.connection_x, fit.connection_y)]] : []),
    ...(item.kind === "wings" ? [["left_wing", pointAt(fit.left_wing_pivot_x, fit.left_wing_pivot_y)], ["right_wing", pointAt(fit.right_wing_pivot_x, fit.right_wing_pivot_y)]] : [])
  ].map(([id, [x, y]]) => ({ id, x: round(x), y: round(y) }));
}
