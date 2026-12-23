import { firstTerm, gameContent } from "../scripts/content.mjs";
import assert from "node:assert/strict";
import { createMission, prepareReinforcement, recordCheck, topicBeaten } from "../src/models/missions.mjs";
import { evaluate } from "../src/models/exercises.mjs";
import { bossShield, dealQuestions, bossResult, selectBoss } from "../src/models/boss-rules.mjs";
import { totalCoins, rewardDragon, rewardReview, validRewards } from "../src/models/rewards.mjs";
import { mergeGames } from "../src/models/game-merge.mjs";
import { openGameStorage } from "../src/data/game-storage.mjs";
import { createCloud } from "../src/data/cloud.mjs";
import { gameFrom, recordsOf } from "../src/models/game-records.mjs";
import { purchaseFor, storeBalance } from "../src/models/purchases.mjs";
import { achievementGallery, recordAchievementProgress, recordEncounter } from "../src/models/achievements.mjs";

const term = firstTerm("sociales");
const topic = term.topics[0];
const topics = new Map(term.topics.map(t => [t.id, t]));
const correct = p => p.type === "single_choice" ? p.answer.optionId : p.type === "multiple_choice" ? p.answer.optionIds
  : p.type === "true_false" ? p.answer.value : p.type === "written" ? p.answer.accepted[0]
    : p.type === "order" ? p.answer.order : p.answer.matches;
function resolve(mission, moment = 1000) {
  for (const [id, card] of Object.entries(mission.questions)) {
    const question = topic.questions.find(p => p.id === id);
    card.draft = correct(question);
    recordCheck(mission, question, card, evaluate(question, card.draft), undefined, moment);
  }
  return mission;
}

// Campaign: the whole training counts; the short review does not.
const training = resolve(createMission(topic));
training.freeTraining = true;
assert.equal(topicBeaten(topic, [training]), true);
const concept = topic.questions[0].conceptId;
const brief = resolve(createMission({ ...topic, questions: topic.questions.filter(p => p.conceptId === concept) }));
const { review: _mark, ...legacyReview } = brief;
assert.equal(topicBeaten(topic, [legacyReview]), false, "Repaso antiguo, sin marca");
assert.equal(topicBeaten(topic, [{ ...training, review: true }]), false);

// Golem: an empty shield is a victory at the end; reinforcement does not count.
for (const total of [5, 35, 36]) {
  for (let rightCount = 0; rightCount <= total; rightCount++) {
    const questions = Array.from({ length: total }, (_, i) => ({ topicId: "t", correct: i < rightCount }));
    questions.push({ topicId: "t", correct: true, reinforcement: true });
    const attempt = { questions, index: questions.length };
    assert.equal(bossShield(attempt).remaining === 0, bossResult(attempt).victory, `${rightCount}/${total}`);
  }
}
const challenge = count => ({ index: 10, starRules: 2,
  questions: Array.from({ length: 10 }, (_, i) => ({ topicId: "t", correct: i < count })) });
assert.deepEqual([7, 8, 9, 10].map(n => bossResult(challenge(n)).stars), [0, 1, 2, 3]);
assert.equal(bossResult({ ...challenge(10), reducedCoverage: true }).stars, 2);
assert.equal(bossResult({ ...challenge(8), starRules: undefined }).stars, 2, "El historial mantiene sus reglas");
const large = { topics: Array.from({ length: 58 }, (_, i) => ({ id: `t${i}`,
  questions: Array.from({ length: 3 }, (_, j) => ({ id: `t${i}-p${j}` })) })) };
const longBoss = selectBoss(large, x => x, (p, t) => ({ ...p, topicId: t.id }));
assert.equal(longBoss.questions.length, 58);
assert.equal(new Set(longBoss.questions.map(p => p.topicId)).size, 58);
assert.equal(longBoss.reducedCoverage, true);
assert.deepEqual(dealQuestions([[1, 3], [2, 4]], 3), [1, 2, 3]);

