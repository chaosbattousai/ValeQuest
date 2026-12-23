// Candados de los jefes: el Gólem completo pide las misiones del parcial y el Dragón pide el Gólem completo de cada parcial.
// Las misiones y los parciales siguen en cualquier orden. Un intento sin `temasElegidos` es un Gólem completo (así son todos los antiguos).
import { resultadoJefe } from "./boss-rules.mjs";
export { oroPorTema } from "./rewards.mjs";

export const golemCompletoVencido = (simulacros, capituloId) => (simulacros ?? []).some(intento =>
  intento.combate && intento.seleccion?.includes(capituloId) && intento.temasElegidos === undefined && resultadoJefe(intento).victoria);

// Quien ya ganó un Dragón de la materia puede volver a desafiarlo, aunque le falten gólems: lo ya ganado se respeta.
export const dragonVencido = (simulacros, materiaId, materiaDe = intento => intento.materiaId) => (simulacros ?? []).some(intento =>
  intento.tipo === "dragon" && materiaDe(intento) === materiaId && resultadoJefe(intento).victoria);

export const misionesPendientes = (capitulo, superado) => capitulo.temas.filter(tema => !superado(tema.id)).map(({ id, nombre }) => ({ id, nombre }));

export function estadoGolem(capitulo, superado, simulacros) {
  const pendientes = misionesPendientes(capitulo, superado);
  const vencido = golemCompletoVencido(simulacros, capitulo.id);
  return { puede: capitulo.temas.length > 0 && (pendientes.length === 0 || vencido), vencido, pendientes };
}

// Temas que se pueden elegir para el Gólem de temas elegidos: misión superada y con preguntas aptas.
export const temasElegibles = (capitulo, superado) => capitulo.temas.filter(tema =>
  superado(tema.id) && tema.preguntas.some(pregunta => pregunta.aptaParaSimulacro !== false)).map(({ id, nombre }) => ({ id, nombre }));

export function estadoDragon(materia, simulacros, materiaDe) {
  const faltan = materia.capitulos.filter(({ id }) => !golemCompletoVencido(simulacros, id)).map(({ id }) => id);
  const puede = (materia.capitulos.length > 0 && faltan.length === 0) || dragonVencido(simulacros, materia.id, materiaDe);
  return { puede, faltan };
}
