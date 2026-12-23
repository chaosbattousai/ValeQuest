import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gameFrom, recordsOf } from "../../src/models/game-records.mjs";
import { boughtItem, fullGame, loadWhatTheGameUses, mission } from "../saved_game.mjs";
import { createTestDatabase, ids, seedAccounts, seedLegacyAccounts, signIn, signOut } from "./test_database.mjs";

const legacy = JSON.parse(readFileSync(new URL("../legacy_game.json", import.meta.url), "utf8"));
const denied = { code: "42501" }, invalid = { code: "22023" }, conflict = { code: "40001" }, unfunded = { code: "VQ001" };
const call = async (db, name, ...args) => (await db.query(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as result`, args)).rows[0].result;
const save = async (db, revision, game, profile = ids.profile) => Number(await call(db, "save_game", profile, revision, JSON.stringify(recordsOf(game))));
const read = async (db, ...profile) => { const { game, ...rest } = await call(db, "read_game", ...profile); return { ...rest, game: gameFrom(game) }; };
const open = async () => { const db = await createTestDatabase(); await loadWhatTheGameUses(db); await seedAccounts(db); await signIn(db, ids.player); return db; };
const count = async (db, table) => (await db.query(`select count(*)::int as n from public.${table}`)).rows[0].n;

test("a game is saved in rows and read back the same, also when it is saved again", async () => {
  const db = await open();
  assert.equal(await save(db, 1, fullGame), 2);
  assert.deepEqual(await read(db), { profile_id: ids.profile, revision: 2, game: fullGame });
  await signOut(db);
  const attempts = async () => (await db.query("select id from public.mission_attempts union all select id from public.boss_attempts order by 1")).rows;
  const before = await attempts();
  await signIn(db, ids.player);
  assert.equal(await save(db, 2, fullGame), 3);
  await signOut(db);
  assert.deepEqual(await attempts(), before, "attempts without changes are not written again");
  await db.close();
});

test("each save leaves exactly what was sent: attempts change, move to the history and disappear", async () => {
  const db = await open(), [topic, other] = Object.keys(fullGame.missions);
  const paused = Object.keys(fullGame.examsBySubject)[0];
  const states = [
    fullGame,
    { ...fullGame, missions: { ...fullGame.missions, [topic]: mission("m9") }, history: { [topic]: [...fullGame.history[topic], fullGame.missions[topic]] } },
    { ...fullGame, missions: { [other]: fullGame.missions[topic] && mission("m3") }, history: { [topic]: [...fullGame.history[topic]].reverse() } },
    { ...fullGame, activeExam: fullGame.examsBySubject[paused], examsBySubject: { [paused]: fullGame.activeExam } },
    { ...fullGame, activeExam: null, examsBySubject: {}, otherExams: [], exams: [...fullGame.exams].reverse(), rewards: [...fullGame.rewards].reverse(), xpIds: [...fullGame.xpIds].reverse() },
    { ...gameFrom(recordsOf({ version: 2, economy: 2 })) }, fullGame];
  for (const [i, state] of states.entries()) { await save(db, i + 1, state); assert.deepEqual((await read(db)).game, state, `state ${i}`); }
  await db.close();
});

test("a save over another revision, without funds or with bad data changes nothing", async () => {
  const db = await open(); await save(db, 1, fullGame);
  const empty = gameFrom(recordsOf({ version: 2, economy: 2 }));
  await assert.rejects(save(db, 1, empty), conflict);
  await assert.rejects(save(db, 2, { ...fullGame, rewards: [], xpIds: [] }), unfunded);
  await assert.rejects(save(db, 2, { ...fullGame, activeTopicId: null, xpIds: ["unknown"] }), { code: "23503" });
  for (const bad of ["[]", "{}", '{"schema":2}', '{"schema":1,"earned_questions":[]}']) await assert.rejects(call(db, "save_game", ids.profile, 2, bad), invalid);
  assert.deepEqual(await read(db), { profile_id: ids.profile, revision: 2, game: fullGame });
  await db.close();
});

test("only the player saves; linked adults read, strangers and anonymous do neither, and nobody touches the tables", async () => {
  const db = await open(); await save(db, 1, fullGame);
  for (const adult of [ids.adult, ids.readerAdult]) {
    await signIn(db, adult);
    assert.deepEqual((await read(db, ids.profile)).game, fullGame);
    await assert.rejects(save(db, 2, fullGame), denied);
  }
  await signIn(db, ids.stranger);
  await assert.rejects(read(db, ids.profile), denied); await assert.rejects(save(db, 2, fullGame), denied);
  assert.equal((await read(db)).profile_id, ids.otherProfile, "without a profile, the only one of the account");
  await signIn(db, ids.player);
  await assert.rejects(read(db, ids.otherProfile), denied);
  for (const table of ["saved_games", "mission_attempts", "answers", "purchases"]) assert.equal(await count(db, table).catch(error => { assert.equal(error.code, "42501"); return 0; }), 0, table);
  await assert.rejects(db.query("select private.write_game($1, '{}')", [ids.profile]), denied);
  await assert.rejects(db.query("select private.game_records($1)", [ids.profile]), denied);
  await db.exec("reset role; set role anon;");
  await assert.rejects(call(db, "read_game"), denied); await assert.rejects(call(db, "save_game", ids.profile, 2, "{}"), denied);
  await db.close();
});

test("deleting the player deletes the whole game, and what was bought is kept in the store", async () => {
  const db = await open(); await save(db, 1, fullGame); await signOut(db);
  await assert.rejects(db.query("delete from public.store_items where id = $1", [boughtItem]), { code: "VQ003" });
  await db.query("delete from public.profiles where id = $1", [ids.profile]);
  for (const table of ["earned_questions", "mission_attempts", "mission_rounds", "boss_attempts", "attempt_questions", "answers", "answer_parts", "attempt_helps", "purchases"]) assert.equal(await count(db, table), 0, table);
  await db.close();
});

test("the migration moves each saved game, keeps its revision and retires the old tables", async () => {
  // The converter written in SQL is compared with the original game, not with itself.
  const db = await createTestDatabase(async (name, before) => {
    if (name.includes("_roles_and_accounts")) await seedLegacyAccounts(before);
    if (!name.includes("_saved_games")) return;
    await loadWhatTheGameUses(before);
    await before.query("update public.valequest_partidas set datos = $1 where perfil_id = $2", [JSON.stringify(legacy.old), ids.profile]);
  });
  await signIn(db, ids.player);
  const moved = await read(db);
  assert.deepEqual(moved.game, legacy.current);
  assert.equal(await save(db, moved.revision, fullGame), moved.revision + 1, "a device goes on from the revision it had");
  await signOut(db);
  assert.deepEqual((await db.query("select distinct help from public.attempt_helps order by help")).rows.map(({ help }) => help), ["concept", "hint-1"]);
  const oldNames = await db.query(`select n.nspname || '.' || c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname || c.relname ~ 'valequest'
    union all select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname || p.prosrc ~ 'valequest[_-]|perfil|jugadora'`);
  assert.deepEqual(oldNames.rows, []);
  await db.close();
});
