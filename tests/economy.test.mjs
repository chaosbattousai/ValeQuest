// Plata y oro, premios por aciertos repetidos y cierre anticipado del combate al asegurar el 80 %.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COBRE_POR_ORO, partirMonedas, textoMonedas, resumenMonedas } from "../src/models/coins.mjs";
import { marcadorPrecio } from "../src/views/coins-view.mjs";
import { originalRules } from "../src/models/game-rules.mjs";
import { migrarEconomia, oroTotal, premiarGolem, premiarMision, premiarRepeticiones, VERSION_ECONOMIA } from "../src/models/rewards.mjs";
import { fusionarPartidas } from "../src/models/game-merge.mjs";
import { compraPara, saldoTienda } from "../src/models/purchases.mjs";
import { cerrarPorVictoria, victoriaAsegurada, resultadoJefe, proteccionJefe, vidasIniciales, vidasRestantes } from "../src/models/boss-rules.mjs";
import { etiquetaCorazones, llenadoCorazones } from "../src/views/battle-scene.mjs";

test("10 de cobre = 1 de plata, 10 de plata = 1 de oro y los textos concuerdan", () => {
  assert.equal(COBRE_POR_ORO, 100);
  assert.deepEqual(partirMonedas(0), { oro: 0, plata: 0, cobre: 0 });
  assert.deepEqual(partirMonedas(137), { oro: 1, plata: 3, cobre: 7 });
  assert.deepEqual(partirMonedas(1999), { oro: 19, plata: 9, cobre: 9 });
  assert.equal(textoMonedas(1), "1 moneda de cobre");
  assert.equal(textoMonedas(0), "0 monedas de cobre");
  assert.equal(textoMonedas(50), "5 monedas de plata");
  assert.equal(textoMonedas(300), "3 monedas de oro");
  assert.equal(textoMonedas(150), "1 moneda de oro y 5 de plata");
  assert.equal(textoMonedas(237), "2 monedas de oro, 3 de plata y 7 de cobre");
  assert.equal(resumenMonedas(137), "1 oro 3 plata 7 cobre");
  assert.match(marcadorPrecio(150), /<strong>1<\/strong> <span>oro<\/span> <strong>5<\/strong> <span>plata<\/span>$/u);
});

test("el saldo guardado se cuenta en cobre: cada pregunta premiada vale 1", () => {
  const datos = { xpIds: Array.from({ length: 137 }, (_, i) => `p${i}`), premios: [], compras: [] };
  assert.equal(oroTotal(datos), 137);
  assert.equal(textoMonedas(saldoTienda(datos)), "1 moneda de oro, 3 de plata y 7 de cobre");
});

test("la tienda cobra el precio en cobre y el cambio sale solo", () => {
  const datos = { xpIds: Array.from({ length: 180 }, (_, i) => `p${i}`), premios: [], compras: [{ id: "vieja", accesorio: "viejo", precio: 20, momento: 1 }] };
  assert.equal(saldoTienda(datos), 160);
  assert.equal(compraPara({ ...datos, xpIds: datos.xpIds.slice(0, 120) }, { id: "medalla", price: 150 }, "c1", 5), null, "no alcanza");
  const compra = compraPara(datos, { id: "medalla", price: 150 }, "c1", 5);
  assert.deepEqual(compra, { id: "c1", accesorio: "medalla", precio: 150, momento: 5 });
  assert.equal(textoMonedas(saldoTienda({ ...datos, compras: [...datos.compras, compra] })), "1 moneda de plata", "160 - 150 = 10 de cobre = 1 de plata");
});

test("migración de economía: aciertos y compras igual, repaso y Dragón valorados ×10, una sola vez", () => {
  const viejo = { version: 2, xpIds: ["a", "b"], premios: [{ id: "repaso:2026-12-01", cantidad: 5, momento: 1 }, { id: "dragon:sociales:2026-11-30", cantidad: 15, momento: 2 },
    { id: "combate:x", cantidad: 3, momento: 3 }], compras: [{ id: "c", accesorio: "z", precio: 20, momento: 4 }], ajustesOro: [{ id: "r", cantidad: 7, motivo: "m", momento: 5 }] };
  const nuevo = migrarEconomia(viejo);
  assert.equal(nuevo.economia, VERSION_ECONOMIA);
  assert.deepEqual(nuevo.premios.map(p => p.cantidad), [50, 150, 3]);
  assert.deepEqual(nuevo.compras, viejo.compras);
  assert.deepEqual(nuevo.ajustesOro, viejo.ajustesOro);
  assert.equal(viejo.premios[0].cantidad, 5, "no modifica el original");
  assert.deepEqual(migrarEconomia(nuevo), nuevo, "migrar dos veces no multiplica otra vez");
  assert.equal(oroTotal(nuevo), 2 + 50 + 150 + 3 + 7);
  assert.deepEqual(migrarEconomia({ version: 2 }).economia, VERSION_ECONOMIA, "sin premios también queda marcado");
});

test("fusionar un lado migrado con otro sin migrar no duplica ni pierde premios", () => {
  const sinMigrar = { version: 2, xpIds: [], premios: [{ id: "repaso:2026-12-01", cantidad: 5, momento: 1 }], misiones: {}, historial: {}, simulacros: [] };
  const migrado = migrarEconomia({ ...sinMigrar, premios: [{ id: "repaso:2026-12-01", cantidad: 5, momento: 1 }, { id: "repaso:2026-12-02", cantidad: 5, momento: 2 }] });
  const unida = fusionarPartidas(sinMigrar, migrado);
  assert.deepEqual(unida.premios.map(p => [p.id, p.cantidad]).sort(), [["repaso:2026-12-01", 50], ["repaso:2026-12-02", 100 / 2]].sort());
});

test("premios por logros: misión superada (plata) y Gólem (oro) una sola vez por identificador", () => {
  const datos = { xpIds: [], premios: [] };
  assert.equal(premiarMision(datos, "tema-1", 1), 30);
  assert.equal(premiarMision(datos, "tema-1", 2), 0, "la misión ya pagó");
  assert.equal(premiarMision(datos, "tema-2", 3), 30);
  assert.equal(premiarGolem(datos, "parcial1", 4), 100);
  assert.equal(premiarGolem(datos, "parcial1", 5), 0);
  assert.equal(oroTotal(datos), 160);
  assert.deepEqual([originalRules.dailyReviewReward, originalRules.finalBossReward], [50, 150]);
});

test("los aciertos repetidos del combate pagan 1 de cobre cada uno, una vez por intento", () => {
  const datos = { xpIds: [], premios: [] };
  const intento = { fecha: "2026-12-04T10:00:00.000Z", cobreRepetido: 12 };
  assert.equal(premiarRepeticiones(datos, intento, 1), 12);
  assert.equal(premiarRepeticiones(datos, intento, 2), 0, "no se duplica al repetir el cierre");
  assert.equal(oroTotal(datos), 12);
  assert.equal(premiarRepeticiones(datos, { fecha: "x", cobreRepetido: 0 }, 3), 0);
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
