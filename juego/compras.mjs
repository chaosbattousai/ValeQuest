import { oroTotal } from "./premios.mjs";
import { costePlata } from "./monedas.mjs";

export const saldoTienda = datos => oroTotal(datos)
  - (datos.compras ?? []).reduce((total, compra) => total + compra.precio, 0);

export const tieneAccesorio = (datos, id) => (datos.compras ?? []).some(compra => compra.accesorio === id);

const idValido = id => typeof id === "string" && /^[a-z0-9-]+$/u.test(id);

export function comprasValidas(datos) {
  const compras = datos.compras === undefined ? [] : datos.compras;
  return Array.isArray(compras) && new Set(compras.map(c => c?.id)).size === compras.length
    && new Set(compras.map(c => c?.accesorio)).size === compras.length
    && compras.every(c => idValido(c?.id) && idValido(c.accesorio) && Number.isSafeInteger(c.precio) && c.precio > 0
      && Number.isSafeInteger(c.momento) && c.momento >= 0)
    && saldoTienda(datos) >= 0;
}

export function compraPara(datos, accesorio, id, momento) {
  // El saldo y las compras se guardan en plata; el catálogo fija el precio en oro.
  const precio = costePlata(accesorio?.precio ?? 0);
  if (!accesorio || tieneAccesorio(datos, accesorio.id) || saldoTienda(datos) < precio) return null;
  return { id, accesorio: accesorio.id, precio, momento };
}

export function fusionarCompras(datos, locales = [], remotas = []) {
  const compras = [...remotas];
  const objetos = new Set(compras.map(c => c.accesorio));
  const operaciones = new Set(compras.map(c => c.id));
  let saldo = saldoTienda({ ...datos, compras });
  for (const compra of locales) {
    if (objetos.has(compra.accesorio) || operaciones.has(compra.id) || compra.precio > saldo) continue;
    saldo -= compra.precio;
    objetos.add(compra.accesorio);
    operaciones.add(compra.id);
    compras.push(compra);
  }
  return compras;
}

export const mascotasEquipo = ["haru", "loki"];
export const ranurasEquipo = ["aura", "alas", "mochila", "cabeza", "cuello", "medalla", "escudo"];
const clavesEquipo = mascotasEquipo.flatMap(animal => ranurasEquipo.map(ranura => `${animal}-${ranura}`));

export function equipoValido(datos) {
  const equipo = datos.preferencias.equipoTienda;
  if (equipo === undefined) return true;
  return equipo && typeof equipo === "object" && !Array.isArray(equipo) && Object.entries(equipo).every(([clave, registro]) =>
    clavesEquipo.includes(clave) && registro && Number.isSafeInteger(registro.momento) && registro.momento >= 0
    && (registro.id === null || tieneAccesorio(datos, registro.id)));
}

export function fusionarEquipo(datos, local = {}, remoto = {}) {
  return Object.fromEntries(clavesEquipo.flatMap(clave => {
    const a = local[clave], b = remoto[clave];
    const elegido = (a?.momento ?? -1) >= (b?.momento ?? -1) ? a : b;
    if (!elegido) return [];
    return [[clave, tieneAccesorio(datos, elegido.id) ? elegido : { ...elegido, id: null }]];
  }));
}
