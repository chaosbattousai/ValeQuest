// The saved game as the database keeps it: `recordsOf` turns a game into records and `gameFrom` turns them back.
// No screen, storage or network here.
import { slotKey } from "./equipment-slots.mjs";
import { currentHelp } from "./legacy-game.mjs";

const schema = 1;

// Times: numbers of milliseconds in the game (0 when it never happened), dates in the database.
const toDate = moment => moment ? new Date(moment).toISOString() : null;
const toMoment = date => date ? Date.parse(date) : 0;
const toIso = date => new Date(date).toISOString();
// Only the fields that have a value.
const known = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined && value !== null));
const numbered = rows => rows.map((row, position) => ({ position, ...row }));
const entries = object => Object.entries(object ?? {});
const helpsFrom = record => (record.helps ?? []).map(currentHelp);

// Answers -----------------------------------------------------------------------------------------------------
// A written text or the id of an option, true or false, a list of ids, or the option chosen for each item.
function answerRecord(value, results) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return { kind: "text", text_value: value };
  if (typeof value === "boolean") return { kind: "boolean", boolean_value: value };
  if (Array.isArray(value)) return { kind: "list", parts: numbered(value.map(choice_id => ({ choice_id }))) };
  return { kind: "match", parts: numbered(Object.entries(value).map(([item_id, choice_id]) => known({ item_id, choice_id, is_correct: results?.[item_id] }))) };
}
function answerFrom(record) {
  if (!record) return null;
  if (record.kind === "text") return record.text_value;
  if (record.kind === "boolean") return record.boolean_value;
  if (record.kind === "list") return (record.parts ?? []).map(part => part.choice_id);
  return Object.fromEntries((record.parts ?? []).map(part => [part.item_id, part.choice_id]));
}

const checkRecord = ({ status, answer, rows, helps, moment }) =>
  known({ ...answerRecord(answer, rows), is_correct: status === "correct", checked_at: toDate(moment), helps });
function checkFrom(record) {
  const rows = record.kind === "match" ? { rows: Object.fromEntries((record.parts ?? []).map(part => [part.item_id, part.is_correct])) } : {};
  return { status: record.is_correct ? "correct" : "incorrect", ...rows, answer: answerFrom(record), helps: helpsFrom(record), moment: toMoment(record.checked_at) };
}

// Missions ----------------------------------------------------------------------------------------------------
const questionRecord = (question_id, record, extra) => known({ question_id, ...extra, options: record.order.options, items: record.order.items,
  is_solved: record.solved, hints_seen: record.hintsSeen, helps: record.helps, helped_at: toDate(record.helpedAt), edited_at: toDate(record.editedAt),
  is_checked: record.check !== null, draft: answerRecord(record.draft), checks: record.checks.map(checkRecord) });
function questionFrom(record) {
  const checks = (record.checks ?? []).map(checkFrom);
  let last = null;
  if (record.is_checked) { const { helps, moment, ...check } = checks.at(-1); last = check; }
  return { order: { options: record.options ?? [], items: record.items ?? [] }, draft: answerFrom(record.draft), check: last,
    solved: record.is_solved, hintsSeen: record.hints_seen, helps: helpsFrom(record), helpedAt: toMoment(record.helped_at),
    ...(record.edited_at ? { editedAt: toMoment(record.edited_at) } : {}), checks };
}

const roundRecord = (round, is_current) => known({ round_key: round.id, is_current, question_index: round.index, is_finished: round.finished,
  questions: round.exercises.map(({ baseId, questionId, card }) => questionRecord(questionId, card, { base_question_id: baseId })) });
const roundFrom = record => ({ ...known({ id: record.round_key }), index: record.question_index, finished: record.is_finished,
  exercises: record.questions.map(question => ({ baseId: question.base_question_id, questionId: question.question_id, card: questionFrom(question) })) });

