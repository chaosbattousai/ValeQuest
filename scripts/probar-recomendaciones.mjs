import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluarTema, prioridadEntrenamiento, compararEntrenamientos } from "../juego/recomendaciones.mjs";
import { anotarAyuda, crearMision, registrarRevision, restaurarMision, resultadoMision } from "../juego/misiones.mjs";
import { evaluar } from "../juego/ejercicios.mjs";
import { readFileSync } from "node:fs";

const muestra = (conceptoId, estado, momento) => ({ conceptoId, estado, momento, ayudas: [] });
test("un tema sin evidencia no se presenta como una dificultad", () => {
  const estado = evaluarTema([], 0, 1000);
  assert.equal(estado.conocimiento, "Sin evaluar");
  assert.equal(estado.dificultad, false);
  assert.equal(estado.dominado, false);
});
test("un error recomienda entrenamiento y la evidencia posterior puede corregirlo", () => {
  const error = muestra("a", "incorrecta", 1);
  assert.equal(evaluarTema([error], 0, 3).dificultad, true);
  assert.equal(evaluarTema([error, muestra("a", "correcta", 2)], 0, 3).dificultad, false);
  assert.equal(evaluarTema([muestra("a", "correcta", 2)], 1, 3).dificultad, true);
});
test("el dominio suficiente y la práctica antigua se distinguen de una dificultad", () => {
  const datos = [muestra("a", "correcta", 1), muestra("b", "correcta", 2), muestra("c", "correcta", 3)];
  const estado = evaluarTema(datos, 0, 8 * 86400000);
  assert.equal(estado.dominado, true);
  assert.equal(estado.repaso, true);
  assert.equal(estado.dificultad, false);
});

test("un entrenamiento breve se recupera con el tema completo", () => {
  const capitulo = JSON.parse(readFileSync(new URL("../contenido/ingles/parcial1.json", import.meta.url), "utf8"));
  const tema = capitulo.temas[0];
  const mision = crearMision({ ...tema, cantidadPreguntasMision: 3 });
  mision.etapa = "practica";
  assert.equal(mision.fases.practica.length + mision.fases.reto.length, 3);
  assert.ok(restaurarMision(tema, JSON.parse(JSON.stringify(mision))));
});

test("en la quinta pregunta de una misión de 13, el avance y el dominio se calculan por separado", () => {
  const { temas: [tema] } = JSON.parse(readFileSync(new URL("../contenido/ingles/parcial1.json", import.meta.url), "utf8"));
  const mision = crearMision(tema);
  const banco = new Map(tema.preguntas.map(p => [p.id, p]));
  mision.etapa = "practica";
  mision.indices.practica = 4;
  for (const [i, id] of mision.fases.practica.slice(0, 4).entries()) {
    const pregunta = banco.get(id);
    const ficha = mision.preguntas[id];
    anotarAyuda(ficha, "pista-1", i + 1);
    ficha.borrador = pregunta.respuesta.opcionId;
    registrarRevision(mision, pregunta, ficha, evaluar(pregunta, ficha.borrador), undefined, i + 1);
  }
  const quinta = banco.get(mision.fases.practica[4]);
  mision.preguntas[quinta.id].borrador = quinta.respuesta.opcionId;
  assert.deepEqual(resultadoMision(mision), { total: 13, respondidas: 4, aciertos: 4, meta: 11, superada: false });
  const muestras = mision.fases.practica.slice(0, 4).map(id => ({
    ...mision.preguntas[id].revisiones[0], conceptoId: banco.get(id).conceptoId
  }));
  assert.equal(evaluarTema(muestras).conocimiento, "50 %");
  const ficha = mision.preguntas[quinta.id];
  registrarRevision(mision, quinta, ficha, evaluar(quinta, ficha.borrador), undefined, 5);
  assert.equal(resultadoMision(mision).respondidas, 5);
});

test("el tablón prioriza dificultades, errores y menor dominio sin cambiar su cálculo", () => {
  const crear = (nombre, conocimiento, dificultad, estados) => {
    const info = { conocimiento, dificultad, repaso: false, dominado: !dificultad };
    return { tema: { nombre }, prioridad: prioridadEntrenamiento(info, estados.map(estado => ({ estado }))) };
  };
  const filas = [crear("Dominado", "100 %", false, ["correcta"]), crear("Débil", "40 %", true, ["incorrecta"]),
    crear("Refuerzo", "75 %", true, ["incorrecta"])].sort(compararEntrenamientos);
  assert.deepEqual(filas.map(f => f.tema.nombre), ["Débil", "Refuerzo", "Dominado"]);
  assert.deepEqual(filas.map(f => f.prioridad.categoria), ["Entrenamiento prioritario", "Reforzar habilidad", "Habilidad dominada"]);
});
