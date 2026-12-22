// Estrellas por tema: cuántas preguntas distintas del banco ha acertado Vale alguna vez.
// Las estrellas nunca bajan: se guarda el máximo alcanzado en `datos.estrellasTema`.
import { askable } from "./content-model.mjs";
import { currentRules, neededFor } from "./game-rules.mjs";

export const preguntasParaEstrella = (total, n, { topicOneStarPercent, topicTwoStarPercent, topicThreeStarPercent } = currentRules()) =>
  neededFor(total, [topicOneStarPercent, topicTwoStarPercent, topicThreeStarPercent][n - 1]);

export function estrellasDe(exitos, total) {
  if (!(total > 0)) return 0;
  return [3, 2, 1].find(n => exitos >= preguntasParaEstrella(total, n)) ?? 0;
}

// Preguntas que faltan para la siguiente estrella; `null` si ya tiene las 3 o no hay banco.
export function faltanParaSiguiente(exitos, total, desde = estrellasDe(exitos, total)) {
  if (!(total > 0) || desde >= 3) return null;
  return Math.max(0, preguntasParaEstrella(total, desde + 1) - exitos);
}

export function exitosDelTema(xpIds, tema) {
  const banco = new Set(askable(tema).map(pregunta => pregunta.id));
  return new Set([...xpIds ?? []].filter(id => banco.has(id))).size;
}

const guardadas = datos => datos.estrellasTema !== null && typeof datos.estrellasTema === "object" && !Array.isArray(datos.estrellasTema)
  ? datos.estrellasTema : {};
const valida = n => Number.isInteger(n) && n >= 0 && n <= 3;

export function estrellasDeTema(datos, tema) {
  const exitos = exitosDelTema(datos.xpIds, tema);
  const total = askable(tema).length;
  const guardada = guardadas(datos)[tema.id];
  const estrellas = Math.max(valida(guardada) ? guardada : 0, estrellasDe(exitos, total));
  return { estrellas, exitos, total, faltan: faltanParaSiguiente(exitos, total, estrellas) };
}

// Sube el máximo guardado de cada tema y devuelve los que subieron.
export function registrarEstrellas(datos, temas) {
  const subidas = [];
  for (const tema of temas) {
    const previa = guardadas(datos)[tema.id];
    const desde = valida(previa) ? previa : 0;
    const { estrellas } = estrellasDeTema(datos, tema);
    if (estrellas <= desde) continue;
    if (guardadas(datos) !== datos.estrellasTema) datos.estrellasTema = {};
    datos.estrellasTema[tema.id] = estrellas;
    subidas.push({ temaId: tema.id, desde, hasta: estrellas });
  }
  return subidas;
}
