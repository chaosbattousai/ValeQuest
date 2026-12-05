// Puntos de paso del sendero pintado en assets/escenarios/mapa-sociales.webp, en fracciones del lienzo (3:2).
// Recorre el camino de la esquina inferior izquierda hasta el pie del castillo, sin cruzarse.
const trazado = [
  [.075, .89], [.12, .865], [.20, .835], [.30, .81], [.40, .795], [.455, .775], [.47, .745], [.46, .71],
  [.49, .685], [.54, .66], [.575, .63], [.54, .585], [.45, .57], [.35, .54], [.33, .50], [.36, .48],
  [.42, .47], [.49, .455], [.54, .44], [.565, .42], [.555, .39], [.58, .37], [.62, .36], [.66, .35],
  [.69, .345], [.73, .32], [.755, .30], [.80, .285], [.85, .27], [.875, .25], [.88, .23], [.85, .21],
  [.80, .20], [.755, .19], [.745, .17], [.77, .155], [.82, .15]
];
const ASPECTO = 1.5;
const pasos = (() => {
  const salida = [];
  for (let i = 1; i < trazado.length; i++) {
    const [x1, y1] = trazado[i - 1], [x2, y2] = trazado[i];
    const n = Math.max(1, Math.ceil(Math.hypot((x2 - x1) * ASPECTO, y2 - y1) / .002));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) salida.push({ x: x1 + (x2 - x1) * k / n, y: y1 + (y2 - y1) * k / n });
  }
  return salida;
})();
const distancia = (a, b) => Math.hypot((a.x - b.x) * ASPECTO, a.y - b.y);

// Coloca los nodos con la misma distancia directa entre vecinos: así las curvas cerradas no los amontonan.
function repartir(separacion) {
  const nodos = [pasos[0]];
  for (const punto of pasos) if (nodos.every(nodo => distancia(punto, nodo) >= separacion)) nodos.push(punto);
  return nodos;
}

export function puntosDeRuta(cantidad) {
  if (!Number.isInteger(cantidad) || cantidad < 1) return [];
  if (cantidad === 1) return [{ x: .47, y: .745 }];
  let bajo = 0, alto = 1;
  for (let i = 0; i < 40; i++) {
    const medio = (bajo + alto) / 2;
    if (repartir(medio).length >= cantidad) bajo = medio; else alto = medio;
  }
  const nodos = repartir(bajo).slice(0, cantidad);
  // Con más nodos de los que caben, el último queda al final del camino.
  nodos[cantidad - 1] = pasos.at(-1);
  return nodos;
}

// Traza el sendero pintado como una curva suave por sus puntos de paso (Catmull-Rom → Bézier).
export function svgDeRuta(puntos) {
  if (puntos.length < 2) return "";
  const p = trazado.map(([x, y]) => [x * 1000, y * 667]);
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], f = p[Math.min(p.length - 1, i + 2)];
    const c1 = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], c2 = [c[0] - (f[0] - b[0]) / 6, c[1] - (f[1] - b[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`;
  }
  return d;
}

// Conserva el orden y los nombres del material, sin ocultar temas pendientes.
export function agruparParadas(grupos, paradas) {
  const porId = new Map(paradas.map(parada => [parada.id, parada]));
  return grupos.map(grupo => ({ titulo: grupo.titulo,
    paradas: grupo.temaIds.map(id => porId.get(id)).filter(Boolean) }));
}

// ---- Mapa global de la materia: ilustración assets/escenarios/mapa-materia.webp (3:2) ----
// Camino pintado, de la esquina inferior izquierda a la entrada del refugio del dragón, en fracciones del lienzo.
export const rutaMateria = [
  [.027, .949], [.051, .918], [.077, .895], [.143, .872], [.208, .866], [.262, .855], [.322, .818], [.363, .784], [.443, .772],
  [.522, .762], [.564, .719], [.552, .686], [.517, .629], [.455, .601], [.403, .585], [.372, .552], [.379, .523], [.42, .502],
  [.486, .493], [.559, .501], [.638, .493], [.67, .465], [.667, .447], [.627, .426], [.56, .399], [.512, .382], [.504, .362],
  [.515, .346], [.571, .326], [.651, .321], [.71, .3], [.755, .26], [.806, .242], [.836, .213], [.839, .177], [.861, .172], [.898, .171]
];
// Los seis pueblos pintados junto al camino, en el orden del recorrido.
const aldeas = [[.208, .866], [.564, .719], [.379, .523], [.667, .447], [.504, .362], [.806, .242]];
// Qué pueblos ocupan los parciales según cuántos haya, repartidos a lo largo del camino.
const reparto = { 0: [], 1: [2], 2: [1, 4], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };

// Con más pueblos de los pintados se reparten a distancias iguales sobre el camino.
function porLongitud(cantidad) {
  const tramos = rutaMateria.slice(1).map(([x, y], i) => Math.hypot((x - rutaMateria[i][0]) * 1536, (y - rutaMateria[i][1]) * 1024));
  const largo = tramos.reduce((suma, tramo) => suma + tramo, 0);
  return Array.from({ length: cantidad }, (_, k) => {
    let falta = (k + .5) / (cantidad + .5) * largo;
    for (let i = 0; i < tramos.length; i++) {
      if (falta <= tramos[i]) {
        const f = falta / tramos[i];
        return [rutaMateria[i][0] + (rutaMateria[i + 1][0] - rutaMateria[i][0]) * f, rutaMateria[i][1] + (rutaMateria[i + 1][1] - rutaMateria[i][1]) * f];
      }
      falta -= tramos[i];
    }
    return rutaMateria.at(-1);
  });
}

// Un punto por parcial y, al final, el refugio del dragón.
export function puntosMateria(cantidadParciales) {
  if (!Number.isInteger(cantidadParciales) || cantidadParciales < 0) return [];
  const pueblos = cantidadParciales <= 6 ? reparto[cantidadParciales].map(i => aldeas[i]) : porLongitud(cantidadParciales);
  return [...pueblos, rutaMateria.at(-1)].map(([x, y]) => ({ x, y }));
}
