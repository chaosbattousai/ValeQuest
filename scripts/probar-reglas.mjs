import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearMision, registrarRevision, temaSuperado } from "../juego/misiones.mjs";
import { evaluar } from "../juego/ejercicios.mjs";
import { proteccionJefe, resultadoJefe } from "../juego/jefes.mjs";
import { oroTotal, premiarDragon, premiarRepaso, premiosValidos } from "../juego/premios.mjs";
import { fusionarPartidas } from "../juego/fusion.mjs";
import { abrirPerfil } from "../juego/perfil.mjs";
import { crearNube } from "../juego/nube.mjs";

const capitulo = JSON.parse(readFileSync(new URL("../contenido/sociales/parcial1.json", import.meta.url), "utf8").replace(/^﻿/, ""));
const tema = capitulo.temas[0];
const temas = new Map(capitulo.temas.map(t => [t.id, t]));
const correcta = p => p.tipo === "opcion-multiple" ? p.respuesta.opcionId : p.tipo === "seleccion-multiple" ? p.respuesta.opcionesIds
  : p.tipo === "verdadero-falso" ? p.respuesta.valor : p.tipo === "escrita" ? p.respuesta.aceptadas[0]
    : p.tipo === "ordenar" ? p.respuesta.orden : p.respuesta.asignaciones;
function resolver(mision, momento = 1000) {
  for (const [id, ficha] of Object.entries(mision.preguntas)) {
    const pregunta = tema.preguntas.find(p => p.id === id);
    ficha.borrador = correcta(pregunta);
    registrarRevision(mision, pregunta, ficha, evaluar(pregunta, ficha.borrador), undefined, momento);
  }
  return mision;
}

// Campaña: el entrenamiento completo cuenta; el repaso breve no.
const entrenamiento = resolver(crearMision(tema));
entrenamiento.entrenamientoLibre = true;
assert.equal(temaSuperado(tema, [entrenamiento]), true);
const concepto = tema.preguntas[0].conceptoId;
const breve = resolver(crearMision({ ...tema, preguntas: tema.preguntas.filter(p => p.conceptoId === concepto) }));
assert.equal(temaSuperado(tema, [breve]), false, "Repaso antiguo, sin marca");
assert.equal(temaSuperado(tema, [{ ...entrenamiento, repaso: true }]), false);

// Gólem: protección agotada equivale a victoria al terminar; los refuerzos no cuentan.
for (const total of [5, 35, 36]) {
  for (let aciertos = 0; aciertos <= total; aciertos++) {
    const preguntas = Array.from({ length: total }, (_, i) => ({ temaId: "t", correcta: i < aciertos }));
    preguntas.push({ temaId: "t", correcta: true, refuerzo: true });
    const intento = { preguntas, indice: preguntas.length };
    assert.equal(proteccionJefe(intento).restante === 0, resultadoJefe(intento).victoria, `${aciertos}/${total}`);
  }
}

// Oro: límite diario para repasos y semanal por materia para el Dragón.
const lunes = new Date(2026, 10, 30, 12).getTime(), dia = 86400000;
const cartera = { xpIds: ["a"] };
assert.equal(premiarRepaso(cartera, lunes), 5);
assert.equal(premiarRepaso(cartera, lunes + 3600000), 0);
assert.equal(premiarRepaso(cartera, lunes + dia), 5);
const dragon = aciertos => ({ preguntas: Array.from({ length: 10 }, (_, i) => ({ correcta: i < aciertos })) });
assert.equal(premiarDragon(cartera, "m", dragon(7), lunes), 0);
assert.equal(premiarDragon(cartera, "m", dragon(8), lunes), 15);
assert.equal(premiarDragon(cartera, "m", dragon(10), lunes + 6 * dia), 0);
assert.equal(premiarDragon(cartera, "m", dragon(10), lunes + 7 * dia), 15);
assert.equal(oroTotal(cartera), 41);
assert.equal(premiosValidos(cartera.premios), true);
assert.equal(premiosValidos([cartera.premios[0], cartera.premios[0]]), false);

