import { savedSlots, slotKey } from "./equipment-slots.mjs";
import { oroTotal } from "./rewards.mjs";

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
  if (!accesorio || tieneAccesorio(datos, accesorio.id) || saldoTienda(datos) < accesorio.price) return null;
  return { id, accesorio: accesorio.id, precio: accesorio.price, momento };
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
const clavesEquipo = mascotasEquipo.flatMap(pet => Object.keys(savedSlots).map(slot => slotKey(pet, slot)));

// What a pet wears: slot -> item id, or `null`.
export function outfitOf(datos, pet) {
  const worn = datos.preferencias.equipoTienda;
  return Object.fromEntries(Object.keys(savedSlots).map(slot => {
    const id = worn?.[slotKey(pet, slot)]?.id;
    return [slot, tieneAccesorio(datos, id) ? id : null];
  }));
}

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

// Purchases made here that the merged game no longer has.
export const undonePurchases = (local, merged) => (local.compras ?? []).filter(purchase => !tieneAccesorio(merged, purchase.accesorio));
