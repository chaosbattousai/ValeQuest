// HTML of the content editor.
import { escapar as e } from "./dialogs.mjs";
import { choiceName, fieldLabel, labels, statusNames } from "./content-labels.mjs";
import { records } from "../models/content-records.mjs";

const option = (value, label, selected) => `<option value="${e(value)}"${value === (selected ?? "") ? " selected" : ""}>${e(label)}</option>`;
const picker = (label, name, rows, selected, table) => `<label>${label} <select name="${name}" data-content-pick>${rows.map(row => option(row.id, row[records[table].title], selected)).join("")}</select></label>`;

export function editorShell({ table, subjects, terms, topics, place, search }) {
  const { parent } = records[table];
  return `<section class="pa-tarjeta"><nav class="ce-sections" aria-label="Contenido">${Object.entries(labels).map(([id, { name }]) =>
    `<button type="button" data-content-table="${id}"${id === table ? ' aria-current="true"' : ""}>${name}</button>`).join("")}</nav>
    <div class="ce-place adult-form">${parent ? picker("Materia", "subject", subjects, place.subject, "subjects") : ""}
      ${parent && table !== "terms" ? picker("Parcial", "term", terms, place.term, "terms") : ""}
      ${table === "questions" ? picker("Tema", "topic", topics, place.topic, "topics") : ""}
      ${parent && table !== "terms" ? `<label>Buscar <input name="search" type="search" value="${e(search)}" autocomplete="off"></label>` : ""}</div>
    <div class="ce-form"></div><div class="ce-list"></div></section>`;
}

const plainText = value => value.replace(/<[^>]+>/gu, " ");
export function recordList({ table, rows, canCreate, images }) {
  const { title, single } = records[table], { one, newLabel } = labels[table];
  const nameOf = row => single ? one : row[title];
  return `${canCreate ? `<button type="button" class="primary" data-content="new">${newLabel} ${one.toLowerCase()}</button>` : ""}
    ${rows.length ? `<ul class="pv-lista ce-rows">${rows.map(row => `<li${row.status === "retired" ? ' class="ce-retired"' : ""}>
      ${table === "content_images" && images[row.file] ? `<img src="${e(images[row.file])}" alt="" loading="lazy">` : ""}
      <span>${e(plainText(nameOf(row)))}${row.status && row.status !== "active" ? ` <b class="ce-status">${statusNames[row.status]}</b>` : ""}</span>
      <span class="ce-actions"><button type="button" data-content-edit="${e(row.id)}" aria-label="Editar ${e(nameOf(row))}">Editar</button>
      ${single || row.status === "retired" ? "" : `<button type="button" data-content-delete="${e(row.id)}" aria-label="${row.status === "active" ? "Retirar" : "Eliminar"} ${e(row[title])}">${row.status === "active" ? "Retirar" : "Eliminar"}</button>`}</span></li>`).join("")}</ul>`
    : "<p>Nada por aquí.</p>"}`;
}

// ---- Repeated rows: options, elements, accepted answers and objectives
const cell = (field, label, value = "", required = true) => `<input data-cell="${field}" aria-label="${label}" value="${e(value ?? "")}" maxlength="1000"${required ? " required" : ` placeholder="${label}"`}>`;
const translationCell = (row, language) => language ? cell("translated_text", "Traducción", row.translated_text, false)
  : row.translated_text ? `<input type="hidden" data-cell="translated_text" value="${e(row.translated_text)}">` : ""; // kept while the term hides its translation
const removeButton = '<button type="button" data-content="remove-row" aria-label="Quitar">✕</button>';
const rowTypes = {
  objectives: (row, { language }) => cell("text", "Objetivo", row.text) + translationCell(row, language),
  phases: row => cell("text", "Fase", row.text, false),
  single: (row, { language }) => `<input type="radio" name="right-option" data-cell="is_correct" aria-label="Correcta"${row.is_correct ? " checked" : ""}>${cell("text", "Opción", row.text)}${translationCell(row, language)}`,
  multiple: (row, { language }) => `<input type="checkbox" data-cell="is_correct" aria-label="Correcta"${row.is_correct ? " checked" : ""}>${cell("text", "Opción", row.text)}${translationCell(row, language)}`,
  pairs: (row, { language }) => `${cell("text", "Elemento", row.text)}<span aria-hidden="true">→</span>${cell("pair", "Pareja", row.pair)}${translationCell(row, language)}<input type="hidden" data-cell="optionId" value="${e(row.optionId ?? "")}">`,
  categories: (row, { language }) => cell("text", "Categoría", row.text) + translationCell(row, language),
  sorted: (row, { categories }) => `${cell("text", "Elemento", row.text)}<select data-cell="category" aria-label="Categoría">${categories.map((name, i) => option(String(i), name || `Categoría ${i + 1}`, String(row.category ?? 0))).join("")}</select>`,
  ordered: row => cell("text", "Elemento", row.text),
  answers: row => cell("text", "Respuesta aceptada", row.text) + cell("note", "Nota al acertar", row.note, false)
};
export const rowHtml = (type, row, context) => `<li data-id="${e(row.id ?? "")}">${rowTypes[type](row, context)}${removeButton}</li>`;
const rowGroup = (type, legend, rows, context, tag = "ul") => `<fieldset class="ce-rows-edit" data-rows="${type}"><legend>${legend}</legend>
  <${tag}>${rows.map(row => rowHtml(type, row, context)).join("")}</${tag}><button type="button" data-content="add-row">Añadir</button></fieldset>`;
