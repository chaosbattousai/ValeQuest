// Tres monedas: 10 de cobre = 1 de plata y 10 de plata = 1 de oro (100 de cobre = 1 de oro).
// Lo que se guarda es siempre un entero en cobre (un acierto = 1 de cobre), como los centavos; las pantallas lo
// muestran desglosado y los precios de la tienda también están en cobre, así que nadie convierte a mano.
export const COBRE_POR_PLATA = 10;
export const PLATA_POR_ORO = 10;
export const COBRE_POR_ORO = COBRE_POR_PLATA * PLATA_POR_ORO;

export function partirMonedas(cobre) {
  const total = Math.max(0, Math.floor(cobre));
  return { oro: Math.floor(total / COBRE_POR_ORO), plata: Math.floor(total % COBRE_POR_ORO / COBRE_POR_PLATA), cobre: total % COBRE_POR_PLATA };
}

const unidad = (cantidad, metal) => `${cantidad} ${cantidad === 1 ? "moneda" : "monedas"} de ${metal}`;

// «2 monedas de oro, 5 de plata y 3 de cobre»; solo se nombran las monedas que hay.
export function textoMonedas(cobre) {
  const { oro, plata, cobre: resto } = partirMonedas(cobre);
  const partes = [[oro, "oro"], [plata, "plata"], [resto, "cobre"]].filter(([cantidad]) => cantidad > 0);
  if (!partes.length) return unidad(0, "cobre");
  const frases = partes.map(([cantidad, metal], i) => i === 0 ? unidad(cantidad, metal) : `${cantidad} de ${metal}`);
  return frases.length === 1 ? frases[0] : `${frases.slice(0, -1).join(", ")} y ${frases.at(-1)}`;
}

// Marcador de saldo: siempre las tres monedas, «3 oro 4 plata 7 cobre».
export function marcadorMonedas(cobre) {
  const { oro, plata, cobre: resto } = partirMonedas(cobre);
  return `<strong>${oro}</strong> <span>oro</span> <strong>${plata}</strong> <span>plata</span> <strong>${resto}</strong> <span>cobre</span>`;
}

// Precio: solo las monedas que se pagan, «1 oro 5 plata».
export function marcadorPrecio(cobre) {
  const { oro, plata, cobre: resto } = partirMonedas(cobre);
  const partes = [[oro, "oro"], [plata, "plata"], [resto, "cobre"]].filter(([cantidad]) => cantidad > 0);
  return (partes.length ? partes : [[0, "cobre"]]).map(([cantidad, metal]) => `<strong>${cantidad}</strong> <span>${metal}</span>`).join(" ");
}

// Texto plano corto para paneles: «3 oro 4 plata 7 cobre».
export const resumenMonedas = cobre => { const { oro, plata, cobre: resto } = partirMonedas(cobre); return `${oro} oro ${plata} plata ${resto} cobre`; };
