import { firstTerm, gameContent } from "../scripts/content.mjs";
import assert from "node:assert/strict";
import { crearMision, prepararRefuerzo, registrarRevision, temaSuperado } from "../src/models/missions.mjs";
import { evaluar } from "../src/models/exercises.mjs";
import { proteccionJefe, repartirPreguntas, resultadoJefe, seleccionarJefe } from "../src/models/boss-rules.mjs";
import { oroTotal, premiarDragon, premiarRepaso, premiosValidos } from "../src/models/rewards.mjs";
import { fusionarPartidas } from "../src/models/game-merge.mjs";
import { abrirPerfil } from "../src/data/game-storage.mjs";
import { crearNube } from "../src/data/cloud.mjs";
import { gameFrom, recordsOf } from "../src/models/game-records.mjs";
import { compraPara, saldoTienda } from "../src/models/purchases.mjs";
import { galeriaDeLogros, registrarAvanceLogros, registrarEncuentro } from "../src/models/achievements.mjs";

const capitulo = firstTerm("sociales");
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
const { repaso: _marca, ...repasoLegado } = breve;
assert.equal(temaSuperado(tema, [repasoLegado]), false, "Repaso antiguo, sin marca");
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
const desafio = cantidad => ({ indice: 10, reglasEstrellas: 2,
  preguntas: Array.from({ length: 10 }, (_, i) => ({ temaId: "t", correcta: i < cantidad })) });
assert.deepEqual([7, 8, 9, 10].map(n => resultadoJefe(desafio(n)).estrellas), [0, 1, 2, 3]);
assert.equal(resultadoJefe({ ...desafio(10), coberturaReducida: true }).estrellas, 2);
assert.equal(resultadoJefe({ ...desafio(8), reglasEstrellas: undefined }).estrellas, 2, "El historial mantiene sus reglas");
const grande = { temas: Array.from({ length: 58 }, (_, i) => ({ id: `t${i}`,
  preguntas: Array.from({ length: 3 }, (_, j) => ({ id: `t${i}-p${j}` })) })) };
const jefeLargo = seleccionarJefe(grande, x => x, (p, t) => ({ ...p, temaId: t.id }));
assert.equal(jefeLargo.preguntas.length, 58);
assert.equal(new Set(jefeLargo.preguntas.map(p => p.temaId)).size, 58);
assert.equal(jefeLargo.coberturaReducida, true);
assert.deepEqual(repartirPreguntas([[1, 3], [2, 4]], 3), [1, 2, 3]);

const conAyuda = tema.preguntas[0];
const intentoConAyuda = crearMision({ ...tema, preguntas: [conAyuda] });
const fichaConAyuda = intentoConAyuda.preguntas[conAyuda.id];
fichaConAyuda.ayudas.push("pista-1", "pista-2");
fichaConAyuda.borrador = correcta(conAyuda);
registrarRevision(intentoConAyuda, conAyuda, fichaConAyuda, evaluar(conAyuda, fichaConAyuda.borrador));
assert.equal(fichaConAyuda.acertada, true, "Las pistas guían y no impiden acertar");
const intentoConSolucion = crearMision({ ...tema, preguntas: [conAyuda] });
const fichaConSolucion = intentoConSolucion.preguntas[conAyuda.id];
fichaConSolucion.ayudas.push("solucion");
fichaConSolucion.borrador = correcta(conAyuda);
registrarRevision(intentoConSolucion, conAyuda, fichaConSolucion, evaluar(conAyuda, fichaConSolucion.borrador));
assert.equal(fichaConSolucion.acertada, false, "Ver la solución deja pendiente la comprobación");

// Oro: límite diario para repasos y semanal por materia para el Dragón.
const lunes = new Date(2026, 10, 30, 12).getTime(), dia = 86400000;
const cartera = { xpIds: ["a"] };
assert.equal(premiarRepaso(cartera, lunes), 50);
assert.equal(premiarRepaso(cartera, lunes + 3600000), 0);
assert.equal(premiarRepaso(cartera, lunes + dia), 50);
const dragon = aciertos => ({ preguntas: Array.from({ length: 10 }, (_, i) => ({ correcta: i < aciertos })) });
assert.equal(premiarDragon(cartera, "m", dragon(7), lunes), 0);
assert.equal(premiarDragon(cartera, "m", dragon(8), lunes), 150);
assert.equal(premiarDragon(cartera, "m", dragon(10), lunes + 6 * dia), 0);
assert.equal(premiarDragon(cartera, "m", dragon(10), lunes + 7 * dia), 150);
assert.equal(oroTotal(cartera), 401);
assert.equal(premiosValidos(cartera.premios), true);
assert.equal(premiosValidos([cartera.premios[0], cartera.premios[0]]), false);

// Fusión: no se pierde lo ganado en ninguno de los dos dispositivos.
const base = () => ({ version: 2, economia: 2, temaActivo: null, misiones: {}, historial: {}, preferencias: {}, xpIds: [] });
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

