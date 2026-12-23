// Análisis de la partida para el panel adulto: actividad, evolución y puntos débiles. Funciones puras, sin DOM.
import { askable } from "./content-model.mjs";
import { dominio } from "./mastery.mjs";
import { evidenciasDe } from "./evidence.mjs";
import { pendientesDe } from "./missions.mjs";
import { compararEntrenamientos, evaluarTema, prioridadEntrenamiento } from "./recommendations.mjs";
import { oroTotal } from "./rewards.mjs";
import { saldoTienda } from "./purchases.mjs";

const HORA = 3600000, DIA = 24 * HORA, ZONA = 5 * HORA; // Ecuador continental: UTC−05:00 todo el año
const diaDe = ms => new Date(ms - ZONA).toISOString().slice(0, 10);
const lunesDe = ms => {
  const fecha = new Date(ms - ZONA);
  fecha.setUTCDate(fecha.getUTCDate() - (fecha.getUTCDay() + 6) % 7);
  return fecha.toISOString().slice(0, 10);
};
const sumarDias = (texto, dias) => new Date(Date.parse(texto + "T00:00:00Z") + dias * DIA).toISOString().slice(0, 10);
const entero = texto => { const n = Number.parseInt(texto, 10); return Number.isFinite(n) ? n : null; };
const porcentaje = (a, b) => b ? Math.round(100 * a / b) : null;
const SESION_MAX_HUECO = 20 * 60000;

// Sesiones aproximadas: respuestas separadas por menos de 20 minutos forman una sesión.
export function sesionesDe(momentos) {
  const orden = [...momentos].sort((a, b) => a - b);
  const sesiones = [];
  for (const momento of orden) {
    const actual = sesiones.at(-1);
    if (actual && momento - actual.fin <= SESION_MAX_HUECO) actual.fin = momento;
    else sesiones.push({ inicio: momento, fin: momento });
  }
  return sesiones.map(s => ({ ...s, minutos: Math.max(1, Math.round((s.fin - s.inicio) / 60000) + 1) }));
}

function semanasDe(muestras, ahora) {
  if (!muestras.length) return [];
  const primera = lunesDe(Math.min(...muestras.map(m => m.momento)));
  const ultima = lunesDe(ahora);
  const mapa = new Map();
  for (let lunes = primera; lunes <= ultima; lunes = sumarDias(lunes, 7)) {
    mapa.set(lunes, { lunes, total: 0, aciertos: 0, sinAyuda: 0, minutos: 0 });
  }
  for (const m of muestras) {
    const semana = mapa.get(lunesDe(m.momento));
    if (!semana) continue;
    semana.total++;
    if (m.estado === "correcta") { semana.aciertos++; if (!m.ayudas.length) semana.sinAyuda++; }
  }
  for (const s of sesionesDe(muestras.map(m => m.momento))) {
    const semana = mapa.get(lunesDe(s.inicio));
    if (semana) semana.minutos += s.minutos;
  }
  return [...mapa.values()].map(s => ({ ...s, precision: porcentaje(s.aciertos, s.total) }));
}

const sinHilos = texto => texto.length > 120 ? `${texto.slice(0, 117)}…` : texto;

