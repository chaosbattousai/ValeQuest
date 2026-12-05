// Candados del gólem y del dragón, y oro del gólem de temas elegidos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dragonVencido, estadoDragon, estadoGolem, golemCompletoVencido, misionesPendientes, oroPorTema, temasElegibles } from "../juego/candados.mjs";
import { bonificaciones, premiarGolem, premiarGolemElegido, premiarGolems } from "../juego/premios.mjs";

// Intento mínimo que `resultadoJefe` reconoce como victoria (todas correctas) o derrota.
const intento = ({ seleccion = ["p1"], tipo = "jefe", combate = true, victoria = true, temasElegidos, materiaId = "m" } = {}) => {
  const preguntas = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, temaId: "t", correcta: victoria || i < 2 }));
  return { tipo, combate, materiaId, seleccion, preguntas, indice: 10, caido: !victoria, ...(temasElegidos ? { temasElegidos } : {}) };
};
const capitulo = (id, n) => ({ id, nombre: id, temas: Array.from({ length: n }, (_, i) => ({ id: `${id}-t${i}`, nombre: `Tema ${i}`,
  preguntas: [{ id: `${id}-t${i}-q`, aptaParaSimulacro: true }] })) });

test("el gólem completo se reconoce solo en combates completos con victoria", () => {
  assert.equal(golemCompletoVencido([intento()], "p1"), true);
  assert.equal(golemCompletoVencido([intento({ temasElegidos: ["p1-t0"] })], "p1"), false, "el elegido no cuenta");
  assert.equal(golemCompletoVencido([intento({ victoria: false })], "p1"), false);
  assert.equal(golemCompletoVencido([intento({ combate: false, tipo: "dragon" })], "p1"), false, "un Dragón no es un gólem");
  assert.equal(golemCompletoVencido([intento({ seleccion: ["p2"] })], "p1"), false);
  assert.equal(golemCompletoVencido(undefined, "p1"), false);
});

test("estadoGolem: misiones pendientes, vencido y parcial sin temas", () => {
  const cap = capitulo("p1", 3);
  const superadas = new Set(["p1-t0", "p1-t1", "p1-t2"]);
  assert.deepEqual(estadoGolem(cap, id => superadas.has(id), []), { puede: true, vencido: false, pendientes: [] });
  const algunas = new Set(["p1-t0"]);
  const parcial = estadoGolem(cap, id => algunas.has(id), []);
  assert.equal(parcial.puede, false);
  assert.deepEqual(parcial.pendientes.map(t => t.id), ["p1-t1", "p1-t2"]);
  const ganado = estadoGolem(cap, () => false, [intento()]);
  assert.deepEqual([ganado.puede, ganado.vencido, ganado.pendientes.length], [true, true, 3], "lo ya vencido se puede volver a desafiar");
  assert.equal(estadoGolem({ id: "p0", temas: [] }, () => true, []).puede, false, "sin temas no hay gólem");
  assert.deepEqual(misionesPendientes(cap, () => true), []);
});

test("temasElegibles: superados y con preguntas aptas", () => {
  const cap = capitulo("p1", 3);
  cap.temas[1].preguntas = [{ id: "x", aptaParaSimulacro: false }];
  assert.deepEqual(temasElegibles(cap, () => true).map(t => t.id), ["p1-t0", "p1-t2"]);
  assert.deepEqual(temasElegibles(cap, id => id === "p1-t0").map(t => t.id), ["p1-t0"]);
});

test("estadoDragon exige el gólem completo de todos los parciales", () => {
  const materia = { id: "m", capitulos: [{ id: "p1" }, { id: "p2" }] };
  assert.deepEqual(estadoDragon(materia, [intento({ seleccion: ["p1"] })]), { puede: false, faltan: ["p2"] });
  assert.deepEqual(estadoDragon(materia, [intento({ seleccion: ["p1"] }), intento({ seleccion: ["p2"] })]), { puede: true, faltan: [] });
  assert.equal(estadoDragon(materia, [intento({ seleccion: ["p1"] }), intento({ seleccion: ["p2"], temasElegidos: ["p2-t0"] })]).puede, false);
  assert.deepEqual(estadoDragon({ id: "m", capitulos: [] }, []), { puede: false, faltan: [] }, "sin parciales no hay dragón");
  assert.equal(estadoDragon({ id: "m", capitulos: [{ id: "p1" }] }, [intento()]).puede, true, "un solo parcial");
});

