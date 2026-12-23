// Silver and gold, rewards for repeated answers and ending the fight early once 80 % is certain.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COPPER_PER_GOLD, splitCoins, coinsText, coinsSummary } from "../src/models/coins.mjs";
import { priceBadge } from "../src/views/coins-view.mjs";
import { originalRules } from "../src/models/game-rules.mjs";
import { migrateEconomy, totalCoins, rewardGolem, rewardMission, rewardRepeats, ECONOMY_VERSION } from "../src/models/rewards.mjs";
import { mergeGames } from "../src/models/game-merge.mjs";
import { purchaseFor, storeBalance } from "../src/models/purchases.mjs";
import { closeByVictory, victorySecured, bossResult, bossShield, initialLives, remainingLives } from "../src/models/boss-rules.mjs";
import { heartsLabel, heartFill } from "../src/views/battle-scene.mjs";

test("10 de cobre = 1 de plata, 10 de plata = 1 de oro y los textos concuerdan", () => {
  assert.equal(COPPER_PER_GOLD, 100);
  assert.deepEqual(splitCoins(0), { gold: 0, silver: 0, copper: 0 });
  assert.deepEqual(splitCoins(137), { gold: 1, silver: 3, copper: 7 });
  assert.deepEqual(splitCoins(1999), { gold: 19, silver: 9, copper: 9 });
  assert.equal(coinsText(1), "1 moneda de cobre");
  assert.equal(coinsText(0), "0 monedas de cobre");
  assert.equal(coinsText(50), "5 monedas de plata");
  assert.equal(coinsText(300), "3 monedas de oro");
  assert.equal(coinsText(150), "1 moneda de oro y 5 de plata");
  assert.equal(coinsText(237), "2 monedas de oro, 3 de plata y 7 de cobre");
  assert.equal(coinsSummary(137), "1 oro 3 plata 7 cobre");
  assert.match(priceBadge(150), /<strong>1<\/strong> <span>oro<\/span> <strong>5<\/strong> <span>plata<\/span>$/u);
});

test("el saldo guardado se cuenta en cobre: cada pregunta premiada vale 1", () => {
  const data = { xpIds: Array.from({ length: 137 }, (_, i) => `p${i}`), rewards: [], purchases: [] };
  assert.equal(totalCoins(data), 137);
  assert.equal(coinsText(storeBalance(data)), "1 moneda de oro, 3 de plata y 7 de cobre");
});

test("la tienda cobra el precio en cobre y el cambio sale solo", () => {
  const data = { xpIds: Array.from({ length: 180 }, (_, i) => `p${i}`), rewards: [], purchases: [{ id: "old", accessory: "old", price: 20, moment: 1 }] };
  assert.equal(storeBalance(data), 160);
  assert.equal(purchaseFor({ ...data, xpIds: data.xpIds.slice(0, 120) }, { id: "medal", price: 150 }, "c1", 5), null, "no alcanza");
  const purchase = purchaseFor(data, { id: "medal", price: 150 }, "c1", 5);
  assert.deepEqual(purchase, { id: "c1", accessory: "medal", price: 150, moment: 5 });
  assert.equal(coinsText(storeBalance({ ...data, purchases: [...data.purchases, purchase] })), "1 moneda de plata", "160 - 150 = 10 de cobre = 1 de plata");
});

test("migración de economía: aciertos y compras igual, repaso y Dragón valorados ×10, una sola vez", () => {
  const old = { version: 2, xpIds: ["a", "b"], rewards: [{ id: "review:2026-12-01", count: 5, moment: 1 }, { id: "dragon:sociales:2026-11-30", count: 15, moment: 2 },
    { id: "fight:x", count: 3, moment: 3 }], purchases: [{ id: "c", accessory: "z", price: 20, moment: 4 }], coinAdjustments: [{ id: "r", count: 7, reason: "m", moment: 5 }] };
  const fresh = migrateEconomy(old);
  assert.equal(fresh.economy, ECONOMY_VERSION);
  assert.deepEqual(fresh.rewards.map(p => p.count), [50, 150, 3]);
  assert.deepEqual(fresh.purchases, old.purchases);
  assert.deepEqual(fresh.coinAdjustments, old.coinAdjustments);
  assert.equal(old.rewards[0].count, 5, "no modifica el original");
  assert.deepEqual(migrateEconomy(fresh), fresh, "migrar dos veces no multiplica otra vez");
  assert.equal(totalCoins(fresh), 2 + 50 + 150 + 3 + 7);
  assert.deepEqual(migrateEconomy({ version: 2 }).economy, ECONOMY_VERSION, "sin premios también queda marcado");
});

