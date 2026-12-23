// Candados del gólem y del dragón, y oro del gólem de temas elegidos.
import { firstTerm } from "../scripts/content.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dragonVencido, estadoDragon, estadoGolem, golemCompletoVencido, misionesPendientes, oroPorTema, temasElegibles } from "../src/models/unlocks.mjs";
import { originalRules } from "../src/models/game-rules.mjs";
import { premiarGolem, premiarGolemElegido, premiarGolems } from "../src/models/rewards.mjs";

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
  assert.equal(originalRules.bossReward, 100);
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

// --- Tarjetas de la sala de desafíos ---
import { htmlTarjetaDragon, htmlTarjetasGolem } from "../src/views/boss-cards-view.mjs";

const baseGolem = { capitulo: { boss: { name: "Gólem Ancestral" }, id: "p1", nombre: "Primer parcial", temas: [{ id: "a" }, { id: "b" }, { id: "c" }] }, oroCompleto: 100, oroPorTema: 6,
  maximoPreguntas: 60, temasEvaluados: 3, activo: false, arte: "" };

test("gólem bloqueado: avisa cuántas misiones faltan, las enlaza y no ofrece iniciar", () => {
  const html = htmlTarjetasGolem({ ...baseGolem, estado: { puede: false, vencido: false, pendientes: [{ id: "b", nombre: "Tema <B>" }, { id: "c", nombre: "Tema C" }] }, elegibles: [{ id: "a", nombre: "Tema A" }] });
  assert.match(html, /Te faltan 2 misiones/u);
  assert.match(html, /data-action="cambiar-tema" data-id="b"/u);
  assert.match(html, /Tema &lt;B&gt;/u, "nombres escapados");
  assert.doesNotMatch(html, /data-action="iniciar-jefe"/u);
  assert.match(html, /name="tema-elegido" value="a"/u, "el elegido sí se ofrece con los temas superados");
  assert.doesNotMatch(html, /value="b"/u);
  assert.match(html, /data-action="iniciar-jefe-elegido"/u);
});

test("gólem con una sola misión pendiente usa el singular", () => {
  const html = htmlTarjetasGolem({ ...baseGolem, estado: { puede: false, vencido: false, pendientes: [{ id: "c", nombre: "Tema C" }] }, elegibles: [] });
  assert.match(html, /Te falta 1 misión/u);
});

test("gólem habilitado o ya vencido muestra el botón y el resto de la información", () => {
  const listo = htmlTarjetasGolem({ ...baseGolem, estado: { puede: true, vencido: false, pendientes: [] }, elegibles: [{ id: "a", nombre: "A" }] });
  assert.match(listo, /data-action="iniciar-jefe"[^>]*>[^<]*(<[^>]+>)*Desafiar al jefe/u);
  assert.doesNotMatch(listo, /Te falt/u);
  const vencido = htmlTarjetasGolem({ ...baseGolem, estado: { puede: true, vencido: true, pendientes: [{ id: "b", nombre: "B" }] }, elegibles: [] });
  assert.match(vencido, /Volver a desafiar/u);
  assert.match(vencido, /data-action="iniciar-jefe"/u, "lo ya vencido se puede repetir aunque falten misiones");
});

test("el gólem de temas elegidos explica el oro y qué falta cuando no hay temas superados", () => {
  const sin = htmlTarjetasGolem({ ...baseGolem, estado: { puede: false, vencido: false, pendientes: [{ id: "a", nombre: "A" }] }, elegibles: [] });
  assert.match(sin, /Supera la misión de al menos un tema/u);
  assert.doesNotMatch(sin, /data-action="iniciar-jefe-elegido"/u);
  const con = htmlTarjetasGolem({ ...baseGolem, estado: { puede: false, vencido: false, pendientes: [] }, elegibles: [{ id: "a", nombre: "A" }] });
  assert.match(con, /6 monedas de cobre/u, "muestra lo que paga cada tema nuevo");
  assert.match(con, /no desbloquea al Dragón/u);
});

test("la sala sin temas evaluables no ofrece desafiar", () => {
  const html = htmlTarjetasGolem({ ...baseGolem, temasEvaluados: 0, estado: { puede: true, vencido: false, pendientes: [] }, elegibles: [] });
  assert.doesNotMatch(html, /data-action="iniciar-jefe"/u);
});

