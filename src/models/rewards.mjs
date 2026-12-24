// The balance is counted in copper: 1 for each rewarded question (xpIds) plus the study bonuses.
// Each bonus has an identifier for its period or its achievement: that is its limit.
// Copper: right answers. Silver: constancy (daily review, mission passed). Gold: great victories (Golem, Dragon).
import { currentRules, reaches, rulesOf } from "./game-rules.mjs";
import { bossResult } from "./boss-rules.mjs";

// Version 2: from a single coin to copper, silver and gold. Right answers keep their value (1 copper)
// and the bonuses of the review and the Dragon are valued again (×10: 5 and 15 before, 50 and 150 copper now).
export const ECONOMY_VERSION = 2;
export function migrateEconomy(data) {
  if (!data || typeof data !== "object" || (data.economy ?? 1) >= ECONOMY_VERSION) return data;
  const rewards = Array.isArray(data.rewards)
    ? data.rewards.map(reward => /^(review|dragon):/u.test(reward?.id) ? { ...reward, count: reward.count * 10 } : reward) : data.rewards;
  return { ...data, ...(rewards === undefined ? {} : { rewards }), economy: ECONOMY_VERSION };
}

const two = n => String(n).padStart(2, "0");
const day = date => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
// A week is identified by its Monday, in local time.
const week = date => day(new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay() + 6) % 7));

export const totalCoins = data => (data.xpIds?.length ?? 0)
  + (data.rewards ?? []).reduce((sum, reward) => sum + reward.count, 0)
  + (data.coinAdjustments ?? []).reduce((sum, adjustment) => sum + adjustment.count, 0);

export const validCoinAdjustments = list => Array.isArray(list)
  && new Set(list.map(adjustment => adjustment?.id)).size === list.length
  && list.every(adjustment => typeof adjustment?.id === "string" && Number.isSafeInteger(adjustment.count)
    && adjustment.count > 0 && typeof adjustment.reason === "string" && Number.isSafeInteger(adjustment.moment));

function grant(data, id, count, moment) {
  const list = data.rewards ??= [];
  if (list.some(reward => reward.id === id)) return 0;
  list.push({ id, count, moment });
  return count;
}

// One spaced review rewarded each day.
export const rewardReview = (data, now = Date.now()) =>
  grant(data, `review:${day(new Date(now))}`, currentRules().dailyReviewReward, now);

// One passed Dragon rewarded for each subject and week.
export function rewardDragon(data, subjectId, attempt, now = Date.now()) {
  const rightCount = attempt.questions.filter(p => p.correct).length;
  if (!reaches(rightCount, attempt.questions.length, rulesOf(attempt).winPercent)) return 0;
  return grant(data, `dragon:${subjectId}:${week(new Date(now))}`, currentRules().finalBossReward, now);
}

// Right answers of a fight that had already given a coin (repeated questions) pay 1 copper at the end.
// One reward per attempt: its identifier is the closing date, so syncing or repeating does not duplicate it.
export const rewardRepeats = (data, attempt, now = Date.now()) => attempt.repeatedCopper > 0
  ? grant(data, `fight:${attempt.date}`, attempt.repeatedCopper, now) : 0;

// Once per mission: the first time it is passed (silver). Once per term: the first victory against its Golem (gold).
export const rewardMission = (data, topicId, now = Date.now()) => grant(data, `mission:${topicId}`, currentRules().missionReward, now);
// The whole Golem pays what is left up to the full reward: what the chosen topics of that term already paid is taken off.
export function rewardGolem(data, termId, now = Date.now()) {
  const claimed = (data.rewards ?? []).filter(reward => reward.id.startsWith(`golem-topic:${termId}:`))
    .reduce((sum, reward) => sum + reward.count, 0);
  const rest = currentRules().bossReward - claimed;
  return rest > 0 ? grant(data, `golem:${termId}`, rest, now) : 0;
}

// Golem of chosen topics: each topic pays a part of the full reward (rounded down), only once.
export const goldPerTopic = (topicTotal, { bossReward, chosenTopicsPercent } = currentRules()) =>
  topicTotal > 0 ? Math.floor(chosenTopicsPercent * bossReward / 100 / topicTotal) : 0;

// It pays nothing when the whole Golem of that term was already collected.
export function rewardChosenGolem(data, termId, chosenTopics, topicTotal, now = Date.now()) {
  if ((data.rewards ?? []).some(reward => reward.id === `golem:${termId}`)) return 0;
  const part = goldPerTopic(topicTotal);
  if (!part) return 0;
  return chosenTopics.reduce((sum, topicId) => sum + grant(data, `golem-topic:${termId}:${topicId}`, part, now), 0);
}

// Goes through the victories against the Golem of a term in order and returns the new rewards. Repeating it duplicates nothing.
// `topics` is the list of topic ids of the term (or just how many there are); with the list, chosen topics of other terms do not pay.
export function rewardGolems(data, termId, topics, exams, now = Date.now()) {
  const ids = Array.isArray(topics) ? topics : null;
  const topicTotal = ids ? ids.length : topics;
  const before = (data.rewards ?? []).length;
  for (const attempt of exams ?? []) {
    if (!attempt.fight || !attempt.selection?.includes(termId) || !bossResult(attempt).victory) continue;
    if (attempt.chosenTopics === undefined) rewardGolem(data, termId, now);
    else if (Array.isArray(attempt.chosenTopics)) {
      const own = ids ? attempt.chosenTopics.filter(id => ids.includes(id)) : attempt.chosenTopics;
      rewardChosenGolem(data, termId, [...new Set(own)], topicTotal, now);
    }
  }
  return (data.rewards ?? []).slice(before).map(({ id, count }) => ({ id, count }));
}

export const validRewards = list => Array.isArray(list)
  && new Set(list.map(p => p?.id)).size === list.length
  && list.every(p => typeof p?.id === "string" && Number.isInteger(p.count) && p.count > 0 && Number.isSafeInteger(p.moment));