const withHelp = topic.questions[0];
const attemptWithHelp = createMission({ ...topic, questions: [withHelp] });
const cardWithHelp = attemptWithHelp.questions[withHelp.id];
cardWithHelp.helps.push("hint-1", "hint-2");
cardWithHelp.draft = correct(withHelp);
recordCheck(attemptWithHelp, withHelp, cardWithHelp, evaluate(withHelp, cardWithHelp.draft));
assert.equal(cardWithHelp.solved, true, "Las pistas guían y no impiden acertar");
const attemptWithSolution = createMission({ ...topic, questions: [withHelp] });
const cardWithSolution = attemptWithSolution.questions[withHelp.id];
cardWithSolution.helps.push("solution");
cardWithSolution.draft = correct(withHelp);
recordCheck(attemptWithSolution, withHelp, cardWithSolution, evaluate(withHelp, cardWithSolution.draft));
assert.equal(cardWithSolution.solved, false, "Ver la solución deja pendiente la comprobación");

// Gold: daily limit for reviews, and weekly by subject for the Dragon.
const monday = new Date(2026, 10, 30, 12).getTime(), day = 86400000;
const wallet = { xpIds: ["a"] };
assert.equal(rewardReview(wallet, monday), 50);
assert.equal(rewardReview(wallet, monday + 3600000), 0);
assert.equal(rewardReview(wallet, monday + day), 50);
const dragon = rightCount => ({ questions: Array.from({ length: 10 }, (_, i) => ({ correct: i < rightCount })) });
assert.equal(rewardDragon(wallet, "m", dragon(7), monday), 0);
assert.equal(rewardDragon(wallet, "m", dragon(8), monday), 150);
assert.equal(rewardDragon(wallet, "m", dragon(10), monday + 6 * day), 0);
assert.equal(rewardDragon(wallet, "m", dragon(10), monday + 7 * day), 150);
assert.equal(totalCoins(wallet), 401);
assert.equal(validRewards(wallet.rewards), true);
assert.equal(validRewards([wallet.rewards[0], wallet.rewards[0]]), false);

// Merge: nothing earned in either device is lost.
const base = () => ({ version: 2, economy: 2, activeTopicId: null, missions: {}, history: {}, preferences: {}, xpIds: [] });
const old = resolve(createMission(topic), 1000);
const recent = resolve(createMission(topic, [...old.phases.practice, ...old.phases.challenge]), 5000);
const local = { ...base(), missions: { [topic.id]: recent }, activeTopicId: topic.id, xpIds: [topic.questions[0].id], rewards: [wallet.rewards[0]] };
const remoteGame = { ...base(), missions: { [topic.id]: old }, xpIds: [topic.questions[1].id], rewards: [wallet.rewards[1]] };
const joined = mergeGames(local, remoteGame);
assert.equal(joined.xpIds.length, 2);
assert.equal(joined.rewards.length, 2);
assert.deepEqual(joined.missions[topic.id], recent);
assert.deepEqual(joined.history[topic.id], [old]);
assert.deepEqual(mergeGames(joined, joined), joined, "Fusionar de nuevo no duplica");
const profile = openGameStorage({ storage: () => ({ getItem: () => null, setItem() {} }), topics, report() {} });
profile.readCopy(JSON.stringify(joined));

const origin = createMission(topic);
const [a, b, c] = Object.keys(origin.questions);
const part = (id, moment) => {
  const attempt = structuredClone(origin);
  const question = topic.questions.find(p => p.id === id);
  const card = attempt.questions[id];
  card.draft = correct(question);
  recordCheck(attempt, question, card, evaluate(question, card.draft), undefined, moment);
  return attempt;
};
const own = part(a, 10), foreign = part(b, 20);
own.questions[c].draft = correct(topic.questions.find(p => p.id === c));
own.questions[c].editedAt = 11;
const merge = mergeGames({ ...base(), missions: { [topic.id]: own } }, { ...base(), missions: { [topic.id]: foreign } });
assert.equal(merge.missions[topic.id].questions[a].solved, true);
assert.equal(merge.missions[topic.id].questions[b].solved, true);
assert.deepEqual(merge.missions[topic.id].questions[c].draft, own.questions[c].draft);
profile.readCopy(JSON.stringify(merge));
const bank = new Map(topic.questions.map(p => [p.id, p]));
const ownRound = prepareReinforcement(own, bank, 30, () => 0.5);
const foreignRound = prepareReinforcement(foreign, bank, 40, () => 0.5);
assert.ok(ownRound && foreignRound);
const withReinforcements = mergeGames({ ...base(), missions: { [topic.id]: own } },
  { ...base(), missions: { [topic.id]: foreign } });
const combined = withReinforcements.missions[topic.id];
assert.deepEqual(new Set([combined.reinforcement, ...combined.previousReinforcements].map(r => r.id)),
  new Set([ownRound.id, foreignRound.id]));
