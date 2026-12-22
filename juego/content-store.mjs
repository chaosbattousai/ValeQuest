// The content being played, set once at start by the entry module: { catalogo, capitulos }.
let content = null;
export const setContent = next => { content = next; };
export const currentContent = () => content;
