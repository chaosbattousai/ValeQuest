// Pruebas de la lógica pura de la escena de combate (poses en reposo y orden de turnos).
import assert from "node:assert/strict";
import { posesEnReposo, quienAtaca } from "../src/views/battle-scene.mjs";

assert.deepEqual(posesEnReposo({ restante: 29, total: 29 }), { jefe: "idle", equipo: "idle" });
assert.deepEqual(posesEnReposo({ restante: 13, total: 29 }), { jefe: "weak", equipo: "idle" }, "con 45 % de vida o menos se ve herido");
assert.deepEqual(posesEnReposo({ restante: 14, total: 29 }), { jefe: "idle", equipo: "idle" });
assert.deepEqual(posesEnReposo({ restante: 0, total: 29 }), { jefe: "defeated", equipo: "victory" }, "sin vida: derrotado y el equipo celebra");
assert.deepEqual(posesEnReposo({ restante: 0, total: 0 }), { jefe: "defeated", equipo: "victory" });

const equipo = [{ id: "vale" }, { id: "loki" }, { id: "haru" }];
assert.deepEqual([0, 1, 2, 3, 4, 5].map(t => quienAtaca(equipo, t).id), ["vale", "loki", "haru", "vale", "loki", "haru"], "ataca uno por turno, en orden");
assert.equal(quienAtaca(equipo, -1).id, "haru");
console.log("Escena de combate: poses en reposo y orden de turnos correctos.");
