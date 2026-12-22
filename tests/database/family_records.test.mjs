import test from "node:test";
import assert from "node:assert/strict";
import { createTestDatabase, ids, seedAccounts, signIn, signOut } from "./test_database.mjs";

const newGrade = (profile = ids.profile, score = 8) => `insert into public.school_grades
  (profile_id, subject_id, term_id, graded_on, evaluation_type, score, max_score, concept_ids, remarks)
  values ('${profile}', 'sociales', 'sociales-parcial1', '2026-12-01', 'Examen', ${score}, 10, '{c1}', '') returning id, revision`;
const newAdjustment = (amount, profile = ids.profile) => `insert into public.coin_adjustments (profile_id, amount, reason)
  values ('${profile}', ${amount}, 'Prueba') returning id, revision`;
const saveGame = (db, revision, game) => db.query("select public.valequest_guardar_partida($1, $2, $3, '[]') as revision", [ids.profile, revision, game]);

test("grades: full CRUD for the adult who may edit them", async () => {
  const db = await createTestDatabase(); await seedAccounts(db); await signIn(db, ids.adult);
  const { id } = (await db.query(newGrade())).rows[0];
  assert.equal((await db.query("select score from public.school_grades where id = $1", [id])).rows.length, 1);
  const update = "update public.school_grades set score = 9 where id = $1 and revision = $2 returning revision";
  assert.equal(Number((await db.query(update, [id, 1])).rows[0].revision), 2);
  assert.equal((await db.query(update, [id, 1])).rows.length, 0, "a stale edit changes nothing");
  await assert.rejects(db.query(newGrade(ids.profile, 11)), { code: "23514" });
  assert.equal((await db.query("delete from public.school_grades where id = $1 returning id", [id])).rows.length, 1);
  await db.close();
});

test("grades: denied to the player, to a read-only adult, to other families and to anonymous", async () => {
  const db = await createTestDatabase(); await seedAccounts(db);
  await signIn(db, ids.adult); await db.query(newGrade());
  for (const user of [ids.player, ids.readerAdult, ids.stranger]) {
    await signIn(db, user);
    await assert.rejects(db.query(newGrade()), { code: "42501" });
    assert.equal((await db.query("update public.school_grades set score = 1 returning id")).rows.length, 0);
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
  const game = price => `{"version":2,"xpIds":[],"compras":[{"id":"c","accesorio":"a","precio":${price},"momento":1}],"ajustesOro":[{"cantidad":999}],"notasReales":[{"id":"x"}]}`;
  await signIn(db, ids.player);
  await assert.rejects(saveGame(db, 1, game(51)), { code: "VQ001" });
  assert.equal(Number((await saveGame(db, 1, game(30))).rows[0].revision), 2);
  await signIn(db, ids.adult);
  await assert.rejects(db.query("delete from public.coin_adjustments where id = $1", [id]), { code: "VQ001" });
  await assert.rejects(db.query("update public.coin_adjustments set amount = 29 where id = $1", [id]), { code: "VQ001" });
  await db.query("update public.coin_adjustments set amount = 30 where id = $1", [id]);
  await signOut(db);
  const stored = (await db.query("select datos from public.valequest_partidas where perfil_id = $1", [ids.profile])).rows[0].datos;
  assert.equal("ajustesOro" in stored || "notasReales" in stored, false, "the game never carries family records");
  await db.exec(`delete from public.valequest_perfiles where id = '${ids.profile}'`);
  await db.close();
});

test("migration moves the existing records out of the saved game without touching its revision", async () => {
  const adjustmentId = "a1000000-0000-0000-0000-000000000001";
  const game = JSON.stringify({ version: 2, xpIds: [], ajustesOro: [{ id: adjustmentId, cantidad: 7, motivo: "Antes", momento: 1764547200000 }],
    notasReales: [{ id: "legacy", materiaId: "sociales", capituloId: "sociales-parcial1", fecha: "2026-11-20", formato: "Oral", nota: 7.5, maximo: 10, conceptos: ["c1"], observaciones: "ok" }] });
  const db = await createTestDatabase(async (name, open) => { if (name.includes("_family_records")) await seedAccounts(open, game); });
  const adjustment = (await db.query("select * from public.coin_adjustments where profile_id = $1", [ids.profile])).rows;
  // The seed repeats the same adjustment id in both profiles: ids stay unique and no record is lost.
  assert.equal(adjustment.length, 1);
  assert.equal(adjustment[0].amount, 7);
  assert.equal(adjustment[0].created_at.getTime(), 1764547200000);
  const grade = (await db.query("select * from public.school_grades where profile_id = $1", [ids.profile])).rows[0];
  assert.equal(Number(grade.score), 7.5); assert.deepEqual(grade.concept_ids, ["c1"]);
  assert.equal((await db.query("select * from public.coin_adjustments")).rows.length, 2);
  const saved = (await db.query("select revision, datos from public.valequest_partidas where perfil_id = $1", [ids.profile])).rows[0];
  assert.equal(Number(saved.revision), 1);
  assert.deepEqual(saved.datos, { version: 2, xpIds: [] });
  await db.close();
});

test("the client can no longer write the unused legacy tables", async () => {
  const db = await createTestDatabase(); await seedAccounts(db); await signIn(db, ids.player);
  await assert.rejects(db.query(`insert into public.valequest_preferencias (perfil_id, datos) values ('${ids.profile}', '{}')`), { code: "42501" });
  await assert.rejects(db.query(`insert into public.valequest_desbloqueos values ('${ids.profile}', 'logro', 'x')`), { code: "42501" });
  await signOut(db);
  for (const table of ["valequest_notas", "valequest_oro"]) {
    assert.equal((await db.query("select to_regclass($1) as found", [`public.${table}`])).rows[0].found, null);
  }
  await db.close();
});

test("the adult sets the player's password and only the access function verifies it", async () => {
  const db = await createTestDatabase(async (name, open) => { if (name.includes("_panel_adulto_")) {
    await seedAccounts(open); await open.exec(`delete from public.valequest_accesos where perfil_id = '${ids.otherProfile}'`); } });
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
