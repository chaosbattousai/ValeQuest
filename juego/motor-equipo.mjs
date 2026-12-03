// Motor único de equipamiento: calcula las capas SVG de un accesorio sobre Loki o Haru.
// Todas las medidas usan el lienzo de referencia de las mascotas (384 × 384) y cajas de accesorio de 96 × 96;
// el SVG que los contiene escala la composición completa.
import { escapar as e } from "./ayudas.mjs";
import { arteAccesorio } from "./arte-legado.mjs";

export const LIENZO = 384;
export const CAJA = 96;

// Orden de profundidad (menor = más al fondo). Todo valor < 0 va detrás del personaje.
export const PROFUNDIDAD = Object.freeze({
  auraTrasera: -50, alas: -40, escudoTrasero: -30, capaTrasera: -20,
  personaje: 0, correa: 10, bolso: 20, escudo: 30, pañoleta: 40, cabeza: 50, auraFrontal: 60
});

const SUELO = [192, 324, 1, 0];
// Posiciones de las partículas de aura en la caja de 96 × 96.
const PUNTOS_PARTICULA = [[10, 52], [84, 50], [20, 30], [76, 28], [30, 66], [66, 66]];
const ROLES_TRASEROS = { back: PROFUNDIDAD.capaTrasera, left: PROFUNDIDAD.alas, right: PROFUNDIDAD.alas };

// Valores de partida. Los ajustes guardados en Supabase se superponen en el orden:
// categoría → categoría por mascota y pose → accesorio → accesorio por mascota y pose.
export const PREDETERMINADOS = Object.freeze({
  categorias: {
    cabeza: { base: "cabeza", grip: [48, 70], x: 0, y: 0, escala: 1, ancho: 1, alto: 1, rotacion: 0, volteo: false, heredaEscala: true, heredaGiro: true, z: PROFUNDIDAD.cabeza },
    cuello: { base: "cuello", grip: [48, 24], x: 0, y: 0, escala: 1.6, rotacion: 0, volteo: false, heredaEscala: true, heredaGiro: true, z: PROFUNDIDAD.pañoleta },
    mochila: { base: "cuello", grip: [48, 48], x: -72, y: 48, escala: 1, rotacion: -6, volteo: false, heredaEscala: false, heredaGiro: false, z: PROFUNDIDAD.bolso },
    escudo: { base: "cuello", grip: [48, 48], x: 28, y: 52, escala: .95, rotacion: 6, volteo: false, heredaEscala: false, heredaGiro: false, z: PROFUNDIDAD.escudo },
    alas: { base: "cuello", grip: [48, 48], x: -42, y: 6, escala: 2.3, rotacion: 0, volteo: false, heredaEscala: false, heredaGiro: false, z: PROFUNDIDAD.alas },
    medalla: { base: "cuello", grip: [48, 48], x: 5, y: 37, escala: .37, rotacion: 0, volteo: false, heredaEscala: false, heredaGiro: true, z: PROFUNDIDAD.bolso },
    aura: { base: "suelo", grip: [48, 70], x: 0, y: 0, escala: 3.1, rotacion: 0, volteo: false, heredaEscala: false, heredaGiro: false, z: PROFUNDIDAD.auraTrasera }
  },
  tipos: {
    aura: { aura: { cantidad: 4, intensidad: .85, velocidad: 1, tam: 12 } },
    bolso: { bolso: { conexion: [56, 12], hombro: [40, -4], curvatura: .32, grosor: 6,
      color: "#7a5230", borde: "#3a2412", hebilla: { posicion: .55, tam: 7, color: "#d9b45a" } } },
    alas: { alas: { apertura: 14, pivoteIzquierda: [52, 58], pivoteDerecha: [44, 58],
      izquierda: { x: 0, y: 0, rotacion: 0 }, derecha: { x: 0, y: 0, rotacion: 0 } } }
  },
  // Reglas de visibilidad por pose. Ocultar no desequipa: al cambiar de pose el accesorio reaparece.
  porPose: {
    sleep: { cuello: { oculto: true }, mochila: { oculto: true }, alas: { oculto: true }, escudo: { oculto: true } }
  }
});

const esObjeto = valor => valor !== null && typeof valor === "object" && !Array.isArray(valor);
const claveSegura = clave => clave !== "__proto__" && clave !== "constructor" && clave !== "prototype";

