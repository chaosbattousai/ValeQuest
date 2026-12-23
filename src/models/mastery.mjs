import { currentRules } from "./game-rules.mjs";

export function dominio(muestras) {
  if (muestras.length < 3) return "Sin evaluar";
  const ordenadas = [...muestras].sort((a, b) => a.momento - b.momento).slice(-12);
  let peso = 0;
  let puntos = 0;
  ordenadas.forEach((muestra, i) => {
    const factor = i + 1;
    peso += factor;
    puntos += factor * (muestra.estado === "correcta" ? (muestra.ayudas.length ? .5 : 1) : 0);
  });
  return `${Math.round(100 * puntos / peso)} %`;
}

export function conceptosParaRepaso(datos, repasos, ahora, { reviewAfterDays, masteryPercent } = currentRules()) {
  return [...new Set(datos.map(d => d.conceptoId))].filter(id => {
    const evidencia = datos.filter(d => d.conceptoId === id);
    const ultima = Math.max(...evidencia.map(d => d.momento), repasos[id] ?? 0);
    return Number.parseInt(dominio(evidencia), 10) >= masteryPercent && ahora - ultima >= reviewAfterDays * 86400000;
  });
}
