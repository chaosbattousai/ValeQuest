export function barajar(lista, azar = Math.random) {
  const copia = [...lista];
  for (let indice = copia.length - 1; indice > 0; indice--) {
    const siguiente = Math.floor(azar() * (indice + 1));
    [copia[indice], copia[siguiente]] = [copia[siguiente], copia[indice]];
  }
  return copia;
}

export function normalizarTexto(valor, ignorarTildes = false) {
  const texto = valor.normalize("NFC").toLocaleLowerCase("es")
    .replace(/[’‘'"“”«»]/gu, "").trim().replace(/\s+/gu, " ").replace(/\s*[.!?¿¡]+$/gu, "")
    .replace(/(?<=\d),(?=\d)/gu, ".");
  return ignorarTildes
    ? texto.normalize("NFD").replace(/\u0301/gu, "").normalize("NFC")
    : texto;
}

export function evaluar(pregunta, borrador) {
  const { tipo, respuesta, opciones, elementos } = pregunta;
  if (tipo === "escrita") {
    const valor = typeof borrador === "string" ? normalizarTexto(borrador, respuesta.ignorarTildes) : "";
    if (!valor) return { estado: "vacia" };
    return resultado(respuesta.aceptadas.some(opcion => normalizarTexto(opcion, respuesta.ignorarTildes) === valor));
  }
  if (tipo === "opcion-multiple") {
    if (!opciones.some(opcion => opcion.id === borrador)) return { estado: "vacia" };
    return resultado(borrador === respuesta.opcionId);
  }
  if (tipo === "seleccion-multiple") {
    if (!Array.isArray(borrador) || borrador.length === 0) return { estado: "vacia" };
    const elegidas = new Set(borrador);
    return resultado(elegidas.size === respuesta.opcionesIds.length && respuesta.opcionesIds.every(id => elegidas.has(id)));
  }
  if (tipo === "verdadero-falso") {
    if (typeof borrador !== "boolean") return { estado: "vacia" };
    return resultado(borrador === respuesta.valor);
  }
  if (tipo === "ordenar") {
    if (!Array.isArray(borrador) || borrador.length === 0) return { estado: "vacia" };
    if (borrador.length < elementos.length) return { estado: "incompleta" };
    return resultado(respuesta.orden.length === borrador.length && respuesta.orden.every((id, i) => id === borrador[i]));
  }
  if (tipo === "unir" || tipo === "clasificar") {
    const validas = new Set(opciones.map(({ id }) => id));
    const filasRespondidas = elementos.filter(({ id }) => validas.has(borrador?.[id]));
    if (filasRespondidas.length === 0) return { estado: "vacia" };
    if (filasRespondidas.length < elementos.length) return { estado: "incompleta" };
    const filas = Object.fromEntries(elementos.map(({ id }) => [id, borrador[id] === respuesta.asignaciones[id]]));
    return { ...resultado(Object.values(filas).every(Boolean)), filas };
  }
  throw new Error(`Tipo de ejercicio desconocido: ${tipo}`);
}

function resultado(correcta) {
  return { estado: correcta ? "correcta" : "incorrecta" };
}

// Preguntas con varias respuestas válidas: `respuesta.complementos` = [{ respuestas: [...], nota }]. Al acertar con una de
// ellas se muestra su nota («Correcto: laica y obligatoria. ¡También era gratuita!») en lugar de la explicación general.
export function complementoDe(pregunta, borrador) {
  const { respuesta } = pregunta;
  if (pregunta.tipo !== "escrita" || !Array.isArray(respuesta.complementos) || typeof borrador !== "string") return null;
  const valor = normalizarTexto(borrador, respuesta.ignorarTildes);
  return respuesta.complementos.find(c => c.respuestas.some(r => normalizarTexto(r, respuesta.ignorarTildes) === valor))?.nota ?? null;
}

export function secuenciaDeOpciones(pregunta, azar = Math.random) {
  const { tipo, elementos, opciones, respuesta } = pregunta;
  const orden = { opciones: [], elementos: [] };
  if (opciones) orden.opciones = barajar(opciones.map(({ id }) => id), azar);
  if (elementos) orden.elementos = barajar(elementos.map(({ id }) => id), azar);
  if (tipo === "ordenar" && orden.elementos.every((id, i) => respuesta.orden[i] === id)) {
    orden.elementos.reverse();
  }
  return orden;
}

export function solucion(pregunta) {
  const { tipo, respuesta } = pregunta;
  const opcion = id => pregunta.opciones.find(candidata => candidata.id === id).texto;
  switch (tipo) {
    case "opcion-multiple":
      return [opcion(respuesta.opcionId)];
    case "seleccion-multiple":
      return respuesta.opcionesIds.map(opcion);
    case "verdadero-falso":
      return [respuesta.valor ? "Verdadero" : "Falso"];
    case "escrita":
      return [respuesta.aceptadas[0]];
    case "ordenar":
      return respuesta.orden.map((id, i) => `${i + 1}. ${pregunta.elementos.find(ficha => ficha.id === id).texto}`);
    default:
      return pregunta.elementos.map(({ id, texto }) => `${texto} → ${opcion(respuesta.asignaciones[id])}`);
  }
}
