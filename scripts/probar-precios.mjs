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

// --- El catálogo de la tienda usa los precios del adulto ---
import { crearCatalogoTienda } from "../juego/catalogo-tienda.mjs";

globalThis.MutationObserver ??= class { observe() {} };
const filaCatalogo = (id, precio) => ({ id, nombre: `Artículo ${id}`, ranura: "cabeza", precio, imagen: `hats/${id}.png`, capa: `hats/${id}.png`, en_venta: true });
const baseTienda = [filaCatalogo("a", 50), filaCatalogo("b", 80)];
const almacen = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const nubeCon = (precios, { falla = false } = {}) => ({
  leerTienda: async () => { if (falla) throw new Error("sin red"); return baseTienda; },
  leerRender: async () => [], leerAjustes: async () => [],
  leerPrecios: async () => { if (precios instanceof Error) throw precios; return precios; }
});
const crear = (nube, almacenamiento = almacen()) => crearCatalogoTienda({ nube, almacenamiento, espacio: "dev:t", url: "https://x.supabase.co",
  raiz: { querySelectorAll: () => [] }, actualizarVista: () => {} });
const precios = tienda => Object.fromEntries(tienda.articulos().map(a => [a.id, a.precio]));

test("sin ajustes la tienda muestra los precios del catálogo", async () => {
  const tienda = crear(nubeCon([]));
  await tienda.actualizar();
  assert.deepEqual(precios(tienda), { a: 50, b: 80 });
  assert.equal(tienda.estado(), "listo");
});

test("un ajuste válido prevalece; preciosBase conserva el original; los inválidos se ignoran", async () => {
  const tienda = crear(nubeCon([{ id: "a", precio: 99 }, { id: "b", precio: 0 }, { id: "zz", precio: 5 }, { id: "a2", precio: "x" }]));
  await tienda.actualizar();
  assert.deepEqual(precios(tienda), { a: 99, b: 80 });
  assert.deepEqual([...tienda.preciosBase()], [["a", 50], ["b", 80]]);
  assert.deepEqual([...tienda.ajustesPrecio()], [["a", 99]]);
});

test("si falla la lectura de precios la tienda sigue con los del catálogo", async () => {
  const tienda = crear(nubeCon(new Error("sin permiso")));
  await tienda.actualizar();
  assert.equal(tienda.estado(), "listo");
  assert.deepEqual(precios(tienda), { a: 50, b: 80 });
});

test("sin conexión se restauran el catálogo y los precios guardados en la caché", async () => {
  const almacenamiento = almacen();
  await crear(nubeCon([{ id: "b", precio: 120 }]), almacenamiento).actualizar();
  const sinRed = crear(nubeCon([], { falla: true }), almacenamiento);
  assert.deepEqual(precios(sinRed), { a: 50, b: 120 }, "antes de pedir nada, ya muestra lo guardado");
  await sinRed.actualizar();
  assert.deepEqual(precios(sinRed), { a: 50, b: 120 });
});

test("fijarPrecios actualiza en memoria y en la caché tras guardar en la nube", async () => {
  const almacenamiento = almacen();
  const tienda = crear(nubeCon([]), almacenamiento);
  await tienda.actualizar();
  tienda.fijarPrecios([{ id: "a", precio: 70 }]);
  assert.deepEqual(precios(tienda), { a: 70, b: 80 });
  assert.deepEqual(precios(crear(nubeCon([], { falla: true }), almacenamiento)), { a: 70, b: 80 });
  tienda.fijarPrecios([]);
  assert.deepEqual(precios(tienda), { a: 50, b: 80 }, "sin filas vuelve al precio original");
});

// --- Tarjeta del panel adulto ---
import { htmlPrecios } from "../juego/panel-precios.mjs";

const articulosPanel = [
  { id: "a", nombre: "Gorro <b>A</b>", ranura: "cabeza", precio: 70, en_venta: true },
  { id: "b", nombre: "Gorro B", ranura: "cabeza", precio: 80, en_venta: true },
  { id: "m", nombre: "Medalla de logro", ranura: "medalla", precio: 20, en_venta: false },
  { id: "c", nombre: "Medalla C", ranura: "medalla", precio: 20, en_venta: true }
];
const basePanel = new Map([["a", 50], ["b", 80], ["m", 20], ["c", 20]]);

