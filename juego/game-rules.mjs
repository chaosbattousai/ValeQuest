// The rules of the game. They come from the database with the content; the entry module sets them before anything starts.

// Rules in force until 1.4.0. They stay here because attempts from then do not say which rules they were played with.
export const originalRules = Object.freeze({
  missionReward: 30, dailyReviewReward: 50, bossReward: 100, finalBossReward: 150, chosenTopicsPercent: 80,
  winPercent: 80, twoStarPercent: 90, threeStarPercent: 95, topicPercent: 80, questionsPerTopic: 3, maxQuestions: 60, maxReinforcements: 6,
  missionPassPercent: 80, topicOneStarPercent: 70, topicTwoStarPercent: 85, topicThreeStarPercent: 100, xpPerLevel: 100,
  masteryPercent: 80, priorityPercent: 60, reviewAfterDays: 7, retryAfterHours: 24
});

let active = originalRules;
export const setRules = rules => { active = rules; };
export const currentRules = () => active;

const camel = name => name.replace(/_([a-z])/gu, (_, letter) => letter.toUpperCase());
export const rulesFromRow = row => Object.fromEntries(Object.entries(row).map(([name, value]) => [camel(name), value]).filter(([name]) => Object.hasOwn(originalRules, name)));

// Right answers needed to reach a percentage.
export const neededFor = (total, percent) => Math.ceil(total * percent / 100);
export const reaches = (right, total, percent) => right * 100 >= total * percent;

// An attempt keeps the rules it started with: changing them later does not take away what was won.
const attemptFields = ["winPercent", "twoStarPercent", "threeStarPercent", "topicPercent", "maxQuestions", "maxReinforcements"];
export const rulesForAttempt = (rules = currentRules()) => Object.fromEntries(attemptFields.map(name => [name, rules[name]]));
// Before the second star rule existed, winning was enough for two stars.
export const rulesOf = attempt => attempt.rules ?? (attempt.reglasEstrellas === 2 ? originalRules : { ...originalRules, twoStarPercent: originalRules.winPercent });
export const validAttemptRules = rules => rules === undefined || (rules !== null && typeof rules === "object" && !Array.isArray(rules)
  && attemptFields.every(name => Number.isInteger(rules[name]) && rules[name] >= 0));

export const validPassPercent = percent => percent === undefined || (Number.isInteger(percent) && percent > 0 && percent <= 100);

export const levelOf = (xp, { xpPerLevel } = currentRules()) => ({ level: Math.floor(xp / xpPerLevel) + 1, progress: xp % xpPerLevel, needed: xpPerLevel });
