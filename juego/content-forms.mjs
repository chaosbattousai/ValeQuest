// The records of the content editor: which fields each one has, and how a form becomes what the server saves. No screen here.
const text = (name, label, max, extra = {}) => ({ name, label, kind: "text", max, required: true, ...extra });
const long = (name, label, max, extra = {}) => ({ name, label, kind: "long", max, required: true, ...extra });
const html = (name, label, extra = {}) => ({ name, label, kind: "html", required: true, ...extra });
const number = (name, label, min, max, extra = {}) => ({ name, label, kind: "number", min, max, required: true, ...extra });
const optional = { required: false };
const translated = { required: false, translated: true };
const position = number("position", "Orden", 0, 9999);
const languages = [["", "Sin traducción"], ["es", "Español"]];

export const questionTypeNames = [["single_choice", "Opción única"], ["multiple_choice", "Varias opciones"], ["true_false", "Verdadero o falso"],
  ["written", "Escrita"], ["match", "Unir parejas"], ["classify", "Clasificar"], ["order", "Ordenar"]];
const levelNames = [["", "Sin nivel"], ["comprehension", "Comprensión"], ["application", "Aplicación"], ["mastery", "Dominio"]];
export const statusNames = { draft: "Borrador", active: "Publicada", retired: "Retirada" };

// `parent` is the column that links to the level above; `title` names the record in the list.
export const records = {
  subjects: { name: "Materias", one: "Materia", newLabel: "Nueva", title: "name", fields: [text("name", "Nombre", 60), position] },
  terms: { name: "Parciales", one: "Parcial", newLabel: "Nuevo", title: "name", parent: "subject_id",
    fields: [text("name", "Nombre", 60), { name: "translation_language", label: "Traducción", kind: "choice", choices: languages, required: false }, position] },
  topics: { name: "Temas", one: "Tema", newLabel: "Nuevo", title: "name", parent: "term_id", fields: [text("name", "Nombre", 200), long("summary", "Resumen", 2000),
    html("explanation_html", "Explicación"), html("example_html", "Ejemplo resuelto"), number("mission_size", "Preguntas por misión", 3, 60, { initial: 8 }),
    { name: "objectives", label: "Objetivos", kind: "objectives" }, { name: "help_sheets", label: "Ayudas", kind: "links", table: "help_sheets" },
    { name: "images", label: "Imágenes", kind: "links", table: "content_images" },
    text("translated_name", "Nombre", 200, translated), long("translated_summary", "Resumen", 2000, translated),
    html("translated_explanation_html", "Explicación", translated), html("translated_example_html", "Ejemplo resuelto", translated), position] },
  questions: { name: "Preguntas", one: "Pregunta", newLabel: "Nueva", title: "statement", parent: "topic_id", fields: [
    { name: "type", label: "Tipo", kind: "choice", choices: questionTypeNames, required: true },
    { name: "topic_id", label: "Tema", kind: "link", table: "topics", required: true }, { name: "concept_id", label: "Concepto", kind: "link", table: "concepts", required: true },
    { name: "source_id", label: "Fuente", kind: "link", table: "content_sources", required: true },
    number("difficulty", "Dificultad", 1, 4, { initial: 1 }), { name: "level", label: "Nivel", kind: "choice", choices: levelNames, required: false },
    text("instruction", "Instrucción", 160, optional), long("context", "Texto de apoyo", 4000, optional), long("statement", "Enunciado", 2000),
    { name: "image_id", label: "Imagen", kind: "link", table: "content_images", required: false },
    { name: "answer", label: "Respuesta", kind: "answer" },
    long("first_hint", "Pista 1", 1000), long("second_hint", "Pista 2", 1000), long("explanation", "Explicación", 2000),
    { name: "help_sheets", label: "Ayudas", kind: "links", table: "help_sheets" },
    { name: "show_solution", label: "Mostrar la solución al fallar", kind: "check" }, { name: "in_exams", label: "Usar en jefes", kind: "check", initial: true },
    long("editor_note", "Nota interna", 1000, optional),
    long("translated_statement", "Enunciado", 2000, translated), long("translated_first_hint", "Pista 1", 1000, translated),
    long("translated_second_hint", "Pista 2", 1000, translated), long("translated_explanation", "Explicación", 2000, translated), position] },
  concepts: { name: "Conceptos", one: "Concepto", newLabel: "Nuevo", title: "name", parent: "term_id", fields: [text("name", "Nombre", 200),
    number("priority", "Prioridad", 1, 999, optional), { name: "image_id", label: "Imagen", kind: "link", table: "content_images", required: false },
    text("translated_name", "Nombre", 200, translated), long("translated_definition", "Definición", 2000, translated), position] },
  help_sheets: { name: "Ayudas", one: "Ayuda", newLabel: "Nueva", title: "title", parent: "term_id", fields: [text("title", "Título", 200), text("label", "Texto del botón", 120),
    html("html", "Contenido (vacío: glosario)", optional), text("translated_title", "Título", 200, translated), text("translated_label", "Texto del botón", 120, translated),
    html("translated_html", "Contenido", translated), position] },
  glossary_entries: { name: "Glosario", one: "Palabra", newLabel: "Nueva", title: "word", parent: "term_id", fields: [text("word", "Palabra", 120), long("definition", "Significado", 2000),
    text("translated_word", "Palabra", 120, translated), long("translated_definition", "Significado", 2000, translated), position] },
  content_images: { name: "Imágenes", one: "Imagen", newLabel: "Nueva", title: "title", parent: "term_id", fields: [{ name: "file", label: "Archivo", kind: "file", required: true },
    text("title", "Título", 200), long("description", "Descripción", 500), long("alt", "Texto alternativo", 1000),
    text("translated_title", "Título", 200, translated), long("translated_description", "Descripción", 500, translated), position] },
  content_sources: { name: "Fuentes", one: "Fuente", newLabel: "Nueva", title: "title", parent: "term_id", fields: [text("title", "Título", 200), long("scope", "Alcance", 500, optional), position] }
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
  return Object.fromEntries(records[table].fields.filter(({ kind }) => !["objectives", "links", "answer", "file"].includes(kind))
    .filter(({ name }) => Object.hasOwn(typed, name))
    .map(({ name, kind }) => [name, kind === "number" ? (clean(typed[name]) === null ? null : Number(typed[name])) : kind === "check" ? Boolean(typed[name]) : clean(typed[name])]));
}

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

// What stops a record from being saved, in one short line; the server checks everything again.
export function missingField(table, values, needsFile = false) {
  if (needsFile) return "Elige un archivo.";
  const empty = records[table].fields.find(field => field.required && field.kind !== "file" && Object.hasOwn(values, field.name) && values[field.name] === null);
  return empty ? `Falta: ${empty.label}.` : null;
}

export const matches = (row, table, search) => !search || row[records[table].title].toLocaleLowerCase("es").includes(search.trim().toLocaleLowerCase("es"));