const atLeast = (rows, count) => rows.length ? rows : Array.from({ length: count }, () => ({}));

export function answerFields(type, { options = [], items = [], answers = [], true_false_answer: truth, ignore_accents: ignoreAccents } = {}, language) {
  const context = { language, categories: atLeast(options, 2).map(row => row.text ?? "") };
  switch (type) {
    case "true_false": return `<label>Respuesta <select name="trueFalse">${option("true", "Verdadero", String(truth ?? true))}${option("false", "Falso", String(truth ?? true))}</select></label>`;
    case "written": return `${rowGroup("answers", "Respuestas aceptadas", atLeast(answers, 1), context)}
      <label class="ce-check"><input type="checkbox" name="ignoreAccents"${ignoreAccents ? " checked" : ""}> No evaluar tildes</label>`;
    case "order": return rowGroup("ordered", "Elementos en el orden correcto", atLeast([...items].sort((a, b) => a.correct_position - b.correct_position), 2), context, "ol");
    case "match": return rowGroup("pairs", "Parejas", atLeast(items.map(item => {
      const pair = options.find(row => row.id === item.option_id);
      return { id: item.id, text: item.text, optionId: pair?.id, pair: pair?.text, translated_text: pair?.translated_text };
    }), 2), context);
    case "classify": return rowGroup("categories", "Categorías", atLeast(options, 2), context)
      + rowGroup("sorted", "Elementos", atLeast(items.map(item => ({ ...item, category: options.findIndex(row => row.id === item.option_id) })), 2), context);
    default: return rowGroup(type === "single_choice" ? "single" : "multiple", type === "single_choice" ? "Opciones (marca la correcta)" : "Opciones (marca las correctas)", atLeast(options, 2), context);
  }
}

// ---- The form of a record
function control(table, field, record, { choices, language, images }) {
  const value = record[field.name], attributes = `name="${field.name}"${field.required ? " required" : ""}`;
  const name = fieldLabel(table, field.name), label = field.translated ? `${name} · traducción` : name;
  switch (field.kind) {
    case "text": return `<label>${label} <input ${attributes} maxlength="${field.max}" value="${e(value ?? "")}"></label>`;
    case "long": return `<label class="ce-wide">${label} <textarea ${attributes} maxlength="${field.max}" rows="2">${e(value ?? "")}</textarea></label>`;
    case "html": return `<label class="ce-wide">${label} <textarea ${attributes} class="ce-html" rows="6" spellcheck="false">${e(value ?? "")}</textarea></label>`;
    case "number": return `<label>${label} <input ${attributes} type="number" min="${field.min}" max="${field.max}" step="${field.step ?? 1}" value="${e(String(value ?? ""))}"></label>`;
    case "choice": return `<label>${label} <select ${attributes}>${field.values.map(id => option(id, choiceName(field.name, id), value)).join("")}</select></label>`;
    case "link": return `<label>${label} <select ${attributes}>${field.required ? "" : option("", "Ninguna", value)}${choices(field).map(row => option(row.id, row[records[field.table].title], value)).join("")}</select></label>`;
    case "links": return choices(field).length ? `<fieldset class="ac-checks ce-wide"><legend>${label}</legend>${choices(field).map(row =>
      `<label><input type="checkbox" name="${field.name}" value="${e(row.id)}"${value?.includes(row.id) ? " checked" : ""}> ${e(row[records[field.table].title])}</label>`).join("")}</fieldset>` : "";
    case "check": return `<label class="ce-check"><input type="checkbox" name="${field.name}"${value ? " checked" : ""}> ${label}</label>`;
    case "file": return `<label class="ce-wide">${label} <input name="${field.name}" type="file" accept="image/png,image/webp,image/jpeg,image/svg+xml"${record.id ? "" : " required"}></label>
      ${images[value] ? `<img class="ce-preview" src="${e(images[value])}" alt="${e(record.alt)}">` : ""}`;
    case "objectives": return rowGroup("objectives", label, atLeast(value ?? [], 1), { language });
    case "phases": return rowGroup("phases", label, atLeast(value ?? [], 1), {}, "ol");
    case "answer": return `<div class="ce-answer ce-wide">${answerFields(record.type ?? "single_choice", record, language)}</div>`;
  }
  return "";
}
export function recordForm({ table, record, language, choices, images }) {
  const { one } = labels[table], { fields } = records[table], saved = Boolean(record.id);
  const draft = table === "questions" && (!saved || record.status === "draft");
  return `<form id="content-form" class="adult-form"><h3>${saved ? "Editar" : "Añadir"} ${one.toLowerCase()}</h3>
    <div class="ce-fields">${fields.filter(field => (!field.translated || language) && !(field.onlyNew && saved)).map(field => control(table, field, record, { choices, language, images })).join("")}</div>
    <div>${draft ? '<button type="submit" class="primary" value="active">Publicar</button> <button type="submit" value="draft">Guardar borrador</button>'
    : `<button type="submit" class="primary" value="active">${record.status === "retired" ? "Volver a publicar" : "Guardar"}</button>`}
      <button type="button" data-content="cancel">Cancelar</button></div></form>`;
}
