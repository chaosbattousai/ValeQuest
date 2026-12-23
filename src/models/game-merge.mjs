import { mergePurchases, mergeEquipment } from "./purchases.mjs";
import { migrateEconomy } from "./rewards.mjs";

// Merges the game of this device with the one in the cloud when both moved on.
// What was earned and the histories are joined; where nothing can be added, the latest activity wins.
const stable = value => JSON.stringify(value, (_, v) => v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);

function join(key, ...lists) {
  const map = new Map();
  for (const item of lists.flatMap(list => list ?? [])) {
    const id = key(item);
    if (!map.has(id)) map.set(id, item);
  }
  return [...map.values()];
}

const cardsOf = mission => [...Object.values(mission.questions),
  ...[...(mission.previousReinforcements ?? []), mission.reinforcement].filter(Boolean).flatMap(r => r.exercises.map(example => example.card))];
const cardActivity = f => Math.max(f.editedAt ?? 0, f.helpedAt ?? 0, ...(f.checks ?? []).map(r => r.moment));
const activity = mission => Math.max(0, ...cardsOf(mission).map(cardActivity));
const identity = mission => mission.id ?? stable([mission.phases, Object.entries(mission.questions).sort(([a], [b]) => a.localeCompare(b)).map(([id, f]) => [id, f.order])]);
const roundIdentity = round => round.id ?? stable(round.exercises.map(example => [example.baseId, example.questionId, example.card.order]));
const roundActivity = round => Math.max(0, ...round.exercises.map(example => cardActivity(example.card)));

function mergeById(list, key, merge) {
  const map = new Map();
  for (const item of list) {
    const id = key(item);
    map.set(id, map.has(id) ? merge(item, map.get(id)) : item);
  }
  return [...map.values()];
}

function mergeCard(local, remote) {
  if (stable(local) === stable(remote)) return local;
  const checks = join(stable, remote.checks, local.checks).sort((a, b) => a.moment - b.moment);
  const draftMoment = f => f.editedAt ?? f.checks?.at(-1)?.moment ?? 0;
  const useRemote = draftMoment(remote) > draftMoment(local)
    || (draftMoment(remote) === draftMoment(local) && local.draft == null);
  const card = useRemote ? remote : local;
  const last = checks.at(-1);
  const check = last ? { ...last } : null;
  if (check) {
    delete check.moment;
    delete check.helps;
  }
  return { ...card, check, checks, solved: local.solved || remote.solved,
    hintsSeen: Math.max(local.hintsSeen, remote.hintsSeen),
    helps: [...new Set([...(local.helps ?? []), ...(remote.helps ?? [])])],
    helpedAt: Math.max(local.helpedAt ?? 0, remote.helpedAt ?? 0) };
}

function mergeRound(local, remote) {
  const preferred = Number(remote.finished) > Number(local.finished) || remote.index > local.index ? remote : local;
  const foreign = preferred === local ? remote : local;
  return { ...preferred, finished: local.finished || remote.finished,
    exercises: preferred.exercises.map((example, i) => ({ ...example, card: mergeCard(example.card, foreign.exercises[i].card) })) };
}

function mergeMission(local, remote) {
  if (stable(local) === stable(remote)) return local;
  const preferred = activity(remote) > activity(local) ? remote : local;
  const questions = Object.fromEntries(Object.keys(preferred.questions)
    .map(id => [id, mergeCard(local.questions[id], remote.questions[id])]));
  const rounds = mergeById([...(remote.previousReinforcements ?? []), remote.reinforcement, ...(local.previousReinforcements ?? []), local.reinforcement]
    .filter(Boolean), roundIdentity, mergeRound).sort((a, b) => roundActivity(a) - roundActivity(b));
  const active = preferred.reinforcement ? rounds.find(r => roundIdentity(r) === roundIdentity(preferred.reinforcement)) : rounds.at(-1);
  return { ...preferred, questions, helps: [...new Set([...(local.helps ?? []), ...(remote.helps ?? [])])],
    reinforcement: active ?? null, previousReinforcements: rounds.filter(r => r !== active) };
}

const legacyKey = attempt => `${attempt.type}|${stable(attempt.questions.filter(p => !p.reinforcement).map(p => [p.id, p.options]))}`;
const attemptKey = attempt => attempt.id ?? legacyKey(attempt);
function mergeExam(local, remote) {
  const preferred = remote.index > local.index ? remote : local;
  if (remote.index !== local.index || !preferred.questions[preferred.index]) return preferred;
  const a = local.questions[local.index], b = remote.questions[remote.index];
  if (a.id !== b.id || (b.editedAt ?? 0) <= (a.editedAt ?? 0)) return local;
  return { ...local, questions: local.questions.map((card, i) => i === local.index ? b : card) };
}

// The stars of a topic never go down: each topic keeps the best of both devices (only whole numbers from 0 to 3).
function mergeStars(...sides) {
  const joined = {};
  for (const side of sides) {
    if (side === null || typeof side !== "object" || Array.isArray(side)) continue;
    for (const [id, value] of Object.entries(side)) {
      if (Number.isInteger(value) && value >= 0 && value <= 3) joined[id] = Math.max(joined[id] ?? 0, value);
    }
  }
  return joined;
}

