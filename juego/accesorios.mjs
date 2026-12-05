import { escapar as e } from "./ayudas.mjs";
import { ranurasEquipo, tieneAccesorio } from "./compras.mjs";
import { arteAccesorio } from "./arte-legado.mjs";
import { capasRender, pintarCapas } from "./motor-equipo.mjs";
import { MAX_LUCIDAS, claveMedalla } from "./medallero.mjs";

export { arteAccesorio };

export const ranurasAccesorios = ranurasEquipo;
// Las medallas no se visten: se exhiben en la vitrina, bajo el personaje.
const ranurasVestibles = ranurasEquipo.filter(ranura => ranura !== "medalla");
export const nombresMascotas = { haru: "Haru", loki: "Loki" };

export const accesorioEquipable = accesorio => Boolean(accesorio?.render || accesorio?.capa || accesorio?.agarre);

// Centro del rombo de cada medalla de parcial (materias y Gólem), en píxeles de su PNG de 256 × 256.
const rombos = { medal_english: [128, 187], medal_french: [130, 187], medal_language: [132, 187],
  medal_math: [131, 187], medal_science: [129, 187], medal_social_studies: [130, 187], medal_boss_victory: [125, 189] };

export function miniaturaAccesorio(accesorio, numero) {
  const rombo = numero && rombos[/medals\/(?:academic|boss)\/(\w+)\.png$/u.exec(accesorio.imagen ?? "")?.[1]];
  const cifra = rombo ? `<text class="medalla-numero" x="${(4 + rombo[0] * 88 / 256).toFixed(1)}" y="${(4 + rombo[1] * 88 / 256).toFixed(1)}"
    text-anchor="middle" dominant-baseline="central" font-size="15" font-weight="bold" font-family="system-ui, sans-serif" fill="#4a2506">${numero}</text>` : "";
  return `<svg viewBox="0 0 96 96" aria-hidden="true">${accesorio.imagen
    ? `<image data-imagen-tienda="${e(accesorio.imagen)}" x="4" y="4" width="88" height="88"/>${cifra}`
    : arteAccesorio(accesorio.arte)}</svg>`;
}

const gruposMedallas = [["shop", "Colección"], ["academic", "Académicas"], ["boss", "Logros especiales"]];

// Piezas del medallero: medallas compradas y medallas de logro (ganadas o por ganar).
// Las de parcial se repiten por cada parcial ganado; cada pieza lleva una clave estable (`id` o `id#parcial`).
export function piezasMedallero(compradas, logros = [], catalogo = []) {
  const deLogro = logros.flatMap(logro => {
    const medalla = catalogo.find(m => m.id === logro.id);
    // Una comprada antes de que dejaran de venderse se conserva aunque aún no se haya ganado.
    if (!medalla || (logro.veces === 0 && compradas.some(c => c.id === logro.id))) return [];
    // Sin ningún parcial ganado se muestra la primera, en gris.
    if (logro.ganadas) return (logro.ganadas.length ? logro.ganadas : [{ numero: 1 }]).map(({ numero, texto, mundo }) => ({ medalla, logro, numero, texto, mundo }));
    return [{ medalla, logro }];
  });
  const pieza = base => ({ ...base, clave: claveMedalla(base.medalla.id, base.numero, base.mundo), poseida: !base.logro || base.logro.veces > 0 });
  return [...compradas.filter(c => !deLogro.some(x => x.medalla.id === c.id)).map(medalla => ({ medalla })), ...deLogro].map(pieza);
}

const carpetaDe = medalla => medalla.imagen?.split("/")[1] ?? "shop";

// Vitrina de medallas separadas por origen. Con `interactivo`, las poseídas son botones para lucirlas o quitarlas.
export function vitrinaMedallas(compradas, destacada, logros = [], catalogo = [], { lucidas = [], interactivo = false } = {}) {
  const piezas = piezasMedallero(compradas, logros, catalogo);
  if (!piezas.length) return "";
  const grupos = gruposMedallas.map(([carpeta, titulo]) => {
    const lista = piezas.filter(({ medalla }) => carpetaDe(medalla) === carpeta);
    return lista.length ? `<div class="vitrina-grupo"><h4>${titulo}</h4><ul>${lista.map(({ medalla: m, logro, numero, texto, clave, poseida }) => {
      const bloqueada = logro && logro.veces === 0;
      const lucida = lucidas.includes(clave);
      const clases = [bloqueada && "vitrina-bloqueada", (m.id === destacada || lucida) && "vitrina-destacada"].filter(Boolean).join(" ");
      const atributoClase = clases ? ` class="${clases}"` : "";
      const detalle = !logro ? (m.id === destacada ? "Destacada" : "")
        : bloqueada ? logro.requisito : texto ? `Ganada · ${texto}`
          : `Ganada · ${logro.veces} ${logro.unidad[logro.veces === 1 ? 0 : 1]}`;
      const contenido = `${miniaturaAccesorio(m, numero)}<span>${e(m.nombre)}</span>${detalle ? `<small>${e(detalle)}</small>` : ""}`;
      if (interactivo && poseida) {
        return `<li data-medalla="${e(m.id)}"${atributoClase}><button type="button" class="medalla-lucir" data-action="lucir-medalla" data-clave="${e(clave)}" aria-pressed="${lucida}">${contenido}<small class="medalla-accion">${lucida ? "Quitar" : "Lucir"}</small></button></li>`;
      }
      return `<li data-medalla="${e(m.id)}"${atributoClase}>${contenido}</li>`;
    }).join("")}</ul></div>` : "";
  }).join("");
  return `<section class="vitrina-medallas" aria-label="Vitrina de medallas">${grupos}</section>`;
}

// Repisa con las medallas que Vale eligió lucir, en el orden elegido (máximo MAX_LUCIDAS).
export function repisaMedallas(piezas, lucidas) {
  const elegidas = lucidas.map(clave => piezas.find(p => p.clave === clave && p.poseida)).filter(Boolean).slice(0, MAX_LUCIDAS);
  if (!elegidas.length) return "";
  return `<ul class="repisa-medallas" aria-label="Medallas elegidas">${elegidas.map(({ medalla, numero }) =>
    `<li>${miniaturaAccesorio(medalla, numero)}<span class="sr-only">${e(medalla.nombre)}</span></li>`).join("")}</ul>`;
}

export function capasMascota(mascota, pose, equipo, catalogo, fondo = false, opciones = {}) {
  const capas = capasRender(mascota, pose, equipo, catalogo, { ...opciones, ranuras: ranurasVestibles });
  return pintarCapas(capas, fondo);
}

export function retratoMascota(mascota, pose, equipo, catalogo, { alt = "", clase = "", id = "", alineacion = "xMidYMid", ajustes } = {}) {
  const { width, height } = mascota;
  const motor = ajustes ? { ajustes } : {};
  const capas = capasRender(mascota, pose, equipo, catalogo, { ...motor, ranuras: ranurasVestibles });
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
