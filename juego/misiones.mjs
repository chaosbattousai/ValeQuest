import { askable } from "./content-model.mjs";
import { barajar, evaluar, secuenciaDeOpciones } from "./ejercicios.mjs";
import { currentRules, neededFor, originalRules, validPassPercent } from "./game-rules.mjs";

const formatos = ["opcion-multiple", "seleccion-multiple", "verdadero-falso", "unir", "clasificar", "escrita", "ordenar"];
const etapas = ["leccion", "practica", "reto", "resumen", "refuerzo"];
const hour = 60 * 60 * 1000;
export const registro = valor => valor !== null && typeof valor === "object" && !Array.isArray(valor);
export const idIntento = () => Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)),
  numero => numero.toString(16).padStart(8, "0")).join("");

function crearFicha(pregunta, azar) {
  return { orden: secuenciaDeOpciones(pregunta, azar), borrador: null, revision: null,
    acertada: false, pistasVistas: 0, ayudas: [], ayudaEn: 0, revisiones: [] };
}

function elegir(candidatas, cantidad, conceptosVistos = new Set()) {
  const elegidas = [];
  const usadas = new Set();
  for (const pregunta of candidatas) {
    if (elegidas.length >= cantidad) break;
    if (conceptosVistos.has(pregunta.conceptoId)) continue;
    conceptosVistos.add(pregunta.conceptoId);
    elegidas.push(pregunta);
    usadas.add(pregunta.id);
  }
  elegidas.push(...candidatas.filter(pregunta => !usadas.has(pregunta.id)).slice(0, cantidad - elegidas.length));
  return elegidas;
}

export function crearMision(tema, anteriores = [], azar = Math.random, prioridades = []) {
  const candidatas = barajar(askable(tema), azar);
  const usadas = new Set(anteriores);
  const preferidas = candidatas.filter(pregunta => !usadas.has(pregunta.id));
  const porFormato = formatos.map(tipo => preferidas.find(pregunta => pregunta.tipo === tipo)).filter(Boolean);
  const cantidadPractica = Math.max(1, Math.min(tema.cantidadPreguntasMision ?? 8, candidatas.length) - 2);
  const prioritarias = prioridades.map(concepto => preferidas.find(pregunta => pregunta.conceptoId === concepto)).filter(Boolean);
  const practica = [...new Map([...prioritarias, ...porFormato].map(pregunta => [pregunta.id, pregunta])).values()].slice(0, cantidadPractica);
  const idsPractica = new Set(practica.map(pregunta => pregunta.id));
  const conceptos = new Set(practica.map(pregunta => pregunta.conceptoId));
  function seleccionar(cantidad) {
    const disponibles = candidatas.filter(pregunta => !idsPractica.has(pregunta.id));
    const frescas = elegir(disponibles.filter(pregunta => !usadas.has(pregunta.id)), cantidad, conceptos);
    const repetidas = elegir(disponibles.filter(pregunta => usadas.has(pregunta.id)), cantidad - frescas.length, conceptos);
    return [...frescas, ...repetidas];
  }
  practica.push(...seleccionar(cantidadPractica - practica.length));
  for (const pregunta of practica) idsPractica.add(pregunta.id);
  const reto = seleccionar(2);
  const porDificultad = (a, b) => a.dificultad - b.dificultad || formatos.indexOf(a.tipo) - formatos.indexOf(b.tipo);

  return {
    id: idIntento(),
    repaso: false,
    passPercent: currentRules().missionPassPercent, // the mission keeps the goal it started with
    fases: { practica: practica.sort(porDificultad).map(p => p.id), reto: reto.sort(porDificultad).map(p => p.id) },
    indices: { practica: 0, reto: 0 },
    etapa: "leccion",
    pausada: false,
    preguntas: Object.fromEntries([...practica, ...reto].map(pregunta => [pregunta.id, crearFicha(pregunta, azar)])),
    refuerzo: null,
    refuerzosAnteriores: [],
    ayudas: []
  };
}

export function anotarAyuda(destino, ayuda, ahora = Date.now()) {
  if (!destino.ayudas.includes(ayuda)) destino.ayudas.push(ayuda);
  if (Object.hasOwn(destino, "ayudaEn")) destino.ayudaEn = ahora;
}

export function registrarRevision(mision, pregunta, ficha, acierto, baseId, ahora = Date.now()) {
  const respuesta = ficha.borrador;
  const ayudas = [...ficha.ayudas];
  const anterior = ficha.revisiones.at(-1);
  ficha.revision = { ...acierto, respuesta };
  if (acierto.estado === "correcta") {
    if (!baseId && !ficha.revisiones.some(r => r.estado === "incorrecta") && !ayudas.includes("solucion")) {
      ficha.acertada = true;
    } else if (baseId && !anterior && ayudas.length === 0) {
      ficha.acertada = true;
      mision.preguntas[baseId].acertada = true;
    }
  }
  if (anterior?.estado !== acierto.estado || JSON.stringify(anterior.respuesta) !== JSON.stringify(respuesta)
    || JSON.stringify(anterior.ayudas) !== JSON.stringify(ayudas)) {
    ficha.revisiones.push({ ...ficha.revision, ayudas, momento: ahora });
  }
  if (acierto.estado === "incorrecta" && pregunta.mostrarSolucionAlFallar) anotarAyuda(ficha, "solucion", ahora);
}

