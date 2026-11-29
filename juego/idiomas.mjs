/** Lectura de traducciones opcionales sin modificar las claves ni los datos originales. */
export function traduccion(registro, idioma = 'es') {
  const valor = registro?.traducciones?.[idioma];
  return valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : null;
}

/** Las políticas se definen por capítulo y actividad; una evaluación es cerrada por defecto. */
export function permiteTraduccion(capitulo, actividad, idioma = 'es') {
  const politica = capitulo?.asistenciaIdiomas?.[idioma];
  if (!politica || typeof politica !== 'object') return false;
  return politica[actividad] === true;
}

/** Las opciones traducidas se indexan por el ID original, nunca por su posición barajada. */
export function textoOpcion(pregunta, opcionId, idioma = 'es') {
  const texto = traduccion(pregunta, idioma)?.opciones?.[opcionId];
  return typeof texto === 'string' && texto.trim() ? texto : null;
}
