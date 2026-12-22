// Estrellas por tema: cuántas preguntas distintas del banco ha acertado Vale alguna vez.
// Las estrellas nunca bajan: se guarda el máximo alcanzado en `datos.estrellasTema`.
import { askable } from "./content-model.mjs";

export const UMBRALES = [0.7, 0.85, 1];

export const preguntasParaEstrella = (total, n) => Math.ceil(total * UMBRALES[n - 1]);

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

export const textoEstrellas = n => "★".repeat(n) + "☆".repeat(3 - n);
export const etiquetaEstrellas = n => `${n} de 3 estrellas`;
// Llenas (★) y vacías (☆) con forma y color distintos; el nombre accesible lo da aria-label.
export const htmlEstrellas = n =>
  `<span class="estrellas" role="img" aria-label="${etiquetaEstrellas(n)}"><span class="estrella-llena">${"★".repeat(n)}</span><span class="estrella-vacia">${"☆".repeat(3 - n)}</span></span>`;

export const mensajeGanada = (nombre, desde, hasta) => hasta - desde === 1
  ? `¡Ganaste una estrella en ${nombre}!` : `¡Ganaste ${hasta - desde} estrellas en ${nombre}!`;

export function mensajeFaltan({ exitos, total, faltan }) {
  if (!(total > 0)) return "Este tema todavía no tiene preguntas.";
  if (faltan === null) return exitos >= total ? "¡Ya acertaste todas las preguntas de este tema!" : "Tienes las 3 estrellas de este tema.";
  return `Te ${faltan === 1 ? "falta 1 pregunta nueva" : `faltan ${faltan} preguntas nuevas`} para la siguiente estrella.`;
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