function missionRecord(topic_id, mission, is_current, position) {
  const phase = (ids, stage) => ids.map(id => questionRecord(id, mission.questions[id], { stage }));
  return known({ topic_id, is_current, position, attempt_key: mission.id, is_review: mission.review, pass_percent: mission.passPercent,
    stage: mission.stage, practice_index: mission.indexes.practice, challenge_index: mission.indexes.challenge, is_paused: mission.paused,
    is_training: Boolean(mission.freeTraining), review_reward: mission.reviewGold, helps: mission.helps,
    questions: [...phase(mission.phases.practice, "practice"), ...phase(mission.phases.challenge, "challenge")],
    rounds: [...mission.previousReinforcements.map(round => roundRecord(round, false)), ...(mission.reinforcement ? [roundRecord(mission.reinforcement, true)] : [])] });
}
function missionFrom(record) {
  const ids = stage => record.questions.filter(question => question.stage === stage).map(question => question.question_id);
  const rounds = record.rounds ?? [], current = rounds.find(round => round.is_current);
  return { ...known({ id: record.attempt_key, review: record.is_review, passPercent: record.pass_percent, reviewGold: record.review_reward }),
    ...(record.is_training ? { freeTraining: true } : {}), phases: { practice: ids("practice"), challenge: ids("challenge") },
    indexes: { practice: record.practice_index, challenge: record.challenge_index }, stage: record.stage, paused: record.is_paused,
    questions: Object.fromEntries(record.questions.map(question => [question.question_id, questionFrom(question)])),
    reinforcement: current ? roundFrom(current) : null, previousReinforcements: rounds.filter(round => !round.is_current).map(roundFrom), helps: helpsFrom(record) };
}

// Boss fights -------------------------------------------------------------------------------------------------
// The database knows the topic and term of a question: it ignores the ones sent and answers with its own.
const fightQuestionRecord = question => known({ question_id: question.id, topic_id: question.topicId, term_id: question.termId, phase_name: question.phase,
  is_extra: Boolean(question.reinforcement), options: question.options, items: question.items, edited_at: toDate(question.editedAt), answered_at: question.date,
  draft: answerRecord(question.draft), final: question.correct === null ? null : { ...answerRecord(question.answer), is_correct: question.correct } });
const fightQuestionFrom = record => ({ id: record.question_id, termId: record.term_id, topicId: record.topic_id, ...known({ phase: record.phase_name }),
  options: record.options ?? [], items: record.items ?? [], draft: answerFrom(record.draft), answer: answerFrom(record.final), correct: record.final?.is_correct ?? null,
  ...(record.edited_at ? { editedAt: toMoment(record.edited_at) } : {}), ...(record.answered_at ? { date: toIso(record.answered_at) } : {}),
  ...(record.is_extra ? { reinforcement: true } : {}) });

const rules = { winPercent: "win_percent", twoStarPercent: "two_star_percent", threeStarPercent: "three_star_percent", topicPercent: "topic_percent",
  maxQuestions: "max_questions", maxReinforcements: "max_reinforcements" };
// Values copied as they are, and marks that only exist when they are true.
const attemptValues = { id: "attempt_key", subjectId: "subject_id", index: "question_index", lives: "hearts", reducedCoverage: "has_reduced_coverage",
  planned: "planned_questions", xpEarned: "xp_earned", repeatedCopper: "repeated_coins", bonusGold: "reward_coins", starRules: "star_rule" };
const attemptMarks = { fight: "is_fight", fallen: "has_fallen", early: "ended_early", following: "keeps_fighting" };
const renamed = (source, names) => known(Object.fromEntries(Object.entries(names).map(([from, to]) => [to, source[from]])));
const inverted = names => Object.fromEntries(Object.entries(names).map(([from, to]) => [to, from]));

const fightRecord = (attempt, status, position, paused_subject_id) => known({ status, position, paused_subject_id,
  type: attempt.type === "dragon" ? "final_boss" : "boss", ...renamed(attempt, attemptValues), ...renamed(attempt.rules ?? {}, rules),
  ...Object.fromEntries(Object.entries(attemptMarks).map(([from, to]) => [to, Boolean(attempt[from])])),
  finished_at: attempt.date, topics_total: attempt.coverage?.topics, topics_covered: attempt.coverage?.covered,
  terms: numbered(attempt.selection.map(term_id => ({ term_id }))), chosen_topics: numbered((attempt.chosenTopics ?? []).map(topic_id => ({ topic_id }))),
  shortages: numbered((attempt.insufficient ?? []).map(({ topicId, available }) => ({ topic_id: topicId, available_questions: available }))),
  questions: attempt.questions.map(fightQuestionRecord) });
