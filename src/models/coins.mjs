// Tres monedas: 10 de cobre = 1 de plata y 10 de plata = 1 de oro (100 de cobre = 1 de oro).
// What is saved is always a whole number of copper (a right answer = 1 copper), like cents; the screens
// show it split and the store prices are in copper too, so nobody converts by hand.
export const COPPER_PER_SILVER = 10;
export const SILVER_PER_GOLD = 10;
export const COPPER_PER_GOLD = COPPER_PER_SILVER * SILVER_PER_GOLD;

export function splitCoins(copper) {
  const total = Math.max(0, Math.floor(copper));
  return { gold: Math.floor(total / COPPER_PER_GOLD), silver: Math.floor(total % COPPER_PER_GOLD / COPPER_PER_SILVER), copper: total % COPPER_PER_SILVER };
}

const unit = (count, metal) => `${count} ${count === 1 ? "moneda" : "monedas"} de ${metal}`;

// «2 monedas de oro, 5 de plata y 3 de cobre»; only the coins there are get a name.
export function coinsText(copper) {
  const { gold, silver, copper: rest } = splitCoins(copper);
  const parts = [[gold, "oro"], [silver, "plata"], [rest, "cobre"]].filter(([count]) => count > 0);
  if (!parts.length) return unit(0, "cobre");
  const phrases = parts.map(([count, metal], i) => i === 0 ? unit(count, metal) : `${count} de ${metal}`);
  return phrases.length === 1 ? phrases[0] : `${phrases.slice(0, -1).join(", ")} y ${phrases.at(-1)}`;
}

// Short plain text for the panels: «3 oro 4 plata 7 cobre».
export const coinsSummary = copper => { const { gold, silver, copper: rest } = splitCoins(copper); return `${gold} oro ${silver} plata ${rest} cobre`; };
