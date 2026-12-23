import test from "node:test";
import assert from "node:assert/strict";
import { createFamilyRecords } from "../src/data/family-records.mjs";
import { gameFrom, recordsOf } from "../src/models/game-records.mjs";
import { crearNube } from "../src/data/cloud.mjs";

const grade = { id: "g1", materiaId: "sociales", capituloId: "sociales-parcial1", fecha: "2026-12-01", formato: "Examen", nota: 8, maximo: 10, conceptos: ["c1"], observaciones: "", revision: 3 };
const row = { id: "g1", subject_id: "sociales", term_id: "sociales-parcial1", graded_on: "2026-12-01", evaluation_type: "Examen", score: 8, max_score: 10, school_grade_concepts: [{ concept_id: "c1" }], remarks: "", revision: 3 };

test("reads both lists in the shape the game uses", async () => {
  const records = createFamilyRecords(async path => path.includes("school_grades") ? [row]
    : [{ id: "a1", amount: 7, reason: "Premio", created_at: "2026-12-01T00:00:00+00:00", revision: 1 }]);
  assert.deepEqual(await records.list("p"), { notasReales: [grade],
    ajustesOro: [{ id: "a1", cantidad: 7, motivo: "Premio", momento: Date.parse("2026-12-01T00:00:00Z"), revision: 1 }] });
});

test("creates, updates and deletes; a stale edit is reported and overwrites nothing", async () => {
  const calls = [];
  let reply = [row];
  const records = createFamilyRecords(async (path, options) => { calls.push([options.method, path, options.body && JSON.parse(options.body)]); return reply; });
  await records.createGrade("p", { ...grade, id: "g1" });
  await records.updateGrade(grade);
  await records.deleteGrade(grade);
  await records.createAdjustment("p", { id: "a1", cantidad: 5, motivo: "x" });
  await records.updateAdjustment({ id: "a1", cantidad: 6, motivo: "x", revision: 1 });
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

const game = extra => ({ version: 2, xpIds: [], misiones: {}, historial: {}, preferencias: {}, ...extra });
function fakeCloud({ onSave, adjustments }) {
  const store = new Map();
  let remote = game(), revision = 1;
  return { store, args: {
    entorno: { url: "https://test.invalid", clave: "k" }, estado: () => {},
    almacenamiento: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    solicitar: async (url, options) => {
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
  const cloud = fakeCloud({ adjustments: () => [], onSave: ({ compras }) => { sent.push(compras.length); return compras.length ? "VQ001" : null; } });
  let local;
  const nube = crearNube({ ...cloud.args, fusionar: propia => ({ ...propia, compras: [] }) });
  await nube.conectar("a", "b", data => { local = data; }, () => local);
  local.compras = [{ id: "c", accesorio: "x", precio: 5, momento: 1 }];
  nube.marcar(() => local);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(sent, [1, 0]);
  assert.deepEqual(local.compras, []);
});

test("without a compiled environment nothing is requested, least of all from prod", async () => {
  const cloud = fakeCloud({ adjustments: () => [], onSave: () => null });
  const nube = crearNube({ ...cloud.args, entorno: null, solicitar: () => assert.fail("must not reach the network") });
  await assert.rejects(nube.iniciarSesion("a@example.invalid", "b"), /configuración/);
});

test("a cached game from before these tables is not reloaded just because its lists are missing", async () => {
  const cloud = fakeCloud({ adjustments: () => [], onSave: () => null });
  const nube = crearNube(cloud.args);
  let loads = 0, local;
  await nube.conectar("a", "b", data => { local = data; loads++; }, () => local);
  local = game();
  await nube.reanudar();
  assert.equal(loads, 1);
});