test("la tarjeta lista por categoría solo lo que está en venta y marca lo ajustado", () => {
  const html = htmlPrecios({ articulos: articulosPanel, base: basePanel, ajustes: new Map([["a", 70]]), editados: new Map() });
  assert.match(html, /data-ranura="cabeza"/u);
  assert.match(html, /data-ranura="medalla"/u);
  assert.doesNotMatch(html, /data-ranura="aura"/u);
  assert.doesNotMatch(html, /data-id="m"/u, "la medalla de logro no se edita");
  for (const id of ["a", "b", "c"]) assert.match(html, new RegExp(`data-precio="${id}"`, "u"));
  assert.equal((html.match(/pp-ajustado/gu) ?? []).length, 1, "solo a está ajustado");
  assert.match(html, /Guardar cambios \(0\)/u);
  assert.match(html, /data-precios="guardar"[^>]*disabled/u);
});

test("la tarjeta escapa nombres, muestra el cambio pendiente y habilita guardar", () => {
  const html = htmlPrecios({ articulos: articulosPanel, base: basePanel, ajustes: new Map([["a", 70]]), editados: new Map([["b", 150], ["a", null]]) });
  assert.doesNotMatch(html, /<b>A<\/b>/u);
  assert.match(html, /Gorro &lt;b&gt;A&lt;\/b&gt;/u);
  assert.match(html, /data-precio="b"[^>]*value="150"/u);
  assert.match(html, /= 1 moneda de oro y 5 de plata|1 moneda de oro y 5 de plata/u);
  assert.match(html, /data-precio="a"[^>]*value="50"/u, "restablecer muestra el precio original");
  assert.match(html, /Guardar cambios \(2\)/u);
  assert.doesNotMatch(html, /data-precios="guardar"[^>]*disabled/u);
});

test("la tarjeta avisa cuando no hay catálogo", () => {
  assert.match(htmlPrecios({ articulos: [], base: new Map(), ajustes: new Map(), editados: new Map() }), /catálogo/u);
});

test("la tarjeta nombra cada campo y botón con su artículo y respeta el estado de guardado", () => {
  const html = htmlPrecios({ articulos: articulosPanel, base: basePanel, ajustes: new Map(), editados: new Map([["b", 150]]) });
  assert.match(html, /aria-label="Precio de Gorro B en cobre"/u);
  assert.match(html, /aria-label="Restablecer Gorro B"/u);
  assert.match(html, /data-id="b"[^>]*>Restablecer|aria-label="Restablecer Gorro B"[^>]*data-id="b"/u);
  const guardando = htmlPrecios({ articulos: articulosPanel, base: basePanel, ajustes: new Map(), editados: new Map([["b", 150]]), guardando: true });
  assert.match(guardando, /data-precios="guardar"[^>]*disabled/u, "no se puede guardar dos veces mientras se guarda");
  assert.match(guardando, /Guardando/u);
});

test("restablecer está disponible para un artículo con cambio pendiente aunque aún iguale el original", () => {
  const html = htmlPrecios({ articulos: articulosPanel, base: basePanel, ajustes: new Map(), editados: new Map([["b", 80]]) });
  assert.doesNotMatch(html, /data-precios="restablecer"[^>]*data-id="b"[^>]*disabled|aria-label="Restablecer Gorro B"[^>]*disabled/u);
});

test("filtroIdsSeguros solo deja ids [a-z0-9-] y devuelve null si no queda ninguno", async () => {
  const { filtroIdsSeguros } = await import("../juego/precios.mjs");
  assert.equal(filtroIdsSeguros(["cabeza-a", "cuello-1"]), "in.(cabeza-a,cuello-1)");
  assert.equal(filtroIdsSeguros(["a,b", "x)", 'y"', "A", "", 5, null]), null, "nada seguro");
  assert.equal(filtroIdsSeguros(["ok", "mal,id"]), "in.(ok)");
  assert.equal(filtroIdsSeguros([]), null);
  assert.equal(filtroIdsSeguros("no es lista"), null);
});
