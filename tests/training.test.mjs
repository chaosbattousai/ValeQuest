import { firstTerm } from "../scripts/content.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { evaluar, normalizarTexto, secuenciaDeOpciones, solucion } from "../src/models/exercises.mjs";
import { crearLoki } from "../src/views/loki-view.mjs";
import { anotarAyuda, crearMision, pendientesDe, prepararRefuerzo, registrarRevision, restaurarMision } from "../src/models/missions.mjs";
import { abrirPerfil, clavePerfil } from "../src/data/game-storage.mjs";
import { conceptosParaRepaso, dominio } from "../src/models/mastery.mjs";

const leer = archivo => JSON.parse(readFileSync(new URL(archivo, import.meta.url), "utf8"));
const { temas } = firstTerm("sociales");
const sprites = leer("../assets/loki/states.json");
const [primerTema] = temas;
const preguntas = temas.flatMap(tema => tema.preguntas);
const porTipo = tipo => preguntas.find(pregunta => pregunta.tipo === tipo);
const ids = mision => [...mision.fases.practica, ...mision.fases.reto];

test("dominio y repaso respetan evidencia mínima, peso reciente y umbral temporal", () => {
  const muestra = (momento, estado, ayudas = []) => ({ conceptoId: "concepto", momento, estado, ayudas });
  const aciertos = [muestra(1, "correcta"), muestra(2, "correcta"), muestra(3, "correcta")];
  assert.equal(dominio(aciertos.slice(0, 2)), "Sin evaluar");
  assert.equal(dominio(aciertos), "100 %");
  assert.equal(dominio(aciertos.map(d => ({ ...d, estado: "incorrecta" }))), "0 %");
  assert.equal(dominio(aciertos.map(d => ({ ...d, ayudas: ["pista"] }))), "50 %");
  assert.equal(dominio([muestra(1, "correcta"), muestra(2, "correcta"), muestra(3, "incorrecta")]), "50 %");
  const semana = 7 * 24 * 60 * 60 * 1000;
  assert.deepEqual(conceptosParaRepaso(aciertos, {}, semana + 2), []);
  assert.deepEqual(conceptosParaRepaso(aciertos, {}, semana + 3), ["concepto"]);
  assert.deepEqual(conceptosParaRepaso(aciertos, { concepto: semana + 3 }, semana + 4), []);
  assert.deepEqual(conceptosParaRepaso(aciertos.slice(0, 2), {}, semana + 4), []);
});

function generador(semilla) {
  return () => {
    semilla = (1664525 * semilla + 1013904223) >>> 0;
    return semilla / 2 ** 32;
  };
}

test("el motor corrige las 213 preguntas con las claves y variantes publicadas", () => {
  assert.equal(preguntas.length, 213);
  for (const pregunta of preguntas) {
    const { aceptadas, opcionId, valor, asignaciones, orden } = pregunta.respuesta;
    for (const respuesta of aceptadas ?? [opcionId ?? valor ?? asignaciones ?? orden]) {
      assert.equal(evaluar(pregunta, respuesta).estado, "correcta", pregunta.id);
    }
    assert.equal(evaluar(pregunta, null).estado, "vacia", pregunta.id);
    assert.ok(solucion(pregunta).every(Boolean), pregunta.id);
  }
});

test("feedback para respuesta parcial e incorrecta, incluidos falsos y filas", () => {
  const falsa = preguntas.find(p => p.tipo === "verdadero-falso" && p.respuesta.valor === false);
  assert.equal(evaluar(falsa, false).estado, "correcta");
  assert.equal(evaluar(falsa, true).estado, "incorrecta");
  assert.equal(evaluar(porTipo("escrita"), "una respuesta ajena").estado, "incorrecta");
  const multiple = porTipo("opcion-multiple");
  assert.equal(evaluar(multiple, multiple.opciones.find(o => o.id !== multiple.respuesta.opcionId).id).estado, "incorrecta");
  const ordenada = porTipo("ordenar");
  const orden = ordenada.respuesta.orden;
  assert.equal(evaluar(ordenada, [orden[0]]).estado, "incompleta");
  assert.equal(evaluar(ordenada, [...orden].reverse()).estado, "incorrecta");
  for (const tipo of ["unir", "clasificar"]) {
    const pregunta = porTipo(tipo);
    const respuestas = pregunta.respuesta.asignaciones;
    const [primera, segunda] = Object.keys(respuestas);
    const ajena = pregunta.opciones.find(o => o.id !== respuestas[primera]).id;
    assert.equal(evaluar(pregunta, { [primera]: respuestas[primera] }).estado, "incompleta");
    const resultado = evaluar(pregunta, { ...respuestas, [primera]: ajena });
    assert.equal(resultado.estado, "incorrecta");
    assert.equal(resultado.filas[primera], false);
    assert.equal(resultado.filas[segunda], true);
  }
});

