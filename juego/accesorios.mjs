import { escapar as e } from "./ayudas.mjs";
import { ranurasEquipo, tieneAccesorio } from "./compras.mjs";

const ilustraciones = {
  panuelo: `<path fill="#678fbd" d="M14 21q34 14 68 0l-8 23-26 32-26-32Z"/>
    <path fill="#395f90" d="M14 21q34 14 68 0l-8 23q-25 10-52 0Z"/>
    <path fill="none" stroke="#c4d9ef" stroke-dasharray="3 4" d="m26 49 22 26 22-26"/>
    <path fill="#d3e7fb" stroke="none" d="m48 47 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>`,
  chapita: `<circle cx="48" cy="21" r="8" fill="none" stroke="#a7723a" stroke-width="4"/>
    <circle cx="48" cy="53" r="26" fill="#cf9650"/>
    <circle cx="48" cy="53" r="20" fill="#584677" stroke="#f1c67b"/>
    <path fill="#f9dc96" stroke="none" d="M57 62a14 14 0 1 1-10-22A12 12 0 0 0 57 62Z"/>
    <path fill="#f9dc96" stroke="none" d="m57 43 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>`,
  collar: `<ellipse cx="48" cy="41" rx="33" ry="18" fill="#87623e"/>
    <ellipse cx="48" cy="35" rx="28" ry="11" fill="#e9d1a5"/>
    <path fill="#587756" d="M15 41q33 22 66 0v11q-33 25-66 0Z"/>
    <path fill="none" stroke="#d7be76" stroke-dasharray="3 4" d="M19 51q29 18 58 0"/>
    <circle cx="48" cy="64" r="10" fill="#e2b769"/>
    <path fill="#755339" stroke="none" d="m51 58-1 8-6 4 2-8Z"/>`,
  gorrito: `<path fill="#688967" d="M19 63q5-42 33-44 16 0 25 13L60 37q14 11 17 26Z"/>
    <path fill="#416449" d="M17 62q31 7 62 0v11q-31 8-62 0Z"/>
    <path fill="#e0bc73" d="M50 63q-2-15 14-20 1 15-14 20Z"/>
    <path fill="none" stroke="#987144" d="m50 63 8-12"/>`,
  sombrero: `<path fill="#a9754f" d="M29 54 33 30q3-8 12-4l6 3 8-3q8-2 10 6l4 25Z"/>
    <path fill="#415f6c" d="m30 46 1-6q20 8 39 3l2 9q-24 8-42-6Z"/>
    <ellipse cx="50" cy="62" rx="37" ry="10" fill="#b88756"/>
    <path fill="none" stroke="#efd296" d="M22 62q24 8 50 1"/>
    <path fill="#ebc884" stroke="none" d="m49 43 4 5-4 5-4-5Z"/>`,
  corona: `<path fill="#d8a755" d="m24 66-9-34 18 12 15-22 15 22 18-12-9 34Z"/>
    <path fill="#edc67c" d="M24 61q24 7 48 0v11q-24 7-48 0Z"/>
    <path fill="#77549c" d="m48 41 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>
    <path fill="none" stroke="#fff1b9" d="m26 67 11 2m22 0 11-2"/>`
};

export const ranurasAccesorios = ranurasEquipo;
export const nombresMascotas = { haru: "Haru", loki: "Loki" };

export function arteAccesorio(tipo) {
  return Object.hasOwn(ilustraciones, tipo) ? ilustraciones[tipo] : "";
}

export function capasMascota(mascota, pose, equipo, catalogo) {
  const anclajes = mascota.anclajes?.[pose === "blink" ? "idle" : pose];
  return ranurasAccesorios.map(ranura => {
    const accesorio = catalogo.find(objeto => objeto.id === equipo?.[ranura] && objeto.ranura === ranura);
    const anclaje = anclajes?.[ranura];
    if (!accesorio?.agarre || !anclaje) return "";
    const [x, y, escala, giro] = anclaje;
    const [agarreX, agarreY] = accesorio.agarre;
    return `<g data-capa-accesorio="${e(accesorio.id)}" transform="translate(${x} ${y}) rotate(${giro}) scale(${escala * (accesorio.escala ?? 1)}) translate(${-agarreX} ${-agarreY})">${arteAccesorio(accesorio.arte)}</g>`;
  }).join("");
}

export function retratoMascota(mascota, pose, equipo, catalogo, { alt = "", clase = "", id = "", alineacion = "xMidYMid" } = {}) {
  const { width, height } = mascota;
  return `<svg ${id ? `id="${id}"` : ""} class="retrato-mascota ${clase}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="${alineacion} meet"
    data-mascota="${mascota.character}" data-pose-mascota="${pose}"
    ${alt ? `role="img" aria-label="${e(alt)}"` : 'aria-hidden="true"'}>
    <image href="${mascota.states[pose].src}" width="${width}" height="${height}"/>
    <g class="capas-mascota">${capasMascota(mascota, pose, equipo, catalogo)}</g>
  </svg>`;
}

export function equipoMascota(datos, animal) {
  const preferencias = datos.preferencias.equipoTienda;
  return Object.fromEntries(ranurasAccesorios.map(ranura => {
    const id = preferencias?.[`${animal}-${ranura}`]?.id;
    return [ranura, tieneAccesorio(datos, id) ? id : null];
  }));
}