test("fusionar un lado migrado con otro sin migrar no duplica ni pierde premios", () => {
  const withoutMigrate = { version: 2, xpIds: [], rewards: [{ id: "review:2026-12-01", count: 5, moment: 1 }], missions: {}, history: {}, exams: [] };
  const migrated = migrateEconomy({ ...withoutMigrate, rewards: [{ id: "review:2026-12-01", count: 5, moment: 1 }, { id: "review:2026-12-02", count: 5, moment: 2 }] });
  const joined = mergeGames(withoutMigrate, migrated);
  assert.deepEqual(joined.rewards.map(p => [p.id, p.count]).sort(), [["review:2026-12-01", 50], ["review:2026-12-02", 100 / 2]].sort());
});

test("premios por logros: misión superada (plata) y Gólem (oro) una sola vez por identificador", () => {
  const data = { xpIds: [], rewards: [] };
  assert.equal(rewardMission(data, "tema-1", 1), 30);
  assert.equal(rewardMission(data, "tema-1", 2), 0, "la misión ya pagó");
  assert.equal(rewardMission(data, "tema-2", 3), 30);
  assert.equal(rewardGolem(data, "term1", 4), 100);
  assert.equal(rewardGolem(data, "term1", 5), 0);
  assert.equal(totalCoins(data), 160);
  assert.deepEqual([originalRules.dailyReviewReward, originalRules.finalBossReward], [50, 150]);
});

test("los aciertos repetidos del combate pagan 1 de cobre cada uno, una vez por intento", () => {
  const data = { xpIds: [], rewards: [] };
  const attempt = { date: "2026-12-04T10:00:00.000Z", repeatedCopper: 12 };
  assert.equal(rewardRepeats(data, attempt, 1), 12);
  assert.equal(rewardRepeats(data, attempt, 2), 0, "no se duplica al repetir el cierre");
  assert.equal(totalCoins(data), 12);
  assert.equal(rewardRepeats(data, { date: "x", repeatedCopper: 0 }, 3), 0);
});

const original = (correct, extra = {}) => ({ id: Math.random().toString(36), topicId: "t", correct, ...extra });
test("al asegurar el 80 % se puede terminar: gana, conserva lo respondido y no cuenta lo que falta", () => {
  const questions = Array.from({ length: 10 }, (_, i) => original(i < 8 ? true : null));
  const attempt = { lives: initialLives(questions), index: 8, questions, fight: true, starRules: 2 };
  assert.equal(bossShield(attempt).remaining, 0);
  assert.equal(victorySecured(attempt), true);
  closeByVictory(attempt);
  assert.equal(attempt.questions.length, 8);
  assert.equal(attempt.planned, 10);
  const result = bossResult(attempt);
  assert.equal(result.victory, true);
  assert.equal(result.total, 10);
  assert.equal(result.stars, 1, "terminar al 80 % no da más de una estrella");
});

test("la victoria aún no está asegurada con 7 de 10 y no existe sin corazones", () => {
  const questions = Array.from({ length: 10 }, (_, i) => original(i < 7 ? true : null));
  assert.equal(victorySecured({ lives: initialLives(questions), index: 7, questions }), false);
  assert.equal(victorySecured({ lives: 0, index: 8, questions: questions.map(p => ({ ...p, correct: true })) }), false);
});

test("se pierde justo cuando ya no se puede llegar al 80 %, sea cual sea el número de preguntas", () => {
  for (const n of [5, 10, 36, 60]) {
    const questions = Array.from({ length: n }, () => original(null));
    const lives = initialLives(questions), allowed = n - Math.ceil(n * .8);
    assert.equal(lives, allowed + 1, `${n}: corazones`);
    const errors = k => ({ lives, questions: questions.map((p, i) => ({ ...p, correct: i < k ? false : null })), index: k });
    assert.ok(remainingLives(errors(allowed)) > 0, `${n}: con ${allowed} errores todavía se puede ganar`);
    assert.equal(remainingLives(errors(allowed + 1)), 0, `${n}: con ${allowed + 1} errores ya no`);
  }
});

test("siempre hay 5 corazones: cada error vacía una fracción y el último se vacía al caer", () => {
  assert.equal(heartFill({ remaining: 8, total: 8 }), 5);
  assert.equal(heartFill({ remaining: 0, total: 8 }), 0);
  assert.equal(heartFill({ remaining: 4, total: 8 }), 2.5);
  assert.equal(heartFill({ remaining: 13, total: 13 }), 5, "con 60 preguntas también son 5");
  assert.equal(heartsLabel({ remaining: 7, total: 8 }), "Te quedan 4,4 de 5 corazones");
});
