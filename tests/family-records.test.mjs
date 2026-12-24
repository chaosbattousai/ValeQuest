import test from "node:test";
import assert from "node:assert/strict";
import { createFamilyRecords } from "../src/data/family-records.mjs";
import { gameFrom, recordsOf } from "../src/models/game-records.mjs";
import { createCloud } from "../src/data/cloud.mjs";

const grade = { id: "g1", subjectId: "sociales", termId: "sociales-parcial1", date: "2026-12-01", format: "Examen", grade: 8, max: 10, concepts: ["c1"], remarks: "", revision: 3 };
const row = { id: "g1", subject_id: "sociales", term_id: "sociales-parcial1", graded_on: "2026-12-01", evaluation_type: "Examen", score: 8, max_score: 10, school_grade_concepts: [{ concept_id: "c1" }], remarks: "", revision: 3 };

test("reads both lists in the shape the game uses", async () => {
  const records = createFamilyRecords(async path => path.includes("school_grades") ? [row]
    : [{ id: "a1", amount: 7, reason: "Premio", created_at: "2026-12-01T00:00:00+00:00", revision: 1 }]);
  assert.deepEqual(await records.list("p"), { schoolGrades: [grade],
    coinAdjustments: [{ id: "a1", count: 7, reason: "Premio", moment: Date.parse("2026-12-01T00:00:00Z"), revision: 1 }] });
});

test("creates, updates and deletes; a stale edit is reported and overwrites nothing", async () => {
  const calls = [];
  let reply = [row];
  const records = createFamilyRecords(async (path, options) => { calls.push([options.method, path, options.body && JSON.parse(options.body)]); return reply; });
  await records.createGrade("p", { ...grade, id: "g1" });
  await records.updateGrade(grade);
  await records.deleteGrade(grade);
  await records.createAdjustment("p", { id: "a1", count: 5, reason: "x" });
  await records.updateAdjustment({ id: "a1", count: 6, reason: "x", revision: 1 });
  await records.deleteAdjustment({ id: "a1", revision: 2 });
  assert.deepEqual(calls.map(([method, path]) => `${method} ${path.split("/").at(-1)}`), [
    "POST save_school_grade", "POST save_school_grade", "DELETE school_grades?id=eq.g1&revision=eq.3",
    "POST coin_adjustments?on_conflict=id", "PATCH coin_adjustments?id=eq.a1&revision=eq.1", "DELETE coin_adjustments?id=eq.a1&revision=eq.2"]);
  const [created, updated] = calls.slice(0, 2).map(([, , body]) => body.p_grade);
  assert.deepEqual([created.profile_id, created.revision, created.concept_ids], ["p", undefined, ["c1"]]);
  assert.deepEqual([updated.id, updated.revision, updated.profile_id], ["g1", 3, undefined]);
  reply = [];
  await assert.rejects(records.deleteGrade(grade), /Hay cambios de otro editor/);
  await assert.rejects(records.deleteAdjustment({ id: "a1", revision: 1 }), /Hay cambios de otro editor/);
});

const game = extra => ({ version: 2, xpIds: [], missions: {}, history: {}, preferences: {}, ...extra });
function fakeCloud({ onSave, adjustments }) {
  const store = new Map();
  let remote = game(), revision = 1;
  return { store, args: {
    environment: { url: "https://test.invalid", key: "k" }, status: () => {},
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    request: async (url, options) => {
      if (url.includes("/auth/")) return Response.json({ access_token: "a", refresh_token: "r" });
      if (url.includes("/school_grades")) return Response.json([]);
      if (url.includes("/coin_adjustments")) return Response.json(adjustments());
      if (url.includes("/read_game")) return Response.json({ profile_id: "p", revision, game: recordsOf(remote) });
      const sent = gameFrom(JSON.parse(options.body).p_game), refused = onSave(sent);
      if (refused) return Response.json({ code: refused }, { status: 400 });
      remote = sent; return Response.json(++revision);
    } } };
}

test("a purchase left without funds is merged away instead of blocking the sync forever", async () => {
  const sent = [];
  const cloud = fakeCloud({ adjustments: () => [], onSave: ({ purchases }) => { sent.push(purchases.length); return purchases.length ? "VQ001" : null; } });
  let local;
  const client = createCloud({ ...cloud.args, merge: own => ({ ...own, purchases: [] }) });
  await client.connect("a", "b", data => { local = data; }, () => local);
  local.purchases = [{ id: "c", accessory: "x", price: 5, moment: 1 }];
  client.mark(() => local);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(sent, [1, 0]);
  assert.deepEqual(local.purchases, []);
});

test("without a compiled environment nothing is requested, least of all from prod", async () => {
  const cloud = fakeCloud({ adjustments: () => [], onSave: () => null });
  const client = createCloud({ ...cloud.args, environment: null, request: () => assert.fail("must not reach the network") });
  await assert.rejects(client.signInWithPassword("a@example.invalid", "b"), /configuración/);
});

test("a cached game from before these tables is not reloaded just because its lists are missing", async () => {
  const cloud = fakeCloud({ adjustments: () => [], onSave: () => null });
  const client = createCloud(cloud.args);
  let loads = 0, local;
  await client.connect("a", "b", data => { local = data; loads++; }, () => local);
  local = game();
  await client.resume();
  assert.equal(loads, 1);
});
