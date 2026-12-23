import { fusionarCompras, fusionarEquipo } from "./purchases.mjs";
import { migrarEconomia } from "./rewards.mjs";

// Combina la partida de este dispositivo con la de la nube cuando ambas avanzaron.
// Lo ganado y los historiales se unen; en lo que no se puede sumar gana la actividad más reciente.
const estable = valor => JSON.stringify(valor, (_, v) => v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);

function unir(clave, ...listas) {
  const mapa = new Map();
  for (const elemento of listas.flatMap(lista => lista ?? [])) {
    const id = clave(elemento);
    if (!mapa.has(id)) mapa.set(id, elemento);
  }
  return [...mapa.values()];
}

const fichasDe = mision => [...Object.values(mision.preguntas),
  ...[...(mision.refuerzosAnteriores ?? []), mision.refuerzo].filter(Boolean).flatMap(r => r.ejercicios.map(ej => ej.ficha))];
const actividadFicha = f => Math.max(f.editadoEn ?? 0, f.ayudaEn ?? 0, ...(f.revisiones ?? []).map(r => r.momento));
const actividad = mision => Math.max(0, ...fichasDe(mision).map(actividadFicha));
const identidad = mision => mision.id ?? estable([mision.fases, Object.entries(mision.preguntas).sort(([a], [b]) => a.localeCompare(b)).map(([id, f]) => [id, f.orden])]);
const identidadRonda = ronda => ronda.id ?? estable(ronda.ejercicios.map(ej => [ej.baseId, ej.preguntaId, ej.ficha.orden]));
const actividadRonda = ronda => Math.max(0, ...ronda.ejercicios.map(ej => actividadFicha(ej.ficha)));

function combinarPorId(lista, clave, combinar) {
  const mapa = new Map();
  for (const elemento of lista) {
    const id = clave(elemento);
    mapa.set(id, mapa.has(id) ? combinar(elemento, mapa.get(id)) : elemento);
  }
  return [...mapa.values()];
}

function combinarFicha(local, remota) {
  if (estable(local) === estable(remota)) return local;
  const revisiones = unir(estable, remota.revisiones, local.revisiones).sort((a, b) => a.momento - b.momento);
  const momentoBorrador = f => f.editadoEn ?? f.revisiones?.at(-1)?.momento ?? 0;
  const usarRemota = momentoBorrador(remota) > momentoBorrador(local)
    || (momentoBorrador(remota) === momentoBorrador(local) && local.borrador == null);
  const ficha = usarRemota ? remota : local;
  const ultima = revisiones.at(-1);
  const revision = ultima ? { ...ultima } : null;
  if (revision) {
    delete revision.momento;
    delete revision.ayudas;
  }
  return { ...ficha, revision, revisiones, acertada: local.acertada || remota.acertada,
    pistasVistas: Math.max(local.pistasVistas, remota.pistasVistas),
    ayudas: [...new Set([...(local.ayudas ?? []), ...(remota.ayudas ?? [])])],
    ayudaEn: Math.max(local.ayudaEn ?? 0, remota.ayudaEn ?? 0) };
}

function combinarRonda(local, remota) {
  const preferida = Number(remota.finalizado) > Number(local.finalizado) || remota.indice > local.indice ? remota : local;
  const ajena = preferida === local ? remota : local;
  return { ...preferida, finalizado: local.finalizado || remota.finalizado,
    ejercicios: preferida.ejercicios.map((ej, i) => ({ ...ej, ficha: combinarFicha(ej.ficha, ajena.ejercicios[i].ficha) })) };
}

function combinarMision(local, remota) {
  if (estable(local) === estable(remota)) return local;
  const preferida = actividad(remota) > actividad(local) ? remota : local;
  const preguntas = Object.fromEntries(Object.keys(preferida.preguntas)
    .map(id => [id, combinarFicha(local.preguntas[id], remota.preguntas[id])]));
  const rondas = combinarPorId([...(remota.refuerzosAnteriores ?? []), remota.refuerzo, ...(local.refuerzosAnteriores ?? []), local.refuerzo]
    .filter(Boolean), identidadRonda, combinarRonda).sort((a, b) => actividadRonda(a) - actividadRonda(b));
  const activa = preferida.refuerzo ? rondas.find(r => identidadRonda(r) === identidadRonda(preferida.refuerzo)) : rondas.at(-1);
  return { ...preferida, preguntas, ayudas: [...new Set([...(local.ayudas ?? []), ...(remota.ayudas ?? [])])],
    refuerzo: activa ?? null, refuerzosAnteriores: rondas.filter(r => r !== activa) };
}

const claveLegada = intento => `${intento.tipo}|${estable(intento.preguntas.filter(p => !p.refuerzo).map(p => [p.id, p.opciones]))}`;
const claveIntento = intento => intento.id ?? claveLegada(intento);
function combinarSimulacro(local, remota) {
  const preferido = remota.indice > local.indice ? remota : local;
  if (remota.indice !== local.indice || !preferido.preguntas[preferido.indice]) return preferido;
  const a = local.preguntas[local.indice], b = remota.preguntas[remota.indice];
  if (a.id !== b.id || (b.editadoEn ?? 0) <= (a.editadoEn ?? 0)) return local;
  return { ...local, preguntas: local.preguntas.map((ficha, i) => i === local.indice ? b : ficha) };
}

// Las estrellas por tema nunca bajan: al unir dos dispositivos gana el máximo de cada tema (solo enteros de 0 a 3).
function unirEstrellas(...lados) {
  const unidas = {};
  for (const lado of lados) {
    if (lado === null || typeof lado !== "object" || Array.isArray(lado)) continue;
    for (const [id, valor] of Object.entries(lado)) {
      if (Number.isInteger(valor) && valor >= 0 && valor <= 3) unidas[id] = Math.max(unidas[id] ?? 0, valor);
    }
  }
  return unidas;
}

