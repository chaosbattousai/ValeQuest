// Controller of the "Contenido" tab: lists, creates, edits and deletes the study content. `notify` shows the status line.
import { answerFields, editorShell, recordForm, recordList, rowHtml } from "./content-editor-view.mjs";
import { answerParts, fieldValues, matches, missingField, newRecord, openRecord, records } from "./content-forms.mjs";

const maxImageBytes = 512 * 1024;
const extensions = { "image/svg+xml": "svg", "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg" };
async function imageName(file) {
  if (!extensions[file.type]) throw new Error("Usa una imagen PNG, WebP, JPG o SVG.");
  if (file.size > maxImageBytes) throw new Error("La imagen pesa más de 512 KB.");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
  return `${[...digest].map(byte => byte.toString(16).padStart(2, "0")).join("").slice(0, 32)}.${extensions[file.type]}`;
}

export function mountContentEditor(root, { data, images: known, notify, dialogs = window }) {
  const images = { ...known };
  let tables = null, table = "questions", editing = null, search = "";
  const place = { subject: null, term: null, topic: null };
  const $ = selector => root.querySelector(selector);
  const under = (name, column, id) => tables[name].filter(row => row[column] === id);
  const parentId = () => ({ subject_id: place.subject, term_id: place.term, topic_id: place.topic })[records[table].parent];
  const language = () => tables.terms.find(term => term.id === place.term)?.translation_language;
  const choices = name => under(name, "term_id", place.term);

  // Keeps the chosen subject, term and topic when they still exist; otherwise the first one.
  function settle() {
    const pick = (rows, id) => rows.some(row => row.id === id) ? id : rows[0]?.id ?? null;
    place.subject = pick(tables.subjects, place.subject);
    place.term = pick(under("terms", "subject_id", place.subject), place.term);
    place.topic = pick(under("topics", "term_id", place.term), place.topic);
  }
  function paintList() {
    const { parent } = records[table];
    const rows = tables[table].filter(row => (!parent || row[parent] === parentId()) && matches(row, table, search));
    $(".ce-list").innerHTML = recordList({ table, images, canCreate: !parent || Boolean(parentId()),
      rows: rows.sort((a, b) => Number(a.status === "retired") - Number(b.status === "retired")) });
    for (const picture of table === "content_images" ? rows.filter(row => !images[row.file]) : []) void loadImage(picture.file);
  }
  function paint() {
    settle();
    editing = null;
    root.innerHTML = editorShell({ table, place, search, subjects: tables.subjects, terms: under("terms", "subject_id", place.subject), topics: choices("topics") });
    paintList();
  }
  async function loadImage(file) {
    try { images[file] = await data.image(file); if (!editing) paintList(); } catch { /* the list works without the picture */ }
  }
  async function reload() {
    ({ tables } = await data.content());
    if (!editing) paint();
  }
  function open(record) {
    editing = record;
    $(".ce-form").innerHTML = recordForm({ table, record, language: language(), choices, images });
    $(".ce-list").hidden = true;
    $("#content-form").querySelector("input, select, textarea").focus();
  }
  function close() {
    editing = null;
    $(".ce-form").innerHTML = "";
    $(".ce-list").hidden = false;
  }
  async function change(button, operation) {
    button.disabled = true;
    notify("Guardando…");
    try {
      const done = await operation();
      close();
      try { await reload(); notify(done ?? "Cambios guardados."); }
      catch { notify("Cambios guardados. Pulsa Actualizar."); }
    } catch (error) { notify(error.message); }
    finally { button.disabled = false; }
  }

  // ---- Repeated rows of the form
  const rowsOf = type => [...root.querySelectorAll(`[data-rows="${type}"] li`)].map(item => ({ id: item.dataset.id || undefined,
    ...Object.fromEntries([...item.querySelectorAll("[data-cell]")].map(input => [input.dataset.cell, ["radio", "checkbox"].includes(input.type) ? input.checked : input.value])) }));
  const categoryNames = () => rowsOf("categories").map(row => row.text);
  function refreshCategories() {
    const names = categoryNames();
    for (const select of root.querySelectorAll('[data-cell="category"]')) {
      const chosen = select.value;
      select.replaceChildren(...names.map((name, i) => new Option(name || `Categoría ${i + 1}`, String(i), false, String(i) === chosen)));
    }
  }
  function addRow(group) {
    group.querySelector("ul, ol").insertAdjacentHTML("beforeend", rowHtml(group.dataset.rows, {}, { language: language(), categories: categoryNames() }));
    group.querySelector("li:last-child [data-cell=text]").focus();
    refreshCategories();
  }
  function removeRow(item) {
    const group = item.closest("[data-rows]"), index = [...item.parentElement.children].indexOf(item);
    if (group.dataset.rows === "categories") { // the elements point to a category by its place
      for (const select of root.querySelectorAll('[data-cell="category"]')) if (Number(select.value) >= index) select.value = String(Math.max(0, Number(select.value) - 1));
    }
    item.remove();
    refreshCategories();
    group.querySelector('[data-content="add-row"]').focus();
  }

  async function save(form, status) {
    const values = new FormData(form), typed = Object.fromEntries(values);
    for (const box of form.querySelectorAll("input[type=checkbox][name]")) typed[box.name] = box.checked;
    const row = fieldValues(table, typed), file = form.elements.file?.files[0];
    const problem = missingField(table, row, table === "content_images" && !editing.id && !file);
    if (problem) throw new Error(problem);
    const { id, revision } = editing, key = id ? { id, revision } : {};
    if (table === "topics") {
      const objectives = rowsOf("objectives").filter(item => item.text.trim()).map(item => ({ text: item.text.trim(), ...(item.translated_text?.trim() ? { translated_text: item.translated_text.trim() } : {}) }));
      await data.saveTopic({ ...editing, ...row, ...key, objectives, help_sheets: values.getAll("help_sheets"), images: values.getAll("images") });
      return;
    }
    if (table === "questions") {
      const { type, ...rest } = row, optionGroup = { classify: "categories", multiple_choice: "multiple" }[type] ?? "single";
      const parts = answerParts(type, { options: rowsOf(optionGroup), pairs: rowsOf("pairs"), items: rowsOf(type === "order" ? "ordered" : "sorted"), answers: rowsOf("answers"),
        trueFalse: values.get("trueFalse"), ignoreAccents: values.has("ignoreAccents") });
      const { options: _, items: __, answers: ___, true_false_answer: ____, ignore_accents: _____, ...kept } = editing; // the old answer key goes away
      const savedId = await data.saveQuestion({ ...kept, ...rest, ...parts, ...key, type, status, help_sheets: values.getAll("help_sheets") });
      return id && savedId !== id ? "Guardada como pregunta nueva. La anterior quedó retirada." : status === "draft" ? "Borrador guardado." : undefined;
    }
    if (file) {
      row.file = await imageName(file);
      await data.uploadImage(row.file, file);
    }
    const { parent } = records[table];
    if (id) await data.update(table, key, row);
    else await data.create(table, { ...row, ...(parent ? { [parent]: parentId() } : {}) });
  }

  async function remove(row, button) {
    const published = table === "questions" && row.status === "active";
    if (!dialogs.confirm(published ? "¿Retirar esta pregunta? Dejará de salir en el juego." : `¿Eliminar «${row[records[table].title]}»?`)) return;
    await change(button, async () => {
      if (table === "questions") return await data.deleteQuestion(row) === "retired" ? "Pregunta retirada." : "Eliminado.";
      await data.remove(table, row);
      return "Eliminado.";
    });
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { content: action, contentTable, contentEdit, contentDelete } = button.dataset;
    const find = id => tables[table].find(row => row.id === id);
    if (contentTable) { table = contentTable; search = ""; paint(); $(`[data-content-table="${table}"]`).focus(); }
    if (contentEdit) open(openRecord(table, find(contentEdit), tables));
    if (contentDelete) void remove(find(contentDelete), button);
    if (action === "new") open(newRecord(table, parentId(), tables));
    if (action === "cancel") { close(); $('[data-content="new"]')?.focus(); }
    if (action === "add-row") addRow(button.closest("[data-rows]"));
    if (action === "remove-row") removeRow(button.closest("li"));
  });
  root.addEventListener("change", event => {
    const { name, value, dataset } = event.target;
    if ("contentPick" in dataset) { place[name] = value; paint(); $(`.ce-place [name="${name}"]`)?.focus(); }
    else if (table === "questions" && name === "type") $(".ce-answer").innerHTML = answerFields(value, value === editing.type ? editing : {}, language());
    else if (event.target.closest('[data-rows="categories"]')) refreshCategories();
  });
  root.addEventListener("input", event => {
    if (event.target.name !== "search") return;
    search = event.target.value;
    paintList();
  });
  root.addEventListener("submit", event => {
    event.preventDefault();
    event.stopPropagation(); // the panel has its own submit handler
    void change(event.submitter, () => save(event.target, event.submitter.value));
  });
  return { reload };
}
