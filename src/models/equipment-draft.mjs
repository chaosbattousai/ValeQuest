// Changes to how things fit that are not saved yet: Map from level key to its new row, or `null` to go back to what it inherits.
import { levelKey } from "./item-fit.mjs";

// Where a change applies: the item or its whole category, in this pose of this pet or always.
export function levelFor(scope, item, pet, pose) {
  const [owner, everywhere] = scope.split("-");
  return { ...(owner === "item" ? { item_id: item.id } : { slot_id: item.slot }), ...(everywhere ? {} : { pet, pose }) };
}
export function withDraft(rows, draft) {
  const fits = new Map(rows.map(row => [levelKey(row), row]));
  for (const [key, row] of draft) if (row) fits.set(key, row); else fits.delete(key);
  return fits;
}

// A field is a column ("x") or a column of a layer ("layers.front.x").
const layerField = field => /^layers\.(\w+)\.(\w+)$/u.exec(field)?.slice(1);
export function valueOf(fit, field) {
  const [role, name] = layerField(field) ?? [];
  return role ? fit.layers[role]?.[name] : fit[field];
}
export function withValue(row, level, field, value) {
  const [role, name] = layerField(field) ?? [], base = row ?? { ...level, layers: [] };
  if (!role) return { ...base, [field]: value };
  const layer = base.layers.find(item => item.role === role) ?? { role };
  return { ...base, layers: [...base.layers.filter(item => item.role !== role), { ...layer, [name]: value }] };
}
// The values of a level put on another one.
export function copyTo({ id, revision, slot_id, item_id, pet, pose, ...values }, level) {
  return { ...structuredClone(values), ...level };
}
export function changesToSave(rows, draft) {
  const saved = new Map(rows.map(row => [levelKey(row), row]));
  return [...draft].flatMap(([key, row]) => {
    const before = saved.get(key), revision = before ? { revision: before.revision } : {};
    if (row) return [{ ...copyTo(row, {}), ...levelOf(row), ...revision }];
    return before ? [{ ...levelOf(before), ...revision, remove: true }] : [];
  });
}
const levelOf = ({ slot_id, item_id, pet, pose }) => ({ ...(item_id ? { item_id } : { slot_id }), ...(pet ? { pet, pose } : {}) });

// A file with every fit, to take them to another environment.
const format = "valequest-fits";
export const fitsFile = fits => ({ format, version: 1, fits: [...fits.values()].map(row => copyTo(row, levelOf(row))) });
export function readFitsFile(file, items, slots) {
  if (file?.format !== format || file.version !== 1 || !Array.isArray(file.fits)) return null;
  const known = new Set([...items.map(({ id }) => `item:${id}`), ...slots.map(({ id }) => `slot:${id}`)]);
  const valid = file.fits.every(row => row && Array.isArray(row.layers) && known.has(levelKey({ slot_id: row.slot_id, item_id: row.item_id })));
  return valid ? new Map(file.fits.map(row => [levelKey(row), row])) : null;
}