export function combinar(base, extra) {
  if (!esObjeto(extra)) return base;
  const resultado = { ...base };
  for (const [clave, valor] of Object.entries(extra)) {
    if (!claveSegura(clave)) continue;
    resultado[clave] = esObjeto(valor) && esObjeto(resultado[clave]) ? combinar(resultado[clave], valor) : valor;
  }
  return resultado;
}

export const claveAjuste = {
  categoria: (ranura, mascota, pose) => `cat:${ranura}${mascota ? `|${mascota}|${pose}` : ""}`,
  accesorio: (id, mascota, pose) => `acc:${id}${mascota ? `|${mascota}|${pose}` : ""}`
};

let ajustesGlobales = new Map();
export const definirAjustesRender = ajustes => {
  ajustesGlobales = ajustes instanceof Map ? ajustes : new Map(Object.entries(ajustes ?? {}));
};
export const ajustesRender = () => ajustesGlobales;

const poseDeAjuste = pose => pose === "blink" ? "idle" : pose;
const datosLegado = accesorio => accesorio.arte || accesorio.agarre || accesorio.escala
  ? { ...(accesorio.agarre ? { grip: accesorio.agarre } : {}), ...(accesorio.escala ? { escala: accesorio.escala } : {}),
    ...(accesorio.arte && accesorio.ranura === "cuello" && !accesorio.escala ? { escala: 1 } : {}) } : null;

// Combina todos los niveles de configuración que afectan a un accesorio, de lo general a lo particular.
export function configuracionAccesorio(accesorio, mascotaId, pose, ajustes = ajustesGlobales) {
  const ranura = accesorio.ranura, tipo = accesorio.render?.tipo ?? "simple", posa = poseDeAjuste(pose);
  const pedir = clave => ajustes.get(clave);
  return [
    PREDETERMINADOS.categorias[ranura], PREDETERMINADOS.tipos[tipo], PREDETERMINADOS.porPose[posa]?.[ranura],
    pedir(claveAjuste.categoria(ranura)), pedir(claveAjuste.categoria(ranura, mascotaId, posa)),
    datosLegado(accesorio), accesorio.render?.config,
    pedir(claveAjuste.accesorio(accesorio.id)), pedir(claveAjuste.accesorio(accesorio.id, mascotaId, posa))
  ].reduce((acumulado, nivel) => combinar(acumulado, nivel), { capas: {} });
}

function anclajeBase(mascota, pose, base) {
  if (base === "suelo") return pose === "sleep" ? [SUELO[0], SUELO[1] - 18, SUELO[2], SUELO[3]] : SUELO;
  return mascota.anclajes?.[poseDeAjuste(pose)]?.[base] ?? null;
}

const num = (valor, defecto = 0) => Number.isFinite(valor) ? valor : defecto;
const redondear = valor => Math.round(valor * 100) / 100;

// Transformación principal del accesorio: coloca la caja de 96 × 96 sobre el lienzo.
export function transformacionAccesorio(cfg, ancla) {
  const [ax, ay, aEscala, aGiro] = ancla;
  const escala = (cfg.heredaEscala ? aEscala : 1) * num(cfg.escala, 1);
  const x = ax + num(cfg.x), y = ay + num(cfg.y);
  const giro = (cfg.heredaGiro ? aGiro : 0) + num(cfg.rotacion);
  const [gx, gy] = cfg.grip;
  const sx = escala * num(cfg.ancho, 1) * (cfg.volteo ? -1 : 1), sy = escala * num(cfg.alto, 1);
  const texto = `translate(${redondear(x)} ${redondear(y)}) rotate(${redondear(giro)}) scale(${redondear(sx)} ${redondear(sy)}) translate(${-gx} ${-gy})`;
  const rad = giro * Math.PI / 180, cos = Math.cos(rad), sen = Math.sin(rad);
  const punto = ([bx, by]) => {
    const vx = (bx - gx) * sx, vy = (by - gy) * sy;
    return [x + vx * cos - vy * sen, y + vx * sen + vy * cos];
  };
  return { texto, punto };
}

function ajusteDeCapa(capa = {}) {
  const x = num(capa.x), y = num(capa.y), giro = num(capa.rotacion), escala = num(capa.escala, 1);
  return x || y || giro || escala !== 1
    ? `translate(${x} ${y}) translate(48 48) rotate(${giro}) scale(${escala}) translate(-48 -48)` : "";
}

const imagenCapa = ruta => `<image data-imagen-tienda="${e(ruta)}" width="${CAJA}" height="${CAJA}"/>`;
const envolver = (id, transform, interior, extra = "") =>
  `<g data-capa-accesorio="${e(id)}"${extra} transform="${transform}">${interior}</g>`;

