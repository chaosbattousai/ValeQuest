// The shape of the saved game: which games are valid, how older ones are brought up to date and what a copy file holds.
import { record, restoreMission } from "./missions.mjs";
import { evaluate } from "./exercises.mjs";
import { validCoinAdjustments, migrateEconomy, validRewards, ECONOMY_VERSION } from "./rewards.mjs";
import { validAttemptRules } from "./game-rules.mjs";
import { validPurchases, validEquipment } from "./purchases.mjs";
import { currentCopy } from "./legacy-game.mjs";

const format = "valequest-progress";
const version = 2;
export const newGame = () => ({ version, economy: ECONOMY_VERSION, activeTopicId: null, missions: {}, history: {}, preferences: {} });

function migrateV1(previous, topics, now) {
  if (!record(previous.missions)) return null;
  for (const [id, mission] of Object.entries(previous.missions)) {
    if (!record(mission?.questions)) return null;
    const bank = new Map(topics.get(id)?.questions.map(p => [p.id, p]) ?? []);
    mission.helps = [];
    mission.reinforcement = null;
    mission.previousReinforcements = [];
    for (const [questionId, card] of Object.entries(mission.questions)) {
      if (!record(card)) return null;
      card.helps = Number.isInteger(card.hintsSeen) && card.hintsSeen > 0
        ? Array.from({ length: Math.min(card.hintsSeen, 2) }, (_, i) => `hint-${i + 1}`) : [];
      if (bank.get(questionId)?.showSolutionOnMiss && card.check?.status === "incorrect") {
        card.helps.push("solution");
      }
      card.helpedAt = card.helps.length ? now : 0;
      card.checks = card.check ? [{ ...card.check, helps: [...card.helps], moment: now }] : [];
    }
  }
  return { ...previous, version, history: {}, preferences: {} };
}

export function validateProfile(profile, topics) {
  if (!record(profile) || profile.version !== version || !record(profile.missions) || !record(profile.history)
    || !record(profile.preferences)
    || [profile.preferences.lokiPhone, profile.preferences.lokiDesktop].some(value => value !== undefined && typeof value !== "boolean")
    || (profile.activeTopicId !== null && (typeof profile.activeTopicId !== "string" || !Object.hasOwn(profile.missions, profile.activeTopicId)))) return false;
  const questions = new Map([...topics.values()].flatMap(topic => topic.questions.map(p => [p.id, { question: p, topicId: topic.id }])));
  if (profile.xpIds !== undefined && (!Array.isArray(profile.xpIds)
    || new Set(profile.xpIds).size !== profile.xpIds.length || !profile.xpIds.every(id => questions.has(id)))) return false;
  if (profile.topicStars !== undefined && !record(profile.topicStars)) return false; // values out of range are left out when they are read
  if (profile.economy !== undefined && profile.economy !== ECONOMY_VERSION) return false;
  if (profile.rewards !== undefined && !validRewards(profile.rewards)) return false;
  if (profile.coinAdjustments !== undefined && !validCoinAdjustments(profile.coinAdjustments)) return false;
  if (!validPurchases(profile) || !validEquipment(profile)) return false;
  if (profile.achievementMilestones !== undefined && (!Array.isArray(profile.achievementMilestones)
    || new Set(profile.achievementMilestones).size !== profile.achievementMilestones.length
    || !profile.achievementMilestones.every(id => typeof id === "string" && /^(subject|term|face-boss|face-dragon):[a-z0-9-]+$/u.test(id)))) return false;
  const validateExam = (attempt, active) => record(attempt) && ["boss", "dragon"].includes(attempt.type)
    && (attempt.id === undefined || typeof attempt.id === "string") && validAttemptRules(attempt.rules)
    && Array.isArray(attempt.selection) && attempt.selection.length > 0 && attempt.selection.every(id => typeof id === "string")
    && Array.isArray(attempt.questions) && attempt.questions.length > 0
    && Number.isInteger(attempt.index) && (active ? attempt.index >= 0 && attempt.index < attempt.questions.length : attempt.index === attempt.questions.length)
    && (active || typeof attempt.date === "string")
    && (attempt.chosenTopics === undefined || (Array.isArray(attempt.chosenTopics) && attempt.chosenTopics.every(id => typeof id === "string")))
    && attempt.questions.every((card, i) => {
      const entry = questions.get(card?.id);
      if (!entry || entry.topicId !== card.topicId || typeof card.termId !== "string" || !Array.isArray(card.options)) return false;
      const options = entry.question.options?.map(o => o.id) ?? [];
      if (card.options.length !== options.length || new Set(card.options).size !== options.length
        || !card.options.every(id => options.includes(id))) return false;
      const items = entry.question.items?.map(o => o.id) ?? [];
      if (items.length && (!Array.isArray(card.items) || card.items.length !== items.length
        || new Set(card.items).size !== items.length || !card.items.every(id => items.includes(id)))) return false;
      if (i >= attempt.index) return card.answer === null && card.correct === null;
      return typeof card.correct === "boolean" && evaluate(entry.question, card.answer).status === (card.correct ? "correct" : "incorrect");
    });
  if (profile.activeExam != null && !validateExam(profile.activeExam, true)) return false;
  if (profile.examsBySubject !== undefined && (!record(profile.examsBySubject) ||
    !Object.values(profile.examsBySubject).every(attempt => validateExam(attempt, true)))) return false;
  if (profile.otherExams !== undefined && (!Array.isArray(profile.otherExams) ||
    !profile.otherExams.every(attempt => validateExam(attempt, true)))) return false;
  if (profile.abandonedExams !== undefined && (!Array.isArray(profile.abandonedExams) ||
    !profile.abandonedExams.every(id => typeof id === "string"))) return false;
  if (profile.exams !== undefined && (!Array.isArray(profile.exams) || !profile.exams.every(i => validateExam(i, false)))) return false;
  const validGrade = n => record(n) && ["id", "subjectId", "termId", "date", "format", "remarks"].every(field => typeof n[field] === "string")
    && Number.isFinite(n.grade) && Number.isFinite(n.max) && n.max > 0 && n.grade >= 0 && n.grade <= n.max
    && (n.concepts === undefined || Array.isArray(n.concepts) && n.concepts.every(id => typeof id === "string"));
  if (profile.schoolGrades !== undefined && (!Array.isArray(profile.schoolGrades) || !profile.schoolGrades.every(validGrade))) return false;
  if (profile.localGrades !== undefined && (!Array.isArray(profile.localGrades)
    || !profile.localGrades.every(n => record(n) && typeof n.profile === "string" && validGrade(n.grade)
      && (n.previous == null || validGrade(n.previous))))) return false;
  return Object.entries(profile.missions).every(([id, mission]) => topics.has(id) && restoreMission(topics.get(id), mission))
    && Object.entries(profile.history).every(([id, missions]) => topics.has(id) && Array.isArray(missions)
      && missions.every(mission => restoreMission(topics.get(id), mission)));
}

export function read(text, topics, now, profileId) {
  const value = currentCopy(JSON.parse(text));
  if (profileId && value?.format === format && value.profileId && value.profileId !== profileId) {
    throw new Error("La copia pertenece a otra cuenta de ValeQuest.");
  }
  const base = value?.format === format ? value.profile : value;
  const profile = migrateEconomy(base?.version === 1 ? migrateV1(base, topics, now) : base);
  if (!validateProfile(profile, topics)) throw new Error("La copia es incompatible o está dañada.");
  return profile;
}

export const exportGame = (profile, profileId) => JSON.stringify({ format, profileId, profile }, null, 2);