// Fusión: no se pierde lo ganado en ninguno de los dos dispositivos.
const base = () => ({ version: 2, temaActivo: null, misiones: {}, historial: {}, preferencias: {}, xpIds: [] });
const antigua = resolver(crearMision(tema), 1000);
const reciente = resolver(crearMision(tema, [...antigua.fases.practica, ...antigua.fases.reto]), 5000);
const local = { ...base(), misiones: { [tema.id]: reciente }, temaActivo: tema.id, xpIds: [tema.preguntas[0].id], premios: [cartera.premios[0]] };
const remota = { ...base(), misiones: { [tema.id]: antigua }, xpIds: [tema.preguntas[1].id], premios: [cartera.premios[1]] };
const unida = fusionarPartidas(local, remota);
assert.equal(unida.xpIds.length, 2);
assert.equal(unida.premios.length, 2);
assert.deepEqual(unida.misiones[tema.id], reciente);
assert.deepEqual(unida.historial[tema.id], [antigua]);
assert.deepEqual(fusionarPartidas(unida, unida), unida, "Fusionar de nuevo no duplica");
const perfil = abrirPerfil({ almacenamiento: () => ({ getItem: () => null, setItem() {} }), temas, informar() {} });
perfil.leerCopia(JSON.stringify(unida));

// Casos límite de la fusión.
const intentoDe = (orden, momento) => ({ fases: { practica: ["a"], reto: [] }, refuerzo: null, refuerzosAnteriores: [],
  preguntas: { a: { orden, ayudaEn: 0, revisiones: momento ? [{ momento }] : [] } } });
const archivado = intentoDe(["x", "y"], 5), recien = intentoDe(["y", "x"], 0);
const conArchivo = { ...base(), misiones: { t: intentoDe(["y", "x"], 9) }, historial: { t: [archivado] } };
assert.equal(fusionarPartidas(conArchivo, base()).historial.t.length, 1, "Mismas preguntas, intentos distintos");
assert.equal(fusionarPartidas({ ...base(), misiones: { t: recien }, historial: { t: [archivado] } }, { ...base(), misiones: { t: archivado } }).misiones.t, recien);
const ficha = (id, refuerzo) => ({ id, opciones: [], refuerzo });
const terminado = { tipo: "jefe", fecha: "2026-11-30", indice: 2, preguntas: [ficha("a"), ficha("b", true)] };
const enCurso = { tipo: "jefe", indice: 0, preguntas: [ficha("a")] };
assert.equal(fusionarPartidas({ ...base(), simulacroActivo: enCurso }, { ...base(), simulacros: [terminado] }).simulacroActivo, null);
assert.equal(fusionarPartidas({ ...base(), simulacroActivo: enCurso }, { ...base(), simulacroActivo: { ...enCurso, indice: 1 } }).simulacroActivo.indice, 1);

// Nube: ante un conflicto combina y guarda.
const almacen = new Map();
let remoto = base(), revision = 1, estado = "", actual;
const nube = crearNube({
  almacenamiento: { getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, v), removeItem: k => almacen.delete(k) },
  preguntas: new Map(tema.preguntas.map(p => [p.id, "sociales"])), estado: t => { estado = t; }, fusionar: fusionarPartidas,
  solicitar: async (url, opciones) => {
    if (url.includes("/auth/")) return Response.json({ access_token: "a", refresh_token: "r" });
    if (url.includes("/valequest_partidas?")) return Response.json([{ perfil_id: "p", datos: remoto, revision }]);
    const carga = JSON.parse(opciones.body);
    if (carga.p_revision !== revision) return Response.json({ code: "40001" }, { status: 409 });
    remoto = carga.p_datos;
    return Response.json(++revision);
  }
});
let cargas = 0;
await nube.conectar("a", "b", d => { actual = d; cargas++; }, () => actual);
await nube.reanudar();
assert.equal(cargas, 1, "Sin cambios remotos no se recarga");
remoto = { ...base(), xpIds: [tema.preguntas[1].id] };
revision++;
actual.xpIds.push(tema.preguntas[0].id);
nube.marcar(() => actual);
await new Promise(r => setTimeout(r, 20));
assert.equal(remoto.xpIds.length, 2);
assert.equal(actual.xpIds.length, 2);
assert.match(estado, /combinó/);
nube.salir();

console.log("Reglas de campaña, gólem, oro, fusión y conflictos verificadas.");