test("dragón bloqueado nombra los parciales que faltan; habilitado deja iniciar", () => {
  const entrada = { materia: { id: "m", finalBoss: { name: "Dragón Examen" }, nombre: "Materia", capitulos: [{ id: "p1" }, { id: "p2" }] }, nombre: "Dragón Examen", nombreDe: id => ({ p1: "Primer parcial", p2: "Segundo <parcial>" })[id],
    activo: false, arte: "", opciones: "<label>opciones</label>" };
  const bloqueado = htmlTarjetaDragon({ ...entrada, estado: { puede: false, faltan: ["p2"] } });
  assert.match(bloqueado, /Segundo &lt;parcial&gt;/u);
  assert.match(bloqueado, /gólem completo/u);
  assert.doesNotMatch(bloqueado, /iniciar-dragon/u);
  assert.doesNotMatch(bloqueado, /opciones/u);
  const listo = htmlTarjetaDragon({ ...entrada, estado: { puede: true, faltan: [] } });
  assert.match(listo, /data-action="iniciar-dragon"/u);
  assert.match(listo, /opciones/u);
  const enPausa = htmlTarjetaDragon({ ...entrada, activo: true, estado: { puede: true, faltan: [] } });
  assert.doesNotMatch(enPausa, /iniciar-dragon/u);
});

test("un temasElegidos que no es lista no cuenta como completo ni paga", () => {
  const raro = { ...intento(), temasElegidos: "x" };
  assert.equal(golemCompletoVencido([raro], "p1"), false);
  assert.deepEqual(premiarGolems({}, "p1", 12, [raro]), []);
});

test("el gólem elegido solo paga temas del parcial, sin repetir", () => {
  const datos = {};
  const nuevos = premiarGolems(datos, "p1", ["a", "b", "c"], [intento({ temasElegidos: ["a", "zz", "a", "otro"] })]);
  assert.deepEqual(nuevos.map(p => p.id), ["golem-tema:p1:a"]);
  assert.equal(nuevos[0].cantidad, oroPorTema(3));
});

// --- Perfil: un respaldo no debe traer un temasElegidos inválido ---
import { abrirPerfil, clavePerfil } from "../src/data/game-storage.mjs";
import { secuenciaDeOpciones } from "../src/models/exercises.mjs";

test("el perfil acepta un gólem elegido válido y rechaza un temasElegidos que no es lista de textos", () => {
  const sociales = firstTerm("sociales");
  const correctaDe = p => p.tipo === "opcion-multiple" ? p.respuesta.opcionId : p.tipo === "seleccion-multiple" ? p.respuesta.opcionesIds
    : p.tipo === "verdadero-falso" ? p.respuesta.valor : p.tipo === "escrita" ? p.respuesta.aceptadas[0]
      : p.tipo === "ordenar" ? p.respuesta.orden : p.respuesta.asignaciones;
  const elegidas = sociales.temas.flatMap(t => t.preguntas.slice(0, 1).map(p => ({ p, t }))).slice(0, 5);
  const victoria = extra => ({ id: "v", materiaId: "sociales", tipo: "jefe", seleccion: [sociales.id], indice: 5, combate: true, fecha: "2026-12-01T10:00:00.000Z",
    preguntas: elegidas.map(({ p, t }) => { const o = secuenciaDeOpciones(p);
      return { id: p.id, capituloId: sociales.id, temaId: t.id, opciones: o.opciones, elementos: o.elementos, borrador: null, respuesta: correctaDe(p), correcta: true }; }), ...extra });
  const cargar = simulacro => {
    const valores = new Map(); const avisos = [];
    const almacenamiento = () => ({ getItem: k => valores.get(k) ?? null, setItem: (k, v) => valores.set(k, v) });
    const opciones = { almacenamiento, temas: new Map(sociales.temas.map(t => [t.id, t])), informar: m => avisos.push(m) };
    const inicial = abrirPerfil(opciones);
    valores.set(clavePerfil, JSON.stringify({ ...inicial.datos, simulacros: [simulacro] }));
    abrirPerfil({ ...opciones, informar: m => avisos.push(m) });
    return avisos;
  };
  assert.deepEqual(cargar(victoria({})), [], "sin temasElegidos (los antiguos) carga");
  assert.deepEqual(cargar(victoria({ temasElegidos: [elegidas[0].t.id] })), [], "un gólem elegido válido carga");
  for (const malo of ["x", 5, null, [1], [{}]]) assert.notDeepEqual(cargar(victoria({ temasElegidos: malo })), [], `temasElegidos ${JSON.stringify(malo)} debe rechazarse`);
});

test("la tarjeta del dragón explica que cubre todos los temas de los parciales elegidos", () => {
  const entrada = { materia: { id: "m", finalBoss: { name: "Dragón Examen" }, nombre: "Materia", capitulos: [{ id: "p1" }] }, nombre: "Dragón Examen", nombreDe: id => id, activo: false, arte: "", opciones: "<label>x</label>", maximoPreguntas: 60 };
  const listo = htmlTarjetaDragon({ ...entrada, estado: { puede: true, faltan: [] } });
  assert.match(listo, /todos los temas de los parciales que elijas/u);
  assert.match(listo, /al menos una pregunta de cada uno/u);
  assert.match(listo, /hasta 60 preguntas/u);
});
