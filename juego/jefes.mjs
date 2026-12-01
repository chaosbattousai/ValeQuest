export const configuracionJefe = {
  minimoPorTema: 3, maximoRefuerzos: 6, victoria: 0.8,
  estrellas: [0.8, 0.95], minimoTema: 0.8,
  fases: ["Romper la armadura", "Encontrar sus debilidades", "Destruir el núcleo"]
};

export function elegirPreguntasTema(banco, anteriores, tipoBuscado, minimo = configuracionJefe.minimoPorTema) {
  return [...new Map(banco.filter(p => p.aptaParaSimulacro !== false).map(p => [p.id, p])).values()]
    .sort((a, b) => Number(anteriores.has(a.id)) - Number(anteriores.has(b.id))
      || Number(b.tipo === tipoBuscado) - Number(a.tipo === tipoBuscado)).slice(0, minimo);
}

export function seleccionarJefe(capitulo, barajar, preparar, config = configuracionJefe) {
  const preguntas = [], insuficientes = [];
  for (const tema of barajar([...capitulo.temas])) {
    const banco = barajar(tema.preguntas.filter(p => p.aptaParaSimulacro !== false));
    const unicas = [...new Map(banco.map(p => [p.id, p])).values()];
    if (unicas.length < config.minimoPorTema) insuficientes.push({ temaId: tema.id, disponibles: unicas.length });
    const seleccion = [], niveles = ["comprension", "aplicacion", "dominio"];
    for (const nivel of niveles) {
      const p = unicas.find(p => p.nivelPedagogico === nivel && !seleccion.includes(p));
      if (p) seleccion.push(p);
    }
    for (const p of unicas) if (seleccion.length < config.minimoPorTema && !seleccion.includes(p)) seleccion.push(p);
    for (const p of seleccion.slice(0, config.minimoPorTema)) preguntas.push(preparar(p, tema));
  }
  const mezcla = barajar(preguntas);
  const nivel = new Map(capitulo.temas.flatMap(t => t.preguntas.map(p => [p.id, p.nivelPedagogico])));
  const orden = { comprension: 0, aplicacion: 1, dominio: 2 };
  mezcla.sort((a, b) => (orden[nivel.get(a.id)] ?? 1) - (orden[nivel.get(b.id)] ?? 1));
  return { preguntas: mezcla, insuficientes };
}

export function programarRefuerzo(intento, tema, preparar, barajar, config = configuracionJefe) {
  if (intento.preguntas.filter(p => p.refuerzo).length >= config.maximoRefuerzos) return false;
  const usados = new Set(intento.preguntas.map(p => p.id));
  const candidata = barajar(tema.preguntas.filter(p => p.aptaParaSimulacro !== false && !usados.has(p.id)))[0];
  if (!candidata) return false;
  const ficha = preparar(candidata, tema);
  ficha.refuerzo = true;
  intento.preguntas.push(ficha);
  return true;
}

// La protección llega a cero justo cuando los aciertos iniciales bastan para vencer.
export function proteccionJefe(intento, config = configuracionJefe) {
  const originales = intento.preguntas.filter(p => !p.refuerzo);
  const total = Math.max(1, Math.ceil(originales.length * config.victoria - 1e-9));
  return { total, restante: Math.max(0, total - originales.filter(p => p.correcta).length) };
}

export function resultadoJefe(intento, config = configuracionJefe) {
  const originales = intento.preguntas.filter(p => !p.refuerzo);
  const correctas = originales.filter(p => p.correcta).length;
  const proporcion = originales.length ? correctas / originales.length : 0;
  const porTema = [...new Set(originales.map(p => p.temaId))].map(id => {
    const fichas = originales.filter(p => p.temaId === id);
    return { id, total: fichas.length, correctas: fichas.filter(p => p.correcta).length };
  });
  const victoria = proporcion >= config.victoria && intento.indice === intento.preguntas.length;
  const completo = !(intento.insuficientes?.length);
  const estrellas = !victoria ? 0 : proporcion < config.estrellas[0] ? 1
    : proporcion >= config.estrellas[1] && completo && porTema.every(t => t.correctas / t.total >= config.minimoTema) ? 3 : 2;
  return { correctas, total: originales.length, proporcion, porTema, victoria, estrellas,
    refuerzosCorrectos: intento.preguntas.filter(p => p.refuerzo && p.correcta).length };
}
