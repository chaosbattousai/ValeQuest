// How topic stars look: filled (★) and empty (☆) differ in shape and color; aria-label gives the accessible name.
export const starsText = n => "★".repeat(n) + "☆".repeat(3 - n);
export const starsLabel = n => `${n} de 3 estrellas`;
export const starsHtml = n =>
  `<span class="stars" role="img" aria-label="${starsLabel(n)}"><span class="star-full">${"★".repeat(n)}</span><span class="star-empty">${"☆".repeat(3 - n)}</span></span>`;

export const earnedMessage = (name, from, until) => until - from === 1
  ? `¡Ganaste una estrella en ${name}!` : `¡Ganaste ${until - from} estrellas en ${name}!`;

export function missingMessage({ successes, total, missing }) {
  if (!(total > 0)) return "Este tema todavía no tiene preguntas.";
  if (missing === null) return successes >= total ? "¡Ya acertaste todas las preguntas de este tema!" : "Tienes las 3 estrellas de este tema.";
  return `Te ${missing === 1 ? "falta 1 pregunta nueva" : `faltan ${missing} preguntas nuevas`} para la siguiente estrella.`;
}