profile.readCopy(JSON.stringify(withReinforcements));
const unitTopic = { ...topic, questions: topic.questions.filter(p => p.conceptId === concept) };
unitTopic.missionSize = unitTopic.questions.length;
const complete = resolve(createMission(unitTopic));
const enlarged = { ...unitTopic, missionSize: complete.phases.practice.length + complete.phases.challenge.length + 1,
  questions: [...unitTopic.questions, { ...unitTopic.questions[0], id: "question-new" }] };
assert.equal(topicBeaten(enlarged, [complete]), true, "La misión conserva la meta original");

// Edge cases of the merge.
const attemptOf = (order, moment) => ({ phases: { practice: ["a"], challenge: [] }, reinforcement: null, previousReinforcements: [],
  questions: { a: { order, helpedAt: 0, checks: moment ? [{ moment }] : [] } } });
const archived = attemptOf(["x", "y"], 5), just = attemptOf(["y", "x"], 0);
const withFile = { ...base(), missions: { t: attemptOf(["y", "x"], 9) }, history: { t: [archived] } };
assert.equal(mergeGames(withFile, base()).history.t.length, 1, "Mismas preguntas, intentos distintos");
assert.equal(mergeGames({ ...base(), missions: { t: just }, history: { t: [archived] } }, { ...base(), missions: { t: archived } }).missions.t, just);
const card = (id, reinforcement) => ({ id, options: [], reinforcement });
const finished = { type: "boss", date: "2026-11-30", index: 2, questions: [card("a"), card("b", true)] };
const inProgress = { type: "boss", index: 0, questions: [card("a")] };
assert.equal(mergeGames({ ...base(), activeExam: inProgress }, { ...base(), exams: [finished] }).activeExam, null);
assert.equal(mergeGames({ ...base(), activeExam: inProgress }, { ...base(), activeExam: { ...inProgress, index: 1 } }).activeExam.index, 1);
const retry = { ...inProgress, id: "new", subjectId: "m" };
const simultaneous = { ...retry, id: "other" };
assert.equal(mergeGames({ ...base(), activeExam: retry },
  { ...base(), exams: [{ ...finished, id: "previous" }] }).activeExam.id, "new");
const onTwoDevices = mergeGames({ ...base(), activeExam: retry, examsBySubject: { m: { ...retry, id: "pausado" } } },
  { ...base(), activeExam: simultaneous });
assert.equal(onTwoDevices.activeExam.id, "new");
assert.equal(onTwoDevices.examsBySubject.m.id, "pausado");
assert.equal(onTwoDevices.otherExams[0].id, "other");

// Nube: ante un conflicto combina y guarda.
const kept = new Map();
let remote = base(), revision = 1, status = "", current;
const cloud = createCloud({ environment: { url: "https://test.invalid", key: "k" },
  storage: { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) },
  status: t => { status = t; }, merge: mergeGames,
  request: async (url, options) => {
    if (url.includes("/auth/")) return Response.json({ access_token: "a", refresh_token: "r" });
    if (url.includes("/read_game")) return Response.json({ profile_id: "p", revision, game: recordsOf(remote) });
    if (/\/(school_grades|coin_adjustments)\?/u.test(url)) return Response.json([]);
    const load = JSON.parse(options.body);
    if (load.p_revision !== revision) return Response.json({ code: "40001" }, { status: 409 });
    remote = gameFrom(load.p_game);
    return Response.json(++revision);
  }
});
let loads = 0;
await cloud.connect("a", "b", d => { current = d; loads++; }, () => current);
await cloud.resume();
assert.equal(loads, 1, "Sin cambios remotos no se recarga");
remote = { ...base(), xpIds: [topic.questions[1].id] };
revision++;
current.xpIds.push(topic.questions[0].id);
cloud.mark(() => current);
await new Promise(r => setTimeout(r, 20));
assert.equal(remote.xpIds.length, 2);
assert.equal(current.xpIds.length, 2);
assert.match(status, /combinó/);

