// Comprueba que la ruta del mapa reparte los nodos sin amontonarlos, sea cual sea la cantidad de misiones.
import assert from "node:assert/strict";
import { puntosDeRuta, svgDeRuta } from "../src/views/map-drawing.mjs";

assert.deepEqual(puntosDeRuta(0), []);
assert.equal(puntosDeRuta(1).length, 1);
for (let n = 1; n <= 18; n++) {
  const puntos = puntosDeRuta(n);
  assert.equal(puntos.length, n, `${n}: cantidad`);
  for (const { x, y } of puntos) assert.ok(x > 0 && x < 1 && y > 0 && y < 1, `${n}: dentro del lienzo`);
  // Lienzo de referencia 960×640 px: un icono mide 56 px, así que pedimos al menos 70 px entre centros hasta 15 nodos.
  const minimo = Math.min(Infinity, ...puntos.flatMap((a, i) => puntos.slice(i + 1).map(b => Math.hypot((a.x - b.x) * 960, (a.y - b.y) * 640))));
  if (n <= 15) assert.ok(minimo >= 70, `${n} nodos: separación mínima ${minimo.toFixed(0)} px`);
  assert.equal(svgDeRuta(puntos) !== "", n >= 2, `${n}: trazo`);
}
console.log("Mapa: de 1 a 18 misiones, sin nodos superpuestos hasta 15 y con trazo del camino.");
