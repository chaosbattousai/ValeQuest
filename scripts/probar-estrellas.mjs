// Estrellas por tema: cuántas preguntas distintas del banco ha acertado Vale (70 %, 85 %, 100 %).
import { test } from "node:test";
import assert from "node:assert/strict";
import { UMBRALES, estrellasDe, estrellasDeTema, exitosDelTema, faltanParaSiguiente, preguntasParaEstrella, registrarEstrellas } from "../juego/estrellas.mjs";

const banco = n => Array.from({ length: n }, (_, i) => ({ id: `q${i}` }));
const ids = (desde, hasta) => Array.from({ length: hasta - desde }, (_, i) => `q${desde + i}`);

test("umbrales y redondeo hacia arriba", () => {
  assert.deepEqual(UMBRALES, [0.7, 0.85, 1]);
  assert.deepEqual([1, 2, 3].map(n => preguntasParaEstrella(16, n)), [12, 14, 16]);
  assert.deepEqual([1, 2, 3].map(n => preguntasParaEstrella(100, n)), [70, 85, 100]);
});

test("estrellasDe: bordes y bancos pequeños", () => {
  assert.equal(estrellasDe(11, 16), 0);
  assert.equal(estrellasDe(12, 16), 1);
  assert.equal(estrellasDe(14, 16), 2);
  assert.equal(estrellasDe(16, 16), 3);
  assert.equal(estrellasDe(0, 0), 0, "banco vacío");
  assert.equal(estrellasDe(1, 1), 3, "una pregunta acertada es el tema completo");
});

test("faltanParaSiguiente", () => {
  assert.equal(faltanParaSiguiente(0, 16), 12);
  assert.equal(faltanParaSiguiente(12, 16), 2);
  assert.equal(faltanParaSiguiente(14, 16), 2);
  assert.equal(faltanParaSiguiente(16, 16), null);
  assert.equal(faltanParaSiguiente(0, 0), null);
});

test("exitosDelTema cuenta solo ids del banco, sin repetir", () => {
  assert.equal(exitosDelTema(["a", "b", "b", "z"], { preguntas: [{ id: "a" }, { id: "b" }, { id: "c" }] }), 2);
});

test("estrellasDeTema: calculado, guardado y valores inválidos", () => {
  const tema = { id: "t", preguntas: banco(16) };
  assert.deepEqual(estrellasDeTema({ xpIds: ids(0, 14) }, tema), { estrellas: 2, exitos: 14, total: 16, faltan: 2 });
  assert.equal(estrellasDeTema({ xpIds: [], estrellasTema: { t: 2 } }, { id: "t", preguntas: banco(20) }).estrellas, 2, "la guardada no baja");
  for (const malo of [9, "x", -1, 1.5, null]) {
    assert.equal(estrellasDeTema({ xpIds: ids(0, 12), estrellasTema: { t: malo } }, tema).estrellas, 1, `valor ${malo} ignorado`);
  }
  assert.equal(estrellasDeTema({ xpIds: ids(0, 12), estrellasTema: "x" }, tema).estrellas, 1);
  assert.equal(estrellasDeTema({}, tema).estrellas, 0, "sin xpIds ni estrellas guardadas");
});

test("faltan se calcula para la siguiente a la mostrada cuando la guardada es mayor", () => {
  // 2 guardadas, pero con el banco ampliado solo 5 de 40 acertadas: la siguiente es la tercera.
  const info = estrellasDeTema({ xpIds: ids(0, 5), estrellasTema: { t: 2 } }, { id: "t", preguntas: banco(40) });
  assert.equal(info.estrellas, 2);
  assert.equal(info.faltan, 40 - 5);
});

test("registrarEstrellas sube en silencio lo guardado y no baja", () => {
  const datos = { xpIds: ids(0, 14) };
  const tema = { id: "t", preguntas: banco(16) };
  assert.deepEqual(registrarEstrellas(datos, [tema]), [{ temaId: "t", desde: 0, hasta: 2 }]);
  assert.equal(datos.estrellasTema.t, 2);
  assert.deepEqual(registrarEstrellas(datos, [tema]), []);
  assert.deepEqual(registrarEstrellas(datos, [{ id: "t", preguntas: banco(32) }]), [], "el banco crece y la estrella no baja");
  assert.equal(datos.estrellasTema.t, 2);
  datos.xpIds = ids(0, 16);
  assert.deepEqual(registrarEstrellas(datos, [tema]), [{ temaId: "t", desde: 2, hasta: 3 }]);
});

test("registrarEstrellas ignora basura previa y no inventa temas", () => {
  const datos = { xpIds: ids(0, 16), estrellasTema: { t: 7, viejo: 2 } };
  assert.deepEqual(registrarEstrellas(datos, [{ id: "t", preguntas: banco(16) }]), [{ temaId: "t", desde: 0, hasta: 3 }]);
  assert.equal(datos.estrellasTema.t, 3);
  assert.equal(datos.estrellasTema.viejo, 2, "no se borran claves de temas que ya no se ven");
  const vacio = {};
  assert.deepEqual(registrarEstrellas(vacio, [{ id: "n", preguntas: [] }]), []);
  assert.equal(vacio.estrellasTema, undefined, "sin cambios no se crea el campo");
});