export function pendientesDe(mision) {
  return [...mision.fases.practica, ...mision.fases.reto].filter(id => !mision.preguntas[id].acertada);
}

export function contarRespondidas(mision, ids = [...mision.fases.practica, ...mision.fases.reto]) {
  return ids.filter(id => {
    const ficha = mision.preguntas[id];
    return ficha.acertada || ficha.revisiones.length > 0;
  }).length;
}

export function resultadoMision(mision) {
  const total = mision.fases.practica.length + mision.fases.reto.length;
  const aciertos = total - pendientesDe(mision).length;
  const meta = neededFor(total, mision.passPercent ?? originalRules.missionPassPercent);
  return { total, respondidas: contarRespondidas(mision), aciertos, meta, superada: total > 0 && aciertos >= meta };
}

// Un repaso breve no sustituye a la misión completa. Los guardados antes de marcarse
// como repaso se reconocen por ser más cortos y de un solo concepto.
export function cuentaParaCampana(mision, tema) {
  if (typeof mision.repaso === "boolean") return !mision.repaso;
  const ids = [...mision.fases.practica, ...mision.fases.reto];
  const esperado = tema.cantidadPreguntasMisionLegada ?? Math.min(tema.cantidadPreguntasMision ?? 8, tema.preguntas.length);
  return ids.length >= esperado
    || new Set(ids.map(id => tema.preguntas.find(p => p.id === id)?.conceptoId)).size > 1;
}

export const temaSuperado = (tema, intentos) =>
  intentos.some(intento => cuentaParaCampana(intento, tema) && resultadoMision(intento).superada);

export function prepararRefuerzo(mision, banco, ahora = Date.now(), azar = Math.random, soloIds = null) {
  if (mision.refuerzo && !mision.refuerzo.finalizado) return mision.refuerzo;
  const pendiente = soloIds ? -1 : mision.refuerzosAnteriores.findIndex(ronda => !ronda.finalizado);
  if (pendiente >= 0) {
    const [ronda] = mision.refuerzosAnteriores.splice(pendiente, 1);
    if (mision.refuerzo) mision.refuerzosAnteriores.push(mision.refuerzo);
    mision.refuerzo = ronda;
    return ronda;
  }
  const vistos = new Map();
  const seguir = (id, ficha) => {
    const momento = Math.max(ficha.ayudaEn, ficha.revisiones.at(-1)?.momento ?? 0);
    if (momento) vistos.set(id, Math.max(vistos.get(id) ?? 0, momento));
  };
  for (const [id, ficha] of Object.entries(mision.preguntas)) seguir(id, ficha);
  for (const ronda of [...mision.refuerzosAnteriores, mision.refuerzo].filter(Boolean)) {
    for (const ejercicio of ronda.ejercicios) seguir(ejercicio.preguntaId, ejercicio.ficha);
  }

  const disponibles = askable({ preguntas: [...banco.values()] });
  const usadas = new Set();
  const ejercicios = [];
  for (const baseId of pendientesDe(mision).filter(id => !soloIds || soloIds.includes(id))) {
    const concepto = banco.get(baseId).conceptoId;
    const opciones = barajar(disponibles.filter(p => p.conceptoId === concepto
      && !usadas.has(p.id) && (!mision.preguntas[p.id]?.acertada)
      && (!vistos.has(p.id) || ahora - vistos.get(p.id) >= currentRules().retryAfterHours * hour)), azar);
    let pregunta = opciones.find(p => p.id !== baseId && !Object.hasOwn(mision.preguntas, p.id) && !vistos.has(p.id))
      ?? opciones.find(p => p.id !== baseId && !vistos.has(p.id))
      ?? opciones.find(p => p.id !== baseId)
      ?? opciones.find(p => p.id === baseId);
    // Si la misión ya abarca el banco entero, otra pregunta acertada sin ayuda
    // puede servir como comprobación, pero nunca se repite inmediatamente la fallada.
    if (!pregunta && disponibles.every(p => Object.hasOwn(mision.preguntas, p.id))) {
      pregunta = barajar(disponibles.filter(p => {
        const ficha = mision.preguntas[p.id];
        return p.id !== baseId && p.conceptoId === concepto && !usadas.has(p.id)
          && ficha?.acertada && ficha.ayudas.length === 0
          && ficha.revisiones.length > 0 && ficha.revisiones.every(r => r.estado === "correcta" && r.ayudas.length === 0);
      }), azar)[0];
    }
    if (!pregunta) continue;
    usadas.add(pregunta.id);
    ejercicios.push({ baseId, preguntaId: pregunta.id, ficha: crearFicha(pregunta, azar) });
  }
  if (ejercicios.length === 0) return null;
  if (mision.refuerzo) mision.refuerzosAnteriores.push(mision.refuerzo);
  mision.refuerzo = { id: idIntento(), ejercicios, indice: 0, finalizado: false };
  return mision.refuerzo;
}

