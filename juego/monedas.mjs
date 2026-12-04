// La plata es la unidad mínima: 10 de plata valen 1 de oro. El saldo guardado se cuenta en plata y los
// precios de la tienda están en oro. Cada acierto de combate da 1 de plata (antes, 1 moneda con el mismo valor numérico).
export const PLATA_POR_ORO = 10;

export const partirMonedas = plata => ({ oro: Math.floor(plata / PLATA_POR_ORO), plata: plata % PLATA_POR_ORO });
export const costePlata = precioOro => precioOro * PLATA_POR_ORO;

const unidad = (cantidad, metal) => `${cantidad} ${cantidad === 1 ? "moneda" : "monedas"} de ${metal}`;

// «2 monedas de oro y 5 de plata», «7 monedas de plata», «3 monedas de oro».
export function textoMonedas(plata) {
  const { oro, plata: resto } = partirMonedas(Math.max(0, plata));
  if (!oro) return unidad(resto, "plata");
  if (!resto) return unidad(oro, "oro");
  return `${unidad(oro, "oro")} y ${resto} de plata`;
}

// Versión corta para marcadores: «3 oro · 4 plata».
export function marcadorMonedas(plata) {
  const { oro, plata: resto } = partirMonedas(Math.max(0, plata));
  return `<strong>${oro}</strong> <span>oro</span> <strong>${resto}</strong> <span>plata</span>`;
}