export function analizarProgreso(datos, temas, { ahora = Date.now(), catalogoMaterias = [] } = {}) {
  const muestras = evidenciasDe(datos, temas, { historial: true });
  const recientes = (dias, desde = ahora) => muestras.filter(m => m.momento > desde - dias * DIA && m.momento <= desde);
  const tasa = lista => porcentaje(lista.filter(m => m.estado === "correcta").length, lista.length);

  // Actividad
  const diasConPractica = new Map();
  for (const m of muestras) diasConPractica.set(diaDe(m.momento), (diasConPractica.get(diaDe(m.momento)) ?? 0) + 1);
  const hoy = diaDe(ahora);
  const ultimosDias = Array.from({ length: 28 }, (_, i) => {
    const fecha = sumarDias(hoy, i - 27);
    return { fecha, n: diasConPractica.get(fecha) ?? 0 };
  });
  const ultima = muestras.length ? Math.max(...muestras.map(m => m.momento)) : null;
  const sesiones = sesionesDe(muestras.map(m => m.momento));
  const semanas = semanasDe(muestras, ahora);
  const semanaActual = semanas.at(-1);
  const ult4 = recientes(28), prev4 = recientes(28, ahora - 28 * DIA);
  const actividad = {
    ultima, diasDesdeUltima: ultima === null ? null : Math.max(0, Math.round((Date.parse(hoy) - Date.parse(diaDe(ultima))) / DIA)),
    activos7: ultimosDias.slice(-7).filter(d => d.n).length, activos28: ultimosDias.filter(d => d.n).length,
    total: muestras.length, ultimosDias, semanas, sesiones: sesiones.length,
    minutosSemana: semanaActual?.minutos ?? 0,
    primera: muestras.length ? Math.min(...muestras.map(m => m.momento)) : null
  };
  const precision = {
    global: tasa(muestras), sinAyuda: porcentaje(muestras.filter(m => m.estado === "correcta" && !m.ayudas.length).length, muestras.length),
    ultimas4: tasa(ult4), previas4: prev4.length >= 5 ? tasa(prev4) : null, muestras4: ult4.length,
    conAyuda: porcentaje(muestras.filter(m => m.ayudas.length).length, muestras.length)
  };

  // Por materia y tema
  const detalleTemas = [...temas.values()].map(({ materia, modulo, tema }) => {
    const mias = muestras.filter(m => m.temaId === tema.id);
    const info = evaluarTema(mias, 0, ahora);
    const banco = new Set(askable(tema).map(p => p.id));
    const vistas = new Set(mias.map(m => m.preguntaId).filter(id => banco.has(id))).size;
    return { materiaId: materia.id, moduloId: modulo.id, tema, info, dominio: entero(info.conocimiento), vistas, total: banco.size,
      errores: mias.filter(m => m.estado === "incorrecta").length, muestras: mias.length };
  });
  const finSemana = lunes => Date.parse(sumarDias(lunes, 7) + "T00:00:00Z") + ZONA - 1;
  const semanasMostradas = semanas.slice(-12);
  const materias = catalogoMaterias.map(materia => {
    const mias = muestras.filter(m => m.materiaId === materia.id);
    const suyosTemas = detalleTemas.filter(t => t.materiaId === materia.id);
    const serie = semanasMostradas.map(({ lunes }) => {
      const hasta = Math.min(finSemana(lunes), ahora);
      return entero(dominio(mias.filter(m => m.momento <= hasta)));
    });
    const dominioActual = entero(dominio(mias));
    const hace4 = entero(dominio(mias.filter(m => m.momento <= ahora - 28 * DIA)));
    return {
      id: materia.id, nombre: materia.nombre, respondidas: mias.length, dominio: dominioActual, hace4,
      cambio: dominioActual !== null && hace4 !== null ? dominioActual - hace4 : null,
      vistas: suyosTemas.reduce((suma, t) => suma + t.vistas, 0), total: suyosTemas.reduce((suma, t) => suma + t.total, 0),
      dominados: suyosTemas.filter(t => t.info.dominado).length, temas: suyosTemas.length,
      precision4: tasa(mias.filter(m => m.momento > ahora - 28 * DIA)), ultima: mias.length ? Math.max(...mias.map(m => m.momento)) : null,
      serie, semanas: semanas.map(s => s.lunes).slice(-12),
      semanasMateria: semanasDe(mias, ahora).slice(-12), temasDetalle: suyosTemas
    };
  });

  // Conceptos y preguntas
  const nombresConcepto = new Map();
  for (const { modulo } of temas.values()) for (const c of modulo.conceptos ?? []) nombresConcepto.set(c.id, c.nombre);
  const porConcepto = new Map();
  for (const m of [...muestras].sort((a, b) => a.momento - b.momento)) {
    const lista = porConcepto.get(m.conceptoId) ?? [];
    lista.push(m);
    porConcepto.set(m.conceptoId, lista);
  }
  const conceptos = [...porConcepto].map(([id, lista]) => {
    const errores = lista.filter(m => m.estado === "incorrecta").length, ult = lista.slice(-3);
    return { id, nombre: nombresConcepto.get(id) ?? id, materiaId: lista[0].materiaId, intentos: lista.length, errores,
      debil: lista.at(-1).estado === "incorrecta" && errores >= 2,
      fuerte: lista.length >= 3 && ult.length === 3 && ult.every(m => m.estado === "correcta" && !m.ayudas.length) };
  });
  const bancos = new Map();
  for (const { tema } of temas.values()) for (const p of tema.preguntas) bancos.set(p.id, { p, tema });
  const porPregunta = new Map();
  for (const m of muestras) {
    const r = porPregunta.get(m.preguntaId) ?? { id: m.preguntaId, intentos: 0, errores: 0, ultima: 0 };
    r.intentos++; r.ultima = Math.max(r.ultima, m.momento);
    if (m.estado === "incorrecta") r.errores++;
    porPregunta.set(m.preguntaId, r);
  }
  const dificiles = [...porPregunta.values()].filter(r => r.errores >= 2 && bancos.has(r.id))
    .sort((a, b) => b.errores - a.errores || b.errores / b.intentos - a.errores / a.intentos).slice(0, 8)
    .map(r => ({ ...r, enunciado: sinHilos(String(bancos.get(r.id).p.enunciado)), tema: bancos.get(r.id).tema.nombre }));

  // Simulacros, jefes y notas
  const simulacros = (datos.simulacros ?? []).map(intento => ({
    fecha: intento.fecha, tipo: intento.tipo ?? "simulacro", seleccion: intento.seleccion ?? [],
    total: intento.previstas ?? intento.preguntas.length, aciertos: intento.preguntas.filter(p => p.correcta).length, caido: Boolean(intento.caido),
    porcentaje: porcentaje(intento.preguntas.filter(p => p.correcta).length, intento.previstas ?? intento.preguntas.length)
  })).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));

  // Juego: oro, compras
  const premios = datos.premios ?? [];
  const oro = {
    total: oroTotal(datos), saldo: saldoTienda(datos), gastado: (datos.compras ?? []).reduce((s, c) => s + c.precio, 0),
    porPreguntas: datos.xpIds?.length ?? 0,
    repasos: premios.filter(p => p.id.startsWith("repaso:")).length, dragones: premios.filter(p => p.id.startsWith("dragon:")).length, combates: premios.filter(p => p.id.startsWith("combate:")).length,
    misiones: premios.filter(p => p.id.startsWith("mision:")).length, golems: premios.filter(p => p.id.startsWith("golem:")).length,
    bonos: premios.reduce((s, p) => s + p.cantidad, 0), repuesto: (datos.ajustesOro ?? []).reduce((s, a) => s + a.cantidad, 0),
    compras: [...(datos.compras ?? [])].sort((a, b) => b.momento - a.momento)
  };

  // Atención: qué mirar primero
  const atencion = [];
  if (actividad.diasDesdeUltima !== null && actividad.diasDesdeUltima >= 7) {
    atencion.push({ nivel: "aviso", texto: `Hace ${actividad.diasDesdeUltima} días que no practica.` });
  }
  if (precision.previas4 !== null && precision.ultimas4 !== null && precision.ultimas4 <= precision.previas4 - 8) {
    atencion.push({ nivel: "aviso", texto: `La precisión bajó de ${precision.previas4} % a ${precision.ultimas4} % en el último mes.` });
  }
  if (precision.ultimas4 !== null && precision.muestras4 >= 20 && precision.conAyuda !== null && precision.conAyuda >= 50) {
    atencion.push({ nivel: "info", texto: "Usa ayudas en más de la mitad de las respuestas; conviene revisar si entiende la teoría." });
  }
  for (const m of materias) {
    if (m.cambio !== null && m.cambio <= -10) atencion.push({ nivel: "aviso", texto: `${m.nombre}: el dominio bajó ${-m.cambio} puntos en el último mes.` });
  }
  return { muestras: muestras.length, actividad, precision, materias, temas: detalleTemas, conceptos, dificiles, simulacros, oro, atencion,
    debiles: conceptos.filter(c => c.debil).sort((a, b) => b.errores - a.errores), fuertes: conceptos.filter(c => c.fuerte) };
}