// Correa de un bolso cruzado: una curva SVG entre el hombro y el punto de conexión del bolso.
export function correaSvg(id, bolso, hombro, conexion) {
  const [x0, y0] = hombro, [x1, y1] = conexion;
  const dx = x1 - x0, dy = y1 - y0, largo = Math.hypot(dx, dy) || 1;
  let nx = -dy / largo, ny = dx / largo;
  if (ny < 0) { nx = -nx; ny = -ny; }
  const flecha = num(bolso.curvatura, .18) * largo;
  const cx = (x0 + x1) / 2 + nx * flecha, cy = (y0 + y1) / 2 + ny * flecha;
  const grosor = Math.max(1, num(bolso.grosor, 5));
  const d = `M${redondear(x0)} ${redondear(y0)}Q${redondear(cx)} ${redondear(cy)} ${redondear(x1)} ${redondear(y1)}`;
  const hebilla = bolso.hebilla;
  let pieza = "";
  if (hebilla && hebilla.tam !== 0) {
    const t = Math.min(1, Math.max(0, num(hebilla.posicion, .5))), u = 1 - t;
    const px = u * u * x0 + 2 * u * t * cx + t * t * x1, py = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const tx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), ty = 2 * u * (cy - y0) + 2 * t * (y1 - cy);
    const giro = Math.atan2(ty, tx) * 180 / Math.PI, tam = num(hebilla.tam, 7);
    pieza = `<rect x="${-tam / 2}" y="${-(grosor + 3) / 2}" width="${tam}" height="${grosor + 3}" rx="1.6"
      transform="translate(${redondear(px)} ${redondear(py)}) rotate(${redondear(giro)})"
      fill="none" stroke="${e(hebilla.color)}" stroke-width="1.8"/>`;
  }
  return `<g data-correa="${e(id)}" fill="none" stroke-linecap="round">
    <path d="${d}" stroke="${e(bolso.borde)}" stroke-width="${grosor + 2.4}"/>
    <path d="${d}" stroke="${e(bolso.color)}" stroke-width="${grosor}"/>${pieza}</g>`;
}

const rolesDe = render => render?.capas ?? {};

// Devuelve las capas de un accesorio como [{ z, svg, id }] sin decidir aún su posición delante o detrás.
export function capasDeAccesorio(accesorio, mascota, mascotaId, pose, ajustes = ajustesGlobales) {
  const cfg = configuracionAccesorio(accesorio, mascotaId, pose, ajustes);
  if (cfg.oculto) return [];
  const ancla = anclajeBase(mascota, pose, cfg.base);
  if (!ancla) return [];
  const { texto, punto } = transformacionAccesorio(cfg, ancla);
  const render = accesorio.render ?? { tipo: "simple", capas: { front: accesorio.capa } };
  const tipo = render.tipo ?? "simple", id = accesorio.id;
  const capas = [];
  const visible = rol => cfg.capas?.[rol]?.visible !== false;
  const zDe = rol => cfg.capas?.[rol]?.z ?? ROLES_TRASEROS[rol] ?? cfg.z;
  const dibujar = (rol, interior) => capas.push({ id, z: zDe(rol), svg: envolver(id, texto, interior, ` data-rol="${rol}"`) });
  const capa = (rol, ruta, envoltorio) => {
    if (!ruta || !visible(rol)) return;
    const ajuste = ajusteDeCapa(cfg.capas?.[rol]);
    const imagen = imagenCapa(ruta);
    dibujar(rol, envoltorio ? envoltorio(imagen) : ajuste ? `<g transform="${ajuste}">${imagen}</g>` : imagen);
  };
  const rutas = rolesDe(render);
  if (accesorio.arte && !accesorio.render) {
    dibujar("front", arteAccesorio(accesorio.arte));
  } else if (tipo === "alas") {
    const alas = cfg.alas, apertura = num(alas.apertura);
    const lado = (rol, ruta, pivote, signo, ajuste) => capa(rol, ruta, imagen => {
      const [px, py] = pivote;
      return `<g transform="translate(${num(ajuste?.x)} ${num(ajuste?.y)}) rotate(${redondear(num(ajuste?.rotacion) + signo * apertura)} ${px} ${py})">${imagen}</g>`;
    });
    lado("left", rutas.left, alas.pivoteIzquierda, 1, alas.izquierda);
    lado("right", rutas.right, alas.pivoteDerecha, -1, alas.derecha);
  } else if (tipo === "bolso") {
    const bolso = cfg.bolso, neck = mascota.anclajes?.[poseDeAjuste(pose)]?.cuello;
    if (neck && visible("strap")) {
      const [cx, cy] = punto(bolso.conexion);
      capas.push({ id, z: cfg.capas?.strap?.z ?? PROFUNDIDAD.correa,
        svg: correaSvg(id, bolso, [neck[0] + num(bolso.hombro[0]), neck[1] + num(bolso.hombro[1])], [cx, cy]) });
    }
    capa("body", rutas.body);
  } else if (tipo === "aura") {
    capa("base", rutas.base);
    // Partículas suaves alrededor del círculo, unas detrás y otras delante del personaje. El CSS las detiene con movimiento reducido.
    const { cantidad, intensidad, velocidad, tam } = cfg.aura, sprites = rutas.particulas ?? [];
    if (sprites.length && visible("particulas")) {
      for (let i = 0; i < Math.min(PUNTOS_PARTICULA.length, Math.max(0, Math.round(num(cantidad)))); i++) {
        const [px, py] = PUNTOS_PARTICULA[i], lado = num(tam, 12);
        const duracion = redondear(6 / Math.max(.1, num(velocidad, 1)));
        capas.push({ id, z: i % 2 ? PROFUNDIDAD.auraFrontal : PROFUNDIDAD.auraTrasera + 1,
          svg: envolver(id, texto, `<g class="aura-particula" style="--dur:${duracion}s;--retraso:${redondear(-i * duracion / 5)}s;opacity:${Math.min(1, Math.max(0, num(intensidad, .85)))}">
            <image data-imagen-tienda="${e(sprites[i % sprites.length])}" x="${px - lado / 2}" y="${py - lado / 2}" width="${lado}" height="${lado}"/></g>`, ' data-rol="particula"') });
      }
    }
  } else {
    // simple y capas: back (detrás del personaje) y front.
    capa("back", rutas.back);
    capa("front", rutas.front);
  }
  return capas;
}

