// Qué ayudas de «Ver regla o tabla» aportan algo distinto a «Explícame el concepto».
const palabras = html => new Set(String(html ?? "").replace(/<[^>]+>/g, " ").toLowerCase()
  .split(/[^\p{L}\p{N}]+/u).filter(palabra => palabra.length > 3));

// Una ayuda repite la lección cuando casi todas sus palabras ya están en la explicación del tema.
export function repiteLeccion(ayuda, tema, umbral = 0.95) {
  const propias = palabras(ayuda.html);
  if (!propias.size) return false;
  const leccion = palabras(`${tema.explicacionHtml ?? ""} ${tema.ejemploHtml ?? ""}`);
  let comunes = 0;
  for (const palabra of propias) if (leccion.has(palabra)) comunes++;
  return comunes / propias.size >= umbral;
}

// Ayudas de reglas y tablas de la pregunta (o del tema). El glosario ya vive en los popups.
export function ayudasUtiles(modulo, tema, pregunta) {
  const ids = [...new Set(pregunta?.ayudas ?? tema.ayudas ?? [])];
  return ids.filter(id => {
    const ayuda = modulo.ayudas[id];
    return ayuda && ayuda.tipo !== "glosario" && !repiteLeccion(ayuda, tema);
  });
}