test("normaliza las variantes de escritura de Sociales y conserva tildes cuando se evalúan", () => {
  assert.equal(normalizarTexto(" « MONARQUÍA. » ", true), "monarquia");
  assert.notEqual(normalizarTexto("papá"), normalizarTexto("papa"));
  assert.equal(normalizarTexto("3,5."), normalizarTexto("3.5"));
  assert.equal(normalizarTexto("didn’t"), normalizarTexto("didn't"));
});

test("práctica y reto incluyen todos los formatos disponibles en la primera misión y evitan repeticiones", () => {
  for (const tema of temas) {
    const banco = new Map(tema.preguntas.map(p => [p.id, p]));
    for (let semilla = 1; semilla <= 12; semilla++) {
      const mision = crearMision(tema, [], generador(semilla));
      const primera = ids(mision);
      assert.equal(primera.length, tema.cantidadPreguntasMision ?? 8);
      assert.equal(new Set(primera).size, primera.length);
      assert.deepEqual(new Set(mision.fases.practica.map(id => banco.get(id).tipo)), new Set(tema.preguntas.map(p => p.tipo)));
      assert.deepEqual(restaurarMision(tema, JSON.parse(JSON.stringify(mision))), mision);
      const segunda = ids(crearMision(tema, primera, generador(semilla + 1)));
      assert.equal(new Set(segunda).size, primera.length);
      const inevitables = Math.max(0, 2 * primera.length - banco.size);
      assert.equal(segunda.filter(id => primera.includes(id)).length, inevitables, tema.id);
    }
  }
  const ordenar = porTipo("ordenar");
  const desorden = secuenciaDeOpciones(ordenar, () => .999);
  assert.notDeepEqual(desorden.elementos, ordenar.respuesta.orden);
  assert.deepEqual(new Set(desorden.elementos), new Set(ordenar.respuesta.orden));
});

test("la siguiente misión incluye conceptos señalados en una evaluación escolar", () => {
  const concepto = primerTema.preguntas.at(-1).conceptoId;
  for (let semilla = 1; semilla <= 20; semilla++) {
    const mision = crearMision(primerTema, [], generador(semilla), [concepto]);
    assert.ok(mision.fases.practica.some(id => primerTema.preguntas.find(p => p.id === id).conceptoId === concepto));
  }
});

test("restaura borrador y etapa, admite bancos pequeños y protege un perfil desconocido", () => {
  const sesion = crearMision(primerTema, [], generador(1));
  const id = sesion.fases.practica[0];
  const [opcion] = sesion.preguntas[id].orden.opciones;
  sesion.preguntas[id].borrador = opcion;
  sesion.etapa = "practica";
  sesion.pausada = true;
  const copia = JSON.parse(JSON.stringify(sesion));
  assert.deepEqual(restaurarMision(primerTema, copia), sesion);
  copia.preguntas[id].borrador = "id-borrado";
  assert.equal(restaurarMision(primerTema, copia), null);
  const pequeña = { preguntas: [primerTema.preguntas[0]] };
  assert.deepEqual(crearMision(pequeña).fases, { practica: [pequeña.preguntas[0].id], reto: [] });

  const valores = new Map();
  const avisos = [];
  const almacenamiento = () => ({ getItem: key => valores.get(key) ?? null, setItem: (key, value) => valores.set(key, value) });
  const opciones = { almacenamiento, temas: new Map(temas.map(t => [t.id, t])), informar: mensaje => avisos.push(mensaje) };
  const registro = abrirPerfil(opciones);
  registro.datos.misiones[primerTema.id] = sesion;
  registro.datos.temaActivo = primerTema.id;
  registro.guardar();
  assert.deepEqual(abrirPerfil({ ...opciones, informar: assert.fail }).datos, registro.datos);
  valores.set(clavePerfil, JSON.stringify({ version: 9, misiones: {} }));
  abrirPerfil(opciones).guardar();
  assert.equal(JSON.parse(valores.get(clavePerfil)).version, 9);
  const sinPermiso = abrirPerfil({ ...opciones, almacenamiento() { throw new Error("Denegado"); } });
  sinPermiso.guardar();
  assert.equal(avisos.length, 2);
});

