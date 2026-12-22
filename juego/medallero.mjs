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

// What the medal case shows: bought medals and the ones that are won (already or not yet).
// A medal of a term is there once per term won; each piece has its own stable key.
export function medalPieces(bought, awards = [], items = []) {
  const won = awards.flatMap(award => {
    const medal = items.find(item => item.id === award.id);
    // One bought before they stopped being sold stays, although it is not won yet.
    if (!medal || (award.times === 0 && bought.some(item => item.id === award.id))) return [];
    if (!award.won) return [{ medal, award }];
    // Without any term won, the first one is shown in grey.
    return (award.won.length ? award.won : [{ number: 1 }]).map(({ number, text, subject }) => ({ medal, award, number, text, subject }));
  });
  return [...bought.filter(item => !won.some(({ medal }) => medal.id === item.id)).map(medal => ({ medal })), ...won]
    .map(piece => ({ ...piece, key: claveMedalla(piece.medal.id, piece.number, piece.subject), owned: !piece.award || piece.award.times > 0 }));
}
