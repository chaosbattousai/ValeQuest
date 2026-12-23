import test from "node:test";
import assert from "node:assert/strict";
import { recordsOf } from "../../src/models/game-records.mjs";
import { createTestDatabase, ids, seedAccounts, seedLegacyAccounts, signIn, signOut } from "./test_database.mjs";

const gradeId = "a2000000-0000-0000-0000-000000000001";
const content = `insert into public.subjects (id, name, final_boss_id) values ('sociales', 'Sociales', 'dragon'); insert into public.terms (id, subject_id, name, boss_id) values ('sociales-parcial1', 'sociales', 'Parcial 1', 'golem');
  insert into public.concepts (id, term_id, name) values ('c1', 'sociales-parcial1', 'Uno'), ('c2', 'sociales-parcial1', 'Dos');`;
const openGrades = async () => { const db = await createTestDatabase(); await db.exec(content); await seedAccounts(db); return db; };
const saveGrade = (db, fields = {}) => db.query("select public.save_school_grade($1)", [JSON.stringify({ id: gradeId, profile_id: ids.profile, subject_id: "sociales", term_id: "sociales-parcial1",
  graded_on: "2026-12-01", evaluation_type: "Examen", score: 8, max_score: 10, concept_ids: ["c2", "c1"], remarks: "", ...fields })]);
const readGrades = async db => (await db.query(`select score::float, revision::int, array(select concept_id from public.school_grade_concepts where grade_id = id order by position) as concepts from public.school_grades`)).rows;
const newAdjustment = (amount, profile = ids.profile) => `insert into public.coin_adjustments (profile_id, amount, reason)
  values ('${profile}', ${amount}, 'Prueba') returning id, revision`;
const saveGame = (db, revision, game) => db.query("select public.save_game($1, $2, $3) as revision", [ids.profile, revision, JSON.stringify(recordsOf(game))]);

test("grades: full CRUD for the adult who may edit them", async () => {
  const db = await openGrades(); await signIn(db, ids.adult);
  await saveGrade(db); await saveGrade(db, { score: 1 });
  assert.deepEqual(await readGrades(db), [{ score: 8, revision: 1, concepts: ["c2", "c1"] }], "a repeated creation changes nothing");
  await saveGrade(db, { revision: 1, score: 9, concept_ids: ["c1"] });
  await assert.rejects(saveGrade(db, { revision: 1, score: 2, concept_ids: [] }), { code: "VQ002" });
  await assert.rejects(saveGrade(db, { revision: 2, score: 11 }), { code: "23514" });
  await assert.rejects(saveGrade(db, { revision: 2, concept_ids: ["unknown"] }), { code: "23503" });
  assert.deepEqual(await readGrades(db), [{ score: 9, revision: 2, concepts: ["c1"] }]);
  assert.equal((await db.query("delete from public.school_grades where id = $1 returning id", [gradeId])).rows.length, 1);
  assert.equal((await db.query("select * from public.school_grade_concepts")).rows.length, 0);
  await db.close();
});

test("grades: denied to the player, to a read-only adult, to other families and to anonymous", async () => {
  const db = await openGrades();
  await signIn(db, ids.adult); await saveGrade(db);
  for (const user of [ids.player, ids.readerAdult, ids.stranger]) {
    await signIn(db, user);
    await assert.rejects(saveGrade(db, { id: ids.profile }), { code: "42501" });
    await assert.rejects(saveGrade(db, { revision: 1, score: 1, profile_id: ids.otherProfile }), { code: "42501" });
    await assert.rejects(db.query("update public.school_grades set score = 1"), { code: "42501" });
    assert.equal((await db.query("select * from public.school_grade_concepts")).rows.length, user === ids.stranger ? 0 : 2);
    assert.equal((await db.query("delete from public.school_grades returning id")).rows.length, 0);
    assert.equal((await db.query("select id from public.school_grades")).rows.length, user === ids.stranger ? 0 : 1);
  }
  await db.exec("reset role; set role anon;");
  await assert.rejects(db.query("select * from public.school_grades"), { code: "42501" });
  await db.close();
});