export function mergeGames(local, remote, subjectOf = attempt => attempt.subjectId ?? attempt.selection?.[0]) {
  local = migrateEconomy(local); remote = migrateEconomy(remote); // a side that was not converted would be worth something else
  const joined = { ...remote, ...local, missions: {}, history: {} };
  joined.xpIds = [...new Set([...(remote.xpIds ?? []), ...(local.xpIds ?? [])])];
  if (local.topicStars !== undefined || remote.topicStars !== undefined) joined.topicStars = mergeStars(remote.topicStars, local.topicStars);
  joined.rewards = join(p => p.id, remote.rewards, local.rewards);
  if (local.coinAdjustments || remote.coinAdjustments) joined.coinAdjustments = remote.coinAdjustments ?? [];
  if (local.purchases || remote.purchases) joined.purchases = mergePurchases(joined, local.purchases, remote.purchases);
  if (local.achievementMilestones || remote.achievementMilestones) joined.achievementMilestones = [...new Set([...(remote.achievementMilestones ?? []), ...(local.achievementMilestones ?? [])])];
  if (remote.schoolGrades !== undefined) joined.schoolGrades = remote.schoolGrades;
  joined.exams = join(i => i.id ?? `${i.date}|${legacyKey(i)}`, remote.exams, local.exams)
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const id of new Set([...Object.keys(remote.missions), ...Object.keys(local.missions),
    ...Object.keys(remote.history), ...Object.keys(local.history)])) {
    const own = local.missions[id], foreign = remote.missions[id];
    const contains = (game, mission) => (game.history[id] ?? []).some(m => identity(m) === identity(mission));
    let added = own ?? foreign;
    if (own && foreign && identity(own) !== identity(foreign)) {
      // Whoever already archived the attempt of the other started a later one, even without answers yet.
      if (contains(local, foreign)) added = own;
      else if (contains(remote, own)) added = foreign;
      else added = activity(foreign) > activity(own) ? foreign : own;
    }
    const others = [foreign, own].filter(m => m && (identity(m) === identity(added) || m.id || activity(m)));
    const attempts = mergeById([...(remote.history[id] ?? []), ...(local.history[id] ?? []), ...others], identity, mergeMission);
    const isCurrent = added && attempts.find(m => identity(m) === identity(added));
    if (isCurrent) joined.missions[id] = isCurrent;
    const history = attempts.filter(m => m !== isCurrent);
    if (history.length) joined.history[id] = history;
  }

  const finished = new Set(joined.exams.map(attemptKey));
  joined.abandonedExams = [...new Set([...(remote.abandonedExams ?? []), ...(local.abandonedExams ?? [])])];
  const abandoned = new Set(joined.abandonedExams);
  const pending = attempt => attempt && !finished.has(attemptKey(attempt)) && !abandoned.has(attempt.id) ? attempt : null;
  const active = [local.activeExam, remote.activeExam].filter(pending);
  const paused = [...Object.entries(local.examsBySubject ?? {}), ...Object.entries(remote.examsBySubject ?? {})];
  const inProgress = mergeById([
    ...(remote.otherExams ?? []), ...(local.otherExams ?? []),
    ...paused.map(([, attempt]) => attempt).reverse(), ...[...active].reverse()
  ].filter(pending), attemptKey, mergeExam);
  joined.activeExam = inProgress.find(i => active[0] && attemptKey(i) === attemptKey(active[0])) ?? null;
  joined.examsBySubject = {};
  joined.otherExams = [];
  for (const attempt of inProgress) {
    if (attempt === joined.activeExam) continue;
    const subject = paused.find(([, i]) => attemptKey(i) === attemptKey(attempt))?.[0] ?? subjectOf(attempt);
    if (subject && !joined.examsBySubject[subject]) joined.examsBySubject[subject] = attempt;
    else joined.otherExams.push(attempt);
  }

  const a = remote.preferences ?? {}, b = local.preferences ?? {};
  const sessions = { ...a.subjectSessions };
  for (const [id, session] of Object.entries(b.subjectSessions ?? {})) {
    if ((session.updated ?? 0) >= (sessions[id]?.updated ?? 0)) sessions[id] = session;
  }
  const reviews = { ...a.reviews };
  for (const [id, moment] of Object.entries(b.reviews ?? {})) reviews[id] = Math.max(moment, reviews[id] ?? 0);
  joined.preferences = { ...a, ...b, subjectSessions: sessions, reviews };
  if (a.storeEquipment || b.storeEquipment) joined.preferences.storeEquipment = mergeEquipment(joined, b.storeEquipment, a.storeEquipment);
  joined.activeTopicId = [local.activeTopicId, remote.activeTopicId].find(id => id && joined.missions[id]) ?? null;
  return joined;
}

// Grades written here that still have to reach the server.
export function pendingGrades(local, remote, currentProfile, profile) {
  const known = new Set((remote.schoolGrades ?? []).map(grade => grade.id));
  const earlier = currentProfile ? [] : local.schoolGrades ?? [];
  return [...local.localGrades ?? [], ...earlier.filter(grade => !known.has(grade.id)).map(grade => ({ profile, grade }))];
}