test("migra la fase 2, conserva el original y recupera por copia aun con almacenamiento denegado", () => {
  const antigua = crearMision(primerTema, [], generador(13));
  const id = antigua.fases.practica[0];
  antigua.etapa = "practica";
  antigua.preguntas[id].pistasVistas = 1;
  antigua.preguntas[id].borrador = antigua.preguntas[id].orden.opciones[0];
  const anterior = { version: 1, temaActivo: primerTema.id, misiones: { [primerTema.id]: antigua } };
  const valores = new Map([["valequest.entrenamiento", JSON.stringify(anterior)]]);
  const espacio = { getItem: clave => valores.get(clave) ?? null, setItem: (clave, dato) => valores.set(clave, dato) };
  const catalogo = new Map(temas.map(tema => [tema.id, tema]));
  const perfil = abrirPerfil({ almacenamiento: () => espacio, temas: catalogo, informar: assert.fail });
  assert.equal(perfil.guardar(), true);
  assert.deepEqual(JSON.parse(valores.get("valequest.entrenamiento")), anterior);
  const migrada = perfil.datos.misiones[primerTema.id];
  assert.deepEqual(migrada.fases, antigua.fases);
  assert.deepEqual(migrada.preguntas[id].orden, antigua.preguntas[id].orden);
  assert.equal(migrada.preguntas[id].borrador, antigua.preguntas[id].borrador);
  assert.deepEqual(migrada.preguntas[id].ayudas, ["pista-1"]);

  const otroTema = { ...primerTema, id: "capitulo-nuevo" };
  const avisos = [];
  const bloqueado = abrirPerfil({
    almacenamiento() { throw new Error("Denegado"); },
    temas: new Map([...catalogo, [otroTema.id, otroTema]]),
    informar: mensaje => avisos.push(mensaje)
  });
  assert.equal(bloqueado.importar(bloqueado.leerCopia(perfil.exportar())), false);
  assert.deepEqual(bloqueado.datos, perfil.datos);
  assert.equal(avisos.length, 1);
  assert.throws(() => bloqueado.leerCopia("{"), SyntaxError);
  const corrupta = JSON.parse(perfil.exportar());
  corrupta.perfil.misiones[primerTema.id].fases.practica[0] = "inexistente";
  assert.throws(() => bloqueado.leerCopia(JSON.stringify(corrupta)), /incompatible/);
  assert.deepEqual(bloqueado.datos, perfil.datos);
});

test("un respaldo conserva XP por pregunta y rechaza premios duplicados o desconocidos", () => {
  const catalogo = new Map(temas.map(tema => [tema.id, tema]));
  const valores = new Map();
  const espacio = { getItem: clave => valores.get(clave) ?? null, setItem: (clave, dato) => valores.set(clave, dato) };
  const perfil = abrirPerfil({ almacenamiento: () => espacio, temas: catalogo, informar: assert.fail });
  perfil.datos.xpIds = [primerTema.preguntas[0].id];
  perfil.guardar();
  assert.deepEqual(abrirPerfil({ almacenamiento: () => espacio, temas: catalogo, informar: assert.fail }).datos.xpIds,
    perfil.datos.xpIds);
  const copia = JSON.parse(perfil.exportar());
  copia.perfil.xpIds.push(copia.perfil.xpIds[0]);
  assert.throws(() => perfil.leerCopia(JSON.stringify(copia)), /incompatible/);
  copia.perfil.xpIds = ["pregunta-inexistente"];
  assert.throws(() => perfil.leerCopia(JSON.stringify(copia)), /incompatible/);
  assert.equal(perfil.datos.xpIds.length, 1);
});

test("con 15 de 20 repasa solo 5 y recupera un acierto sin contar dos veces la misma pregunta", () => {
  const originales = Array.from({ length: 20 }, (_, i) => ({
    id: `base-${i}`, conceptoId: `concepto-${i}`, tipo: "verdadero-falso", dificultad: 1,
    respuesta: { valor: true }, pistas: ["ayuda"]
  }));
  const variantes = originales.map(p => ({ ...p, id: `variante-${p.id}`, respuesta: { valor: false } }));
  const tema = { preguntas: [...originales, ...variantes] };
  const banco = new Map(tema.preguntas.map(p => [p.id, p]));
  const mision = crearMision({ preguntas: [originales[0]] });
  mision.fases.practica = originales.map(p => p.id);
  mision.preguntas = Object.fromEntries(originales.map(p => [p.id, crearMision({ preguntas: [p] }).preguntas[p.id]]));
  const registrar = (pregunta, ficha, valor, baseId) => {
    ficha.borrador = valor;
    registrarRevision(mision, pregunta, ficha, evaluar(pregunta, valor), baseId, 100);
  };
  originales.forEach((p, i) => registrar(p, mision.preguntas[p.id], i < 15));
  const pendientes = pendientesDe(mision);
  assert.deepEqual(pendientes, originales.slice(15).map(p => p.id));
  registrar(originales[15], mision.preguntas[pendientes[0]], true);
  assert.equal(pendientesDe(mision).length, 5);

  const ronda = prepararRefuerzo(mision, banco, 101, generador(1));
  assert.deepEqual(ronda.ejercicios.map(e => e.baseId), pendientes);
  assert.deepEqual(ronda.ejercicios.map(e => e.preguntaId), pendientes.map(id => `variante-${id}`));
  const [primero, segundo] = ronda.ejercicios;
  registrar(banco.get(primero.preguntaId), primero.ficha, false, primero.baseId);
  registrar(banco.get(primero.preguntaId), primero.ficha, false, primero.baseId);
  assert.equal(primero.ficha.revisiones.length, 1);
  assert.equal(pendientesDe(mision).length, 4);
  anotarAyuda(segundo.ficha, "solucion", 101);
  registrar(banco.get(segundo.preguntaId), segundo.ficha, false, segundo.baseId);
  assert.equal(pendientesDe(mision).length, 4);
  mision.etapa = "refuerzo";
  ronda.indice = 1;
  assert.deepEqual(restaurarMision(tema, JSON.parse(JSON.stringify(mision))), mision);
  assert.equal(prepararRefuerzo(mision, banco, 102), ronda);
});

