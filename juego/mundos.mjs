// Apariencia de cada mundo en el Inicio. Un mundo sin entrada usa la del primero (Sociales).
// Reutiliza los paisajes ya empaquetados con recortes distintos; un mundo con arte propio solo añade su entrada aquí.
const icono = {
  castillo: `<path d="M12 61V34l10-8 8 8V20l9-8 9 8v9l8-6 7 6v32H12Z"/><path d="M7 61h58M19 61V39h10v22m13-34h8v8h-8m8 26V43h8v18M36 61V46h8v15"/>`,
  libro: `<path d="M10 17c9-3 19-2 26 4v36c-7-6-17-7-26-4Z"/><path d="M62 17c-9-3-19-2-26 4v36c7-6 17-7 26-4Z"/><path d="M17 27c5-1 9 0 13 2M17 36c5-1 9 0 13 2M55 27c-5-1-9 0-13 2M55 36c-5-1-9 0-13 2" fill="none"/>`,
  mundo: `<circle cx="36" cy="36" r="25"/><path d="M11 36h50M36 11c-12 13-12 37 0 50M36 11c12 13 12 37 0 50M17 22c12 5 26 5 38 0M17 50c12-5 26-5 38 0" fill="none"/>`,
  frasco: `<path d="M28 10h16M31 10v18L14 56c-2 4 0 7 5 7h34c5 0 7-3 5-7L41 28V10"/><path d="M22 46h28" fill="none"/><circle cx="33" cy="54" r="2.5"/><circle cx="42" cy="50" r="2"/>`
};
const mundos = {
  sociales: { arte: "var(--escenario)", posicion: "center 38%", tamano: "cover", lema: "Historia y sociedad", icono: icono.castillo },
  lenguaje: { arte: "var(--escenario-biblioteca)", posicion: "center 55%", tamano: "cover", lema: "Palabras y lecturas", icono: icono.libro },
  ingles: { arte: "var(--escenario-global)", posicion: "96% 22%", tamano: "230%", lema: "Un idioma, muchos lugares", icono: icono.mundo },
  science: { arte: "var(--mapa-sociales)", posicion: "82% 72%", tamano: "260%", lema: "Ciencia en acción", icono: icono.frasco }
};

export function mundoVisual(id) {
  const { arte, posicion, tamano, lema, icono: dibujo } = mundos[id] ?? mundos.sociales;
  return { estilo: `--mundo-arte:${arte};--mundo-pos:${posicion};--mundo-tamano:${tamano}`, lema, dibujo };
}