test("coin adjustments: full CRUD, only for a linked adult", async () => {
  const db = await createTestDatabase(); await seedAccounts(db); await signIn(db, ids.adult);
  const { id } = (await db.query(newAdjustment(50))).rows[0];
  await assert.rejects(db.query(newAdjustment(0)), { code: "23514" });
  await assert.rejects(db.query(newAdjustment(5, ids.otherProfile)), { code: "42501" });
  assert.equal(Number((await db.query("update public.coin_adjustments set amount = 40 where id = $1 and revision = 1 returning revision", [id])).rows[0].revision), 2);
  await signIn(db, ids.player);
  await assert.rejects(db.query(newAdjustment(50)), { code: "42501" });
  assert.equal((await db.query("delete from public.coin_adjustments returning id")).rows.length, 0);
  assert.equal((await db.query("select amount from public.coin_adjustments")).rows[0].amount, 40);
  await signIn(db, ids.adult);
  assert.equal((await db.query("delete from public.coin_adjustments where id = $1 returning id", [id])).rows.length, 1);
  await db.close();
});

test("coins already spent cannot be taken back, and purchases need funds", async () => {
  const db = await createTestDatabase(); await seedAccounts(db); await signIn(db, ids.adult);
  const { id } = (await db.query(newAdjustment(50))).rows[0];
  await signOut(db);
  await db.exec("insert into public.store_items (id, slot_id, name, price, for_sale, kind, icon) values ('a', 'head', 'Gorra', 5, true, 'simple', 'a.png')");
  const game = precio => ({ version: 2, compras: [{ id: "c", accesorio: "a", precio, momento: 1 }], ajustesOro: [{ cantidad: 999 }] });
  await signIn(db, ids.player);
  await assert.rejects(saveGame(db, 1, game(51)), { code: "VQ001" });
  assert.equal(Number((await saveGame(db, 1, game(30))).rows[0].revision), 2);
  await signIn(db, ids.adult);
  await assert.rejects(db.query("delete from public.coin_adjustments where id = $1", [id]), { code: "VQ001" });
  await assert.rejects(db.query("update public.coin_adjustments set amount = 29 where id = $1", [id]), { code: "VQ001" });
  await db.query("update public.coin_adjustments set amount = 30 where id = $1", [id]);
  await signOut(db);
  await db.exec(`delete from public.valequest_perfiles where id = '${ids.profile}'`);
  await db.close();
});

test("migration moves the existing records out of the saved game without touching its revision", async () => {
  const adjustmentId = "a1000000-0000-0000-0000-000000000001";
  const game = JSON.stringify({ version: 2, xpIds: [], ajustesOro: [{ id: adjustmentId, cantidad: 7, motivo: "Antes", momento: 1764547200000 }],
    notasReales: [{ id: "legacy", materiaId: "sociales", capituloId: "sociales-parcial1", fecha: "2026-11-20", formato: "Oral", nota: 7.5, maximo: 10, conceptos: ["c1"], observaciones: "ok" }] });
  const db = await createTestDatabase(async (name, open) => { if (name.includes("_family_records")) await seedLegacyAccounts(open, game); if (name.includes("_saved_games")) await open.exec(content); });
  const adjustment = (await db.query("select * from public.coin_adjustments where profile_id = $1", [ids.profile])).rows;
  // The seed repeats the same adjustment id in both profiles: ids stay unique and no record is lost.
  assert.equal(adjustment.length, 1);
  assert.equal(adjustment[0].amount, 7);
  assert.equal(adjustment[0].created_at.getTime(), 1764547200000);
  const grade = (await db.query("select * from public.school_grades where profile_id = $1", [ids.profile])).rows[0];
  assert.equal(Number(grade.score), 7.5); assert.deepEqual((await db.query("select concept_id from public.school_grade_concepts where grade_id = $1", [grade.id])).rows, [{ concept_id: "c1" }]);
  assert.equal((await db.query("select * from public.coin_adjustments")).rows.length, 2);
  assert.equal(Number((await db.query("select revision from public.saved_games where profile_id = $1", [ids.profile])).rows[0].revision), 1);
  await db.close();
});

test("the adult sets the player's password and only the access function verifies it", async () => {
  const db = await createTestDatabase(); await seedAccounts(db);
  const setPassword = `select public.valequest_establecer_clave('${ids.profile}', 'Prueba-fixtura3!')`;
  const verify = password => db.query("select public.valequest_verificar_alias('Vale', $1) as email", [password]);
  for (const user of [ids.player, ids.stranger]) {
    await signIn(db, user);
    await assert.rejects(db.exec(setPassword), { code: "42501" });
    await assert.rejects(verify("Prueba-fixtura3!"), { code: "42501" });
  }
  await signIn(db, ids.adult); await db.exec(setPassword);
  await db.exec("reset role; set role service_role;");
  assert.equal((await verify("Incorrecta9!")).rows[0].email, null);
  assert.equal((await verify("Prueba-fixtura3!")).rows[0].email, "player@example.invalid");
  await db.close();
});
