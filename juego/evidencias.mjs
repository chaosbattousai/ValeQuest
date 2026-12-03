export function evidenciasDe(datos, temas, { historial = false } = {}) {
  const resultado = new Map();
  for (const [id, entrada] of temas) {
    const bancoTema = new Map(entrada.tema.preguntas.map(p => [p.id, p]));
    const intentos = [datos.misiones[id], ...(datos.historial[id] ?? [])].filter(Boolean);
    for (const intento of intentos) {
      const fichas = [...Object.entries(intento.preguntas),
        ...[...(intento.refuerzosAnteriores ?? []), intento.refuerzo].filter(Boolean).flatMap(r => r.ejercicios.map(ej => [ej.preguntaId, ej.ficha]))];
      for (const [preguntaId, ficha] of fichas) {
        const primera = ficha.revisiones[0];
        if (!primera || !bancoTema.has(preguntaId)) continue;
        const clave = historial ? `${preguntaId}:${primera.momento}` : preguntaId;
        const previa = resultado.get(clave);
        if (!previa || primera.momento > previa.momento) resultado.set(clave, {
          ...primera, preguntaId, temaId: id, conceptoId: bancoTema.get(preguntaId).conceptoId, materiaId: entrada.materia.id
        });
      }
    }
  }
  for (const intento of datos.simulacros ?? []) {
    for (const ficha of intento.preguntas) {
      const fecha = Date.parse(ficha.fecha ?? intento.fecha);
      const entrada = temas.get(ficha.temaId);
      const modulo = entrada?.capitulo ?? entrada?.modulo;
      const pregunta = modulo?.id === ficha.capituloId ? entrada.tema.preguntas.find(p => p.id === ficha.id) : null;
      const clave = historial ? `${ficha.id}:${fecha}` : ficha.id;
      if (!entrada || !pregunta || !fecha || (resultado.get(clave)?.momento ?? 0) >= fecha) continue;
      resultado.set(clave, { preguntaId: ficha.id, temaId: ficha.temaId, conceptoId: pregunta.conceptoId,
        materiaId: entrada.materia.id, estado: ficha.correcta ? "correcta" : "incorrecta", ayudas: [], momento: fecha });
    }
  }
  return [...resultado.values()];
}
