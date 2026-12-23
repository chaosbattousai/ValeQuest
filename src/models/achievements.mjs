// Achievements: what the game counts and which ones are earned. The list itself (names, goals) comes from the database.
import { bossResult } from "./boss-rules.mjs";

// Milestones are saved because the content can grow: what was earned stays earned.
export function recordMilestone(data, id) {
  const milestones = data.achievementMilestones ??= [];
  if (milestones.includes(id)) return false;
  milestones.push(id);
  return true;
}
export function recordEncounter(data, attempt, subjectId) {
  if (attempt.type === "boss" && attempt.selection[0]) recordMilestone(data, `face-boss:${attempt.selection[0]}`);
  else if (attempt.type === "dragon" && subjectId) recordMilestone(data, `face-dragon:${subjectId}`);
}
const timesMilestone = (goal, subjectId) => `face-dragon:times${goal}-${subjectId}`;
const bankMilestone = subjectId => `face-dragon:bank-${subjectId}`;

export function finalBossProgress(owner, terms, exams, attemptSubject) {
  const dragons = (exams ?? []).filter(attempt => attempt.type === "dragon" && attemptSubject(attempt) === owner.id);
  const bank = new Set(owner.terms.flatMap(({ id }) => (terms[id]?.topics ?? []).flatMap(topic =>
    (topic.questions ?? []).filter(question => question.inExams !== false).map(question => question.id))));
  const seen = new Set(dragons.flatMap(attempt => attempt.questions.map(question => question.id)).filter(id => bank.has(id)));
  return { times: dragons.length, totalBank: bank.size, seenBank: seen.size };
}

export function recordFinalBossAchievements(data, owner, terms, attemptSubject, achievements) {
  const { times, totalBank, seenBank } = finalBossProgress(owner, terms, data.exams, attemptSubject);
  let change = false;
  for (const { goal } of achievements.filter(({ metric, goal }) => metric === "final_boss_faced" && goal > 1)) {
    if (times >= goal && recordMilestone(data, timesMilestone(goal, owner.id))) change = true;
  }
  if (totalBank > 0 && seenBank >= totalBank && recordMilestone(data, bankMilestone(owner.id))) change = true;
  return change;
}

function termProgress(term, isPassed) {
  const total = term.topics.length;
  const completed = term.topics.filter(topic => isPassed(topic.id)).length;
  return { completed, total, passed: total > 0 && completed === total };
}
export function worldPassed(owner, terms, isPassed) {
  return owner.terms.length > 0 && owner.terms.every(({ id }) => termProgress(terms[id], isPassed).passed);
}
export function recordAchievementProgress(data, owner, terms, isPassed) {
  let change = false;
  for (const { id } of owner.terms) {
    if (termProgress(terms[id], isPassed).passed && recordMilestone(data, `term:${id}`)) change = true;
  }
  if (worldPassed(owner, terms, isPassed) && recordMilestone(data, `subject:${owner.id}`)) change = true;
  return change;
}

// How to measure each metric, by what it belongs to. `count` and `of` appear when there is progress to show.
function measures({ terms, data, passed: isPassed, attemptSubject }) {
  const finished = data.exams ?? [];
  const attempts = [...finished, data.activeExam, ...Object.values(data.examsBySubject ?? {}), ...(data.otherExams ?? [])].filter(Boolean);
  const milestones = new Set(data.achievementMilestones);
  const bossFights = id => attempts.filter(i => i.type === "boss" && i.selection.includes(id));
  const finalFights = id => attempts.filter(i => i.type === "dragon" && attemptSubject(i) === id);
  return {
    general: {
      correct_answers: goal => ({ earned: (data.xpIds?.length ?? 0) >= goal }),
      exams_finished: goal => ({ earned: finished.length >= goal }),
      reviews_passed: goal => ({ earned: (data.rewards ?? []).filter(p => p.id.startsWith("review:")).length >= goal }),
      items_bought: goal => ({ earned: (data.purchases?.length ?? 0) >= goal })
    },
    subject(owner) {
      const { times, totalBank, seenBank } = finalBossProgress(owner, terms, finished, attemptSubject);
      return {
        subject_passed: () => ({ earned: milestones.has(`subject:${owner.id}`) || worldPassed(owner, terms, isPassed) }),
        final_boss_faced: goal => goal === 1 ? { earned: milestones.has(`face-dragon:${owner.id}`) || finalFights(owner.id).length > 0 }
          : { earned: milestones.has(timesMilestone(goal, owner.id)) || times >= goal, count: Math.min(times, goal), of: goal },
        final_boss_beaten: () => ({ earned: finalFights(owner.id).some(i => i.questions.length > 0 && bossResult(i).victory) }),
        final_boss_bank_seen: () => ({ earned: milestones.has(bankMilestone(owner.id)) || (totalBank > 0 && seenBank >= totalBank), count: seenBank, of: totalBank })
      };
    },
    term(id) {
      const { completed, total, passed } = termProgress(terms[id], isPassed);
      return {
        term_passed: () => ({ earned: milestones.has(`term:${id}`) || passed, count: completed, of: total }),
        boss_faced: () => ({ earned: milestones.has(`face-boss:${id}`) || bossFights(id).length > 0 }),
        boss_beaten: () => ({ earned: bossFights(id).some(i => i.fight && !i.chosenTopics && bossResult(i).victory) })
      };
    }
  };
}

