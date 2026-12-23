import { rulesFromRow } from "./game-rules.mjs";

// Turns the content tables into what the game plays: a catalogue of subjects and their terms, with the field names the engine uses, the rules and the achievements.
// `content` is { schema, version, tables }: the server answers it and the build embeds a copy of the same shape.
export const CONTENT_SCHEMA = 2;

export const questionTypes = { single_choice: "opcion-multiple", multiple_choice: "seleccion-multiple", true_false: "verdadero-falso",
  written: "escrita", match: "unir", classify: "clasificar", order: "ordenar" };
const levels = { comprehension: "comprension", application: "aplicacion", mastery: "dominio" };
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
    case "single_choice": return { opcionId: options.find(option => option.is_correct).id };
    case "multiple_choice": return { opcionesIds: options.filter(option => option.is_correct).map(option => option.id) };
    case "true_false": return { valor: question.true_false_answer };
    case "order": return { orden: [...items].sort((a, b) => a.correct_position - b.correct_position).map(item => item.id) };
    case "written": {
      const notes = [...groupBy(answers.filter(answer => answer.note), "note")];
      return compact({ aceptadas: answers.map(answer => answer.text), ignorarTildes: question.ignore_accents,
        complementos: notes.map(([nota, same]) => ({ respuestas: same.map(answer => answer.text), nota })) });
    }
    default: return { asignaciones: Object.fromEntries(items.map(item => [item.id, item.option_id])) };
  }
}

function buildQuestion(question, parts, language) {
  const { options = [], items = [], helpSheets = [] } = parts;
  const translated = language && question.translated_statement;
  return { ayudas: [], ...compact({
    id: question.id, conceptoId: question.concept_id, fuenteId: question.source_id, tipo: questionTypes[question.type], dificultad: question.difficulty,
    nivelPedagogico: levels[question.level], instruccion: question.instruction, contexto: question.context, enunciado: question.statement,
    ilustraciones: question.image_id ? [question.image_id] : null,
    opciones: options.map(({ id, text }) => ({ id, texto: text })), elementos: items.map(({ id, text }) => ({ id, texto: text })),
    respuesta: questionAnswer(question, parts), pistas: [question.first_hint, question.second_hint], explicacion: question.explanation,
    mostrarSolucionAlFallar: question.show_solution || null, ayudas: helpSheets.map(link => link.help_sheet_id),
    // A retired question only exists for the games that already have it: nothing new may choose it.
    retirada: question.status === "retired" || null, aptaParaSimulacro: question.in_exams && question.status === "active" ? null : false,
    traducciones: translated ? { [language]: compact({ enunciado: question.translated_statement,
      opciones: options.some(option => option.translated_text) ? Object.fromEntries(options.filter(option => option.translated_text).map(option => [option.id, option.translated_text])) : null,
      pistas: question.translated_first_hint && question.translated_second_hint ? [question.translated_first_hint, question.translated_second_hint] : null,
      explicacion: question.translated_explanation }) } : null
  }) };
}

function buildTerm(term, find, imageSource, creature) {
  const language = term.translation_language;
  const translation = record => { const value = compact(record); return language && Object.keys(value).length ? { [language]: value } : null; };
  const rows = name => find(name, "term_id", term.id);
  const topics = rows("topics").map(topic => {
    const objectives = find("topic_objectives", "topic_id", topic.id);
    const questions = find("questions", "topic_id", topic.id).filter(question => question.status !== "draft");
    return { ayudas: [], ...compact({
      id: topic.id, nombre: topic.name, resumen: topic.summary, objetivos: objectives.map(item => item.text),
      explicacionHtml: topic.explanation_html, ejemploHtml: topic.example_html,
      ayudas: find("topic_help_sheets", "topic_id", topic.id).map(link => link.help_sheet_id),
      visuales: find("topic_images", "topic_id", topic.id).map(link => link.image_id),
      cantidadPreguntasMision: topic.mission_size, cantidadPreguntasMisionLegada: topic.legacy_mission_size,
      preguntas: questions.map(question => buildQuestion(question, {
        options: find("question_options", "question_id", question.id), items: find("question_items", "question_id", question.id),
        answers: find("question_answers", "question_id", question.id), helpSheets: find("question_help_sheets", "question_id", question.id) }, language)),
      traducciones: topic.translated_name && topic.translated_explanation_html && topic.translated_example_html ? translation({ nombre: topic.translated_name, resumen: topic.translated_summary,
        objetivos: objectives.every(item => item.translated_text) ? objectives.map(item => item.translated_text) : null,
        explicacionHtml: topic.translated_explanation_html, ejemploHtml: topic.translated_example_html }) : null
    }) };
  }).filter(topic => topic.preguntas); // a topic without published questions is still being written
  const glossary = rows("glossary_entries");
  const concepts = rows("concepts");
  return compact({
    materiaId: term.subject_id, id: term.id, nombre: term.name, boss: creature(term.boss_id),
    conceptos: concepts.map(concept => compact({ id: concept.id, nombre: concept.name, visuales: concept.image_id ? [concept.image_id] : null,
      traducciones: translation({ nombre: concept.translated_name, definicion: concept.translated_definition }) })),
    glosario: Object.fromEntries(glossary.map(entry => [entry.word, entry.definition])),
    glosarioTraducciones: language ? { [language]: Object.fromEntries(glossary.filter(entry => entry.translated_word && entry.translated_definition)
      .map(entry => [entry.word, { termino: entry.translated_word, definicion: entry.translated_definition }])) } : null,
    ayudas: Object.fromEntries(rows("help_sheets").map(sheet => [sheet.id, compact({ titulo: sheet.title, etiqueta: sheet.label,
      tipo: sheet.html ? "html" : "glosario", html: sheet.html,
      traducciones: sheet.translated_html ? translation({ titulo: sheet.translated_title, etiqueta: sheet.translated_label, html: sheet.translated_html }) : null })])),
    temas: topics,
    prioridades: concepts.filter(concept => concept.priority).sort((a, b) => a.priority - b.priority).map(concept => ({ conceptoId: concept.id })),
    // Translation helps to learn; boss fights and exams are taken without it.
    asistenciaIdiomas: language ? { [language]: { leccion: true, practica: true, revision: true, simulacro: false, jefe: false } } : null,
    recursosVisuales: Object.fromEntries(rows("content_images").map(image => [image.id, compact({ tipo: "imagen", titulo: image.title,
      descripcion: image.description, alt: image.alt, src: imageSource(image.file),
      traducciones: translation({ titulo: image.translated_title, descripcion: image.translated_description }) })]))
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
  const capitulos = {}, materias = [];
  for (const subject of tables.subjects) {
    const terms = find("terms", "subject_id", subject.id).map(term => buildTerm(term, find, imageSource, creature)).filter(term => term.temas);
    if (!terms.length) continue;
    for (const term of terms) capitulos[term.id] = term;
    materias.push({ id: subject.id, nombre: subject.name, capitulos: terms.map(({ id, nombre }) => ({ id, nombre })), finalBoss: creature(subject.final_boss_id),
      look: { motto: subject.motto, icon: subject.icon, scene: subject.scene, x: subject.scene_x, y: subject.scene_y, zoom: subject.scene_zoom } });
  }
  return { catalogo: { materias }, capitulos, rules: rulesFromRow(tables.game_rules[0]), achievements: tables.achievements };
}

// Questions that can still be asked.
export const askable = topic => topic.preguntas.filter(question => !question.retirada);
