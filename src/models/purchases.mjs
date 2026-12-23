import { slotIds, slotKey } from "./equipment-slots.mjs";
import { totalCoins } from "./rewards.mjs";

export const storeBalance = data => totalCoins(data)
  - (data.purchases ?? []).reduce((total, purchase) => total + purchase.price, 0);

export const hasAccessory = (data, id) => (data.purchases ?? []).some(purchase => purchase.accessory === id);

const validId = id => typeof id === "string" && /^[a-z0-9-]+$/u.test(id);

export function validPurchases(data) {
  const purchases = data.purchases === undefined ? [] : data.purchases;
  return Array.isArray(purchases) && new Set(purchases.map(c => c?.id)).size === purchases.length
    && new Set(purchases.map(c => c?.accessory)).size === purchases.length
    && purchases.every(c => validId(c?.id) && validId(c.accessory) && Number.isSafeInteger(c.price) && c.price > 0
      && Number.isSafeInteger(c.moment) && c.moment >= 0)
    && storeBalance(data) >= 0;
}

export function purchaseFor(data, accessory, id, moment) {
  if (!accessory || hasAccessory(data, accessory.id) || storeBalance(data) < accessory.price) return null;
  return { id, accessory: accessory.id, price: accessory.price, moment };
}

export function mergePurchases(data, locales = [], remote = []) {
  const purchases = [...remote];
  const items = new Set(purchases.map(c => c.accessory));
  const operations = new Set(purchases.map(c => c.id));
  let balance = storeBalance({ ...data, purchases });
  for (const purchase of locales) {
    if (items.has(purchase.accessory) || operations.has(purchase.id) || purchase.price > balance) continue;
    balance -= purchase.price;
    items.add(purchase.accessory);
    operations.add(purchase.id);
    purchases.push(purchase);
  }
  return purchases;
}

export const equipmentPets = ["haru", "loki"];
const equipmentKeys = equipmentPets.flatMap(pet => slotIds.map(slot => slotKey(pet, slot)));

// What a pet wears: slot -> item id, or `null`.
export function outfitOf(data, pet) {
  const worn = data.preferences.storeEquipment;
  return Object.fromEntries(slotIds.map(slot => {
    const id = worn?.[slotKey(pet, slot)]?.id;
    return [slot, hasAccessory(data, id) ? id : null];
  }));
}

export function validEquipment(data) {
  const equipment = data.preferences.storeEquipment;
  if (equipment === undefined) return true;
  return equipment && typeof equipment === "object" && !Array.isArray(equipment) && Object.entries(equipment).every(([key, record]) =>
    equipmentKeys.includes(key) && record && Number.isSafeInteger(record.moment) && record.moment >= 0
    && (record.id === null || hasAccessory(data, record.id)));
}

export function mergeEquipment(data, local = {}, remote = {}) {
  return Object.fromEntries(equipmentKeys.flatMap(key => {
    const a = local[key], b = remote[key];
    const chosen = (a?.moment ?? -1) >= (b?.moment ?? -1) ? a : b;
    if (!chosen) return [];
    return [[key, hasAccessory(data, chosen.id) ? chosen : { ...chosen, id: null }]];
  }));
}

// Purchases made here that the merged game no longer has.
export const undonePurchases = (local, merged) => (local.purchases ?? []).filter(purchase => !hasAccessory(merged, purchase.accessory));
