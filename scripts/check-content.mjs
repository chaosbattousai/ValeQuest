import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gameContent } from "./content.mjs";

const types = new Set(["single_choice", "multiple_choice", "true_false", "written", "match", "classify", "order"]);
const formatId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const teachingMark = /<\/?(?:p|b|i|ul|ol|li|table|thead|tbody|tr|th|td|strong|em|div)>|<br\s*\/?>|<div class="key">/gu;

const list = value => Array.isArray(value) && value.length > 0;
const text = value => typeof value === "string" && value.trim().length > 0;
const item = value => value !== null && typeof value === "object" && !Array.isArray(value);
const validId = value => text(value) && formatId.test(value);
const unique = values => new Set(values).size === values.length;
const isTextList = values => list(values) && values.every(text);
const normalize = value => value.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
const integerInRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

function idsOf(records, where) {
  assert.ok(list(records) && records.every(record => validId(record?.id)), `${where}: IDs inválidos`);
  const ids = records.map(({ id }) => id);
  assert.ok(unique(ids), `${where}: IDs duplicados`);
  return new Set(ids);
}

function references(values, ids, where) {
  assert.ok(Array.isArray(values) && unique(values) && values.every(id => ids.has(id)),
    `${where}: referencias desconocidas o repetidas`);
}

function validateHtml(html, where) {
  assert.ok(text(html) && !html.replace(teachingMark, "").includes("<"),
    `${where}: se esperaba HTML educativo con etiquetas y atributos aprobados`);
}

function validateTranslations(record, where, fieldsText = [], fieldsHtml = []) {
  if (record.translations === undefined) return;
  assert.ok(item(record.translations), `${where}: traducciones inválidas`);
  for (const [language, translation] of Object.entries(record.translations)) {
    assert.match(language, /^[a-z]{2}(?:-[A-Z]{2})?$/u, `${where}: idioma inválido`);
    assert.ok(item(translation), `${where}: traducción inválida`);
    for (const field of fieldsText) if (translation[field] !== undefined) assert.ok(text(translation[field]), `${where}: ${field} vacío`);
    for (const field of fieldsHtml) if (translation[field] !== undefined) validateHtml(translation[field], `${where} (${language})`);
    if (translation.goals !== undefined) assert.ok(isTextList(translation.goals), `${where}: objetivos inválidos`);
    if (translation.hints !== undefined) assert.ok(isTextList(translation.hints) && translation.hints.length === record.hints?.length, `${where}: pistas inválidas`);
    if (translation.options !== undefined) {
      assert.ok(item(translation.options), `${where}: opciones traducidas inválidas`);
      const ids = new Set((record.options ?? []).map(o => o.id));
      assert.ok(Object.keys(translation.options).every(id => ids.has(id)) && Object.values(translation.options).every(text), `${where}: opción traducida inválida`);
    }
  }
}

function validateOptions(records, where) {
  const ids = idsOf(records, where);
  assert.ok(ids.size >= 2 && records.every(record => text(record.text))
    && unique(records.map(record => normalize(record.text))), `${where}: opciones vacías, insuficientes o ambiguas`);
  return ids;
}

