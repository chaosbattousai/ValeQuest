import { dominio } from "./mastery.mjs";
import { currentRules } from "./game-rules.mjs";

// El mismo cálculo se usa para el mapa y las sugerencias de la ficha.
export function evaluarTema(muestras, pendientes = 0, ahora = Date.now(), { masteryPercent, reviewAfterDays } = currentRules()) {
  const ordenadas = [...muestras].sort((a, b) => a.momento - b.momento);
  const conocimiento = dominio(ordenadas);
  const ultimoConcepto = new Map();
  for (const muestra of ordenadas) ultimoConcepto.set(muestra.conceptoId, muestra);
  const conceptos = [...ultimoConcepto.values()].filter(m => m.estado === "incorrecta").map(m => m.conceptoId);
  const valor = Number.parseInt(conocimiento, 10);
  const dificultad = pendientes > 0 || conceptos.length > 0 || Number.isFinite(valor) && valor < masteryPercent;
  const ultima = ordenadas.at(-1)?.momento;
  const repaso = !dificultad && Number.isFinite(valor) && valor >= masteryPercent && ahora - ultima >= reviewAfterDays * 86400000;
  const motivo = pendientes ? "Hay respuestas pendientes de una misión."
    : conceptos.length ? "Algunas respuestas recientes necesitan práctica."
      : dificultad ? "Practica un poco más para fortalecer este tema."
        : repaso ? "Hace tiempo que no practicas este tema." : "";
  return { conocimiento, conceptos, dificultad, repaso, motivo, dominado: Number.isFinite(valor) && valor >= masteryPercent && !dificultad };
}

// Orden de presentación; no modifica el cálculo pedagógico del dominio.
export function prioridadEntrenamiento(info, muestras = [], pendientes = 0, { priorityPercent } = currentRules()) {
  const valor = Number.parseInt(info.conocimiento, 10);
  const errores = muestras.filter(m => m.estado === "incorrecta").length;
  const prioritario = info.dificultad && (pendientes >= 2 || errores >= 2 || Number.isFinite(valor) && valor < priorityPercent);
  const categoria = prioritario ? "Entrenamiento prioritario" : info.dificultad ? "Reforzar habilidad"
    : info.repaso ? "Ampliar conocimientos" : info.dominado ? "Habilidad dominada" : "Ampliar conocimientos";
  const grupo = prioritario ? 0 : info.dificultad ? 1 : info.repaso ? 2 : 3;
  return { categoria, grupo, errores, dominio: Number.isFinite(valor) ? valor : null };
}

export function compararEntrenamientos(a, b) {
  return a.prioridad.grupo - b.prioridad.grupo || b.prioridad.errores - a.prioridad.errores
    || (a.prioridad.dominio ?? 101) - (b.prioridad.dominio ?? 101)
    || a.tema.nombre.localeCompare(b.tema.nombre, "es");
}
