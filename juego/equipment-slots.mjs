// The places where a pet wears things. Saved games still use the old Spanish names; the saved game changes in its own migration.
export const savedSlots = { aura: "aura", wings: "alas", backpack: "mochila", head: "cabeza", neck: "cuello", medal: "medalla", shield: "escudo" };
export const slotKey = (pet, slot) => `${pet}-${savedSlots[slot]}`;