// Two devices can try to spend the same gold before syncing.
const badge = { id: "chapita-lunar", price: 20 }; // precio en cobre
const bandana = { id: "panuelo-azul", price: 20 };
const storeWallet = { ...base(), rewards: Array.from({ length: 4 }, (_, i) => ({ id: `review:2026-11-0${i + 1}`, count: 5, moment: i })) };
const localPurchase = purchaseFor(storeWallet, badge, "purchase-local", 1);
const remotePurchase = purchaseFor(storeWallet, bandana, "purchase-remota", 2);
assert.equal(purchaseFor(base(), badge, "low-balance", 1), null);
const badgeEquipment = { "loki-neck": { id: badge.id, moment: 3 } };
current = { ...storeWallet, purchases: [localPurchase], preferences: { storeEquipment: badgeEquipment } };
assert.equal(storeBalance(current), 0);
assert.equal(profile.readCopy(JSON.stringify(base())).purchases, undefined);
assert.deepEqual(profile.readCopy(JSON.stringify({ format: "valequest-progress", profile: current })), current);
assert.throws(() => profile.readCopy(JSON.stringify({ ...current, purchases: [localPurchase, remotePurchase] })), /incompatible/);
assert.equal(purchaseFor(current, badge, "repeated", 4), null);
const otherBadge = purchaseFor(storeWallet, badge, "other-chapita", 2);
const repeated = mergeGames(current, { ...storeWallet, purchases: [otherBadge] });
assert.deepEqual(repeated.purchases, [otherBadge]);
assert.deepEqual(repeated.preferences.storeEquipment, badgeEquipment);
remote = { ...storeWallet, purchases: [remotePurchase] };
revision++;
cloud.mark(() => current);
assert.equal(cloud.pendingPurchase(localPurchase.id), true);
await new Promise(r => setTimeout(r, 20));
assert.deepEqual(remote.purchases, [remotePurchase]);
assert.deepEqual(current.purchases, [remotePurchase]);
assert.equal(storeBalance(current), 0);
assert.equal(current.preferences.storeEquipment["loki-neck"].id, null);
assert.equal(cloud.pendingPurchase(remotePurchase.id), false);
cloud.signOut();

const achievementWorld = { id: "sociales", name: "Sociales", terms: [{ id: "parcial-1" }, { id: "parcial-2" }] };
const achievementTerms = {
  "parcial-1": { name: "Primer parcial", topics: [{ id: "first", name: "Primera misión" }] },
  "parcial-2": { name: "Segundo parcial", topics: [{ id: "second", name: "Segunda misión" }] }
};
const achievementData = base();
const completedForAchievements = new Set(["first"]);
const reachesGoal = id => completedForAchievements.has(id);
const testAchievements = () => achievementGallery({
  catalogue: { subjects: [achievementWorld] }, terms: achievementTerms, data: achievementData,
  passed: reachesGoal, attemptSubject: attempt => attempt.subjectId, achievements: gameContent().achievements
}).worlds[0];
assert.equal(recordAchievementProgress(achievementData, achievementWorld, achievementTerms, reachesGoal), true);
assert.equal(recordAchievementProgress(achievementData, achievementWorld, achievementTerms, reachesGoal), false);
assert.equal(testAchievements().main[0].earned, false);
assert.equal(testAchievements().terms[0].missions[0].earned, true);
assert.equal(testAchievements().terms[1].missions[0].earned, false);
recordEncounter(achievementData, { type: "boss", selection: ["parcial-1"] }, "sociales");
assert.equal(testAchievements().terms[0].achievements[1].earned, true);
assert.equal(testAchievements().terms[0].achievements[2].earned, false);
achievementData.exams = [{ type: "dragon", subjectId: "sociales", index: 5,
  questions: Array.from({ length: 5 }, (_, i) => ({ correct: i < 4 })) }];
assert.equal(testAchievements().main[1].earned, true);
assert.equal(testAchievements().main[2].earned, true);
completedForAchievements.add("second");
recordAchievementProgress(achievementData, achievementWorld, achievementTerms, reachesGoal);
achievementTerms["parcial-2"].topics.push({ id: "new", name: "Misión nueva" });
assert.equal(testAchievements().main[0].earned, true, "El logro del mundo se conserva al publicar una misión nueva.");
assert.equal(testAchievements().terms[1].achievements[0].earned, true);
assert.equal(testAchievements().terms[1].missions.at(-1).earned, false);
assert.deepEqual(profile.readCopy(JSON.stringify({ ...base(), achievementMilestones: achievementData.achievementMilestones })).achievementMilestones, achievementData.achievementMilestones);
assert.deepEqual(mergeGames(achievementData, { ...base(), achievementMilestones: ["face-dragon:sociales"] }).achievementMilestones,
  ["face-dragon:sociales", ...achievementData.achievementMilestones]);

console.log("Reglas de campaña, gólem, oro, compras, logros y conflictos verificadas.");
