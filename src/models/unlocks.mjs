// The locks of the bosses: the whole Golem asks for the missions of its term and the Dragon for the whole Golem of every term.
// Missions and terms go in any order. An attempt without `chosenTopics` is a whole Golem (as all the old ones are).
import { bossResult } from "./boss-rules.mjs";
export { goldPerTopic } from "./rewards.mjs";

export const fullGolemBeaten = (exams, termId) => (exams ?? []).some(attempt =>
  attempt.fight && attempt.selection?.includes(termId) && attempt.chosenTopics === undefined && bossResult(attempt).victory);

// Who already beat a Dragon of the subject can challenge it again, even with golems missing: what was won stays.
export const finalBossBeaten = (exams, subjectId, subjectOf = attempt => attempt.subjectId) => (exams ?? []).some(attempt =>
  attempt.type === "dragon" && subjectOf(attempt) === subjectId && bossResult(attempt).victory);

export const pendingMissions = (term, passed) => term.topics.filter(topic => !passed(topic.id)).map(({ id, name }) => ({ id, name }));

export function golemStateOf(term, passed, exams) {
  const pending = pendingMissions(term, passed);
  const beaten = fullGolemBeaten(exams, term.id);
  return { can: term.topics.length > 0 && (pending.length === 0 || beaten), beaten, pending };
}

// Topics that can be chosen for the Golem of chosen topics: mission passed and with usable questions.
export const eligibleTopics = (term, passed) => term.topics.filter(topic =>
  passed(topic.id) && topic.questions.some(question => question.inExams !== false)).map(({ id, name }) => ({ id, name }));

export function finalBossState(subject, exams, subjectOf) {
  const missing = subject.terms.filter(({ id }) => !fullGolemBeaten(exams, id)).map(({ id }) => id);
  const can = (subject.terms.length > 0 && missing.length === 0) || finalBossBeaten(exams, subject.id, subjectOf);
  return { can, missing };
}
