import test from "node:test";
import assert from "node:assert/strict";
import { askable, buildContent } from "../src/models/content-model.mjs";
import { loadContent } from "../src/data/content-loader.mjs";
import { answerParts, fieldValues, matches, missingField, newRecord, openRecord, records } from "../src/models/content-records.mjs";
import { choiceName, fieldLabel, labels, missingText } from "../src/views/content-labels.mjs";
import { gameContent, readContent } from "../scripts/content.mjs";
import { seleccionarJefe } from "../src/models/boss-rules.mjs";
import { crearMision, restaurarMision } from "../src/models/missions.mjs";

const image = `${"a".repeat(32)}.png`;
const question = (id, extra = {}) => ({ id, topic_id: "t", concept_id: "c", source_id: "s", status: "active", type: "true_false", true_false_answer: true, difficulty: 1,
  statement: id, first_hint: "1", second_hint: "2", explanation: "e", show_solution: false, in_exams: true, position: 0, revision: 1, ...extra });
const sample = (questions, { term = {}, ...tables } = {}) => ({ schema: 2, version: "v1", tables: {
  game_rules: [{ id: "rules", win_percent: 75 }], achievements: [], creature_phases: [{ creature_id: "g", position: 1, text: "Fase" }],
  creatures: [{ id: "g", kind: "golem", name: "Gólem", short_name: "G" }, { id: "d", kind: "dragon", name: "Dragón", short_name: "D" }],
  subjects: [{ id: "m", name: "Materia", icon: "book", scene: "path", scene_x: 1, scene_y: 2, final_boss_id: "d" }, { id: "empty", name: "Vacía", final_boss_id: "d" }],
  terms: [{ id: "p", subject_id: "m", name: "P1", boss_id: "g", ...term }],
  topics: [{ id: "t", term_id: "p", name: "Tema", summary: "r", explanation_html: "<p>x</p>", example_html: "<p>y</p>", mission_size: 3, translated_name: "Topic",
    translated_explanation_html: "<p>x</p>", translated_example_html: "<p>y</p>" }], concepts: [{ id: "c", term_id: "p", name: "C" }],
  content_images: [{ id: "i", term_id: "p", file: image, title: "I", description: "d", alt: "a" }], questions, ...tables } });

test("the game sees published questions, keeps the retired ones and never asks them", () => {
  const { catalogo, capitulos } = buildContent(sample([question("a"), question("b", { status: "draft" }), question("c", { status: "retired" })]));
  assert.deepEqual(catalogo.materias.map(({ id }) => id), ["m"], "a subject without questions is not shown yet");
  const [topic] = capitulos.p.temas;
  assert.deepEqual(topic.preguntas.map(({ id }) => id), ["a", "c"]);
  assert.deepEqual(askable(topic).map(({ id }) => id), ["a"]);
  assert.equal(topic.preguntas[1].aptaParaSimulacro, false);
  assert.deepEqual(buildContent(sample([question("a", { status: "draft" })])).catalogo.materias, []);
});

test("the translation appears only when the term offers it", () => {
  const translated = question("a", { translated_statement: "hola" });
  assert.equal(buildContent(sample([translated])).capitulos.p.temas[0].traducciones, undefined);
  const { temas: [topic] } = buildContent(sample([translated], { term: { translation_language: "es" } })).capitulos.p;
  assert.equal(topic.traducciones.es.nombre, "Topic");
  assert.equal(topic.preguntas[0].traducciones.es.enunciado, "hola");
});

function device({ saved = null, serverVersion = "v2", server = { ...sample([question("a"), question("new")]), version: "v2" }, failing = false } = {}) {
  const calls = [], answer = (name, value) => async () => { calls.push(name); if (failing) throw new Error("no network"); return value; };
  return { calls, bundled: sample([question("a")]), bundledImages: {}, remote: { version: answer("version", serverVersion), content: answer("content", server), image: answer("image", "data:new") },
    cache: { stored: saved, read: async () => saved, async write(content) { this.stored = content; }, images: {}, async readImage(file) { return this.images[file]; }, async writeImage(file, source) { this.images[file] = source; } } };
}
const played = content => content.capitulos.p.temas[0].preguntas.map(({ id }) => id);

