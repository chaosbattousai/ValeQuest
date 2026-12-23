// Analysis of the game for the adult panel: activity, evolution and weak points. Pure functions, without the page.
import { askable } from "./content-model.mjs";
import { mastery } from "./mastery.mjs";
import { evidenceOf } from "./evidence.mjs";
import { pendingOf } from "./missions.mjs";
import { compareTrainings, evaluateTopic, trainingPriority } from "./recommendations.mjs";
import { totalCoins } from "./rewards.mjs";
import { storeBalance } from "./purchases.mjs";

const HOUR = 3600000, DAY = 24 * HOUR, TIME_ZONE = 5 * HOUR; // mainland Ecuador: UTC−05:00 all year
const dayOf = ms => new Date(ms - TIME_ZONE).toISOString().slice(0, 10);
const mondayOf = ms => {
  const date = new Date(ms - TIME_ZONE);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
};
const addDays = (text, days) => new Date(Date.parse(text + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10);
const integer = text => { const n = Number.parseInt(text, 10); return Number.isFinite(n) ? n : null; };
const percent = (a, b) => b ? Math.round(100 * a / b) : null;
const SESSION_MAX_GAP = 20 * 60000;

// Approximate sessions: answers less than 20 minutes apart belong to the same session.
export function sessionsOf(moments) {
  const order = [...moments].sort((a, b) => a - b);
  const sessions = [];
  for (const moment of order) {
    const current = sessions.at(-1);
    if (current && moment - current.end <= SESSION_MAX_GAP) current.end = moment;
    else sessions.push({ home: moment, end: moment });
  }
  return sessions.map(s => ({ ...s, minutes: Math.max(1, Math.round((s.end - s.home) / 60000) + 1) }));
}

function weeksOf(samples, now) {
  if (!samples.length) return [];
  const first = mondayOf(Math.min(...samples.map(m => m.moment)));
  const last = mondayOf(now);
  const map = new Map();
  for (let monday = first; monday <= last; monday = addDays(monday, 7)) {
    map.set(monday, { monday, total: 0, rightCount: 0, withoutHelp: 0, minutes: 0 });
  }
  for (const m of samples) {
    const week = map.get(mondayOf(m.moment));
    if (!week) continue;
    week.total++;
    if (m.status === "correct") { week.rightCount++; if (!m.helps.length) week.withoutHelp++; }
  }
  for (const s of sessionsOf(samples.map(m => m.moment))) {
    const week = map.get(mondayOf(s.home));
    if (week) week.minutes += s.minutes;
  }
  return [...map.values()].map(s => ({ ...s, precision: percent(s.rightCount, s.total) }));
}

const withoutThreads = text => text.length > 120 ? `${text.slice(0, 117)}…` : text;

export function analyseProgress(data, topics, { now = Date.now(), subjectCatalogue = [] } = {}) {
  const samples = evidenceOf(data, topics, { history: true });
  const recent = (days, from = now) => samples.filter(m => m.moment > from - days * DAY && m.moment <= from);
  const rate = list => percent(list.filter(m => m.status === "correct").length, list.length);

  // Actividad
  const daysWithPractice = new Map();
  for (const m of samples) daysWithPractice.set(dayOf(m.moment), (daysWithPractice.get(dayOf(m.moment)) ?? 0) + 1);
  const today = dayOf(now);
  const lastDays = Array.from({ length: 28 }, (_, i) => {
    const date = addDays(today, i - 27);
    return { date, n: daysWithPractice.get(date) ?? 0 };
  });
  const last = samples.length ? Math.max(...samples.map(m => m.moment)) : null;
  const sessions = sessionsOf(samples.map(m => m.moment));
  const weeks = weeksOf(samples, now);
  const currentWeek = weeks.at(-1);
  const last4 = recent(28), prev4 = recent(28, now - 28 * DAY);
  const activity = {
    last, daysSinceLast: last === null ? null : Math.max(0, Math.round((Date.parse(today) - Date.parse(dayOf(last))) / DAY)),
    activeDays7: lastDays.slice(-7).filter(d => d.n).length, activeDays28: lastDays.filter(d => d.n).length,
    total: samples.length, lastDays, weeks, sessions: sessions.length,
    weekMinutes: currentWeek?.minutes ?? 0,
    first: samples.length ? Math.min(...samples.map(m => m.moment)) : null
  };
  const precision = {
    global: rate(samples), withoutHelp: percent(samples.filter(m => m.status === "correct" && !m.helps.length).length, samples.length),
    last4: rate(last4), previous4: prev4.length >= 5 ? rate(prev4) : null, samples4: last4.length,
    withHelp: percent(samples.filter(m => m.helps.length).length, samples.length)
  };

  // By subject and topic
  const topicDetail = [...topics.values()].map(({ subject, module, topic }) => {
    const mine = samples.filter(m => m.topicId === topic.id);
    const info = evaluateTopic(mine, 0, now);
    const bank = new Set(askable(topic).map(p => p.id));
    const seen = new Set(mine.map(m => m.questionId).filter(id => bank.has(id))).size;
    return { subjectId: subject.id, moduleId: module.id, topic, info, mastery: integer(info.knowledge), seen, total: bank.size,
      errors: mine.filter(m => m.status === "incorrect").length, samples: mine.length };
  });
  const weekEnd = monday => Date.parse(addDays(monday, 7) + "T00:00:00Z") + TIME_ZONE - 1;
  const shownWeeks = weeks.slice(-12);
  const subjects = subjectCatalogue.map(subject => {
    const mine = samples.filter(m => m.subjectId === subject.id);
    const theirTopics = topicDetail.filter(t => t.subjectId === subject.id);
    const points = shownWeeks.map(({ monday }) => {
      const until = Math.min(weekEnd(monday), now);
      return integer(mastery(mine.filter(m => m.moment <= until)));
    });
    const currentMastery = integer(mastery(mine));
    const fourWeeksAgo = integer(mastery(mine.filter(m => m.moment <= now - 28 * DAY)));
    return {
      id: subject.id, name: subject.name, answered: mine.length, mastery: currentMastery, fourWeeksAgo,
      change: currentMastery !== null && fourWeeksAgo !== null ? currentMastery - fourWeeksAgo : null,
      seen: theirTopics.reduce((sum, t) => sum + t.seen, 0), total: theirTopics.reduce((sum, t) => sum + t.total, 0),
      masteredCount: theirTopics.filter(t => t.info.mastered).length, topics: theirTopics.length,
      precision4: rate(mine.filter(m => m.moment > now - 28 * DAY)), last: mine.length ? Math.max(...mine.map(m => m.moment)) : null,
      points, weeks: weeks.map(s => s.monday).slice(-12),
      subjectWeeks: weeksOf(mine, now).slice(-12), topicDetails: theirTopics
    };
  });

  // Conceptos y preguntas
  const conceptNames = new Map();
  for (const { module } of topics.values()) for (const c of module.concepts ?? []) conceptNames.set(c.id, c.name);
  const byConcept = new Map();
  for (const m of [...samples].sort((a, b) => a.moment - b.moment)) {
    const list = byConcept.get(m.conceptId) ?? [];
    list.push(m);
    byConcept.set(m.conceptId, list);
  }
  const concepts = [...byConcept].map(([id, list]) => {
    const errors = list.filter(m => m.status === "incorrect").length, last = list.slice(-3);
    return { id, name: conceptNames.get(id) ?? id, subjectId: list[0].subjectId, attempts: list.length, errors,
      weak: list.at(-1).status === "incorrect" && errors >= 2,
      strong: list.length >= 3 && last.length === 3 && last.every(m => m.status === "correct" && !m.helps.length) };
  });
  const banks = new Map();
  for (const { topic } of topics.values()) for (const p of topic.questions) banks.set(p.id, { p, topic });
  const byQuestion = new Map();
  for (const m of samples) {
    const r = byQuestion.get(m.questionId) ?? { id: m.questionId, attempts: 0, errors: 0, last: 0 };
    r.attempts++; r.last = Math.max(r.last, m.moment);
    if (m.status === "incorrect") r.errors++;
    byQuestion.set(m.questionId, r);
  }
  const hard = [...byQuestion.values()].filter(r => r.errors >= 2 && banks.has(r.id))
    .sort((a, b) => b.errors - a.errors || b.errors / b.attempts - a.errors / a.attempts).slice(0, 8)
    .map(r => ({ ...r, statement: withoutThreads(String(banks.get(r.id).p.statement)), topic: banks.get(r.id).topic.name }));

  // Mock exams, bosses and grades
  const exams = (data.exams ?? []).map(attempt => ({
    date: attempt.date, type: attempt.type ?? "exam", selection: attempt.selection ?? [],
    total: attempt.planned ?? attempt.questions.length, rightCount: attempt.questions.filter(p => p.correct).length, fallen: Boolean(attempt.fallen),
    percent: percent(attempt.questions.filter(p => p.correct).length, attempt.planned ?? attempt.questions.length)
  })).sort((a, b) => String(a.date).localeCompare(String(b.date)));

  // Juego: oro, compras
  const rewards = data.rewards ?? [];
  const gold = {
    total: totalCoins(data), balance: storeBalance(data), spent: (data.purchases ?? []).reduce((s, c) => s + c.price, 0),
    byQuestions: data.xpIds?.length ?? 0,
    reviews: rewards.filter(p => p.id.startsWith("review:")).length, dragons: rewards.filter(p => p.id.startsWith("dragon:")).length, fights: rewards.filter(p => p.id.startsWith("fight:")).length,
    missions: rewards.filter(p => p.id.startsWith("mission:")).length, golems: rewards.filter(p => p.id.startsWith("golem:")).length,
    bonuses: rewards.reduce((s, p) => s + p.count, 0), restored: (data.coinAdjustments ?? []).reduce((s, a) => s + a.count, 0),
    purchases: [...(data.purchases ?? [])].sort((a, b) => b.moment - a.moment)
  };

  // Attention: what to look at first
  const attention = [];
  if (activity.daysSinceLast !== null && activity.daysSinceLast >= 7) {
    attention.push({ level: "notice", text: `Hace ${activity.daysSinceLast} días que no practica.` });
  }
  if (precision.previous4 !== null && precision.last4 !== null && precision.last4 <= precision.previous4 - 8) {
    attention.push({ level: "notice", text: `La precisión bajó de ${precision.previous4} % a ${precision.last4} % en el último mes.` });
  }
  if (precision.last4 !== null && precision.samples4 >= 20 && precision.withHelp !== null && precision.withHelp >= 50) {
    attention.push({ level: "info", text: "Usa ayudas en más de la mitad de las respuestas; conviene revisar si entiende la teoría." });
  }
  for (const m of subjects) {
    if (m.change !== null && m.change <= -10) attention.push({ level: "notice", text: `${m.name}: el dominio bajó ${-m.change} puntos en el último mes.` });
  }
  return { samples: samples.length, activity, precision, subjects, topics: topicDetail, concepts, hard, exams, gold, attention,
    weakConcepts: concepts.filter(c => c.weak).sort((a, b) => b.errors - a.errors), strongConcepts: concepts.filter(c => c.strong) };
}

// Topics to reinforce, with the concepts an adult marked in the school grades.
export function analyseGame(data, topics, now = Date.now()) {
  const evidence = evidenceOf(data, topics);
  const analysedTopics = [...topics.values()].map(({ subject, module, topic }) => {
    const samples = evidence.filter(m => m.topicId === topic.id);
    const mission = data.missions[topic.id];
    const pending = mission ? pendingOf(mission).filter(id => mission.questions[id]?.checks.some(r => r.status === "incorrect")).length : 0;
    const info = evaluateTopic(samples, pending, now);
    const concepts = new Set(info.concepts);
    for (const grade of data.schoolGrades ?? []) {
      if (grade.termId === module.id) for (const concept of grade.concepts ?? []) {
        if (topic.questions.some(p => p.conceptId === concept)) concepts.add(concept);
      }
    }
    return { subject, module, topic, info, concepts, priority: trainingPriority(info, samples, pending) };
  });
  const reinforcements = analysedTopics.filter(t => t.info.difficulty || t.concepts.size).sort(compareTrainings);
  const weeks = new Map();
  for (const sample of evidenceOf(data, topics, { history: true })) {
    // Mainland Ecuador stays at UTC−05:00 all year.
    const date = new Date(sample.moment - 5 * 3600000);
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    const monday = date.toISOString().slice(0, 10);
    const week = weeks.get(monday) ?? { total: 0, rightCount: 0 };
    week.total++;
    if (sample.status === "correct") week.rightCount++;
    weeks.set(monday, week);
  }
  return { evidence, analysedTopics, reinforcements, weeks: [...weeks].sort(([a], [b]) => a.localeCompare(b)).slice(-8) };
}