test("quien ya ganó un Dragón puede volver a desafiarlo", () => {
  const materia = { id: "m", capitulos: [{ id: "p1" }, { id: "p2" }] };
  const dragon = intento({ tipo: "dragon", combate: false, seleccion: ["p1", "p2"] });
  assert.equal(dragonVencido([dragon], "m"), true);
  assert.equal(dragonVencido([intento({ tipo: "dragon", combate: false, victoria: false })], "m"), false);
  assert.equal(dragonVencido([dragon], "otra"), false);
  assert.equal(estadoDragon(materia, [dragon]).puede, true, "lo ya ganado se respeta aunque falten gólems");
});

test("oroPorTema: 80 % de la porción, redondeado hacia abajo", () => {
  assert.equal(bonificaciones.golem, 100);
  assert.equal(oroPorTema(12), 6);
  assert.equal(oroPorTema(18), 4);
  assert.equal(oroPorTema(1), 80);
  assert.equal(oroPorTema(0), 0);
  assert.equal(oroPorTema(200), 0, "con demasiados temas la porción se redondea a 0");
});

const total = datos => (datos.premios ?? []).reduce((s, p) => s + p.cantidad, 0);

test("gólem elegido: paga por tema nuevo, una sola vez, y nada si el completo ya se cobró", () => {
  const datos = {};
  assert.equal(premiarGolemElegido(datos, "p1", ["a", "b", "c"], 12), 18);
  assert.equal(premiarGolemElegido(datos, "p1", ["a", "b", "c"], 12), 0, "repetir no paga");
  assert.equal(premiarGolemElegido(datos, "p1", ["c", "d"], 12), 6, "solo el tema nuevo");
  const completoYa = { premios: [{ id: "golem:p1", cantidad: 100, momento: 1 }] };
  assert.equal(premiarGolemElegido(completoYa, "p1", ["a"], 12), 0, "el completo ya se cobró");
  assert.equal(total(completoYa), 100);
});

test("gólem completo paga el resto y nunca se supera el 100 por parcial", () => {
  const medio = {};
  premiarGolemElegido(medio, "p1", ["a", "b", "c", "d", "e", "f"], 12); // 6 × 6 = 36
  assert.equal(premiarGolem(medio, "p1"), 64);
  assert.equal(total(medio), 100);
  assert.equal(premiarGolem(medio, "p1"), 0, "una sola vez");
  const todo = {};
  premiarGolemElegido(todo, "p1", Array.from({ length: 12 }, (_, i) => `t${i}`), 12); // 12 × 6 = 72
  assert.equal(premiarGolem(todo, "p1"), 28);
  assert.equal(total(todo), 100);
  assert.equal(premiarGolem({}, "p1"), 100, "sin elegidos paga lo de siempre");
  const sobrante = { premios: Array.from({ length: 12 }, (_, i) => ({ id: `golem-tema:p1:t${i}`, cantidad: 9, momento: 1 })) };
  assert.equal(premiarGolem(sobrante, "p1"), 0, "si ya se cobró casi todo no inventa un pago negativo");
});

test("premiarGolems procesa los intentos en orden y no duplica", () => {
  const completo = intento();
  const elegido = intento({ temasElegidos: ["t0", "t1"] });
  const a = {};
  const nuevosA = premiarGolems(a, "p1", 12, [elegido, completo]);
  assert.deepEqual(nuevosA.map(p => p.cantidad), [6, 6, 88]);
  assert.equal(total(a), 100);
  assert.deepEqual(premiarGolems(a, "p1", 12, [elegido, completo]), [], "repetir no duplica");
  const b = {};
  const nuevosB = premiarGolems(b, "p1", 12, [completo, elegido]);
  assert.deepEqual(nuevosB.map(p => p.cantidad), [100], "elegido después del completo no paga");
  assert.equal(total(b), 100);
  assert.deepEqual(premiarGolems({}, "p1", 12, [intento({ victoria: false }), intento({ seleccion: ["p2"] })]), [], "derrotas y otros parciales no pagan");
});
