import { rulesFromRow } from "./game-rules.mjs";

// Turns the content tables into what the game plays: a catalogue of subjects and their terms, with the field names the engine uses, the rules and the achievements.
// `content` is { schema, version, tables }: the server answers it and the build embeds a copy of the same shape.
export const CONTENT_SCHEMA = 2;

export const questionTypes = { single_choice: "single_choice", multiple_choice: "multiple_choice", true_false: "true_false",
  written: "written", match: "match", classify: "classify", order: "order" };
const levels = { comprehension: "comprehension", application: "application", mastery: "mastery" };
const mimeTypes = { svg: "image/svg+xml", png: "image/png", webp: "image/webp", jpg: "image/jpeg" };
export const imageType = file => mimeTypes[file.split(".").at(-1)];

// Content without questions cannot be played: the device keeps the copy it has.
export const isContent = content => content?.schema === CONTENT_SCHEMA && typeof content.version === "string"
  && Array.isArray(content.tables?.subjects) && content.tables.questions?.length > 0 && content.tables.game_rules?.length === 1;

// Leaves out what has no value, as the engine expects.
const compact = record => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined && value !== null && !(Array.isArray(value) && !value.length)));
const groupBy = (rows, key) => Map.groupBy ? Map.groupBy(rows, row => row[key])
  : rows.reduce((groups, row) => groups.set(row[key], [...groups.get(row[key]) ?? [], row]), new Map());

export function questionAnswer(question, { options = [], items = [], answers = [] }) {
  switch (question.type) {
    case "single_choice": return { optionId: options.find(option => option.is_correct).id };
    case "multiple_choice": return { optionIds: options.filter(option => option.is_correct).map(option => option.id) };
    case "true_false": return { value: question.true_false_answer };
    case "order": return { order: [...items].sort((a, b) => a.correct_position - b.correct_position).map(item => item.id) };
    case "written": {
      const notes = [...groupBy(answers.filter(answer => answer.note), "note")];
      return compact({ accepted: answers.map(answer => answer.text), ignoreAccents: question.ignore_accents,
        supplements: notes.map(([grade, same]) => ({ answers: same.map(answer => answer.text), grade })) });
    }
    default: return { matches: Object.fromEntries(items.map(item => [item.id, item.option_id])) };
  }
}

function buildQuestion(question, parts, language) {
  const { options = [], items = [], helpSheets = [] } = parts;
  const translated = language && question.translated_statement;
  return { helps: [], ...compact({
    id: question.id, conceptId: question.concept_id, sourceId: question.source_id, type: questionTypes[question.type], difficulty: question.difficulty,
    teachingLevel: levels[question.level], instruction: question.instruction, context: question.context, statement: question.statement,
    illustrations: question.image_id ? [question.image_id] : null,
    options: options.map(({ id, text }) => ({ id, text })), items: items.map(({ id, text }) => ({ id, text })),
    answer: questionAnswer(question, parts), hints: [question.first_hint, question.second_hint], explanation: question.explanation,
    showSolutionOnMiss: question.show_solution || null, helps: helpSheets.map(link => link.help_sheet_id),
    // A retired question only exists for the games that already have it: nothing new may choose it.
    retired: question.status === "retired" || null, inExams: question.in_exams && question.status === "active" ? null : false,
    translations: translated ? { [language]: compact({ statement: question.translated_statement,
      options: options.some(option => option.translated_text) ? Object.fromEntries(options.filter(option => option.translated_text).map(option => [option.id, option.translated_text])) : null,
      hints: question.translated_first_hint && question.translated_second_hint ? [question.translated_first_hint, question.translated_second_hint] : null,
      explanation: question.translated_explanation }) } : null
  }) };
}

