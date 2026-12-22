// What the store sells and what the pets can wear, built from the rows of the database.
import { levelKey } from "./item-fit.mjs";

export const MAX_PRICE = 1000000;
export const validPrice = price => Number.isInteger(price) && price >= 1 && price <= MAX_PRICE;
export const isImagePath = path => typeof path === "string" && /^[a-z0-9_/-]+\.png$/u.test(path);
export const petNames = { haru: "Haru", loki: "Loki" };

const isId = id => typeof id === "string" && /^[a-z0-9-]+$/u.test(id);
const unique = rows => new Set(rows.map(({ id }) => id)).size === rows.length;
// A copy saved in the device can be broken: with a wrong one the store is loaded again.
export function isStore(store) {
  if (store?.schema !== 1 || ![store.slots, store.items, store.fits].every(Array.isArray)) return false;
  const slots = new Set(store.slots.map(({ id }) => id));
  return unique(store.slots) && unique(store.items) && store.items.every(item => isId(item.id) && typeof item.name === "string" && slots.has(item.slot_id)
      && validPrice(item.price) && typeof item.for_sale === "boolean" && isImagePath(item.icon)
      && Array.isArray(item.layers) && item.layers.every(({ role, image }) => typeof role === "string" && isImagePath(image)))
    && store.fits.every(fit => fit && isId(fit.item_id ?? fit.slot_id) && Array.isArray(fit.layers));
}

function layersOf({ kind, icon, layers }) {
  if (kind === "simple") return { front: icon };
  const result = {};
  for (const { role, image } of layers) role === "particle" ? (result.particle ??= []).push(image) : result[role] = image;
  return result;
}
export const fitsByLevel = rows => new Map(rows.map(row => [levelKey(row), row]));
// Every item carries the fits of its slot and its own, so whoever draws it needs nothing else.
export function buildStore({ slots, items, fits }) {
  return {
    slots: slots.map(({ id, name }) => ({ id, name })),
    items: items.map(row => ({ id: row.id, name: row.name, slot: row.slot_id, price: row.price, forSale: row.for_sale, kind: row.kind, icon: row.icon, layers: layersOf(row),
      earnedBy: row.earned_by ?? null, subject: row.subject_id ?? null, numberAt: row.number_x === undefined || row.number_x === null ? null : [row.number_x, row.number_y],
      fits: fitsByLevel(fits.filter(fit => fit.slot_id === row.slot_id || fit.item_id === row.id)) }))
  };
}
export const emptyStore = { slots: [], items: [] };

// Medals are shown, not worn.
export const isWorn = item => Boolean(item) && item.slot !== "medal";
export const medalGroup = ({ earnedBy }) => !earnedBy ? "bought" : earnedBy === "term_passed" ? "subject" : "special";

// Prices ----------------------------------------------------------------------------------------------------
// From coins of copper (1), silver (10) or gold (100) to copper; `null` when it is not a price.
export function inCopper(amount, unit) {
  const price = typeof amount === "number" ? amount * unit : NaN;
  return validPrice(price) ? price : null;
}
// `drafts`: Map from id to the new price. What has to be saved, with the revision that was read.
export const priceChanges = (rows, drafts) => rows.filter(({ id, price }) => validPrice(drafts.get(id)) && drafts.get(id) !== price)
  .map(({ id, revision }) => ({ id, revision, price: drafts.get(id) }));
export const samePrice = (rows, slot, price) => new Map(rows.filter(row => row.slot_id === slot && row.for_sale).map(({ id }) => [id, price]));
