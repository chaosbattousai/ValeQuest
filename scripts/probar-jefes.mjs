import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { elegirPreguntasTema, seleccionarJefe, programarRefuerzo, resultadoJefe } from "../juego/jefes.mjs";

const barajar = lista => [...lista].reverse();
const preparar = (p, t) => ({ id: p.id, temaId: t.id, correcta: null });
const tema = (id, n) => ({ id, preguntas: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}` })) });

test("el simulacro selecciona tres preguntas diferentes o todas las disponibles", () => {
  const banco = tema("a", 5).preguntas;
  assert.equal(elegirPreguntasTema(banco, new Set(), null).length, 3);
  assert.equal(elegirPreguntasTema([...banco.slice(0, 2), banco[0]], new Set(), null).length, 2);
  assert.ok(!elegirPreguntasTema(banco, new Set(["a-0"]), null).some(p => p.id === "a-0"));
});

test("cada tema publicado aporta tres preguntas al combate y al simulacro", () => {
  const catalogo = JSON.parse(readFileSync(new URL("../contenido/catalogo.json", import.meta.url), "utf8"));
  for (const materia of catalogo.materias) for (const capitulo of materia.capitulos) {
    const datos = JSON.parse(readFileSync(new URL(`../contenido/${capitulo.archivo}`, import.meta.url), "utf8"));
    const combate = seleccionarJefe(datos, barajar, preparar);
    assert.deepEqual(combate.insuficientes, [], capitulo.id);
    for (const t of datos.temas) {
      assert.equal(combate.preguntas.filter(p => p.temaId === t.id).length, 3, t.id);
      assert.equal(elegirPreguntasTema(barajar(t.preguntas), new Set(), null).length, 3, t.id);
    }
  }
});

test("cobertura de tres por tema sin repetir y aviso de banco insuficiente", () => {
  const elegido = seleccionarJefe({ temas: [tema("a", 5), tema("b", 2)] }, barajar, preparar);
  assert.equal(elegido.preguntas.length, 5);
  assert.equal(new Set(elegido.preguntas.map(p => p.id)).size, 5);
  assert.deepEqual(elegido.insuficientes, [{ temaId: "b", disponibles: 2 }]);
});

test("el refuerzo usa otra pregunta y respeta el límite", () => {
  const t = tema("a", 6), intento = { preguntas: t.preguntas.slice(0, 3).map(p => preparar(p, t)) };
  assert.equal(programarRefuerzo(intento, t, preparar, barajar, { maximoRefuerzos: 1 }), true);
  assert.equal(programarRefuerzo(intento, t, preparar, barajar, { maximoRefuerzos: 1 }), false);
  assert.equal(new Set(intento.preguntas.map(p => p.id)).size, 4);
});

test("la victoria exige terminar y las estrellas no ocultan temas débiles", () => {
  const preguntas = [...Array.from({ length: 20 }, (_, i) => ({ temaId: "a", correcta: true })),
    { temaId: "b", correcta: false }, { temaId: "a", correcta: true, refuerzo: true }];
  const intento = { preguntas, indice: 1, insuficientes: [] };
  assert.equal(resultadoJefe(intento).victoria, false);
  intento.indice = preguntas.length;
  assert.equal(resultadoJefe(intento).estrellas, 2);
  assert.equal(resultadoJefe(intento).refuerzosCorrectos, 1);
});
