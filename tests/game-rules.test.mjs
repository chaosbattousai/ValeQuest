// The rules of the game can be edited: what was already won stays won.
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { achievementGallery, medalAwards } from "../src/models/achievements.mjs";
import { currentRules, levelOf, neededFor, originalRules, reaches, rulesForAttempt, rulesFromRow, rulesOf, setRules, validAttemptRules } from "../src/models/game-rules.mjs";
import { bossResult, initialLives } from "../src/models/boss-rules.mjs";
import { createMission, missionResult, restoreMission } from "../src/models/missions.mjs";
import { goldPerTopic } from "../src/models/rewards.mjs";
import { gameContent, readContent } from "../scripts/content.mjs";

afterEach(() => setRules(originalRules));
const fight = (right, total, extra = {}) => ({ type: "boss", fight: true, selection: ["p"], index: total, lives: 9, starRules: 2,
  questions: Array.from({ length: total }, (_, i) => ({ id: `q${i}`, topicId: "t", correct: i < right })), ...extra });

test("the published rules are complete and every one is used", () => {
  const rules = rulesFromRow(readContent().tables.game_rules[0]);
  assert.deepEqual(Object.keys(rules).sort(), Object.keys(originalRules).sort());
});

test("percentages round up and never lose a right answer to decimals", () => {
  assert.deepEqual([neededFor(20, 80), neededFor(16, 70), neededFor(7, 100)], [16, 12, 7]);
  assert.ok(reaches(16, 20, 80) && !reaches(15, 20, 80));
});

test("a fight keeps the rules it was played with", () => {
  const won = fight(8, 10, { rules: rulesForAttempt() });
  setRules({ ...originalRules, winPercent: 90, twoStarPercent: 95 });
  assert.equal(bossResult(won).victory, true);
  assert.equal(bossResult(fight(8, 10)).victory, true, "attempts from before the rules were stored too");
  assert.equal(bossResult(fight(8, 10, { rules: rulesForAttempt() })).victory, false, "a new one follows the new rule");
  assert.equal(rulesOf(fight(8, 10, { starRules: undefined })).twoStarPercent, 80, "the first fights gave two stars for winning");
  assert.equal(initialLives(fight(0, 10).questions), 2);
});

test("a mission keeps the goal it started with", () => {
  const [topic] = Object.values(gameContent().terms)[0].topics;
  const before = createMission(topic);
  setRules({ ...originalRules, missionPassPercent: 100 });
  const total = Object.keys(before.questions).length;
  assert.equal(before.passPercent, 80);
  assert.equal(missionResult(before).goal, neededFor(total, 80));
  assert.equal(createMission(topic).passPercent, 100);
  assert.equal(restoreMission(topic, { ...JSON.parse(JSON.stringify(before)), passPercent: 0 }), null, "an impossible goal is not accepted");
});

test("rewards and levels follow the current rules", () => {
  setRules({ ...originalRules, bossReward: 200, xpPerLevel: 50 });
  assert.equal(currentRules().bossReward, 200);
  assert.equal(goldPerTopic(10), 16);
  assert.deepEqual(levelOf(120), { level: 3, progress: 20, needed: 50 });
});

test("a saved copy with broken rules is refused", () => {
  assert.ok(validAttemptRules(undefined) && validAttemptRules(rulesForAttempt()));
  for (const broken of [null, [], {}, { ...rulesForAttempt(), winPercent: "80" }]) assert.equal(validAttemptRules(broken), false);
});

test("deleting achievements from the list changes the gallery, not the medals", () => {
  const { catalogue, terms, achievements } = gameContent();
  const state = { catalogue, terms, data: {}, passed: () => true, attemptSubject: i => i.subjectId, achievements };
  assert.equal(achievementGallery(state).general.length, 6);
  const none = achievementGallery({ ...state, achievements: [] });
  assert.deepEqual([none.general, none.worlds[0].main, none.worlds[0].terms[0].missions], [[], [], []]);
  const items = [{ id: "m", earnedBy: "term_passed", subject: catalogue.subjects[0].id }, { id: "g", earnedBy: "boss_beaten", subject: null }];
  assert.deepEqual(medalAwards({ ...state, achievements: [], items }), medalAwards({ ...state, items }));
  assert.deepEqual(medalAwards({ ...state, items }).map(({ id, times }) => [id, times]), [["m", catalogue.subjects[0].terms.length], ["g", 0]]);
  assert.deepEqual(medalAwards({ ...state, items: [] }), [], "without a medal for it, nothing is given");
});