export function fusionarPartidas(local, remota, materiaDe = intento => intento.materiaId ?? intento.seleccion?.[0]) {
  local = migrarEconomia(local); remota = migrarEconomia(remota); // un lado sin migrar valdría distinto
  const unida = { ...remota, ...local, misiones: {}, historial: {} };
  unida.xpIds = [...new Set([...(remota.xpIds ?? []), ...(local.xpIds ?? [])])];
  if (local.estrellasTema !== undefined || remota.estrellasTema !== undefined) unida.estrellasTema = unirEstrellas(remota.estrellasTema, local.estrellasTema);
  unida.premios = unir(p => p.id, remota.premios, local.premios);
  if (local.ajustesOro || remota.ajustesOro) unida.ajustesOro = remota.ajustesOro ?? [];
  if (local.compras || remota.compras) unida.compras = fusionarCompras(unida, local.compras, remota.compras);
  if (local.hitosLogros || remota.hitosLogros) unida.hitosLogros = [...new Set([...(remota.hitosLogros ?? []), ...(local.hitosLogros ?? [])])];
  if (remota.notasReales !== undefined) unida.notasReales = remota.notasReales;
  unida.simulacros = unir(i => i.id ?? `${i.fecha}|${claveLegada(i)}`, remota.simulacros, local.simulacros)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  for (const id of new Set([...Object.keys(remota.misiones), ...Object.keys(local.misiones),
    ...Object.keys(remota.historial), ...Object.keys(local.historial)])) {
    const propia = local.misiones[id], ajena = remota.misiones[id];
    const contiene = (partida, mision) => (partida.historial[id] ?? []).some(m => identidad(m) === identidad(mision));
    let nueva = propia ?? ajena;
    if (propia && ajena && identidad(propia) !== identidad(ajena)) {
      // Quien ya archivó el intento del otro empezó uno posterior, aunque aún no tenga respuestas.
      if (contiene(local, ajena)) nueva = propia;
      else if (contiene(remota, propia)) nueva = ajena;
      else nueva = actividad(ajena) > actividad(propia) ? ajena : propia;
    }
    const otras = [ajena, propia].filter(m => m && (identidad(m) === identidad(nueva) || m.id || actividad(m)));
    const intentos = combinarPorId([...(remota.historial[id] ?? []), ...(local.historial[id] ?? []), ...otras], identidad, combinarMision);
    const vigente = nueva && intentos.find(m => identidad(m) === identidad(nueva));
    if (vigente) unida.misiones[id] = vigente;
    const historial = intentos.filter(m => m !== vigente);
    if (historial.length) unida.historial[id] = historial;
  }

  const terminados = new Set(unida.simulacros.map(claveIntento));
  unida.simulacrosAbandonados = [...new Set([...(remota.simulacrosAbandonados ?? []), ...(local.simulacrosAbandonados ?? [])])];
  const abandonados = new Set(unida.simulacrosAbandonados);
  const pendiente = intento => intento && !terminados.has(claveIntento(intento)) && !abandonados.has(intento.id) ? intento : null;
  const activos = [local.simulacroActivo, remota.simulacroActivo].filter(pendiente);
  const pausados = [...Object.entries(local.simulacrosMateria ?? {}), ...Object.entries(remota.simulacrosMateria ?? {})];
  const enCurso = combinarPorId([
    ...(remota.simulacrosAlternativos ?? []), ...(local.simulacrosAlternativos ?? []),
    ...pausados.map(([, intento]) => intento).reverse(), ...[...activos].reverse()
  ].filter(pendiente), claveIntento, combinarSimulacro);
  unida.simulacroActivo = enCurso.find(i => activos[0] && claveIntento(i) === claveIntento(activos[0])) ?? null;
  unida.simulacrosMateria = {};
  unida.simulacrosAlternativos = [];
  for (const intento of enCurso) {
    if (intento === unida.simulacroActivo) continue;
    const materia = pausados.find(([, i]) => claveIntento(i) === claveIntento(intento))?.[0] ?? materiaDe(intento);
    if (materia && !unida.simulacrosMateria[materia]) unida.simulacrosMateria[materia] = intento;
    else unida.simulacrosAlternativos.push(intento);
  }

  const a = remota.preferencias ?? {}, b = local.preferencias ?? {};
  const sesiones = { ...a.sesionesMateria };
  for (const [id, sesion] of Object.entries(b.sesionesMateria ?? {})) {
    if ((sesion.actualizado ?? 0) >= (sesiones[id]?.actualizado ?? 0)) sesiones[id] = sesion;
  }
  const repasos = { ...a.repasos };
  for (const [id, momento] of Object.entries(b.repasos ?? {})) repasos[id] = Math.max(momento, repasos[id] ?? 0);
  unida.preferencias = { ...a, ...b, sesionesMateria: sesiones, repasos };
  if (a.equipoTienda || b.equipoTienda) unida.preferencias.equipoTienda = fusionarEquipo(unida, b.equipoTienda, a.equipoTienda);
  unida.temaActivo = [local.temaActivo, remota.temaActivo].find(id => id && unida.misiones[id]) ?? null;
  return unida;
}

// Grades written here that still have to reach the server.
export function pendingGrades(local, remote, currentProfile, profile) {
  const known = new Set((remote.notasReales ?? []).map(grade => grade.id));
  const earlier = currentProfile ? [] : local.notasReales ?? [];
  return [...local.notasLocales ?? [], ...earlier.filter(grade => !known.has(grade.id)).map(nota => ({ perfil: profile, nota }))];
}
