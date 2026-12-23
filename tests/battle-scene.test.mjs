// The pure logic of the battle: resting poses and order of the turns.
import assert from "node:assert/strict";
import { restingPoses, whoAttacks } from "../src/views/battle-scene.mjs";

assert.deepEqual(restingPoses({ remaining: 29, total: 29 }), { boss: "idle", team: "idle" });
assert.deepEqual(restingPoses({ remaining: 13, total: 29 }), { boss: "weak", team: "idle" }, "con 45 % de vida o menos se ve herido");
assert.deepEqual(restingPoses({ remaining: 14, total: 29 }), { boss: "idle", team: "idle" });
assert.deepEqual(restingPoses({ remaining: 0, total: 29 }), { boss: "defeated", team: "victory" }, "sin vida: derrotado y el equipo celebra");
assert.deepEqual(restingPoses({ remaining: 0, total: 0 }), { boss: "defeated", team: "victory" });

const team = [{ id: "vale" }, { id: "loki" }, { id: "haru" }];
assert.deepEqual([0, 1, 2, 3, 4, 5].map(t => whoAttacks(team, t).id), ["vale", "loki", "haru", "vale", "loki", "haru"], "ataca uno por turno, en orden");
assert.equal(whoAttacks(team, -1).id, "haru");
console.log("Escena de combate: poses en reposo y orden de turnos correctos.");
