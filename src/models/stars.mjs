// Stars of a topic: how many different questions of its bank the player has ever answered right.
// The stars never go down: the best ever is saved in `topicStars`.
import { askable } from "./content-model.mjs";
import { currentRules, neededFor } from "./game-rules.mjs";

export const questionsForStar = (total, n, { topicOneStarPercent, topicTwoStarPercent, topicThreeStarPercent } = currentRules()) =>
  neededFor(total, [topicOneStarPercent, topicTwoStarPercent, topicThreeStarPercent][n - 1]);

export function starsOf(successes, total) {
  if (!(total > 0)) return 0;
  return [3, 2, 1].find(n => successes >= questionsForStar(total, n)) ?? 0;
}

// Questions left for the next star; `null` with the 3 stars or without a bank.
export function missingForNext(successes, total, from = starsOf(successes, total)) {
  if (!(total > 0) || from >= 3) return null;
  return Math.max(0, questionsForStar(total, from + 1) - successes);
}

export function topicSuccesses(xpIds, topic) {
  const bank = new Set(askable(topic).map(question => question.id));
  return new Set([...xpIds ?? []].filter(id => bank.has(id))).size;
}

const savedStars = data => data.topicStars !== null && typeof data.topicStars === "object" && !Array.isArray(data.topicStars)
  ? data.topicStars : {};
const valid = n => Number.isInteger(n) && n >= 0 && n <= 3;

export function topicStarsOf(data, topic) {
  const successes = topicSuccesses(data.xpIds, topic);
  const total = askable(topic).length;
  const saved = savedStars(data)[topic.id];
  const stars = Math.max(valid(saved) ? saved : 0, starsOf(successes, total));
  return { stars, successes, total, missing: missingForNext(successes, total, stars) };
}

// Raises the saved best of each topic and returns the ones that went up.
export function recordStars(data, topics) {
  const uploads = [];
  for (const topic of topics) {
    const previous = savedStars(data)[topic.id];
    const from = valid(previous) ? previous : 0;
    const { stars } = topicStarsOf(data, topic);
    if (stars <= from) continue;
    if (savedStars(data) !== data.topicStars) data.topicStars = {};
    data.topicStars[topic.id] = stars;
    uploads.push({ topicId: topic.id, from, until: stars });
  }
  return uploads;
}
