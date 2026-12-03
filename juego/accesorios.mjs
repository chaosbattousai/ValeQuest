import { escapar as e } from "./ayudas.mjs";
import { ranurasEquipo, tieneAccesorio } from "./compras.mjs";
import { arteAccesorio } from "./arte-legado.mjs";
import { capasRender, pintarCapas } from "./motor-equipo.mjs";

export { arteAccesorio };

export const ranurasAccesorios = ranurasEquipo;
export const nombresMascotas = { haru: "Haru", loki: "Loki" };

export const accesorioEquipable = accesorio => Boolean(accesorio?.render || accesorio?.capa || accesorio?.agarre);

export function miniaturaAccesorio(accesorio) {
  return `<svg viewBox="0 0 96 96" aria-hidden="true">${accesorio.imagen
    ? `<image data-imagen-tienda="${e(accesorio.imagen)}" x="4" y="4" width="88" height="88"/>`
    : arteAccesorio(accesorio.arte)}</svg>`;
}

export function capasMascota(mascota, pose, equipo, catalogo, fondo = false, opciones = {}) {
  const capas = capasRender(mascota, pose, equipo, catalogo, { ...opciones, ranuras: ranurasAccesorios });
  return pintarCapas(capas, fondo);
}

export function retratoMascota(mascota, pose, equipo, catalogo, { alt = "", clase = "", id = "", alineacion = "xMidYMid", ajustes } = {}) {
  const { width, height } = mascota;
  const motor = ajustes ? { ajustes } : {};
  const capas = capasRender(mascota, pose, equipo, catalogo, { ...motor, ranuras: ranurasAccesorios });
  return `<svg ${id ? `id="${id}"` : ""} class="retrato-mascota ${clase}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="${alineacion} meet"
    data-mascota="${mascota.character}" data-pose-mascota="${pose}"
    ${alt ? `role="img" aria-label="${e(alt)}"` : 'aria-hidden="true"'}>
    <g class="capas-mascota-fondo">${pintarCapas(capas, true)}</g>
    <image class="sprite-mascota" href="${mascota.states[pose].src}" width="${width}" height="${height}"/>
    <g class="capas-mascota">${pintarCapas(capas, false)}</g>
  </svg>`;
}

export function equipoMascota(datos, animal) {
  const preferencias = datos.preferencias.equipoTienda;
  return Object.fromEntries(ranurasAccesorios.map(ranura => {
    const id = preferencias?.[`${animal}-${ranura}`]?.id;
    return [ranura, tieneAccesorio(datos, id) ? id : null];
  }));
}
