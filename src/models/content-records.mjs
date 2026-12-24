// The records of the content editor: which fields each one has and how a form becomes what the server saves. No screen and no texts here.

const text = (name, max, extra = {}) => ({ name, kind: "text", max, required: true, ...extra });
const long = (name, max, extra = {}) => ({ name, kind: "long", max, required: true, ...extra });
const html = (name, extra = {}) => ({ name, kind: "html", required: true, ...extra });
const number = (name, min, max, extra = {}) => ({ name, kind: "number", min, max, required: true, ...extra });
const choice = (name, values, extra = {}) => ({ name, kind: "choice", values, required: true, ...extra });
const link = (name, table, extra = {}) => ({ name, kind: "link", table, required: true, ...extra });
const links = (name, table) => ({ name, kind: "links", table });
const optional = { required: false };
const translated = { required: false, translated: true };
const position = number("position", 0, 9999);

// Metrics that count something; the others are yes or no, with goal 1.
const counted = ["correct_answers", "exams_finished", "reviews_passed", "items_bought", "final_boss_faced"];
const metrics = [...counted, "subject_passed", "final_boss_beaten", "final_boss_bank_seen", "term_passed", "boss_faced", "boss_beaten", "topic_passed"];

// `parent` is the column that links to the level above; `title` names the record in the list. A `single` record is neither created nor deleted.
export const records = {
  subjects: { title: "name", fields: [text("name", 60), text("motto", 60, optional), choice("icon", ["castle", "book", "globe", "flask"]),
    choice("scene", ["path", "library", "refuge", "valley"]), number("scene_x", 0, 100, { initial: 50 }), number("scene_y", 0, 100, { initial: 38 }),
    number("scene_zoom", 100, 400, optional), link("final_boss_id", "creatures", { only: { kind: "dragon" } }), position] },
  terms: { title: "name", parent: "subject_id", fields: [text("name", 60), choice("translation_language", ["", "es"], optional),
    link("boss_id", "creatures", { only: { kind: "golem" } }), position] },
  topics: { title: "name", parent: "term_id", fields: [text("name", 200), long("summary", 2000), html("explanation_html"), html("example_html"),
    number("mission_size", 3, 60, { initial: 8 }), { name: "objectives", kind: "objectives" }, links("help_sheets", "help_sheets"), links("images", "content_images"),
    text("translated_name", 200, translated), long("translated_summary", 2000, translated),
    html("translated_explanation_html", translated), html("translated_example_html", translated), position] },
  questions: { title: "statement", parent: "topic_id", fields: [
    choice("type", ["single_choice", "multiple_choice", "true_false", "written", "match", "classify", "order"]),
    link("topic_id", "topics"), link("concept_id", "concepts"), link("source_id", "content_sources"),
    number("difficulty", 1, 4, { initial: 1 }), choice("level", ["", "comprehension", "application", "mastery"], optional),
    text("instruction", 160, optional), long("context", 4000, optional), long("statement", 2000), link("image_id", "content_images", optional),
    { name: "answer", kind: "answer" }, long("first_hint", 1000), long("second_hint", 1000), long("explanation", 2000), links("help_sheets", "help_sheets"),
    { name: "show_solution", kind: "check" }, { name: "in_exams", kind: "check", initial: true }, long("editor_note", 1000, optional),
    long("translated_statement", 2000, translated), long("translated_first_hint", 1000, translated),
    long("translated_second_hint", 1000, translated), long("translated_explanation", 2000, translated), position] },
  concepts: { title: "name", parent: "term_id", fields: [text("name", 200), number("priority", 1, 999, optional), link("image_id", "content_images", optional),
    text("translated_name", 200, translated), long("translated_definition", 2000, translated), position] },
  help_sheets: { title: "title", parent: "term_id", fields: [text("title", 200), text("label", 120), html("html", optional),
    text("translated_title", 200, translated), text("translated_label", 120, translated), html("translated_html", translated), position] },
  glossary_entries: { title: "word", parent: "term_id", fields: [text("word", 120), long("definition", 2000),
    text("translated_word", 120, translated), long("translated_definition", 2000, translated), position] },
  content_images: { title: "title", parent: "term_id", fields: [{ name: "file", kind: "file", required: true }, text("title", 200), long("description", 500), long("alt", 1000),
    text("translated_title", 200, translated), long("translated_description", 500, translated), position] },
  content_sources: { title: "title", parent: "term_id", fields: [text("title", 200), long("scope", 500, optional), position] },
  // The kind of a creature is chosen once: terms and subjects count on it.
  creatures: { title: "name", fields: [choice("kind", ["golem", "dragon"], { onlyNew: true }), text("name", 60), text("short_name", 30), { name: "phases", kind: "phases" }, position] },
  achievements: { title: "name", fields: [text("name", 80), text("requirement", 160), choice("metric", metrics), number("goal", 1, 100000, { initial: 1 }),
    choice("icon", ["star", "laurel", "trophy", "book", "coin", "castle", "dragon", "shield", "flag"]), position] },
  game_rules: { single: true, fields: [number("mission_reward", 1, 10000), number("daily_review_reward", 1, 10000), number("boss_reward", 1, 10000), number("final_boss_reward", 1, 10000),
    number("chosen_topics_percent", 1, 100), number("win_percent", 50, 100), number("two_star_percent", 50, 100), number("three_star_percent", 50, 100),
    number("topic_percent", 1, 100), number("questions_per_topic", 1, 10), number("max_questions", 10, 200), number("max_reinforcements", 0, 199),
    number("mission_pass_percent", 50, 100), number("topic_one_star_percent", 1, 100), number("topic_two_star_percent", 1, 100), number("topic_three_star_percent", 1, 100),
    number("xp_per_level", 10, 10000, { step: 10 }), number("mastery_percent", 1, 100), number("priority_percent", 1, 100),
    number("review_after_days", 1, 365), number("retry_after_hours", 0, 720)] }
};
// What hangs from a term; questions hang from one of its topics.
export const termOf = (table, row, tables) => table === "questions" ? tables.topics.find(topic => topic.id === row.topic_id)?.term_id : row.term_id;