test("new content is downloaded once and saved in the device", async () => {
  const options = device();
  const content = await loadContent(options);
  assert.deepEqual(played(content), ["a", "new"]);
  assert.equal(content.images[image], "data:new");
  assert.equal(options.cache.stored.version, "v2");
  assert.equal(options.cache.images[image], "data:new");
});
test("with the same version nothing is downloaded", async () => {
  const options = device({ serverVersion: "v1" });
  options.bundledImages = { [image]: "data:bundled" };
  assert.deepEqual(played(await loadContent(options)), ["a"]);
  assert.deepEqual(options.calls, ["version"]);
});
test("an empty database does not leave the game without content", async () => {
  const options = device({ server: { ...sample([]), version: "v2" } });
  assert.deepEqual(played(await loadContent(options)), ["a"]);
  assert.equal(options.cache.stored, null);
});
test("without connection the game uses the saved copy, or the one in the page", async () => {
  const saved = { ...sample([question("a"), question("saved")]), version: "v3" };
  const offline = device({ saved });
  assert.deepEqual(played(await loadContent({ ...offline, offline: true })), ["a", "saved"]);
  assert.deepEqual(offline.calls, []);
  assert.deepEqual(played(await loadContent(device({ saved, failing: true }))), ["a", "saved"]);
  assert.deepEqual(played(await loadContent(device({ failing: true }))), ["a"]);
  assert.deepEqual(played(await loadContent(device({ saved: { schema: 99 }, failing: true }))), ["a"], "a copy of another format is ignored");
});

test("the form builds the answer key of every type and keeps the ids that saved games use", () => {
  assert.deepEqual(answerParts("single_choice", { options: [{ id: "o2", text: " Dos ", is_correct: true }, { text: "Uno" }, { text: "Tres" }, { text: " " }] }).options,
    [{ id: "o2", text: "Dos", is_correct: true }, { id: "o1", text: "Uno", is_correct: false }, { id: "o3", text: "Tres", is_correct: false }]);
  assert.deepEqual(answerParts("true_false", { trueFalse: "false" }), { true_false_answer: false });
  assert.deepEqual(answerParts("written", { answers: [{ text: " sí ", note: "" }, { text: "" }], ignoreAccents: true }), { ignore_accents: true, answers: [{ text: "sí" }] });
  assert.deepEqual(answerParts("order", { items: [{ id: "e9", text: "a" }, { text: "b" }] }).items, [{ id: "e9", text: "a", correct_position: 1 }, { id: "e1", text: "b", correct_position: 2 }]);
  assert.deepEqual(answerParts("match", { pairs: [{ id: "x", text: "uno", optionId: "y", pair: "one" }, { text: "dos", optionId: "", pair: "two", translated_text: "t" }] }),
    { options: [{ id: "y", text: "one" }, { id: "o1", text: "two", translated_text: "t" }], items: [{ id: "x", text: "uno", option_id: "y" }, { id: "e1", text: "dos", option_id: "o1" }] });
  assert.deepEqual(answerParts("classify", { options: [{ id: "k", text: "A" }, { text: "B" }], items: [{ text: "x", category: "1" }] }),
    { options: [{ id: "k", text: "A" }, { id: "o1", text: "B" }], items: [{ id: "e1", text: "x", option_id: "o1" }] });
});

