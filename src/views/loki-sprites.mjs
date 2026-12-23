export function normalizeSprites(resources) {
  const states = Object.fromEntries(Object.entries(resources.states).map(([name, pose]) => [
    name, typeof pose === "string" ? { src: pose } : { ...pose }
  ]));
  const rest = states[resources.fallback ?? "idle"] ?? states.idle;
  if (!rest?.src) throw new Error("Falta la pose de reposo de Loki.");
  if (!states.blink) states.blink = { ...rest };
  return {
    ...resources,
    width: resources.width ?? resources.canvas?.width,
    height: resources.height ?? resources.canvas?.height,
    states
  };
}
