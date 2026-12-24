// A made-up game that uses everything a saved game can hold, over the real study content.
import { firstTerm } from "../scripts/content.mjs";

const term = firstTerm("sociales"), [topic, otherTopic] = term.topics;
const finalBossSubject = "sociales", moment = Date.parse("2026-12-05T15:30:00.250Z"), date = "2026-12-05T15:40:00.125Z";
const ofType = type => term.topics.flatMap(({ questions }) => questions).find(({ type: kind }) => kind === type);
const [choice, statement, written, match, order] = ["single_choice", "true_false", "written", "match", "order"].map(ofType);
const ids = list => (list ?? []).map(({ id }) => id).reverse();
const shown = question => ({ options: ids(question.options), items: ids(question.items) });
const pairs = Object.fromEntries(match.items.map(({ id }, i) => [id, i ? match.options[0].id : ""]));

const check = (answer, status = "correct", extra = {}) => ({ status, answer, helps: [], moment, ...extra });
const card = (question, checks = [], extra = {}) => {
  const { helps, moment, ...last } = checks.at(-1) ?? {};
  return { order: shown(question), draft: null, check: checks.length ? last : null, solved: last.status === "correct", hintsSeen: 0,
    helps: [], helpedAt: 0, checks, ...extra };
};
const round = (id, finished) => ({ id, index: 0, finished, exercises: [{ baseId: choice.id, questionId: written.id, card: card(written, [check("marzo")]) }] });
export const mission = (id, extra = {}) => ({ id, review: false, passPercent: 80, reviewGold: 2, phases: { practice: [choice.id, statement.id, order.id], challenge: [match.id, written.id] },
  indexes: { practice: 2, challenge: 1 }, stage: "challenge", paused: true,
  questions: {
    [choice.id]: card(choice, [check("opcion-2", "incorrect", { helps: ["concept"] }), check("opcion-1")], { hintsSeen: 1, helps: ["concept", "hint-1"], helpedAt: moment }),
    [statement.id]: card(statement, [check(false, "incorrect")], { editedAt: moment }),
    [order.id]: card(order, [], { draft: ids(order.items) }),
    [match.id]: card(match, [check(pairs, "incorrect", { rows: Object.fromEntries(Object.keys(pairs).map((key, i) => [key, i === 1])) })], { draft: pairs }),
    [written.id]: card(written, [], { draft: "mar" })
  }, reinforcement: null, previousReinforcements: [], helps: ["concept"], ...extra });

const fightQuestion = (question, answer, correct, extra = {}) => ({ id: question.id, termId: term.id, topicId: term.topics.find(({ questions }) => questions.includes(question)).id,
  options: shown(question).options, items: shown(question).items, draft: null, answer, correct, ...extra });
const rules = { winPercent: 80, twoStarPercent: 90, threeStarPercent: 100, topicPercent: 50, maxQuestions: 30, maxReinforcements: 5 };
const fight = (id, extra = {}) => ({ id, type: "boss", subjectId: finalBossSubject, selection: [term.id], index: 1, lives: 3, fight: true, insufficient: [], rules,
  questions: [fightQuestion(choice, "opcion-1", true, { phase: "Defensa", editedAt: moment, date }), fightQuestion(statement, null, null, { draft: true, reinforcement: true })], ...extra });

export const boughtItem = "test-cap", wonMedal = "test-medal";
export const fullGame = {
  version: 2, economy: 2, activeTopicId: topic.id,
  // The current round without an earlier one, and the other way round.
  missions: { [topic.id]: mission("m2", { reinforcement: round("r1", false), stage: "reinforcement" }), [otherTopic.id]: mission("m3", { freeTraining: true, stage: "lesson", paused: false }) },
  history: { [topic.id]: [mission("m0", { previousReinforcements: [round("r2", true), round("r3", true)], stage: "summary" }), mission("m1", { stage: "practice" })] },
  preferences: { lokiPhone: false, lokiDesktop: true, storeEquipment: { "haru-head": { id: boughtItem, moment }, "loki-neck": { id: null, moment } },
    displayedMedals: [`${wonMedal}#${finalBossSubject}:2`, `${wonMedal}#3`, wonMedal], languages: { [term.id]: true }, reviews: { [choice.conceptId]: moment },
    subjectSessions: { [finalBossSubject]: { topicId: topic.id, updated: moment } } },
  xpIds: [written, choice, match].map(({ id }) => id), topicStars: { [topic.id]: 3 },
  rewards: [[`mission:${topic.id}`, 10], [`golem-topic:${term.id}:${topic.id}`, 5], [`golem:${term.id}`, 50], [`dragon:${finalBossSubject}:2026-12-05`, 100], ["review:2026-12-05", 2], [`fight:${date}`, 3]]
    .map(([id, count]) => ({ id, count, moment })),
  purchases: [{ id: "purchase-1", accessory: boughtItem, price: 20, moment }],
  achievementMilestones: [`subject:${finalBossSubject}`, `term:${term.id}`, `face-boss:${term.id}`, `face-dragon:times3-${finalBossSubject}`, `face-dragon:bank-${finalBossSubject}`, `face-dragon:${finalBossSubject}`],
  exams: [
    fight("b1", { date, coverage: { topics: 2, covered: 1 }, reducedCoverage: true, insufficient: [{ topicId: topic.id, available: 1 }], chosenTopics: [otherTopic.id, topic.id], planned: 2, xpEarned: 1, repeatedCopper: 1, bonusGold: 50, starRules: 2, fallen: true, early: true, following: true }),
    // Before attempts had an id, hearts or rules.
    (({ id, lives, fight, insufficient, rules: _, ...old }) => ({ ...old, date, type: "dragon" }))(fight("old"))],
  activeExam: fight("b2"), examsBySubject: { [finalBossSubject]: fight("b3", { type: "dragon" }) }, otherExams: [fight("b4"), fight("b5")], abandonedExams: ["b6", "b7"]
};

// The content and the two store items the game mentions.
export async function loadWhatTheGameUses(db) {
  const { contentSql, readContent } = await import("../scripts/content.mjs");
  await db.exec(contentSql(readContent()));
  await db.exec(`insert into public.store_items (id, slot_id, name, price, for_sale, kind, icon, earned_by, subject_id) values
    ('${boughtItem}', 'head', 'Gorra', 20, true, 'simple', 'a.png', null, null), ('${wonMedal}', 'medal', 'Medalla', 9, false, 'simple', 'b.png', 'term_passed', '${finalBossSubject}')`);
}