test("aplaza una repetición exacta si el concepto carece de variantes disponibles", () => {
  const pregunta = porTipo("ordenar");
  const mision = crearMision({ preguntas: [pregunta] });
  const ficha = mision.preguntas[pregunta.id];
  ficha.borrador = [...pregunta.respuesta.orden].reverse();
  registrarRevision(mision, pregunta, ficha, evaluar(pregunta, ficha.borrador), undefined, 20);
  assert.ok(ficha.ayudas.includes("solucion"));
  const banco = new Map([[pregunta.id, pregunta]]);
  assert.equal(prepararRefuerzo(mision, banco, 21), null);
  assert.equal(prepararRefuerzo(mision, banco, 20 + 24 * 60 * 60 * 1000).ejercicios[0].preguntaId, pregunta.id);
});

test("Loki recorre sus poses, cancela eventos al cambiar de pregunta y respeta movimiento reducido", contexto => {
  let ahora = 0;
  let contador = 0;
  const temporizadores = new Map();
  contexto.mock.method(globalThis, "setTimeout", (ejecutar, espera) => {
    temporizadores.set(++contador, { ejecutar, en: ahora + espera });
    return contador;
  });
  contexto.mock.method(globalThis, "clearTimeout", id => temporizadores.delete(id));
  contexto.mock.method(Math, "random", () => 0);
  const imagenOriginal = globalThis.Image;
  const precargas = [];
  globalThis.Image = class {
    set src(url) { precargas.push(url); }
  };
  contexto.after(() => {
    if (imagenOriginal === undefined) delete globalThis.Image;
    else globalThis.Image = imagenOriginal;
  });

  function avanzar(ms) {
    const fin = ahora + ms;
    for (;;) {
      const [id, siguiente] = [...temporizadores].sort(([, a], [, b]) => a.en - b.en)[0] ?? [];
      if (!siguiente || siguiente.en > fin) break;
      ahora = siguiente.en;
      temporizadores.delete(id);
      siguiente.ejecutar();
    }
    ahora = fin;
  }
  const raiz = { dataset: {} };
  const imagen = {};
  const frase = {};
  const reducido = { matches: false, addEventListener(_, escuchar) { this.cambio = escuchar; } };
  const loki = crearLoki({ raiz, imagen, frase, recursos: sprites, movimientoReducido: reducido });
  const pose = estado => assert.equal(raiz.dataset.pose, estado);
  assert.equal(precargas.length, Object.keys(sprites.states).length + (sprites.states.blink ? 0 : 1));
  pose("idle");
  avanzar(6200);
  pose("blink");
  avanzar(170);
  pose("idle");
  loki.abrirAyuda(true);
  pose("thinking");
  avanzar(60000);
  pose("thinking");
  loki.cerrarAyuda();
  loki.abrirAyuda();
  pose("explaining");
  loki.cambiarContexto("segunda", "Nueva pregunta");
  pose("idle");
  assert.equal(frase.textContent, "Nueva pregunta");
  for (const reaccion of ["happy", "encourage", "celebrate"]) {
    loki.reaccionar(reaccion);
    pose(reaccion);
    avanzar(4000);
    pose("idle");
  }
  reducido.matches = true;
  reducido.cambio();
  avanzar(6200);
  pose("idle");
  avanzar(45000);
  pose("sleep");
  loki.activar();
  pose("idle");
  loki.pausar(true);
  loki.activar();
  pose("sleep");
  loki.pausar(false);
  pose("idle");
});