function buildTerm(term, find, imageSource, creature) {
  const language = term.translation_language;
  const translation = record => { const value = compact(record); return language && Object.keys(value).length ? { [language]: value } : null; };
  const rows = name => find(name, "term_id", term.id);
  const topics = rows("topics").map(topic => {
    const objectives = find("topic_objectives", "topic_id", topic.id);
    const questions = find("questions", "topic_id", topic.id).filter(question => question.status !== "draft");
    return { helps: [], ...compact({
      id: topic.id, name: topic.name, summary: topic.summary, goals: objectives.map(item => item.text),
      explanationHtml: topic.explanation_html, exampleHtml: topic.example_html,
      helps: find("topic_help_sheets", "topic_id", topic.id).map(link => link.help_sheet_id),
      pictures: find("topic_images", "topic_id", topic.id).map(link => link.image_id),
      missionSize: topic.mission_size, legacyMissionSize: topic.legacy_mission_size,
      questions: questions.map(question => buildQuestion(question, {
        options: find("question_options", "question_id", question.id), items: find("question_items", "question_id", question.id),
        answers: find("question_answers", "question_id", question.id), helpSheets: find("question_help_sheets", "question_id", question.id) }, language)),
      translations: topic.translated_name && topic.translated_explanation_html && topic.translated_example_html ? translation({ name: topic.translated_name, summary: topic.translated_summary,
        goals: objectives.every(item => item.translated_text) ? objectives.map(item => item.translated_text) : null,
        explanationHtml: topic.translated_explanation_html, exampleHtml: topic.translated_example_html }) : null
    }) };
  }).filter(topic => topic.questions); // a topic without published questions is still being written
  const glossary = rows("glossary_entries");
  const concepts = rows("concepts");
  return compact({
    subjectId: term.subject_id, id: term.id, name: term.name, boss: creature(term.boss_id),
    concepts: concepts.map(concept => compact({ id: concept.id, name: concept.name, pictures: concept.image_id ? [concept.image_id] : null,
      translations: translation({ name: concept.translated_name, definition: concept.translated_definition }) })),
    glossary: Object.fromEntries(glossary.map(entry => [entry.word, entry.definition])),
    glossaryTranslations: language ? { [language]: Object.fromEntries(glossary.filter(entry => entry.translated_word && entry.translated_definition)
      .map(entry => [entry.word, { word: entry.translated_word, definition: entry.translated_definition }])) } : null,
    helps: Object.fromEntries(rows("help_sheets").map(sheet => [sheet.id, compact({ title: sheet.title, label: sheet.label,
      type: sheet.html ? "html" : "glossary", html: sheet.html,
      translations: sheet.translated_html ? translation({ title: sheet.translated_title, label: sheet.translated_label, html: sheet.translated_html }) : null })])),
    topics,
    priorities: concepts.filter(concept => concept.priority).sort((a, b) => a.priority - b.priority).map(concept => ({ conceptId: concept.id })),
    // Translation helps to learn; boss fights and exams are taken without it.
    languageSupport: language ? { [language]: { lesson: true, practice: true, review: true, exam: false, boss: false } } : null,
    pictureResources: Object.fromEntries(rows("content_images").map(image => [image.id, compact({ type: "image", title: image.title,
      description: image.description, alt: image.alt, src: imageSource(image.file),
      translations: translation({ title: image.translated_title, description: image.translated_description }) })]))
  });
}

// `imageSource(file)` gives the data: address of a picture, or nothing when this device does not have it.
export function buildContent({ tables }, imageSource = () => undefined) {
  const indexes = new Map();
  function find(name, key, value) {
    if (!indexes.has(name)) indexes.set(name, groupBy(tables[name] ?? [], key));
    return indexes.get(name).get(value) ?? [];
  }
  const creature = id => {
    const { name, short_name: shortName } = tables.creatures.find(row => row.id === id);
    return { name, shortName, phases: find("creature_phases", "creature_id", id).map(phase => phase.text) };
  };
  const termsById = {}, subjects = [];
  for (const subject of tables.subjects) {
    const terms = find("terms", "subject_id", subject.id).map(term => buildTerm(term, find, imageSource, creature)).filter(term => term.topics);
    if (!terms.length) continue;
    for (const term of terms) termsById[term.id] = term;
    subjects.push({ id: subject.id, name: subject.name, terms: terms.map(({ id, name }) => ({ id, name })), finalBoss: creature(subject.final_boss_id),
      look: { motto: subject.motto, icon: subject.icon, scene: subject.scene, x: subject.scene_x, y: subject.scene_y, zoom: subject.scene_zoom } });
  }
  return { catalogue: { subjects }, terms: termsById, rules: rulesFromRow(tables.game_rules[0]), achievements: tables.achievements };
}

// Questions that can still be asked.
export const askable = topic => topic.questions.filter(question => !question.retired);