const origen = crearMision(tema);
const [a, b, c] = Object.keys(origen.preguntas);
const parcial = (id, momento) => {
  const intento = structuredClone(origen);
  const pregunta = tema.preguntas.find(p => p.id === id);
  const ficha = intento.preguntas[id];
  ficha.borrador = correcta(pregunta);
  registrarRevision(intento, pregunta, ficha, evaluar(pregunta, ficha.borrador), undefined, momento);
  return intento;
};
const propia = parcial(a, 10), ajena = parcial(b, 20);
propia.preguntas[c].borrador = correcta(tema.preguntas.find(p => p.id === c));
propia.preguntas[c].editadoEn = 11;
const fusion = fusionarPartidas({ ...base(), misiones: { [tema.id]: propia } }, { ...base(), misiones: { [tema.id]: ajena } });
assert.equal(fusion.misiones[tema.id].preguntas[a].acertada, true);
assert.equal(fusion.misiones[tema.id].preguntas[b].acertada, true);
assert.deepEqual(fusion.misiones[tema.id].preguntas[c].borrador, propia.preguntas[c].borrador);
perfil.leerCopia(JSON.stringify(fusion));
const banco = new Map(tema.preguntas.map(p => [p.id, p]));
const rondaPropia = prepararRefuerzo(propia, banco, 30, () => 0.5);
const rondaAjena = prepararRefuerzo(ajena, banco, 40, () => 0.5);
assert.ok(rondaPropia && rondaAjena);
const conRefuerzos = fusionarPartidas({ ...base(), misiones: { [tema.id]: propia } },
  { ...base(), misiones: { [tema.id]: ajena } });
const combinada = conRefuerzos.misiones[tema.id];
assert.deepEqual(new Set([combinada.refuerzo, ...combinada.refuerzosAnteriores].map(r => r.id)),
  new Set([rondaPropia.id, rondaAjena.id]));
perfil.leerCopia(JSON.stringify(conRefuerzos));
const temaUnitario = { ...tema, preguntas: tema.preguntas.filter(p => p.conceptoId === concepto) };
temaUnitario.cantidadPreguntasMision = temaUnitario.preguntas.length;
const completo = resolver(crearMision(temaUnitario));
const ampliado = { ...temaUnitario, cantidadPreguntasMision: completo.fases.practica.length + completo.fases.reto.length + 1,
  preguntas: [...temaUnitario.preguntas, { ...temaUnitario.preguntas[0], id: "pregunta-nueva" }] };
assert.equal(temaSuperado(ampliado, [completo]), true, "La misión conserva la meta original");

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
const reintento = { ...enCurso, id: "nuevo", materiaId: "m" };
const simultaneo = { ...reintento, id: "otro" };
assert.equal(fusionarPartidas({ ...base(), simulacroActivo: reintento },
  { ...base(), simulacros: [{ ...terminado, id: "anterior" }] }).simulacroActivo.id, "nuevo");
const enDosEquipos = fusionarPartidas({ ...base(), simulacroActivo: reintento, simulacrosMateria: { m: { ...reintento, id: "pausado" } } },
  { ...base(), simulacroActivo: simultaneo });
assert.equal(enDosEquipos.simulacroActivo.id, "nuevo");
assert.equal(enDosEquipos.simulacrosMateria.m.id, "pausado");
assert.equal(enDosEquipos.simulacrosAlternativos[0].id, "otro");