function fightFrom(record) {
  const chosen = (record.chosen_topics ?? []).map(({ topic_id }) => topic_id), shortages = record.shortages ?? [];
  return { type: record.type === "final_boss" ? "dragon" : "boss", ...renamed(record, inverted(attemptValues)),
    ...Object.fromEntries(Object.entries(attemptMarks).filter(([, name]) => record[name]).map(([name]) => [name, true])),
    ...(record.finished_at ? { date: toIso(record.finished_at) } : {}), ...(record.win_percent === undefined || record.win_percent === null ? {} : { rules: renamed(record, inverted(rules)) }),
    ...(record.topics_total === undefined || record.topics_total === null ? {} : { coverage: { topics: record.topics_total, covered: record.topics_covered } }),
    ...(record.is_fight || shortages.length ? { insufficient: shortages.map(row => ({ topicId: row.topic_id, available: row.available_questions })) } : {}),
    ...(chosen.length ? { chosenTopics: chosen } : {}), selection: record.terms.map(({ term_id }) => term_id), questions: record.questions.map(fightQuestionFrom) };
}

// Rewards, milestones and medals: the game packs what they are about in one text -------------------------------
const packed = {
  rewards: [
    ["topic_mission", /^mission:(?<topic_id>.+)$/u, row => `mission:${row.topic_id}`],
    ["chosen_topic", /^golem-topic:(?<term_id>[^:]+):(?<topic_id>.+)$/u, row => `golem-topic:${row.term_id}:${row.topic_id}`],
    ["boss", /^golem:(?<term_id>.+)$/u, row => `golem:${row.term_id}`],
    ["final_boss", /^dragon:(?<subject_id>[^:]+):(?<day>\d{4}-\d\d-\d\d)$/u, row => `dragon:${row.subject_id}:${row.day}`],
    ["review", /^review:(?<day>\d{4}-\d\d-\d\d)$/u, row => `review:${row.day}`],
    ["repeated_answers", /^fight:(?<attempt_finished_at>.+)$/u, row => `fight:${toIso(row.attempt_finished_at)}`]
  ],
  milestones: [
    ["subject_completed", /^subject:(?<subject_id>.+)$/u, row => `subject:${row.subject_id}`],
    ["term_completed", /^term:(?<term_id>.+)$/u, row => `term:${row.term_id}`],
    ["boss_faced", /^face-boss:(?<term_id>.+)$/u, row => `face-boss:${row.term_id}`],
    ["final_boss_times", /^face-dragon:times(?<goal>\d+)-(?<subject_id>.+)$/u, row => `face-dragon:times${row.goal}-${row.subject_id}`],
    ["final_boss_bank", /^face-dragon:bank-(?<subject_id>.+)$/u, row => `face-dragon:bank-${row.subject_id}`],
    ["final_boss_faced", /^face-dragon:(?<subject_id>.+)$/u, row => `face-dragon:${row.subject_id}`]
  ]
};
function unpack(list, id) {
  for (const [kind, pattern] of packed[list]) {
    const { groups } = pattern.exec(id) ?? {};
    if (groups) return { kind, ...groups, ...(groups.goal ? { goal: Number(groups.goal) } : {}) };
  }
  throw new Error("La partida tiene un premio o logro desconocido.");
}
const pack = (list, row) => packed[list].find(([kind]) => kind === row.kind)[2](row);
function medalRecord(key) {
  const { item_id, subject_id, number } = /^(?<item_id>[^#]+)(?:#(?:(?<subject_id>[^:]+):)?(?<number>\d+))?$/u.exec(key).groups;
  return known({ item_id, subject_id, number: number && Number(number) });
}
const medalFrom = ({ item_id, subject_id, number }) => number ? `${item_id}#${subject_id ? `${subject_id}:` : ""}${number}` : item_id;

// The whole game ----------------------------------------------------------------------------------------------
export function recordsOf(game) {
  const { preferences = {} } = game;
  const missions = [...entries(game.missions).map(([topicId, mission]) => missionRecord(topicId, mission, true, 0)),
    ...entries(game.history).flatMap(([topicId, earlier]) => earlier.map((mission, i) => missionRecord(topicId, mission, false, i)))];
  const fights = [...(game.exams ?? []).map((attempt, i) => fightRecord(attempt, "finished", i)),
    ...(game.activeExam ? [fightRecord(game.activeExam, "active", 0)] : []),
    ...entries(game.examsBySubject).map(([subjectId, attempt]) => fightRecord(attempt, "paused", 0, subjectId)),
    ...(game.otherExams ?? []).map((attempt, i) => fightRecord(attempt, "other", i))];
  return { schema, ...known({ economy: game.economy, active_topic_id: game.activeTopicId, loki_open_on_phone: preferences.lokiPhone, loki_open_on_desktop: preferences.lokiDesktop }),
    earned_questions: numbered((game.xpIds ?? []).map(question_id => ({ question_id }))),
    topic_stars: entries(game.topicStars).map(([topic_id, stars]) => ({ topic_id, stars })),
    rewards: numbered((game.rewards ?? []).map(({ id, count, moment }) => known({ ...unpack("rewards", id), amount: count, earned_at: toDate(moment) }))),
    purchases: numbered((game.purchases ?? []).map(({ id, accessory, price, moment }) => known({ purchase_key: id, item_id: accessory, price, bought_at: toDate(moment) }))),
    milestones: numbered((game.achievementMilestones ?? []).map(id => unpack("milestones", id))),
    worn_items: entries(preferences.storeEquipment).map(([key, { id, moment }]) => { const [pet, slot] = key.split("-"); return known({ pet, slot_id: slot, item_id: id, changed_at: toDate(moment) }); }),
    displayed_medals: numbered((preferences.displayedMedals ?? []).map(medalRecord)),
    translated_terms: entries(preferences.languages).map(([term_id, is_on]) => ({ term_id, is_on })),
    concept_reviews: entries(preferences.reviews).map(([concept_id, moment]) => known({ concept_id, reviewed_at: toDate(moment) })),
    subject_sessions: entries(preferences.subjectSessions).map(([subject_id, { topicId, updated }]) => known({ subject_id, topic_id: topicId, opened_at: toDate(updated) })),
    abandoned_attempts: (game.abandonedExams ?? []).map(attempt_key => ({ attempt_key })),
    mission_attempts: missions, boss_attempts: fights };
}

export function gameFrom(records) {
  if (records?.schema !== schema) throw new Error("Esta versión no puede leer la partida. Actualiza la página.");
  const byId = (rows, key, value) => Object.fromEntries((rows ?? []).map(row => [row[key], value(row)]));
  const history = {}, fights = status => (records.boss_attempts ?? []).filter(row => row.status === status);
  for (const mission of (records.mission_attempts ?? []).filter(row => !row.is_current)) (history[mission.topic_id] ??= []).push(missionFrom(mission));
  return { version: 2, ...known({ economy: records.economy }), activeTopicId: records.active_topic_id ?? null,
    missions: byId((records.mission_attempts ?? []).filter(row => row.is_current), "topic_id", missionFrom), history,
    preferences: { ...known({ lokiPhone: records.loki_open_on_phone, lokiDesktop: records.loki_open_on_desktop }),
      storeEquipment: Object.fromEntries((records.worn_items ?? []).map(row => [slotKey(row.pet, row.slot_id), { id: row.item_id ?? null, moment: toMoment(row.changed_at) }])),
      displayedMedals: (records.displayed_medals ?? []).map(medalFrom), languages: byId(records.translated_terms, "term_id", row => row.is_on),
      reviews: byId(records.concept_reviews, "concept_id", row => toMoment(row.reviewed_at)),
      subjectSessions: byId(records.subject_sessions, "subject_id", row => ({ topicId: row.topic_id, updated: toMoment(row.opened_at) })) },
    xpIds: (records.earned_questions ?? []).map(row => row.question_id), topicStars: byId(records.topic_stars, "topic_id", row => row.stars),
    rewards: (records.rewards ?? []).map(row => ({ id: pack("rewards", row), count: row.amount, moment: toMoment(row.earned_at) })),
    purchases: (records.purchases ?? []).map(row => ({ id: row.purchase_key, accessory: row.item_id, price: row.price, moment: toMoment(row.bought_at) })),
    achievementMilestones: (records.milestones ?? []).map(row => pack("milestones", row)),
    exams: fights("finished").map(fightFrom), activeExam: fights("active").map(fightFrom)[0] ?? null,
    examsBySubject: byId(fights("paused"), "paused_subject_id", fightFrom), otherExams: fights("other").map(fightFrom),
    abandonedExams: (records.abandoned_attempts ?? []).map(row => row.attempt_key) };
}
