// The shape of the saved game: which games are valid, how older ones are brought up to date and what a copy file holds.
import { registro, restaurarMision } from "./missions.mjs";
import { evaluar } from "./exercises.mjs";
import { ajustesOroValidos, migrarEconomia, premiosValidos, VERSION_ECONOMIA } from "./rewards.mjs";
import { validAttemptRules } from "./game-rules.mjs";
import { comprasValidas, equipoValido } from "./purchases.mjs";

const formato = "valequest-progreso";
const version = 2;
export const nuevoPerfil = () => ({ version, economia: VERSION_ECONOMIA, temaActivo: null, misiones: {}, historial: {}, preferencias: {} });

function migrarV1(anterior, temas, ahora) {
  if (!registro(anterior.misiones)) return null;
  for (const [id, mision] of Object.entries(anterior.misiones)) {
    if (!registro(mision?.preguntas)) return null;
    const banco = new Map(temas.get(id)?.preguntas.map(p => [p.id, p]) ?? []);
    mision.ayudas = [];
    mision.refuerzo = null;
    mision.refuerzosAnteriores = [];
    for (const [preguntaId, ficha] of Object.entries(mision.preguntas)) {
      if (!registro(ficha)) return null;
      ficha.ayudas = Number.isInteger(ficha.pistasVistas) && ficha.pistasVistas > 0
        ? Array.from({ length: Math.min(ficha.pistasVistas, 2) }, (_, i) => `pista-${i + 1}`) : [];
      if (banco.get(preguntaId)?.mostrarSolucionAlFallar && ficha.revision?.estado === "incorrecta") {
        ficha.ayudas.push("solucion");
      }
      ficha.ayudaEn = ficha.ayudas.length ? ahora : 0;
      ficha.revisiones = ficha.revision ? [{ ...ficha.revision, ayudas: [...ficha.ayudas], momento: ahora }] : [];
    }
  }
  return { ...anterior, version, historial: {}, preferencias: {} };
}

