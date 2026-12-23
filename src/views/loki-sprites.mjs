export function normalizarSprites(recursos) {
  const states = Object.fromEntries(Object.entries(recursos.states).map(([nombre, pose]) => [
    nombre, typeof pose === "string" ? { src: pose } : { ...pose }
  ]));
  const reposo = states[recursos.fallback ?? "idle"] ?? states.idle;
  if (!reposo?.src) throw new Error("Falta la pose de reposo de Loki.");
  if (!states.blink) states.blink = { ...reposo };
  return {
    ...recursos,
    width: recursos.width ?? recursos.canvas?.width,
    height: recursos.height ?? recursos.canvas?.height,
    states
  };
}
