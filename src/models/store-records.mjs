// An item of the store in the editor: what its form has, and what the database expects.
import { MAX_PRICE, validPrice } from "./store-model.mjs";

// The pictures of each kind of drawing, besides the icon.
export const kindLayers = {
  simple: [], layered: [{ role: "front" }, { role: "back", optional: true }], bag: [{ role: "body" }],
  wings: [{ role: "left" }, { role: "right" }], aura: [{ role: "base" }, { role: "particle", optional: true, several: true }]
};
export const awards = ["term_passed", "boss_beaten", "final_boss_beaten"];
export const newItem = slot => ({ slot_id: slot, kind: "simple", for_sale: true, price: 100, layers: [] });
export const imagesOf = (item, role) => (item.layers ?? []).filter(layer => layer.role === role).map(layer => layer.image);

// `typed`: the values of the form. `images`: role -> paths already uploaded ("icon" too); a missing role keeps what the item had.
export function itemRow(item, typed, images = {}) {
  const medal = typed.slot_id === "medal", earned = medal && awards.includes(typed.earned_by) ? typed.earned_by : null;
  const pixel = value => medal && value !== "" && value !== undefined ? Number(value) : null;
  return {
    ...(item.id ? { id: item.id, revision: item.revision } : {}),
    slot_id: typed.slot_id, name: typed.name.trim(), price: Number(typed.price), for_sale: !earned && Boolean(typed.for_sale), kind: typed.kind,
    icon: images.icon?.[0] ?? item.icon, earned_by: earned, subject_id: earned === "term_passed" ? typed.subject_id || null : null,
    number_x: pixel(typed.number_x), number_y: pixel(typed.number_y),
    layers: kindLayers[typed.kind].flatMap(({ role }) => (images[role] ?? imagesOf(item, role)).map(image => ({ role, image })))
  };
}
// The first thing that is wrong, or `null`. It is checked before uploading pictures: `chosen` are the roles with a new file.
export function itemProblem(item, row, chosen = []) {
  if (!row.name) return "name";
  if (!validPrice(row.price)) return "price";
  if (!item.icon && !chosen.includes("icon")) return "icon";
  if (row.earned_by === "term_passed" && !row.subject_id) return "subject";
  if ((row.number_x === null) !== (row.number_y === null)) return "number";
  return kindLayers[row.kind].some(({ role, optional }) => !optional && !chosen.includes(role) && !imagesOf(item, role).length) ? "layers" : null;
}
export const itemProblems = { name: "Escribe el nombre.", price: `El precio va de 1 a ${MAX_PRICE} de cobre.`, icon: "Elige el icono.", subject: "Elige la materia.",
  number: "Escribe las dos posiciones del número.", layers: "Faltan imágenes de ese dibujo." };
