// How topic stars look: filled (★) and empty (☆) differ in shape and color; aria-label gives the accessible name.
export const textoEstrellas = n => "★".repeat(n) + "☆".repeat(3 - n);
export const etiquetaEstrellas = n => `${n} de 3 estrellas`;
export const htmlEstrellas = n =>
  `<span class="estrellas" role="img" aria-label="${etiquetaEstrellas(n)}"><span class="estrella-llena">${"★".repeat(n)}</span><span class="estrella-vacia">${"☆".repeat(3 - n)}</span></span>`;

export const mensajeGanada = (nombre, desde, hasta) => hasta - desde === 1
  ? `¡Ganaste una estrella en ${nombre}!` : `¡Ganaste ${hasta - desde} estrellas en ${nombre}!`;

export function mensajeFaltan({ exitos, total, faltan }) {
  if (!(total > 0)) return "Este tema todavía no tiene preguntas.";
  if (faltan === null) return exitos >= total ? "¡Ya acertaste todas las preguntas de este tema!" : "Tienes las 3 estrellas de este tema.";
  return `Te ${faltan === 1 ? "falta 1 pregunta nueva" : `faltan ${faltan} preguntas nuevas`} para la siguiente estrella.`;
}
