import { fusionarCompras, fusionarEquipo } from "./compras.mjs";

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
const actividad = mision => Math.max(0, ...fichasDe(mision).flatMap(f => [f.ayudaEn ?? 0, ...(f.revisiones ?? []).map(r => r.momento)]));
// El orden de preguntas y opciones distingue un intento de otro con el mismo banco.
const identidad = mision => estable([mision.fases, Object.entries(mision.preguntas).sort(([a], [b]) => a.localeCompare(b)).map(([id, f]) => [id, f.orden])]);
// Copias de un mismo intento: se conserva la más avanzada.
function sinRepetir(lista, clave, avance) {
  const mapa = new Map();
  for (const elemento of lista) {
    const id = clave(elemento), previo = mapa.get(id);
    if (!previo || avance(elemento) > avance(previo)) mapa.set(id, elemento);
  }
  return [...mapa.values()];
}
// Los refuerzos se añaden durante el combate: no forman parte de su identidad.
const claveIntento = intento => `${intento.tipo}|${estable(intento.preguntas.filter(p => !p.refuerzo).map(p => [p.id, p.opciones]))}`;

export function fusionarPartidas(local, remota) {
  const unida = { ...remota, ...local, misiones: {}, historial: {} };
  unida.xpIds = [...new Set([...(remota.xpIds ?? []), ...(local.xpIds ?? [])])];
  unida.premios = unir(p => p.id, remota.premios, local.premios);
  if (local.compras || remota.compras) unida.compras = fusionarCompras(unida, local.compras, remota.compras);
  if (local.hitosLogros || remota.hitosLogros) unida.hitosLogros = [...new Set([...(remota.hitosLogros ?? []), ...(local.hitosLogros ?? [])])];
  // Las notas escolares de la nube prevalecen: la jugadora no puede modificarlas.
  unida.notasReales = unir(n => n.id, remota.notasReales, local.notasReales);
  unida.simulacros = unir(i => `${i.fecha}|${claveIntento(i)}`, remota.simulacros, local.simulacros)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  for (const id of new Set([...Object.keys(remota.misiones), ...Object.keys(local.misiones)])) {
    const propia = local.misiones[id], ajena = remota.misiones[id];
    const contiene = (partida, mision) => (partida.historial[id] ?? []).some(m => identidad(m) === identidad(mision));
    let nueva = propia ?? ajena;
    if (propia && ajena) {
      if (identidad(propia) === identidad(ajena)) nueva = actividad(ajena) > actividad(propia) ? ajena : propia;
      // Quien ya archivó el intento del otro empezó uno posterior, aunque aún no tenga respuestas.
      else if (contiene(local, ajena)) nueva = propia;
      else if (contiene(remota, propia)) nueva = ajena;
      else nueva = actividad(ajena) > actividad(propia) ? ajena : propia;
    }
    unida.misiones[id] = nueva;
    const otras = [propia, ajena].filter(m => m && actividad(m) && identidad(m) !== identidad(nueva));
    const historial = sinRepetir([...(remota.historial[id] ?? []), ...(local.historial[id] ?? []), ...otras], identidad, actividad)
      .filter(m => identidad(m) !== identidad(nueva));
    if (historial.length) unida.historial[id] = historial;
  }
  for (const [id, lista] of Object.entries({ ...remota.historial, ...local.historial })) {
    if (!unida.misiones[id]) unida.historial[id] = unir(estable, remota.historial[id], lista);
  }

  const terminados = new Set(unida.simulacros.map(claveIntento));
  const pendiente = intento => intento && !terminados.has(claveIntento(intento)) ? intento : null;
  const enPausa = sinRepetir([local.simulacroActivo, remota.simulacroActivo, ...Object.values(local.simulacrosMateria ?? {}),
    ...Object.values(remota.simulacrosMateria ?? {})].filter(pendiente), claveIntento, i => i.indice);
  const avanzado = intento => intento ? enPausa.find(i => claveIntento(i) === claveIntento(intento)) : null;
  unida.simulacroActivo = avanzado(pendiente(local.simulacroActivo) ?? pendiente(remota.simulacroActivo));
  unida.simulacrosMateria = Object.fromEntries(Object.entries({ ...remota.simulacrosMateria, ...local.simulacrosMateria })
    .filter(([, intento]) => pendiente(intento) && (!unida.simulacroActivo || claveIntento(intento) !== claveIntento(unida.simulacroActivo)))
    .map(([materia, intento]) => [materia, avanzado(intento)]));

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
