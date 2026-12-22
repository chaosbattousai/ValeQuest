import test from "node:test";
import assert from "node:assert/strict";
import { contentSql, formatContent, readContent } from "../../scripts/content.mjs";
import { createTestDatabase, ids, seedAccounts, signIn, signOut } from "./test_database.mjs";

const denied = { code: "42501" }, invalid = { code: "22023" }, stale = { code: "VQ002" }, taken = { code: "23505" }, inUse = error => ["23503", "23001"].includes(error.code);
const call = async (db, name, ...args) =>
  (await db.query(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as result`, args)).rows[0].result;
const open = async () => { const db = await createTestDatabase(); await seedAccounts(db); return db; };

const base = `insert into public.subjects (id, name, final_boss_id) values ('art', 'Arte', 'dragon');
  insert into public.terms (id, subject_id, name, boss_id) values ('art-1', 'art', 'Primer parcial', 'golem'), ('art-2', 'art', 'Segundo parcial', 'golem');
  insert into public.content_sources (id, term_id, title) values ('art-source', 'art-1', 'Cuaderno'), ('other-source', 'art-2', 'Libro');
  insert into public.concepts (id, term_id, name) values ('art-color', 'art-1', 'Color'), ('art-line', 'art-1', 'Línea');
  insert into public.help_sheets (id, term_id, title, label, html) values ('art-help', 'art-1', 'Colores', 'Ver colores', '<p>Rojo</p>'), ('other-help', 'art-2', 'Otra', 'Ver', '<p>x</p>');`;
const topic = { term_id: "art-1", name: "Colores", summary: "Los colores.", explanation_html: "<p>Hay <b>tres</b>.</p>", example_html: "<p>Rojo</p>",
  mission_size: 8, objectives: [{ text: "Reconocer colores" }], help_sheets: ["art-help"] };
const question = { concept_id: "art-color", source_id: "art-source", type: "single_choice", difficulty: 1, statement: "¿Cuál es un color?", status: "active",
  first_hint: "Mira el cielo.", second_hint: "Empieza con a.", explanation: "Azul es un color.", help_sheets: ["art-help"],
  options: [{ id: "o1", text: "Azul", is_correct: true }, { id: "o2", text: "Mesa" }] };
async function openWithTopic() {
  const db = await open();
  await signIn(db, ids.adult);
  await db.exec(base);
  const topicId = await call(db, "save_topic", topic);
  const save = change => call(db, "save_question", { ...question, topic_id: topicId, ...change });
  const row = async id => (await db.query("select * from public.questions where id = $1", [id])).rows[0];
  const peek = async work => { await signOut(db); const result = await work(); await signIn(db, ids.adult); return result; };
  return { db, topicId, save, stored: id => peek(() => row(id)), peek };
}

test("the offline copy goes into the database and comes back equal", async () => {
  const db = await open();
  const content = readContent();
  await db.exec(contentSql(content));
  await signIn(db, ids.player);
  const read = await call(db, "read_content");
  assert.equal(read.schema, content.schema);
  for (const [name, rows] of Object.entries(content.tables)) assert.deepEqual(read.tables[name], rows, name);
  assert.deepEqual(Object.keys(read.tables).sort(), Object.keys(content.tables).sort());
  assert.equal(read.version, await call(db, "read_content_version"));
  await signOut(db);
  await assert.rejects(db.exec(contentSql(content)), /already has content/u);
  await db.exec("rollback");
  await db.close();
});

test("a player reads the content and cannot change it; an adult needs the permission", async () => {
  const { db, topicId, save } = await openWithTopic();
  const id = await save();
  for (const user of [ids.player, ids.readerAdult]) {
    await signIn(db, user);
    assert.equal((await call(db, "read_content")).tables.questions.length, 1);
    assert.equal((await db.query("select * from public.subjects")).rows.length, 1);
    await assert.rejects(db.query("insert into public.subjects (name) values ('Música')"), denied);
    assert.equal((await db.query("update public.subjects set name = 'x' returning id")).rows.length, 0);
    assert.equal((await db.query("delete from public.glossary_entries returning id")).rows.length, 0);
    await assert.rejects(call(db, "save_topic", topic), denied);
    await assert.rejects(call(db, "save_question", { ...question, topic_id: topicId }), denied);
    await assert.rejects(call(db, "delete_question", id, 1), denied);
  }
  await signIn(db, "01000000-0000-0000-0000-0000000000ff"); // signed in without an account
  await assert.rejects(call(db, "read_content"), denied);
  assert.equal(await call(db, "read_content_version"), null);
  await db.exec("reset role; set role anon;");
  await assert.rejects(call(db, "read_content"), denied);
  await db.close();
});

test("each record is created, edited and deleted, and nothing with contents is deleted", async () => {
  const { db, topicId, save } = await openWithTopic();
  await save({ status: "draft" });
  const one = async sql => (await db.query(sql)).rows[0];
  await db.exec(`insert into public.glossary_entries (id, term_id, word, definition) values ('w', 'art-1', 'matiz', 'Tono');
    insert into public.content_images (id, term_id, file, title, description, alt) values ('i', 'art-1', '${"a".repeat(32)}.png', 'Rojo', 'Un color', 'Mancha roja');`);
  for (const [table, id, column] of [["subjects", "art", "name"], ["terms", "art-2", "name"], ["content_sources", "other-source", "title"], ["concepts", "art-line", "name"],
    ["glossary_entries", "w", "word"], ["help_sheets", "other-help", "title"], ["content_images", "i", "title"]]) {
    assert.deepEqual(await one(`update public.${table} set ${column} = 'Nuevo' where id = '${id}' and revision = 1 returning ${column} as value, revision`), { value: "Nuevo", revision: 2 }, table);
    assert.equal(await one(`update public.${table} set ${column} = 'Tarde' where id = '${id}' and revision = 1 returning id`), undefined, table);
  }
  await assert.rejects(db.query("update public.terms set subject_id = 'x' where id = 'art-2'"), denied, "a term does not change subject");
  await assert.rejects(db.query("insert into public.terms (subject_id, name, boss_id) values ('art', 'Primer parcial', 'golem')"), taken);
  for (const [table, id] of [["subjects", "art"], ["terms", "art-1"], ["content_sources", "art-source"], ["concepts", "art-color"], ["help_sheets", "art-help"], ["topics", topicId]]) {
    await assert.rejects(db.query(`delete from public.${table} where id = '${id}'`), inUse, table);
  }
  for (const [table, id] of [["glossary_entries", "w"], ["content_images", "i"], ["concepts", "art-line"], ["help_sheets", "other-help"], ["content_sources", "other-source"], ["terms", "art-2"]]) {
    assert.ok(await one(`delete from public.${table} where id = '${id}' returning id`), table);
  }
  await assert.rejects(db.query("insert into public.help_sheets (term_id, title, label, html) values ('art-1', 'x', 'x', '<img src=x onerror=alert(1)>')"), { code: "23514" });
  await assert.rejects(db.query(`insert into public.help_sheets (term_id, title, label, html) values ('art-1', 'x', 'x', '<p onclick="x">a</p>')`), { code: "23514" });
  await db.close();
});

test("a topic keeps its parts and old missions keep their size", async () => {
  const { db, topicId } = await openWithTopic();
  await call(db, "save_topic", { ...topic, id: topicId, revision: 1, name: "Los colores", mission_size: 12, objectives: [{ text: "Uno" }, { text: "Dos" }], help_sheets: [] });
  const saved = (await db.query("select name, mission_size, legacy_mission_size, revision from public.topics")).rows;
  assert.deepEqual(saved, [{ name: "Los colores", mission_size: 12, legacy_mission_size: 8, revision: 2 }]);
  const { tables } = await call(db, "read_content");
  assert.deepEqual(tables.topic_objectives.map(row => row.text), ["Uno", "Dos"]);
  assert.deepEqual(tables.topic_help_sheets, []);
  await assert.rejects(call(db, "save_topic", { ...topic, id: topicId, revision: 1 }), stale);
  await assert.rejects(call(db, "save_topic", { ...topic, objectives: [] }), invalid);
  await assert.rejects(call(db, "save_topic", { ...topic, help_sheets: ["other-help"] }), invalid);
  await assert.rejects(call(db, "save_topic", { ...topic, explanation_html: "<script>x</script>" }), { code: "23514" });
  const { id } = (await db.query("delete from public.topics where revision = 2 returning id")).rows[0];
  assert.equal(id, topicId);
  await db.close();
});

test("texts change in place; a new answer key makes a new question and retires the old one", async () => {
  const { db, save, stored, peek } = await openWithTopic();
  const id = await save();
  const better = { id, revision: 1, statement: "¿Cuál de estos es un color?", options: [{ id: "o1", text: "Azul claro", is_correct: true }, { id: "o2", text: "Mesa" }] };
  assert.equal(await save(better), id);
  assert.equal((await stored(id)).statement, better.statement);
  assert.equal((await stored(id)).revision, 2);
  await assert.rejects(save(better), stale);
  await assert.rejects(save({ ...better, revision: 2, status: "draft" }), invalid);
  const changes = { answer: { options: [{ id: "o1", text: "Azul" }, { id: "o2", text: "Mesa", is_correct: true }] },
    option: { options: [...question.options, { id: "o3", text: "Silla" }] }, concept: { concept_id: "art-line" },
    type: { type: "true_false", options: [], true_false_answer: true } };
  let current = id;
  for (const [name, change] of Object.entries(changes)) {
    const { revision, statement } = await stored(current);
    const next = await save({ id: current, revision, ...change });
    assert.notEqual(next, current, name);
    const old = await stored(current);
    assert.deepEqual([old.status, old.statement], ["retired", statement], `${name}: the old one stays as it was`);
    assert.equal((await stored(next)).status, "active");
    current = next;
  }
  assert.equal((await peek(() => db.query("select count(*)::int as n from public.question_options where question_id = $1", [id]))).rows[0].n, 2);
  await db.close();
});

test("a draft is deleted for good, a published question is retired, and a topic never runs out of them", async () => {
  const { db, topicId, save, stored } = await openWithTopic();
  const draft = await save({ status: "draft" });
  assert.equal(await save({ id: draft, revision: 1, status: "draft", concept_id: "art-line" }), draft, "a draft can change completely");
  assert.equal(await call(db, "delete_question", draft, 2), "deleted");
  assert.equal(await stored(draft), undefined);
  const only = await save();
  await assert.rejects(call(db, "delete_question", only, 1), invalid);
  await assert.rejects(save({ id: only, revision: 1, in_exams: false }), invalid);
  await assert.rejects(call(db, "delete_question", only, 9), stale);
  await save({ statement: "¿Otro color?" });
  assert.equal(await call(db, "delete_question", only, 1), "retired");
  assert.equal((await stored(only)).status, "retired");
  assert.equal(await save({ id: only, revision: 2 }), only, "it can come back");
  assert.equal((await stored(only)).status, "active");
  await assert.rejects(db.query("delete from public.topics where id = $1", [topicId]), inUse);
  await db.close();
});

test("every type of question asks for its own answer", async () => {
  const { db, save } = await openWithTopic();
  const options = [{ id: "o1", text: "Cálido" }, { id: "o2", text: "Frío" }];
  const items = [{ id: "e1", text: "Rojo", option_id: "o1" }, { id: "e2", text: "Azul", option_id: "o2" }];
  const valid = {
    multiple_choice: { options: options.map(item => ({ ...item, is_correct: true })) }, true_false: { options: [], true_false_answer: false },
    written: { options: [], ignore_accents: true, answers: [{ text: "azul" }, { text: "celeste", note: "También vale." }] },
    match: { options, items }, classify: { options, items: [...items, { id: "e3", text: "Naranja", option_id: "o1" }] },
    order: { options: [], items: [{ id: "e1", text: "Uno", correct_position: 2 }, { id: "e2", text: "Dos", correct_position: 1 }] } };
  for (const [type, parts] of Object.entries(valid)) assert.ok(await save({ type, ...parts }), type);
  const wrong = {
    "no right option": { options: [{ id: "o1", text: "a" }, { id: "o2", text: "b" }] }, "two right options": { options: options.map(item => ({ ...item, is_correct: true })) },
    "one option": { options: [question.options[0]] }, "same option twice": { options: [{ id: "o1", text: "Azul", is_correct: true }, { id: "o2", text: " azul " }] },
    "written without answer": { type: "written", options: [], ignore_accents: false }, "pair used twice": { type: "match", options, items: items.map(item => ({ ...item, option_id: "o1" })) },
    "order with a gap": { type: "order", options: [], items: [{ id: "e1", text: "Uno", correct_position: 1 }, { id: "e2", text: "Dos", correct_position: 3 }] },
    "parts of another type": { answers: [{ text: "azul" }] }, "help from another term": { help_sheets: ["other-help"] }, "source from another term": { source_id: "other-source" } };
  for (const [name, change] of Object.entries(wrong)) await assert.rejects(save(change), invalid, name);
  await assert.rejects(save({ type: "true_false", options: [] }), { code: "23514" });
  await assert.rejects(save({ first_hint: "Igual", second_hint: "igual " }), { code: "23514" });
  await db.close();
});

test("any change renews the version, and reading does not", async () => {
  const { db, save } = await openWithTopic();
  const version = () => call(db, "read_content_version");
  let last = await version();
  assert.equal(await version(), last);
  for (const change of [() => db.query("update public.subjects set name = 'Artes'"), () => save(), () => db.query("insert into public.glossary_entries (term_id, word, definition) values ('art-1', 'a', 'b')")]) {
    await change();
    const next = await version();
    assert.notEqual(next, last);
    last = next;
  }
  await db.close();
});

test("what the database exports can be loaded into an empty one, with the same version", async () => {
  const [source, target] = await Promise.all([open(), open()]);
  await source.exec(contentSql(readContent()));
  const read = async db => (await db.query("select valequest_privado.content_rows() as content")).rows[0].content;
  const exported = await read(source);
  assert.notDeepEqual(Object.keys(exported.tables), Object.keys(readContent().tables), "the database gives the tables in another order");
  await target.exec(contentSql(JSON.parse(formatContent(exported))));
  assert.deepEqual(await read(target), exported);
  assert.deepEqual(exported, readContent());
  await Promise.all([source.close(), target.close()]);
});

test("rules, creatures and achievements: who can change them and what the database refuses", async () => {
  const db = await open();
  await signIn(db, ids.adult);
  await db.exec(base);
  const rows = async sql => (await db.query(sql)).rows;
  const badValue = { code: "23514" };

  // Rules: one row, changed but never created or deleted.
  assert.equal((await rows("update public.game_rules set win_percent = 75 where id = 'rules' returning revision")).length, 1);
  await assert.rejects(db.query("insert into public.game_rules select * from public.game_rules"), denied);
  await assert.rejects(db.query("delete from public.game_rules"), denied);
  await assert.rejects(db.query("update public.game_rules set two_star_percent = 60"), badValue);
  await assert.rejects(db.query("update public.game_rules set max_questions = 5"), badValue);

  // Creatures: saved with their phases; the kind stays and one in use cannot be deleted.
  const sphinx = await call(db, "save_creature", { kind: "golem", name: "Esfinge", short_name: "Esfinge", phases: [{ text: "Uno" }, { text: "Dos" }] });
  await assert.rejects(call(db, "save_creature", { kind: "golem", name: "Vacía", short_name: "V", phases: [] }), invalid);
  await call(db, "save_creature", { id: sphinx, revision: 1, kind: "golem", name: "Gran esfinge", short_name: "Esfinge", phases: [{ text: "Final" }] });
  await assert.rejects(call(db, "save_creature", { id: sphinx, revision: 1, kind: "golem", name: "x", short_name: "x", phases: [{ text: "x" }] }), stale);
  await assert.rejects(call(db, "save_creature", { id: sphinx, revision: 2, kind: "dragon", name: "x", short_name: "x" }), invalid);
  const read = (await call(db, "read_content")).tables;
  assert.deepEqual(read.creature_phases.filter(phase => phase.creature_id === sphinx).map(phase => phase.text), ["Final"]);
  assert.equal(read.game_rules[0].win_percent, 75);
  await assert.rejects(db.query("update public.subjects set final_boss_id = 'golem'"), invalid);
  await assert.rejects(db.query("update public.terms set boss_id = 'dragon'"), invalid);
  await db.query("update public.terms set boss_id = $1", [sphinx]);
  await assert.rejects(db.query("delete from public.creatures where id = $1", [sphinx]), inUse);
  assert.equal((await rows("delete from public.creatures where id = 'golem' returning id")).length, 1);

  // Achievements: one per metric and goal.
  const add = (metric, goal) => db.query("insert into public.achievements (metric, goal, icon, name, requirement) values ($1, $2, 'star', 'Nuevo', 'Algo.')", [metric, goal]);
  await add("correct_answers", 200);
  await assert.rejects(add("correct_answers", 200), taken);
  await assert.rejects(add("boss_beaten", 2), badValue);
  assert.equal((await rows("delete from public.achievements where goal = 200 returning id")).length, 1);

  for (const user of [ids.player, ids.readerAdult]) {
    await signIn(db, user);
    assert.equal((await rows("select * from public.game_rules")).length, 1);
    assert.equal((await rows("update public.game_rules set win_percent = 50 returning id")).length, 0);
    assert.equal((await rows("delete from public.achievements returning id")).length, 0);
    await assert.rejects(add("correct_answers", 5), denied);
    await assert.rejects(call(db, "save_creature", { kind: "dragon", name: "x", short_name: "x" }), denied);
  }
  await signOut(db);
  await db.close();
});