// Temas por reforzar, con los conceptos que un adulto marcó en las notas reales.
export function analizarPartida(datos, temas, ahora = Date.now()) {
  const evidencias = evidenciasDe(datos, temas);
  const temasAnalizados = [...temas.values()].map(({ materia, modulo, tema }) => {
    const muestras = evidencias.filter(m => m.temaId === tema.id);
    const mision = datos.misiones[tema.id];
    const pendientes = mision ? pendientesDe(mision).filter(id => mision.preguntas[id]?.revisiones.some(r => r.estado === "incorrecta")).length : 0;
    const info = evaluarTema(muestras, pendientes, ahora);
    const conceptos = new Set(info.conceptos);
    for (const nota of datos.notasReales ?? []) {
      if (nota.capituloId === modulo.id) for (const concepto of nota.conceptos ?? []) {
        if (tema.preguntas.some(p => p.conceptoId === concepto)) conceptos.add(concepto);
      }
    }
    return { materia, modulo, tema, info, conceptos, prioridad: prioridadEntrenamiento(info, muestras, pendientes) };
  });
  const refuerzos = temasAnalizados.filter(t => t.info.dificultad || t.conceptos.size).sort(compararEntrenamientos);
  const semanas = new Map();
  for (const muestra of evidenciasDe(datos, temas, { historial: true })) {
    // Ecuador continental mantiene UTC−05:00 durante todo el año.
    const fecha = new Date(muestra.momento - 5 * 3600000);
    fecha.setUTCDate(fecha.getUTCDate() - (fecha.getUTCDay() + 6) % 7);
    const lunes = fecha.toISOString().slice(0, 10);
    const semana = semanas.get(lunes) ?? { total: 0, aciertos: 0 };
    semana.total++;
    if (muestra.estado === "correcta") semana.aciertos++;
    semanas.set(lunes, semana);
  }
  return { evidencias, temasAnalizados, refuerzos, semanas: [...semanas].sort(([a], [b]) => a.localeCompare(b)).slice(-8) };
}