function validateAnswer(question) {
  const { id, type, answer, items, options } = question;
  assert.ok(item(answer), `${id}: falta la clave de respuesta`);
  switch (type) {
    case "single_choice":
      assert.deepEqual(Object.keys(answer), ["optionId"], `${id}: se espera una sola clave`);
      assert.ok(validateOptions(options, id).has(answer.optionId), `${id}: clave fuera de las opciones`);
      break;
    case "multiple_choice": {
      const ids = validateOptions(options, id);
      assert.deepEqual(Object.keys(answer), ["optionIds"], id);
      assert.ok(list(answer.optionIds), id);
      references(answer.optionIds, ids, id);
      break;
    }
    case "true_false":
      assert.equal(typeof answer.value, "boolean", `${id}: se espera un valor verdadero o falso`);
      break;
    case "written":
      assert.ok(isTextList(answer.accepted), `${id}: faltan variantes aceptadas`);
      assert.equal(typeof answer.ignoreAccents, "boolean", `${id}: falta indicar si se evalúan las tildes`);
      break;
    case "match":
    case "classify": {
      const itemIds = validateOptions(items, `${id} (filas)`);
      const optionIds = validateOptions(options, `${id} (opciones)`);
      assert.ok(item(answer.matches), `${id}: faltan las asignaciones`);
      const rows = Object.keys(answer.matches);
      const matches = Object.values(answer.matches);
      references(rows, itemIds, id);
      assert.ok(rows.length === itemIds.size && matches.every(optionId => optionIds.has(optionId)),
        `${id}: cada fila requiere una opción válida`);
      if (type === "match") {
        assert.ok(itemIds.size === optionIds.size && unique(matches), `${id}: cada pareja debe ser única`);
      }
      break;
    }
    case "order": {
      const cardIds = validateOptions(items, `${id} (fichas)`);
      references(answer.order, cardIds, id);
      assert.equal(answer.order.length, cardIds.size, `${id}: el orden debe incluir cada ficha`);
      break;
    }
  }
}

