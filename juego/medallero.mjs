// Medallas que Vale elige lucir (hasta 3). Solo reglas puras: guardar y pintar viven en otros módulos.
export const MAX_LUCIDAS = 3;

// Clave estable de una medalla: `id`, `id#n` si se repite por parcial, o `id#mundo:n` si además depende de la materia (Gólem).
export const claveMedalla = (id, numero, mundo) => numero ? (mundo ? `${id}#${mundo}:${numero}` : `${id}#${numero}`) : id;

// Deja solo las medallas que se poseen, sin repetir, en el orden elegido y hasta el máximo.
export function normalizarLucidas(lista, poseidas) {
  if (!Array.isArray(lista)) return [];
  return [...new Set(lista)].filter(clave => typeof clave === "string" && poseidas.has(clave)).slice(0, MAX_LUCIDAS);
}

// Elige o quita una medalla. `lleno` avisa que no cabe otra sin quitar una.
export function alternarLucida(lista, clave, poseidas) {
  const actual = normalizarLucidas(lista, poseidas);
  if (actual.includes(clave)) return { lista: actual.filter(c => c !== clave), lleno: false };
  if (!poseidas.has(clave)) return { lista: actual, lleno: false };
  if (actual.length >= MAX_LUCIDAS) return { lista: actual, lleno: true };
  return { lista: [...actual, clave], lleno: false };
}
