// The path of the map spreads the nodes without piling them up, however many missions there are.
import assert from "node:assert/strict";
import { routePoints, routeSvg } from "../src/views/map-drawing.mjs";

assert.deepEqual(routePoints(0), []);
assert.equal(routePoints(1).length, 1);
for (let n = 1; n <= 18; n++) {
  const points = routePoints(n);
  assert.equal(points.length, n, `${n}: cantidad`);
  for (const { x, y } of points) assert.ok(x > 0 && x < 1 && y > 0 && y < 1, `${n}: dentro del lienzo`);
  // Reference canvas 960×640 px: an icon is 56 px, so at least 70 px between centres are required up to 15 nodes.
  const min = Math.min(Infinity, ...points.flatMap((a, i) => points.slice(i + 1).map(b => Math.hypot((a.x - b.x) * 960, (a.y - b.y) * 640))));
  if (n <= 15) assert.ok(min >= 70, `${n} nodos: separación mínima ${min.toFixed(0)} px`);
  assert.equal(routeSvg(points) !== "", n >= 2, `${n}: trazo`);
}
console.log("Mapa: de 1 a 18 misiones, sin nodos superpuestos hasta 15 y con trazo del camino.");
