import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluarTema, prioridadEntrenamiento, compararEntrenamientos } from "../juego/recomendaciones.mjs";
import { crearMision, restaurarMision } from "../juego/misiones.mjs";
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