const partsOf = (tables, name, key, id) => (tables[name] ?? []).filter(row => row[key] === id);
// A record with its parts, ready to edit.
export function openRecord(table, row, tables) {
  if (table === "topics") return { ...row, objectives: partsOf(tables, "topic_objectives", "topic_id", row.id),
    help_sheets: partsOf(tables, "topic_help_sheets", "topic_id", row.id).map(link => link.help_sheet_id), images: partsOf(tables, "topic_images", "topic_id", row.id).map(link => link.image_id) };
  if (table === "questions") return { ...row, options: partsOf(tables, "question_options", "question_id", row.id), items: partsOf(tables, "question_items", "question_id", row.id),
    answers: partsOf(tables, "question_answers", "question_id", row.id), help_sheets: partsOf(tables, "question_help_sheets", "question_id", row.id).map(link => link.help_sheet_id) };
  if (table === "creatures") return { ...row, phases: partsOf(tables, "creature_phases", "creature_id", row.id) };
  return row;
}
export function newRecord(table, parentId, tables) {
  const { parent, fields } = records[table];
  const siblings = tables[table].filter(row => !parent || row[parent] === parentId);
  return { ...Object.fromEntries(fields.filter(field => field.initial !== undefined).map(field => [field.name, field.initial])),
    ...(parent ? { [parent]: parentId } : {}), position: Math.max(0, ...siblings.map(row => row.position)) + 1 };
}

const clean = value => typeof value === "string" ? value.trim() || null : value ?? null;
// Text of the fields as they were typed, turned into columns: an empty one is null.
export function fieldValues(table, typed) {
  const values = Object.fromEntries(records[table].fields.filter(({ kind }) => !["objectives", "phases", "links", "answer", "file"].includes(kind))
    .filter(({ name }) => Object.hasOwn(typed, name))
    .map(({ name, kind }) => [name, kind === "number" ? (clean(typed[name]) === null ? null : Number(typed[name])) : kind === "check" ? Boolean(typed[name]) : clean(typed[name])]));
  if (table === "achievements" && !counted.includes(values.metric)) values.goal = 1;
  return values;
}
export const objectiveRows = rows => rows.filter(row => clean(row.text)).map(row => ({ text: clean(row.text), ...withTranslation(row) }));
export const phaseRows = rows => rows.filter(row => clean(row.text)).map(row => ({ text: clean(row.text) }));
// What a question keeps from before when it is saved again: everything but its answer key.
export function withoutAnswer({ options: _, items: __, answers: ___, true_false_answer: ____, ignore_accents: _____, ...kept }) { return kept; }

// Rows that already existed keep their id: saved games point to it.
function withIds(rows, prefix) {
  const used = new Set(rows.map(row => row.id).filter(Boolean));
  let next = 1;
  return rows.map(row => {
    if (row.id) return row;
    while (used.has(`${prefix}${next}`)) next++;
    used.add(`${prefix}${next}`);
    return { ...row, id: `${prefix}${next}` };
  });
}
const written = rows => (rows ?? []).filter(row => clean(row.text) || clean(row.pair) || row.id).map(row => ({ ...row, text: clean(row.text) }));
const withTranslation = ({ translated_text: value }) => clean(value) ? { translated_text: clean(value) } : {};

// The answer key of a question from the rows of the form:
// options { id, text, translated_text, is_correct }; pairs { id, text, optionId, pair, translated_text }; items { id, text, category }; answers { text, note }.
export function answerParts(type, { options, pairs, items, answers, trueFalse, ignoreAccents }) {
  const optionRow = option => ({ id: option.id, text: option.text, ...withTranslation(option) });
  switch (type) {
    case "true_false": return { true_false_answer: trueFalse === "true" };
    case "written": return { ignore_accents: Boolean(ignoreAccents), answers: written(answers).filter(row => row.text).map(({ text, note }) => ({ text, ...(clean(note) ? { note: clean(note) } : {}) })) };
    case "order": return { items: withIds(written(items), "e").map(({ id, text }, i) => ({ id, text, correct_position: i + 1 })) };
    case "match": {
      const rows = withIds(written(pairs), "e");
      const right = withIds(rows.map(row => ({ id: row.optionId, text: clean(row.pair), translated_text: row.translated_text })), "o");
      return { options: right.map(optionRow), items: rows.map(({ id, text }, i) => ({ id, text, option_id: right[i].id })) };
    }
    case "classify": {
      // `category` is the place of the option in the form: a new one has no id yet.
      const categories = withIds((options ?? []).map(option => ({ ...option, text: clean(option.text) })), "o");
      return { options: categories.filter(option => option.text).map(optionRow),
        items: withIds(written(items), "e").map(({ id, text, category }) => ({ id, text, option_id: categories[Number(category)]?.id })) };
    }
    default: return { options: withIds(written(options), "o").map(option => ({ ...optionRow(option), is_correct: Boolean(option.is_correct) })) };
  }
}

// The first field that stops a record from being saved; the server checks everything again.
export const missingField = (table, values, needsFile = false) => records[table].fields.find(({ name, kind, required }) => required
  && (kind === "file" ? needsFile : Object.hasOwn(values, name) && values[name] === null))?.name ?? null;

export const matches = (row, table, search) => !search || row[records[table].title].toLocaleLowerCase("es").includes(search.trim().toLocaleLowerCase("es"));