export function validarPerfil(perfil, temas) {
  if (!registro(perfil) || perfil.version !== version || !registro(perfil.misiones) || !registro(perfil.historial)
    || !registro(perfil.preferencias)
    || [perfil.preferencias.lokiMovil, perfil.preferencias.lokiEscritorio].some(valor => valor !== undefined && typeof valor !== "boolean")
    || (perfil.temaActivo !== null && (typeof perfil.temaActivo !== "string" || !Object.hasOwn(perfil.misiones, perfil.temaActivo)))) return false;
  const preguntas = new Map([...temas.values()].flatMap(tema => tema.preguntas.map(p => [p.id, { pregunta: p, temaId: tema.id }])));
  if (perfil.xpIds !== undefined && (!Array.isArray(perfil.xpIds)
    || new Set(perfil.xpIds).size !== perfil.xpIds.length || !perfil.xpIds.every(id => preguntas.has(id)))) return false;
  if (perfil.estrellasTema !== undefined && !registro(perfil.estrellasTema)) return false; // los valores fuera de rango se descartan al leer
  if (perfil.economia !== undefined && perfil.economia !== VERSION_ECONOMIA) return false;
  if (perfil.premios !== undefined && !premiosValidos(perfil.premios)) return false;
  if (perfil.ajustesOro !== undefined && !ajustesOroValidos(perfil.ajustesOro)) return false;
  if (!comprasValidas(perfil) || !equipoValido(perfil)) return false;
  if (perfil.hitosLogros !== undefined && (!Array.isArray(perfil.hitosLogros)
    || new Set(perfil.hitosLogros).size !== perfil.hitosLogros.length
    || !perfil.hitosLogros.every(id => typeof id === "string" && /^(mundo|parcial|enfrentar-jefe|enfrentar-dragon):[a-z0-9-]+$/u.test(id)))) return false;
  const validarSimulacro = (intento, activo) => registro(intento) && ["jefe", "dragon"].includes(intento.tipo)
    && (intento.id === undefined || typeof intento.id === "string") && validAttemptRules(intento.rules)
    && Array.isArray(intento.seleccion) && intento.seleccion.length > 0 && intento.seleccion.every(id => typeof id === "string")
    && Array.isArray(intento.preguntas) && intento.preguntas.length > 0
    && Number.isInteger(intento.indice) && (activo ? intento.indice >= 0 && intento.indice < intento.preguntas.length : intento.indice === intento.preguntas.length)
    && (activo || typeof intento.fecha === "string")
    && (intento.temasElegidos === undefined || (Array.isArray(intento.temasElegidos) && intento.temasElegidos.every(id => typeof id === "string")))
    && intento.preguntas.every((ficha, i) => {
      const entrada = preguntas.get(ficha?.id);
      if (!entrada || entrada.temaId !== ficha.temaId || typeof ficha.capituloId !== "string" || !Array.isArray(ficha.opciones)) return false;
      const opciones = entrada.pregunta.opciones?.map(o => o.id) ?? [];
      if (ficha.opciones.length !== opciones.length || new Set(ficha.opciones).size !== opciones.length
        || !ficha.opciones.every(id => opciones.includes(id))) return false;
      const elementos = entrada.pregunta.elementos?.map(o => o.id) ?? [];
      if (elementos.length && (!Array.isArray(ficha.elementos) || ficha.elementos.length !== elementos.length
        || new Set(ficha.elementos).size !== elementos.length || !ficha.elementos.every(id => elementos.includes(id)))) return false;
      if (i >= intento.indice) return ficha.respuesta === null && ficha.correcta === null;
      return typeof ficha.correcta === "boolean" && evaluar(entrada.pregunta, ficha.respuesta).estado === (ficha.correcta ? "correcta" : "incorrecta");
    });
  if (perfil.simulacroActivo != null && !validarSimulacro(perfil.simulacroActivo, true)) return false;
  if (perfil.simulacrosMateria !== undefined && (!registro(perfil.simulacrosMateria) ||
    !Object.values(perfil.simulacrosMateria).every(intento => validarSimulacro(intento, true)))) return false;
  if (perfil.simulacrosAlternativos !== undefined && (!Array.isArray(perfil.simulacrosAlternativos) ||
    !perfil.simulacrosAlternativos.every(intento => validarSimulacro(intento, true)))) return false;
  if (perfil.simulacrosAbandonados !== undefined && (!Array.isArray(perfil.simulacrosAbandonados) ||
    !perfil.simulacrosAbandonados.every(id => typeof id === "string"))) return false;
  if (perfil.simulacros !== undefined && (!Array.isArray(perfil.simulacros) || !perfil.simulacros.every(i => validarSimulacro(i, false)))) return false;
  const notaValida = n => registro(n) && ["id", "materiaId", "capituloId", "fecha", "formato", "observaciones"].every(campo => typeof n[campo] === "string")
    && Number.isFinite(n.nota) && Number.isFinite(n.maximo) && n.maximo > 0 && n.nota >= 0 && n.nota <= n.maximo
    && (n.conceptos === undefined || Array.isArray(n.conceptos) && n.conceptos.every(id => typeof id === "string"));
  if (perfil.notasReales !== undefined && (!Array.isArray(perfil.notasReales) || !perfil.notasReales.every(notaValida))) return false;
  if (perfil.notasLocales !== undefined && (!Array.isArray(perfil.notasLocales)
    || !perfil.notasLocales.every(n => registro(n) && typeof n.perfil === "string" && notaValida(n.nota)
      && (n.anterior == null || notaValida(n.anterior))))) return false;
  return Object.entries(perfil.misiones).every(([id, mision]) => temas.has(id) && restaurarMision(temas.get(id), mision))
    && Object.entries(perfil.historial).every(([id, misiones]) => temas.has(id) && Array.isArray(misiones)
      && misiones.every(mision => restaurarMision(temas.get(id), mision)));
}

export function leer(texto, temas, ahora, perfilId) {
  const valor = JSON.parse(texto);
  if (perfilId && valor?.formato === formato && valor.perfilId && valor.perfilId !== perfilId) {
    throw new Error("La copia pertenece a otra cuenta de ValeQuest.");
  }
  const base = valor?.formato === formato ? valor.perfil : valor;
  const perfil = migrarEconomia(base?.version === 1 ? migrarV1(base, temas, ahora) : base);
  if (!validarPerfil(perfil, temas)) throw new Error("La copia es incompatible o está dañada.");
  return perfil;
}

export const exportar = (perfil, perfilId) => JSON.stringify({ formato, perfilId, perfil }, null, 2);