test("opening and saving any question of the course without touching it gives the same answer key", () => {
  const { tables } = readContent();
  const byId = rows => Object.fromEntries((rows ?? []).map(row => [row.id, row]));
  for (const row of tables.questions) {
    const { type, options, items, answers, true_false_answer, ignore_accents } = openRecord("questions", row, tables);
    const pairs = items.map(item => { const option = options.find(({ id }) => id === item.option_id); return { id: item.id, text: item.text, optionId: option?.id, pair: option?.text, translated_text: option?.translated_text }; });
    const parts = answerParts(type, { options, pairs, answers, trueFalse: String(true_false_answer), ignoreAccents: ignore_accents,
      items: type === "order" ? [...items].sort((a, b) => a.correct_position - b.correct_position) : items.map(item => ({ ...item, category: options.findIndex(({ id }) => id === item.option_id) })) });
    const key = ({ options = [], items = [], answers = [], ...rest }) => ({ ...rest,
      options: byId(options.map(({ id, text, translated_text = null, is_correct = false }) => ({ id, text, translated_text, is_correct }))),
      items: byId(items.map(({ id, text, option_id = null, correct_position = null }) => ({ id, text, option_id, correct_position }))), answers: answers.map(({ text, note = null }) => ({ text, note })) });
    assert.deepEqual(key(parts), key({ options, items, answers, ...(type === "true_false" ? { true_false_answer } : {}), ...(type === "written" ? { ignore_accents } : {}) }), row.id);
  }
});

test("typed fields become columns", () => {
  assert.deepEqual(fieldValues("concepts", { name: " Suma ", priority: "", position: "3", image_id: "" }), { name: "Suma", priority: null, image_id: null, position: 3 });
  assert.equal(missingField("concepts", { name: null }), "name");
  assert.equal(missingText("concepts", "name"), "Falta: Nombre.");
  assert.equal(missingField("concepts", { name: "x", priority: null }), null);
  assert.equal(missingField("content_images", { title: "x" }, true), "file");
  const { tables } = sample([question("a", { position: 7 })]);
  assert.deepEqual(newRecord("questions", "t", tables), { difficulty: 1, in_exams: true, topic_id: "t", position: 8 });
  assert.deepEqual(newRecord("subjects", undefined, { subjects: [] }), { scene_x: 50, scene_y: 38, position: 1 });
  assert.equal(fieldValues("achievements", { metric: "boss_beaten", goal: "5" }).goal, 1, "a yes-or-no metric has no other goal");
  assert.equal(fieldValues("achievements", { metric: "correct_answers", goal: "5" }).goal, 5);
  assert.ok(matches({ name: "Ángulos" }, "concepts", " áng"));
});

test("a boss never picks a retired question", () => {
  const term = structuredClone(Object.values(gameContent().capitulos)[0]);
  const retired = new Set();
  for (const topic of term.temas) for (const q of topic.preguntas.slice(0, -4)) { Object.assign(q, { retirada: true, aptaParaSimulacro: false }); retired.add(q.id); }
  const { preguntas } = seleccionarJefe(term, list => [...list], q => ({ id: q.id }));
  assert.ok(preguntas.length > 0);
  assert.ok(preguntas.every(({ id }) => !retired.has(id)));
});

test("a mission saved with a question that was retired later still opens, and new ones avoid it", () => {
  const topic = structuredClone(Object.values(gameContent().capitulos)[0].temas[0]);
  const mission = crearMision(topic);
  const [id] = mission.fases.practica;
  topic.preguntas.find(q => q.id === id).retirada = true;
  assert.ok(restaurarMision(topic, JSON.parse(JSON.stringify(mission))));
  for (let i = 0; i < 20; i++) assert.ok(!Object.hasOwn(crearMision(topic).preguntas, id));
});

test("the content brings the creatures, how each subject looks and the rules", () => {
  const { catalogo: { materias: [subject] }, capitulos, rules } = buildContent(sample([question("a")]));
  assert.deepEqual(subject.look, { motto: undefined, icon: "book", scene: "path", x: 1, y: 2, zoom: undefined });
  assert.deepEqual([subject.finalBoss.name, capitulos.p.boss], ["Dragón", { name: "Gólem", shortName: "G", phases: ["Fase"] }]);
  assert.equal(rules.winPercent, 75);
});

test("every record, field and choice of the editor has its text", () => {
  assert.deepEqual(Object.keys(labels), Object.keys(records));
  for (const [table, { fields }] of Object.entries(records)) for (const { name, values } of fields) {
    assert.ok(fieldLabel(table, name), `${table}.${name}`);
    for (const value of values ?? []) assert.ok(choiceName(name, value), `${table}.${name}: ${value}`);
  }
});