export function achievementGallery({ catalogue, terms, data, passed: isPassed, attemptSubject, achievements }) {
  const { general, subject, term } = measures({ terms, data, passed: isPassed, attemptSubject });
  // The achievements a group can measure, in their order.
  const inGroup = (group, owner) => achievements.filter(({ metric }) => Object.hasOwn(group, metric)).map(({ id, metric, goal, icon, name, requirement }) => {
    const { earned, count, of } = group[metric](goal);
    return { id: owner ? `${id}:${owner}` : id, icon, name, requirement: count === undefined ? requirement : `${requirement} Llevas ${count} de ${of}.`, earned };
  });
  const missions = achievements.filter(({ metric }) => metric === "topic_passed");
  return {
    general: inGroup(general),
    worlds: catalogue.subjects.map(owner => ({ id: owner.id, name: owner.name, main: inGroup(subject(owner), owner.id),
      terms: owner.terms.map(({ id }) => ({ id, name: terms[id].name, achievements: inGroup(term(id), id),
        missions: missions.flatMap(({ id: key, icon, requirement }) => terms[id].topics.map(topic =>
          ({ id: `${key}:${topic.id}`, icon, name: topic.name, requirement, earned: isPassed(topic.id) }))) })) }))
  };
}

// Medals that are won, not bought. Nothing new is saved: they come from the game. `items` says which medal each thing gives.
export function medalAwards({ catalogue: { subjects }, terms, data, passed: isPassed, attemptSubject, items }) {
  const { subject, term } = measures({ terms, data, passed: isPassed, attemptSubject });
  // The medals of a term carry its number.
  const wonTerms = (owner, metric) => owner.terms.flatMap(({ id }, index) =>
    term(id)[metric]().earned ? [Number(/parcial(\d+)$/u.exec(id)?.[1] ?? index + 1)] : []);
  const medal = (metric, subjectId = null) => items.find(item => item.earnedBy === metric && item.subject === subjectId);
  const perTerm = (item, won, requirement) => item ? [{ id: item.id, times: won.length, won, requirement, unit: ["parcial", "parciales"] }] : [];
  const final = medal("final_boss_beaten");
  return [
    ...subjects.flatMap(owner => perTerm(medal("term_passed", owner.id),
      wonTerms(owner, "term_passed").map(number => ({ number, text: `parcial ${number}` })), `Completa el parcial 1 de ${owner.name}.`)),
    ...perTerm(medal("boss_beaten"), subjects.flatMap(owner =>
      wonTerms(owner, "boss_beaten").map(number => ({ number, subject: owner.id, text: `${owner.name}, parcial ${number}` }))), "Vence al jefe de un parcial."),
    // The final boss closes the whole year: a single medal.
    ...(final ? [{ id: final.id, times: subjects.filter(owner => subject(owner).final_boss_beaten().earned).length,
      requirement: "Vence a un Dragón.", unit: ["Dragón", "Dragones"] }] : [])
  ];
}

export function earnedAchievements({ general, worlds }) {
  const earned = general.filter(achievement => achievement.earned);
  for (const world of worlds) {
    for (const term of world.terms) {
      const context = `${world.name} · ${term.name}`;
      for (const achievement of [...term.missions, ...term.achievements]) if (achievement.earned) earned.push({ ...achievement, context });
    }
    for (const achievement of world.main) if (achievement.earned) earned.push({ ...achievement, context: world.name });
  }
  return earned;
}
