export const configuracionJefe = {
  minimoPorTema: 3, maximoPreguntas: 60, maximoRefuerzos: 6, victoria: 0.8,
  dosEstrellas: 0.9, tresEstrellas: 0.95, minimoTema: 0.8,
  fases: ["Romper la armadura", "Encontrar sus debilidades", "Destruir el núcleo"]
};

// Cada tema aporta una pregunta antes de pasar a la siguiente ronda.
export function repartirPreguntas(grupos, limite) {
  const preguntas = [];
  const rondas = Math.max(0, ...grupos.map(grupo => grupo.length));
  for (let ronda = 0; ronda < rondas && preguntas.length < limite; ronda++) {
    preguntas.push(...grupos.flatMap(grupo => grupo[ronda] ? [grupo[ronda]] : []).slice(0, limite - preguntas.length));
  }
  return preguntas;
}

// Dragón: el tope de preguntas se mantiene (60), pero nunca deja un tema sin evaluar. Cada ronda toma una pregunta de cada tema,
// así que con un tope menor que el número de temas se sube al número de temas.
// `gruposPorCapitulo`: por parcial, una lista de temas y, por tema, sus fichas elegidas (cada ficha lleva `temaId`).
export function repartirDragon(gruposPorCapitulo, config = configuracionJefe) {
  const grupos = repartirPreguntas(gruposPorCapitulo, Infinity).filter(grupo => grupo.length);
  const limite = Math.max(config.maximoPreguntas, grupos.length);
  const preguntas = repartirPreguntas(grupos, limite);
  return { preguntas, temas: grupos.length, cubiertos: new Set(preguntas.map(p => p.temaId)).size, limite,
    reducida: preguntas.length < grupos.reduce((total, grupo) => total + grupo.length, 0) };
}

export function elegirPreguntasTema(banco, anteriores, tipoBuscado, minimo = configuracionJefe.minimoPorTema) {
  return [...new Map(banco.filter(p => p.aptaParaSimulacro !== false).map(p => [p.id, p])).values()]
    .sort((a, b) => Number(anteriores.has(a.id)) - Number(anteriores.has(b.id))
      || Number(b.tipo === tipoBuscado) - Number(a.tipo === tipoBuscado)).slice(0, minimo);
}

export function seleccionarJefe(capitulo, barajar, preparar, config = configuracionJefe) {
  const grupos = [], insuficientes = [];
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
    grupos.push(seleccion.slice(0, config.minimoPorTema).map(p => preparar(p, tema)));
  }
  const maximo = config.maximoPreguntas ?? configuracionJefe.maximoPreguntas;
  const limite = Math.max(maximo - config.maximoRefuerzos, Math.min(grupos.length, maximo));
  const preguntas = repartirPreguntas(grupos, limite);
  const coberturaReducida = preguntas.length < grupos.reduce((total, grupo) => total + grupo.length, 0);
  const mezcla = barajar(preguntas);
  const nivel = new Map(capitulo.temas.flatMap(t => t.preguntas.map(p => [p.id, p.nivelPedagogico])));
  const orden = { comprension: 0, aplicacion: 1, dominio: 2 };
  mezcla.sort((a, b) => (orden[nivel.get(a.id)] ?? 1) - (orden[nivel.get(b.id)] ?? 1));
  return { preguntas: mezcla, insuficientes, coberturaReducida };
}

export function programarRefuerzo(intento, tema, preparar, barajar, config = configuracionJefe) {
  if (intento.preguntas.length >= (config.maximoPreguntas ?? configuracionJefe.maximoPreguntas)
    || intento.preguntas.filter(p => p.refuerzo).length >= config.maximoRefuerzos) return false;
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
  const total = Math.max(1, Math.ceil((intento.previstas ?? originales.length) * config.victoria - 1e-9));
  return { total, restante: Math.max(0, total - originales.filter(p => p.correcta).length) };
}

// Corazones: los errores que aún permiten ganar, más uno. Se cae justo cuando la victoria ya es imposible.
// Las preguntas de refuerzo no cuestan corazones: equivocarse al reforzar es parte de aprender.
export function vidasIniciales(preguntas, config = configuracionJefe) {
  const total = preguntas.filter(p => !p.refuerzo).length;
  return total - Math.ceil(total * config.victoria - 1e-9) + 1;
}

export const vidasRestantes = intento => Math.max(0,
  intento.vidas - intento.preguntas.filter(p => !p.refuerzo && p.correcta === false).length);

// Al caer se conservan solo las preguntas respondidas, como exige el guardado, y cuántas había previstas.
export function cerrarPorCaida(intento) {
  intento.caido = true;
  intento.previstas = intento.preguntas.filter(p => !p.refuerzo).length;
  intento.preguntas = intento.preguntas.slice(0, intento.indice);
}

// Con la vida del jefe en 0 ya hay al menos 80 % de aciertos: los corazones alcanzan, así que la victoria no se puede perder.
export const victoriaAsegurada = intento => intento.vidas > 0 && !intento.caido && proteccionJefe(intento).restante === 0;

// Terminar el combate al asegurar la victoria: igual que al caer, se conservan solo las respondidas y cuántas había previstas.
export function cerrarPorVictoria(intento) {
  intento.anticipado = true;
  intento.previstas = intento.preguntas.filter(p => !p.refuerzo).length;
  intento.preguntas = intento.preguntas.slice(0, intento.indice);
}

export function resultadoJefe(intento, config = configuracionJefe) {
  const originales = intento.preguntas.filter(p => !p.refuerzo);
  const correctas = originales.filter(p => p.correcta).length;
  const total = intento.previstas ?? originales.length;
  const proporcion = total ? correctas / total : 0;
  const porTema = [...new Set(originales.map(p => p.temaId))].map(id => {
    const fichas = originales.filter(p => p.temaId === id);
    return { id, total: fichas.length, correctas: fichas.filter(p => p.correcta).length };
  });
  const victoria = !intento.caido && proporcion >= config.victoria && intento.indice === intento.preguntas.length;
  const completo = !(intento.insuficientes?.length || intento.coberturaReducida);
  const dosEstrellas = intento.reglasEstrellas === 2 ? config.dosEstrellas : config.victoria;
  const estrellas = !victoria ? 0 : proporcion < dosEstrellas ? 1
    : proporcion >= config.tresEstrellas && completo && porTema.every(t => t.correctas / t.total >= config.minimoTema) ? 3 : 2;
  return { correctas, total, proporcion, porTema, victoria, estrellas,
    refuerzosCorrectos: intento.preguntas.filter(p => p.refuerzo && p.correcta).length };
}
