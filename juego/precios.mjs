// Precios de la tienda que fija el adulto. Lógica pura: guardar y pintar viven en otros módulos.
export const PRECIO_MAX = 1000000;

export const precioValido = n => Number.isInteger(n) && n >= 1 && n <= PRECIO_MAX;

// Convierte una cantidad de cobre, plata (×10) u oro (×100) a cobre; `null` si no es un precio válido.
export function aCobre(cantidad, unidad) {
  if (typeof cantidad !== "number") return null;
  const cobre = cantidad * unidad;
  return precioValido(cobre) ? cobre : null;
}

// Copia del catálogo con el precio del adulto cuando existe y es válido. Ignora el resto sin romper nada.
export function aplicarPrecios(catalogo, filas) {
  const ajustes = new Map();
  if (Array.isArray(filas)) {
    for (const fila of filas) if (fila && typeof fila.id === "string" && precioValido(fila.precio)) ajustes.set(fila.id, fila.precio);
  }
  return catalogo.map(articulo => ajustes.has(articulo.id) ? { ...articulo, precio: ajustes.get(articulo.id) } : articulo);
}

// `editados`: id → precio nuevo, o `null` para restablecer. Devuelve qué guardar y qué borrar.
export function cambiosDePrecios(catalogo, ajustes, editados) {
  const originales = new Map(catalogo.map(articulo => [articulo.id, articulo.precio]));
  const guardar = [];
  const borrar = [];
  for (const [id, nuevo] of editados) {
    if (!originales.has(id)) continue;
    if (nuevo === null) {
      if (ajustes.has(id)) borrar.push(id);
    } else if (precioValido(nuevo)) {
      if (nuevo === originales.get(id)) { if (ajustes.has(id)) borrar.push(id); }
      else if (ajustes.get(id) !== nuevo) guardar.push({ id, precio: nuevo });
    }
  }
  return { guardar, borrar };
}

// Mismo precio para todos los artículos en venta de una categoría (ranura).
export function fijarCategoria(catalogo, ranura, precio) {
  const nuevos = new Map();
  if (!precioValido(precio)) return nuevos;
  for (const articulo of catalogo) if (articulo.ranura === ranura && articulo.en_venta) nuevos.set(articulo.id, precio);
  return nuevos;
}

// Filtro `in.(...)` de PostgREST solo con ids seguros ([a-z0-9-]); `null` si no queda ninguno.
export function filtroIdsSeguros(ids) {
  const seguros = Array.isArray(ids) ? ids.filter(id => typeof id === "string" && /^[a-z0-9-]+$/u.test(id)) : [];
  return seguros.length ? `in.(${seguros.join(",")})` : null;
}
