// Coins with markup, for the balance and the prices.
import { splitCoins } from "../models/coins.mjs";

// Balance: always the three coins, «3 oro 4 plata 7 cobre».
export function coinsBadge(copper) {
  const { gold, silver, copper: rest } = splitCoins(copper);
  return `<strong>${gold}</strong> <span>oro</span> <strong>${silver}</strong> <span>plata</span> <strong>${rest}</strong> <span>cobre</span>`;
}

// Price: only the coins that are paid, «1 oro 5 plata».
export function priceBadge(copper) {
  const { gold, silver, copper: rest } = splitCoins(copper);
  const parts = [[gold, "oro"], [silver, "plata"], [rest, "cobre"]].filter(([count]) => count > 0);
  return (parts.length ? parts : [[0, "cobre"]]).map(([count, metal]) => `<strong>${count}</strong> <span>${metal}</span>`).join(" ");
}
