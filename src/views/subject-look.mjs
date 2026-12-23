// Draws the look of a subject on its card. Which icon and scene it uses is in the database.
const icons = {
  castle: `<path d="M12 61V34l10-8 8 8V20l9-8 9 8v9l8-6 7 6v32H12Z"/><path d="M7 61h58M19 61V39h10v22m13-34h8v8h-8m8 26V43h8v18M36 61V46h8v15"/>`,
  book: `<path d="M10 17c9-3 19-2 26 4v36c-7-6-17-7-26-4Z"/><path d="M62 17c-9-3-19-2-26 4v36c7-6 17-7 26-4Z"/><path d="M17 27c5-1 9 0 13 2M17 36c5-1 9 0 13 2M55 27c-5-1-9 0-13 2M55 36c-5-1-9 0-13 2" fill="none"/>`,
  globe: `<circle cx="36" cy="36" r="25"/><path d="M11 36h50M36 11c-12 13-12 37 0 50M36 11c12 13 12 37 0 50M17 22c12 5 26 5 38 0M17 50c12-5 26-5 38 0" fill="none"/>`,
  flask: `<path d="M28 10h16M31 10v18L14 56c-2 4 0 7 5 7h34c5 0 7-3 5-7L41 28V10"/><path d="M22 46h28" fill="none"/><circle cx="33" cy="54" r="2.5"/><circle cx="42" cy="50" r="2"/>`
};
// Landscapes the page already carries.
const scenes = { path: "--escenario", library: "--escenario-biblioteca", refuge: "--escenario-global", valley: "--mapa-sociales" };

export const subjectLook = ({ motto, icon, scene, x, y, zoom }) => ({
  style: `--mundo-arte:var(${scenes[scene]});--mundo-pos:${x}% ${y}%;--mundo-tamano:${zoom ? `${zoom}%` : "cover"}`, motto: motto ?? "", drawing: icons[icon] });
