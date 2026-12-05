// Precios editables por el adulto: validación, conversión, ajustes sobre el catálogo y cambios a guardar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRECIO_MAX, aCobre, aplicarPrecios, cambiosDePrecios, fijarCategoria, precioValido } from "../juego/precios.mjs";

const catalogo = [
  { id: "a", nombre: "A", ranura: "cabeza", precio: 50, en_venta: true },
  { id: "b", nombre: "B", ranura: "cabeza", precio: 80, en_venta: true },
  { id: "m", nombre: "Medalla", ranura: "medalla", precio: 20, en_venta: false },
  { id: "c", nombre: "C", ranura: "medalla", precio: 20, en_venta: true }
];

test("conversión de monedas a cobre", () => {
  assert.equal(PRECIO_MAX, 1000000);
  assert.equal(aCobre(5, 10), 50);
  assert.equal(aCobre(2, 100), 200);
  assert.equal(aCobre(7, 1), 7);
  for (const [cantidad, unidad] of [[1.5, 1], [0, 1], [-3, 10], [10001, 100], ["5", 1], [NaN, 1]]) {
    assert.equal(aCobre(cantidad, unidad), null, `${cantidad} × ${unidad} no es un precio`);
  }
  assert.equal(aCobre(10000, 100), 1000000, "el máximo exacto se acepta");
});

test("un precio válido es un entero de 1 a 1 000 000", () => {
  assert.ok(precioValido(1) && precioValido(1000000) && precioValido(50));
  for (const malo of [0, -1, 1000001, 1.5, "5", null, undefined, NaN]) assert.equal(precioValido(malo), false, String(malo));
});

test("aplicarPrecios usa el ajuste válido, ignora el resto y no muta", () => {
  const copia = JSON.stringify(catalogo);
  const resultado = aplicarPrecios(catalogo, [
    { id: "a", precio: 99 }, { id: "desconocido", precio: 10 }, { id: "b", precio: 0 }, { id: "c", precio: "9" }, null, 5
  ]);
  assert.deepEqual(resultado.map(x => [x.id, x.precio]), [["a", 99], ["b", 80], ["m", 20], ["c", 20]]);
  assert.equal(JSON.stringify(catalogo), copia, "no cambia la entrada");
  assert.deepEqual(aplicarPrecios(catalogo, "no es lista").map(x => x.precio), [50, 80, 20, 20]);
  assert.deepEqual(aplicarPrecios(catalogo, undefined).map(x => x.precio), [50, 80, 20, 20]);
});

test("cambiosDePrecios: guardar, borrar y no hacer nada", () => {
  const ajustes = new Map([["b", 120]]);
  const editados = new Map([["a", 70], ["b", null], ["c", 20], ["m", 30]]);
  const { guardar, borrar } = cambiosDePrecios(catalogo, ajustes, editados);
  assert.deepEqual(guardar, [{ id: "a", precio: 70 }, { id: "m", precio: 30 }]);
  assert.deepEqual(borrar.sort(), ["b"], "c iguala al original sin ajuste previo: nada; b se restablece");
  assert.deepEqual(cambiosDePrecios(catalogo, new Map([["a", 70]]), new Map([["a", 70]])), { guardar: [], borrar: [] }, "igual al ajuste ya guardado");
  assert.deepEqual(cambiosDePrecios(catalogo, new Map(), new Map([["a", null]])), { guardar: [], borrar: [] }, "restablecer sin ajuste");
  assert.deepEqual(cambiosDePrecios(catalogo, new Map([["a", 70]]), new Map([["a", 50]])), { guardar: [], borrar: ["a"] }, "igual al original borra el ajuste");
  assert.deepEqual(cambiosDePrecios(catalogo, new Map(), new Map([["a", 0], ["b", 2000000], ["zz", 5]])), { guardar: [], borrar: [] }, "inválidos y desconocidos se ignoran");
});

test("fijarCategoria no toca artículos fuera de venta ni de otras categorías", () => {
  assert.deepEqual([...fijarCategoria(catalogo, "cabeza", 60)], [["a", 60], ["b", 60]]);
  assert.deepEqual([...fijarCategoria(catalogo, "medalla", 60)], [["c", 60]], "la medalla de logro (en_venta false) queda fuera");
  assert.deepEqual([...fijarCategoria(catalogo, "inexistente", 60)], []);
  assert.deepEqual([...fijarCategoria(catalogo, "cabeza", 0)], [], "precio inválido no cambia nada");
});
