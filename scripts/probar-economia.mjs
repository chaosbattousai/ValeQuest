// Plata y oro, premios por aciertos repetidos y cierre anticipado del combate al asegurar el 80 %.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PLATA_POR_ORO, partirMonedas, costePlata, textoMonedas } from "../juego/monedas.mjs";
import { oroTotal, premiarRepeticiones } from "../juego/premios.mjs";
import { compraPara, saldoTienda } from "../juego/compras.mjs";
import { cerrarPorVictoria, victoriaAsegurada, resultadoJefe, proteccionJefe, vidasIniciales, vidasRestantes } from "../juego/jefes.mjs";
import { etiquetaCorazones, llenadoCorazones } from "../juego/escena-batalla.mjs";

test("10 de plata valen 1 de oro y los textos concuerdan", () => {
  assert.equal(PLATA_POR_ORO, 10);
  assert.deepEqual(partirMonedas(0), { oro: 0, plata: 0 });
  assert.deepEqual(partirMonedas(37), { oro: 3, plata: 7 });
  assert.equal(costePlata(15), 150);
  assert.equal(textoMonedas(1), "1 moneda de plata");
  assert.equal(textoMonedas(7), "7 monedas de plata");
  assert.equal(textoMonedas(30), "3 monedas de oro");
  assert.equal(textoMonedas(21), "2 monedas de oro y 1 de plata");
});

test("el saldo guardado se cuenta en plata: cada pregunta premiada vale 1", () => {
  const datos = { xpIds: Array.from({ length: 28 }, (_, i) => `p${i}`), premios: [], compras: [] };
  assert.equal(oroTotal(datos), 28);
  assert.equal(textoMonedas(saldoTienda(datos)), "2 monedas de oro y 8 de plata");
});

test("la tienda cobra el precio en oro como plata y conserva compras anteriores", () => {
  const datos = { xpIds: Array.from({ length: 150 }, (_, i) => `p${i}`), premios: [], compras: [{ id: "vieja", accesorio: "viejo", precio: 20, momento: 1 }] };
  assert.equal(saldoTienda(datos), 130, "una compra guardada antes vale lo mismo en plata: el saldo no cambia");
  assert.equal(compraPara(datos, { id: "medalla", precio: 15 }, "c1", 5), null, "15 de oro = 150 de plata: no alcanza");
  const compra = compraPara({ ...datos, xpIds: [...datos.xpIds, ...Array.from({ length: 30 }, (_, i) => `q${i}`)] }, { id: "medalla", precio: 15 }, "c1", 5);
  assert.deepEqual(compra, { id: "c1", accesorio: "medalla", precio: 150, momento: 5 });
});

test("los aciertos repetidos del combate pagan una vez por intento", () => {
  const datos = { xpIds: [], premios: [] };
  const intento = { fecha: "2026-12-04T10:00:00.000Z", plataRepetida: 12 };
  assert.equal(premiarRepeticiones(datos, intento, 1), 12);
  assert.equal(premiarRepeticiones(datos, intento, 2), 0, "no se duplica al repetir el cierre");
  assert.equal(oroTotal(datos), 12);
  assert.equal(premiarRepeticiones(datos, { fecha: "x", plataRepetida: 0 }, 3), 0);
});

const original = (correcta, extra = {}) => ({ id: Math.random().toString(36), temaId: "t", correcta, ...extra });
test("al asegurar el 80 % se puede terminar: gana, conserva lo respondido y no cuenta lo que falta", () => {
  const preguntas = Array.from({ length: 10 }, (_, i) => original(i < 8 ? true : null));
  const intento = { vidas: vidasIniciales(preguntas), indice: 8, preguntas, combate: true, reglasEstrellas: 2 };
  assert.equal(proteccionJefe(intento).restante, 0);
  assert.equal(victoriaAsegurada(intento), true);
  cerrarPorVictoria(intento);
  assert.equal(intento.preguntas.length, 8);
  assert.equal(intento.previstas, 10);
  const resultado = resultadoJefe(intento);
  assert.equal(resultado.victoria, true);
  assert.equal(resultado.total, 10);
  assert.equal(resultado.estrellas, 1, "terminar al 80 % no da más de una estrella");
});

test("la victoria aún no está asegurada con 7 de 10 y no existe sin corazones", () => {
  const preguntas = Array.from({ length: 10 }, (_, i) => original(i < 7 ? true : null));
  assert.equal(victoriaAsegurada({ vidas: vidasIniciales(preguntas), indice: 7, preguntas }), false);
  assert.equal(victoriaAsegurada({ vidas: 0, indice: 8, preguntas: preguntas.map(p => ({ ...p, correcta: true })) }), false);
});

test("se pierde justo cuando ya no se puede llegar al 80 %, sea cual sea el número de preguntas", () => {
  for (const n of [5, 10, 36, 60]) {
    const preguntas = Array.from({ length: n }, () => original(null));
    const vidas = vidasIniciales(preguntas), permitidos = n - Math.ceil(n * .8);
    assert.equal(vidas, permitidos + 1, `${n}: corazones`);
    const errores = k => ({ vidas, preguntas: preguntas.map((p, i) => ({ ...p, correcta: i < k ? false : null })), indice: k });
    assert.ok(vidasRestantes(errores(permitidos)) > 0, `${n}: con ${permitidos} errores todavía se puede ganar`);
    assert.equal(vidasRestantes(errores(permitidos + 1)), 0, `${n}: con ${permitidos + 1} errores ya no`);
  }
});

test("siempre hay 5 corazones: cada error vacía una fracción y el último se vacía al caer", () => {
  assert.equal(llenadoCorazones({ restantes: 8, total: 8 }), 5);
  assert.equal(llenadoCorazones({ restantes: 0, total: 8 }), 0);
  assert.equal(llenadoCorazones({ restantes: 4, total: 8 }), 2.5);
  assert.equal(llenadoCorazones({ restantes: 13, total: 13 }), 5, "con 60 preguntas también son 5");
  assert.equal(etiquetaCorazones({ restantes: 7, total: 8 }), "Te quedan 4,4 de 5 corazones");
});
