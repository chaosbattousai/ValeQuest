// Coins with markup, for the balance and the prices.
import { partirMonedas } from "../models/coins.mjs";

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