// Nube: ante un conflicto combina y guarda.
const almacen = new Map();
let remoto = base(), revision = 1, estado = "", actual;
const nube = crearNube({ entorno: { url: "https://test.invalid", clave: "k" },
  almacenamiento: { getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, v), removeItem: k => almacen.delete(k) },
  estado: t => { estado = t; }, fusionar: fusionarPartidas,
  solicitar: async (url, opciones) => {
    if (url.includes("/auth/")) return Response.json({ access_token: "a", refresh_token: "r" });
    if (url.includes("/read_game")) return Response.json({ profile_id: "p", revision, game: recordsOf(remoto) });
    if (/\/(school_grades|coin_adjustments)\?/u.test(url)) return Response.json([]);
    const carga = JSON.parse(opciones.body);
    if (carga.p_revision !== revision) return Response.json({ code: "40001" }, { status: 409 });
    remoto = gameFrom(carga.p_game);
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

// Dos dispositivos pueden intentar gastar el mismo oro antes de sincronizar.
const chapita = { id: "chapita-lunar", price: 20 }; // precio en cobre
const panuelo = { id: "panuelo-azul", price: 20 };
const carteraTienda = { ...base(), premios: Array.from({ length: 4 }, (_, i) => ({ id: `repaso:2026-11-0${i + 1}`, cantidad: 5, momento: i })) };
const localCompra = compraPara(carteraTienda, chapita, "compra-local", 1);
const remotaCompra = compraPara(carteraTienda, panuelo, "compra-remota", 2);
assert.equal(compraPara(base(), chapita, "sin-saldo", 1), null);
const equipoChapita = { "loki-cuello": { id: chapita.id, momento: 3 } };
actual = { ...carteraTienda, compras: [localCompra], preferencias: { equipoTienda: equipoChapita } };
assert.equal(saldoTienda(actual), 0);
assert.equal(perfil.leerCopia(JSON.stringify(base())).compras, undefined);
assert.deepEqual(perfil.leerCopia(JSON.stringify({ formato: "valequest-progreso", perfil: actual })), actual);
assert.throws(() => perfil.leerCopia(JSON.stringify({ ...actual, compras: [localCompra, remotaCompra] })), /incompatible/);
assert.equal(compraPara(actual, chapita, "repetida", 4), null);
const otraChapita = compraPara(carteraTienda, chapita, "otra-chapita", 2);
const repetida = fusionarPartidas(actual, { ...carteraTienda, compras: [otraChapita] });
assert.deepEqual(repetida.compras, [otraChapita]);
assert.deepEqual(repetida.preferencias.equipoTienda, equipoChapita);
remoto = { ...carteraTienda, compras: [remotaCompra] };
revision++;
nube.marcar(() => actual);
assert.equal(nube.compraPendiente(localCompra.id), true);
await new Promise(r => setTimeout(r, 20));
assert.deepEqual(remoto.compras, [remotaCompra]);
assert.deepEqual(actual.compras, [remotaCompra]);
assert.equal(saldoTienda(actual), 0);
assert.equal(actual.preferencias.equipoTienda["loki-cuello"].id, null);
assert.equal(nube.compraPendiente(remotaCompra.id), false);
nube.salir();

const mundoLogros = { id: "sociales", nombre: "Sociales", capitulos: [{ id: "parcial-1" }, { id: "parcial-2" }] };
const capitulosLogros = {
  "parcial-1": { nombre: "Primer parcial", temas: [{ id: "primera", nombre: "Primera misión" }] },
  "parcial-2": { nombre: "Segundo parcial", temas: [{ id: "segunda", nombre: "Segunda misión" }] }
};
const datosLogros = base();
const completadasLogros = new Set(["primera"]);
const superaLogro = id => completadasLogros.has(id);
const logrosDePrueba = () => galeriaDeLogros({
  catalogo: { materias: [mundoLogros] }, capitulos: capitulosLogros, datos: datosLogros,
  superado: superaLogro, materiaDeIntento: intento => intento.materiaId, achievements: gameContent().achievements
}).mundos[0];
assert.equal(registrarAvanceLogros(datosLogros, mundoLogros, capitulosLogros, superaLogro), true);
assert.equal(registrarAvanceLogros(datosLogros, mundoLogros, capitulosLogros, superaLogro), false);
assert.equal(logrosDePrueba().principales[0].obtenido, false);
assert.equal(logrosDePrueba().parciales[0].misiones[0].obtenido, true);
assert.equal(logrosDePrueba().parciales[1].misiones[0].obtenido, false);
registrarEncuentro(datosLogros, { tipo: "jefe", seleccion: ["parcial-1"] }, "sociales");
assert.equal(logrosDePrueba().parciales[0].logros[1].obtenido, true);
assert.equal(logrosDePrueba().parciales[0].logros[2].obtenido, false);
datosLogros.simulacros = [{ tipo: "dragon", materiaId: "sociales", indice: 5,
  preguntas: Array.from({ length: 5 }, (_, i) => ({ correcta: i < 4 })) }];
assert.equal(logrosDePrueba().principales[1].obtenido, true);
assert.equal(logrosDePrueba().principales[2].obtenido, true);
completadasLogros.add("segunda");
registrarAvanceLogros(datosLogros, mundoLogros, capitulosLogros, superaLogro);
capitulosLogros["parcial-2"].temas.push({ id: "nueva", nombre: "Misión nueva" });
assert.equal(logrosDePrueba().principales[0].obtenido, true, "El logro del mundo se conserva al publicar una misión nueva.");
assert.equal(logrosDePrueba().parciales[1].logros[0].obtenido, true);
assert.equal(logrosDePrueba().parciales[1].misiones.at(-1).obtenido, false);
assert.deepEqual(perfil.leerCopia(JSON.stringify({ ...base(), hitosLogros: datosLogros.hitosLogros })).hitosLogros, datosLogros.hitosLogros);
assert.deepEqual(fusionarPartidas(datosLogros, { ...base(), hitosLogros: ["enfrentar-dragon:sociales"] }).hitosLogros,
  ["enfrentar-dragon:sociales", ...datosLogros.hitosLogros]);

console.log("Reglas de campaña, gólem, oro, compras, logros y conflictos verificadas.");