function validarIds(ids, esperados) {
  return Array.isArray(ids) && ids.length === esperados.length &&
    new Set(ids).size === ids.length && ids.every(id => esperados.includes(id));
}

function validarBorrador(pregunta, valor) {
  if (valor === null) return true;
  const { tipo, opciones, elementos } = pregunta;
  if (tipo === "escrita") return typeof valor === "string";
  if (tipo === "verdadero-falso") return typeof valor === "boolean";
  if (tipo === "opcion-multiple") return opciones.some(opcion => opcion.id === valor);
  if (tipo === "seleccion-multiple") return Array.isArray(valor) && new Set(valor).size === valor.length && valor.every(id => opciones.some(opcion => opcion.id === id));
  if (tipo === "ordenar") {
    return Array.isArray(valor) && new Set(valor).size === valor.length
      && valor.every(id => elementos.some(elemento => elemento.id === id));
  }
  return typeof valor === "object" && !Array.isArray(valor) && Object.entries(valor).every(([id, opcion]) =>
    elementos.some(elemento => elemento.id === id) && (opcion === "" || opciones.some(candidata => candidata.id === opcion)));
}

const momentoValido = valor => Number.isSafeInteger(valor) && valor >= 0;
const ayudasValidas = lista => Array.isArray(lista) && lista.every(ayuda => typeof ayuda === "string");

function validarRevision(pregunta, revision) {
  return registro(revision) && ["correcta", "incorrecta"].includes(revision.estado)
    && validarBorrador(pregunta, revision.respuesta) && evaluar(pregunta, revision.respuesta).estado === revision.estado;
}

function validarFicha(pregunta, ficha) {
  return ficha?.orden && validarIds(ficha.orden.opciones, (pregunta.opciones ?? []).map(p => p.id))
    && validarIds(ficha.orden.elementos, (pregunta.elementos ?? []).map(p => p.id))
    && Number.isInteger(ficha.pistasVistas) && ficha.pistasVistas >= 0 && ficha.pistasVistas <= pregunta.pistas.length
    && typeof ficha.acertada === "boolean" && validarBorrador(pregunta, ficha.borrador)
    && (ficha.editadoEn === undefined || momentoValido(ficha.editadoEn))
    && (ficha.revision === null || validarRevision(pregunta, ficha.revision))
    && ayudasValidas(ficha.ayudas) && momentoValido(ficha.ayudaEn)
    && Array.isArray(ficha.revisiones) && ficha.revisiones.every(r => validarRevision(pregunta, r)
      && ayudasValidas(r.ayudas) && momentoValido(r.momento));
}

export function restaurarMision(tema, mision) {
  const practica = mision?.fases?.practica;
  const reto = mision?.fases?.reto;
  if (!Array.isArray(practica) || !practica.length || !Array.isArray(reto)) return null;
  const ids = [...practica, ...reto];
  const banco = new Map(tema.preguntas.map(pregunta => [pregunta.id, pregunta]));
  if (new Set(ids).size !== ids.length || ids.some(id => !banco.has(id))) return null;
  if (!etapas.includes(mision.etapa) || (mision.etapa === "reto" && !reto.length)
    || typeof mision.pausada !== "boolean" || !ayudasValidas(mision.ayudas)
    || (mision.id !== undefined && typeof mision.id !== "string")
    || !validPassPercent(mision.passPercent)
    || (mision.repaso !== undefined && typeof mision.repaso !== "boolean")
    || (mision.etapa === "refuerzo" && !mision.refuerzo)) return null;
  if (!["practica", "reto"].every(etapa => {
    const indice = mision.indices?.[etapa];
    return Number.isInteger(indice) && indice >= 0 && indice < Math.max(1, mision.fases[etapa].length);
  })) return null;
  if (!registro(mision.preguntas) || Object.keys(mision.preguntas).length !== ids.length
    || !ids.every(id => validarFicha(banco.get(id), mision.preguntas[id]))) return null;
  if (!Array.isArray(mision.refuerzosAnteriores)) return null;
  const validarRonda = ronda => Array.isArray(ronda?.ejercicios) && Number.isInteger(ronda.indice)
    && ronda.indice >= 0 && ronda.indice < ronda.ejercicios.length && typeof ronda.finalizado === "boolean"
    && new Set(ronda.ejercicios.map(ej => ej?.baseId)).size === ronda.ejercicios.length
    && ronda.ejercicios.every(ej => {
      const pregunta = banco.get(ej?.preguntaId);
      return ids.includes(ej?.baseId) && pregunta?.conceptoId === banco.get(ej.baseId).conceptoId
        && validarFicha(pregunta, ej.ficha);
    });
  if (!mision.refuerzosAnteriores.every(validarRonda) || (mision.refuerzo !== null && !validarRonda(mision.refuerzo))) return null;
  return mision;
}
