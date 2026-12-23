// The medals the player chooses to show (up to 3). Only pure rules: saving and drawing live in other modules.
export const MAX_DISPLAYED = 3;

// Stable key of a medal: `id`, `id#n` when it is won once per term, or `id#subject:n` when it also depends on the subject (Golem).
export const medalKey = (id, number, world) => number ? (world ? `${id}#${world}:${number}` : `${id}#${number}`) : id;

// Leaves only the medals that are owned, once each, in the chosen order and up to the limit.
export function normalizeDisplayed(list, owned) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list)].filter(key => typeof key === "string" && owned.has(key)).slice(0, MAX_DISPLAYED);
}

// Chooses or removes a medal. `full` says that no other fits without removing one.
export function toggleDisplayedMedal(list, key, owned) {
  const current = normalizeDisplayed(list, owned);
  if (current.includes(key)) return { list: current.filter(c => c !== key), full: false };
  if (!owned.has(key)) return { list: current, full: false };
  if (current.length >= MAX_DISPLAYED) return { list: current, full: true };
  return { list: [...current, key], full: false };
}

// What the medal case shows: bought medals and the ones that are won (already or not yet).
// A medal of a term is there once per term won; each piece has its own stable key.
export function medalPieces(bought, awards = [], items = []) {
  const won = awards.flatMap(award => {
    const medal = items.find(item => item.id === award.id);
    // One bought before they stopped being sold stays, although it is not won yet.
    if (!medal || (award.times === 0 && bought.some(item => item.id === award.id))) return [];
    if (!award.won) return [{ medal, award }];
    // Without any term won, the first one is shown in grey.
    return (award.won.length ? award.won : [{ number: 1 }]).map(({ number, text, subject }) => ({ medal, award, number, text, subject }));
  });
  return [...bought.filter(item => !won.some(({ medal }) => medal.id === item.id)).map(medal => ({ medal })), ...won]
    .map(piece => ({ ...piece, key: medalKey(piece.medal.id, piece.number, piece.subject), owned: !piece.award || piece.award.times > 0 }));
}
