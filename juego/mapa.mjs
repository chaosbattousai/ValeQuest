const trazado = [
  [.095, .875], [.13, .83], [.245, .765], [.36, .695], [.48, .655], [.56, .625],
  [.605, .575], [.595, .52], [.625, .475], [.67, .435], [.715, .405], [.765, .365],
  [.79, .325], [.755, .3], [.69, .292], [.62, .29], [.55, .302], [.485, .33],
  [.42, .375], [.365, .43], [.335, .475], [.365, .52], [.43, .55], [.51, .575],
  [.595, .585], [.675, .545], [.735, .495], [.775, .44], [.81, .38], [.84, .315],
  [.82, .245]
];

export function puntosDeRuta(cantidad) {
  if (!Number.isInteger(cantidad) || cantidad < 1) return [];
  if (cantidad === 1) return [{ x: .48, y: .63 }];

  const longitudes = [];
  let total = 0;
  for (let i = 1; i < trazado.length; i++) {
    const [x1, y1] = trazado[i - 1];
    const [x2, y2] = trazado[i];
    const largo = Math.hypot(x2 - x1, y2 - y1);
    longitudes.push(largo);
    total += largo;
  }

  return Array.from({ length: cantidad }, (_, indice) => {
    const objetivo = total * indice / (cantidad - 1);
    let acumulado = 0;
    for (let tramo = 0; tramo < longitudes.length; tramo++) {
      const largo = longitudes[tramo];
      if (acumulado + largo >= objetivo || tramo === longitudes.length - 1) {
        const proporcion = largo ? (objetivo - acumulado) / largo : 0;
        const [x1, y1] = trazado[tramo];
        const [x2, y2] = trazado[tramo + 1];
        return { x: x1 + (x2 - x1) * proporcion, y: y1 + (y2 - y1) * proporcion };
      }
      acumulado += largo;
    }
    return { x: .94, y: .18 };
  });
}

export function svgDeRuta(puntos) {
  if (!puntos.length) return "";
  return puntos.map(({ x, y }, indice) => `${indice ? "L" : "M"}${(x * 1000).toFixed(1)},${(y * 667).toFixed(1)}`).join(" ");
}

// Conserva el orden y los nombres del material, sin ocultar temas pendientes.
export function agruparParadas(grupos, paradas) {
  const porId = new Map(paradas.map(parada => [parada.id, parada]));
  return grupos.map(grupo => ({ titulo: grupo.titulo,
    paradas: grupo.temaIds.map(id => porId.get(id)).filter(Boolean) }));
}