export function validateTerm(module, entry, subjectId) {
  assert.equal(module.subjectId, subjectId, "La materia difiere del catálogo");
  assert.equal(module.id, entry.id, "El capítulo difiere del catálogo");
  assert.equal(module.name, entry.name, "El nombre del capítulo difiere del catálogo");
  const pictureResources = module.pictureResources ?? {};
  assert.ok(item(pictureResources), `${module.id}: recursos visuales inválidos`);
  const pictureIds = new Set(Object.keys(pictureResources));
  for (const [id, picture] of Object.entries(pictureResources)) {
    assert.ok(validId(id) && picture.type === "image" && text(picture.title) && text(picture.description) && text(picture.alt), `${id}: recurso visual inválido`);
    assert.match(picture.src ?? "", /^data:image\/(svg\+xml|png|webp|jpeg);base64,/u, `${id}: falta la imagen`);
    validateTranslations(picture, id, ["title", "description"]);
  }
  const validatePictures = (record, where) => {
    if (record.pictures !== undefined) references(record.pictures, pictureIds, where);
    if (record.illustrations !== undefined) references(record.illustrations, pictureIds, where);
    if (record.explanationPictures !== undefined) references(record.explanationPictures, pictureIds, where);
    if (record.hintPictures !== undefined) {
      assert.ok(Array.isArray(record.hintPictures) && record.hintPictures.length === record.hints?.length, `${where}: imágenes de pistas inválidas`);
      record.hintPictures.forEach(ids => references(ids, pictureIds, where));
    }
    for (const option of record.options ?? []) if (option.pictures !== undefined) references(option.pictures, pictureIds, where);
  };
  const concepts = idsOf(module.concepts, "Conceptos");
  for (const concept of module.concepts) { validateTranslations(concept, concept.id, ["name", "definition"]); validatePictures(concept, concept.id); }
  assert.ok(module.concepts.every(concept => text(concept.name)), "Faltan nombres de conceptos");
  assert.ok(item(module.glossary) && Object.entries(module.glossary).every(entry => entry.every(text)),
    "Glosario inválido");
  assert.ok(item(module.helps), "Faltan las ayudas");
  const helps = new Set(Object.keys(module.helps));
  for (const [id, help] of Object.entries(module.helps)) {
    validateTranslations(help, id, ["title", "label"], ["html"]);
    validatePictures(help, id);
    assert.ok(validId(id) && text(help?.title) && text(help.label), `${id}: ayuda inválida`);
    if (help.type === "html") validateHtml(help.html, id);
    else assert.ok(help.type === "glossary" && Object.keys(module.glossary).length > 0, `${id}: tipo de ayuda inválido`);
  }
  const topics = idsOf(module.topics, "Temas");
  const questions = module.topics.flatMap(topic => topic.questions);
  idsOf(questions, "Preguntas");
  for (const topic of module.topics) {
    validateTranslations(topic, topic.id, ["name", "summary"], ["explanationHtml", "exampleHtml"]);
    validatePictures(topic, topic.id);
    assert.ok(text(topic.name) && text(topic.summary) && isTextList(topic.goals), `${topic.id}: faltan datos de la lección`);
    validateHtml(topic.explanationHtml, topic.id);
    validateHtml(topic.exampleHtml, topic.id);
    references(topic.helps, helps, topic.id);
    assert.ok(list(topic.questions) && topic.questions.some(p => p.inExams !== false),
      `${topic.id}: el tema necesita cobertura en el simulacro`);
    if (topic.missionSize !== undefined) {
      assert.ok(integerInRange(topic.missionSize, 3, 60),
        `${topic.id}: cantidad de preguntas por misión fuera de rango`);
    }
    if (topic.legacyMissionSize !== undefined) {
      assert.ok(integerInRange(topic.legacyMissionSize, 1, 60),
        `${topic.id}: tamaño anterior de misión inválido`);
    }
    for (const question of topic.questions) {
      validateTranslations(question, question.id, ["statement", "explanation"]);
      validatePictures(question, question.id);
      const { id, conceptId, type, difficulty, statement, hints, explanation, sourceId } = question;
      assert.ok(concepts.has(conceptId) && validId(sourceId), `${id}: concepto o fuente desconocida`);
      assert.ok(types.has(type) && integerInRange(difficulty, 1, 4), `${id}: tipo o dificultad inválidos`);
      assert.ok(text(statement) && text(explanation), `${id}: falta el enunciado o la explicación`);
      assert.ok(isTextList(hints) && hints.length === 2 && unique(hints.map(normalize)), `${id}: se necesitan dos pistas distintas`);
      references(question.helps, helps, id);
      validateAnswer(question);
      if (question.context !== undefined) assert.ok(text(question.context), `${id}: contexto vacío`);
      if (question.answer?.supplements !== undefined) {
        const accepted = new Set(question.answer.accepted?.map(normalize));
        assert.ok(question.type === "written" && list(question.answer.supplements), `${id}: complementos solo en preguntas escritas`);
        for (const supplement of question.answer.supplements) {
          assert.ok(isTextList(supplement.answers) && supplement.answers.every(r => accepted.has(normalize(r))) && text(supplement.grade),
            `${id}: cada complemento debe apuntar a respuestas aceptadas y tener nota`);
        }
      }
      if (question.instruction !== undefined) assert.ok(text(question.instruction) && question.instruction.length <= 160, `${id}: instrucción vacía o demasiado larga`);
      if (question.inExams !== undefined) assert.equal(typeof question.inExams, "boolean", id);
    }
  }
  if (module.priorities !== undefined) {
    assert.ok(Array.isArray(module.priorities), "Prioridades inválidas");
    references(module.priorities.map(p => p.conceptId), concepts, "Prioridades");
  }
  return { count: questions.length, topics: [...topics], questions: questions.map(p => p.id) };
}

export function validateCatalogue() {
  const { catalogue, terms } = gameContent();
  idsOf(catalogue.subjects, "Materias");
  idsOf(catalogue.subjects.flatMap(subject => subject.terms), "Capítulos");
  const entries = [];
  const ids = [];
  for (const subject of catalogue.subjects) {
    assert.ok(text(subject.name) && Array.isArray(subject.terms), `${subject.id}: materia inválida`);
    for (const entry of subject.terms) {
      assert.ok(text(entry.name), `${entry.id}: entrada inválida`);
      const result = validateTerm(terms[entry.id], entry, subject.id);
      ids.push(...result.topics, ...result.questions);
      entries.push(`${subject.name} · ${entry.name}: ${result.topics.length} temas, ${result.count} preguntas`);
    }
  }
  assert.ok(unique(ids), "Hay IDs de temas o preguntas repetidos entre capítulos");
  return entries;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const entry of validateCatalogue()) console.log(entry);
}