export function capasRender(mascota, pose, equipo, catalogo, { ajustes = ajustesGlobales, ranuras, ocultas } = {}) {
  const mascotaId = mascota.character;
  return ranuras.flatMap(ranura => {
    if (ocultas?.has(ranura)) return [];
    const accesorio = catalogo.find(objeto => objeto.id === equipo?.[ranura] && objeto.ranura === ranura);
    if (!accesorio || !(accesorio.render || accesorio.capa || accesorio.agarre || accesorio.arte)) return [];
    return capasDeAccesorio(accesorio, mascota, mascotaId, pose, ajustes);
  }).sort((a, b) => a.z - b.z);
}

export const pintarCapas = (capas, fondo) => capas.filter(capa => (capa.z < PROFUNDIDAD.personaje) === fondo)
  .map(capa => capa.svg).join("");

// Puntos de referencia para el editor: anclaje de la pose, pivote del accesorio y conexiones propias de cada tipo.
export function puntosGuia(accesorio, mascota, mascotaId, pose, ajustes = ajustesGlobales) {
  const cfg = configuracionAccesorio(accesorio, mascotaId, pose, ajustes);
  const ancla = anclajeBase(mascota, pose, cfg.base);
  if (!ancla) return [];
  const { punto } = transformacionAccesorio(cfg, ancla);
  const puntos = [{ nombre: "Anclaje de la pose", x: ancla[0], y: ancla[1], clase: "ancla" },
    { nombre: "Pivote", x: punto(cfg.grip)[0], y: punto(cfg.grip)[1], clase: "pivote" }];
  if (accesorio.render?.tipo === "bolso") {
    const neck = mascota.anclajes?.[poseDeAjuste(pose)]?.cuello;
    if (neck) puntos.push({ nombre: "Hombro", x: neck[0] + num(cfg.bolso.hombro[0]), y: neck[1] + num(cfg.bolso.hombro[1]), clase: "hombro" },
      { nombre: "Conexión del bolso", x: punto(cfg.bolso.conexion)[0], y: punto(cfg.bolso.conexion)[1], clase: "conexion" });
  } else if (accesorio.render?.tipo === "alas") {
    for (const [nombre, pivote] of [["Pivote izquierdo", cfg.alas.pivoteIzquierda], ["Pivote derecho", cfg.alas.pivoteDerecha]]) {
      const [px, py] = punto(pivote);
      puntos.push({ nombre, x: px, y: py, clase: "pivote-ala" });
    }
  }
  return puntos;
}
