// Achievements: what the game counts and which ones are earned. The list itself (names, goals) comes from the database.
import { resultadoJefe } from "./boss-rules.mjs";

// Milestones are saved because the content can grow: what was earned stays earned.
export function registrarHito(datos, id) {
  const hitos = datos.hitosLogros ??= [];
  if (hitos.includes(id)) return false;
  hitos.push(id);
  return true;
}
export function registrarEncuentro(datos, intento, materiaId) {
  if (intento.tipo === "jefe" && intento.seleccion[0]) registrarHito(datos, `enfrentar-jefe:${intento.seleccion[0]}`);
  else if (intento.tipo === "dragon" && materiaId) registrarHito(datos, `enfrentar-dragon:${materiaId}`);
}
const timesMilestone = (goal, subjectId) => `enfrentar-dragon:veces${goal}-${subjectId}`;
const bankMilestone = subjectId => `enfrentar-dragon:banco-${subjectId}`;

export function progresoDragon(materia, capitulos, simulacros, materiaDeIntento) {
  const dragones = (simulacros ?? []).filter(intento => intento.tipo === "dragon" && materiaDeIntento(intento) === materia.id);
  const banco = new Set(materia.capitulos.flatMap(({ id }) => (capitulos[id]?.temas ?? []).flatMap(tema =>
    (tema.preguntas ?? []).filter(pregunta => pregunta.aptaParaSimulacro !== false).map(pregunta => pregunta.id))));
  const vistas = new Set(dragones.flatMap(intento => intento.preguntas.map(pregunta => pregunta.id)).filter(id => banco.has(id)));
  return { veces: dragones.length, bancoTotal: banco.size, bancoVisto: vistas.size };
}

export function registrarLogrosDragon(datos, materia, capitulos, materiaDeIntento, achievements) {
  const { veces, bancoTotal, bancoVisto } = progresoDragon(materia, capitulos, datos.simulacros, materiaDeIntento);
  let cambio = false;
  for (const { goal } of achievements.filter(({ metric, goal }) => metric === "final_boss_faced" && goal > 1)) {
    if (veces >= goal && registrarHito(datos, timesMilestone(goal, materia.id))) cambio = true;
  }
  if (bancoTotal > 0 && bancoVisto >= bancoTotal && registrarHito(datos, bankMilestone(materia.id))) cambio = true;
  return cambio;
}

function avanceCapitulo(capitulo, superado) {
  const total = capitulo.temas.length;
  const completadas = capitulo.temas.filter(tema => superado(tema.id)).length;
  return { completadas, total, superado: total > 0 && completadas === total };
}
export function mundoSuperado(materia, capitulos, superado) {
  return materia.capitulos.length > 0 && materia.capitulos.every(({ id }) => avanceCapitulo(capitulos[id], superado).superado);
}
export function registrarAvanceLogros(datos, materia, capitulos, superado) {
  let cambio = false;
  for (const { id } of materia.capitulos) {
    if (avanceCapitulo(capitulos[id], superado).superado && registrarHito(datos, `parcial:${id}`)) cambio = true;
  }
  if (mundoSuperado(materia, capitulos, superado) && registrarHito(datos, `mundo:${materia.id}`)) cambio = true;
  return cambio;
}

// How to measure each metric, by what it belongs to. `count` and `of` appear when there is progress to show.
function measures({ capitulos, datos, superado, materiaDeIntento }) {
  const finished = datos.simulacros ?? [];
  const attempts = [...finished, datos.simulacroActivo, ...Object.values(datos.simulacrosMateria ?? {}), ...(datos.simulacrosAlternativos ?? [])].filter(Boolean);
  const milestones = new Set(datos.hitosLogros);
  const bossFights = id => attempts.filter(i => i.tipo === "jefe" && i.seleccion.includes(id));
  const finalFights = id => attempts.filter(i => i.tipo === "dragon" && materiaDeIntento(i) === id);
  return {
    general: {
      correct_answers: goal => ({ earned: (datos.xpIds?.length ?? 0) >= goal }),
      exams_finished: goal => ({ earned: finished.length >= goal }),
      reviews_passed: goal => ({ earned: (datos.premios ?? []).filter(p => p.id.startsWith("repaso:")).length >= goal }),
      items_bought: goal => ({ earned: (datos.compras?.length ?? 0) >= goal })
    },
    subject(materia) {
      const { veces, bancoTotal, bancoVisto } = progresoDragon(materia, capitulos, finished, materiaDeIntento);
      return {
        subject_passed: () => ({ earned: milestones.has(`mundo:${materia.id}`) || mundoSuperado(materia, capitulos, superado) }),
        final_boss_faced: goal => goal === 1 ? { earned: milestones.has(`enfrentar-dragon:${materia.id}`) || finalFights(materia.id).length > 0 }
          : { earned: milestones.has(timesMilestone(goal, materia.id)) || veces >= goal, count: Math.min(veces, goal), of: goal },
        final_boss_beaten: () => ({ earned: finalFights(materia.id).some(i => i.preguntas.length > 0 && resultadoJefe(i).victoria) }),
        final_boss_bank_seen: () => ({ earned: milestones.has(bankMilestone(materia.id)) || (bancoTotal > 0 && bancoVisto >= bancoTotal), count: bancoVisto, of: bancoTotal })
      };
    },
    term(id) {
      const { completadas, total, superado: passed } = avanceCapitulo(capitulos[id], superado);
      return {
        term_passed: () => ({ earned: milestones.has(`parcial:${id}`) || passed, count: completadas, of: total }),
        boss_faced: () => ({ earned: milestones.has(`enfrentar-jefe:${id}`) || bossFights(id).length > 0 }),
        boss_beaten: () => ({ earned: bossFights(id).some(i => i.combate && !i.temasElegidos && resultadoJefe(i).victoria) })
      };
    }
  };
}

export function galeriaDeLogros({ catalogo, capitulos, datos, superado, materiaDeIntento, achievements }) {
  const { general, subject, term } = measures({ capitulos, datos, superado, materiaDeIntento });
  // The achievements a group can measure, in their order.
  const inGroup = (group, owner) => achievements.filter(({ metric }) => Object.hasOwn(group, metric)).map(({ id, metric, goal, icon, name, requirement }) => {
    const { earned, count, of } = group[metric](goal);
    return { id: owner ? `${id}:${owner}` : id, icono: icon, nombre: name, requisito: count === undefined ? requirement : `${requirement} Llevas ${count} de ${of}.`, obtenido: earned };
  });
  const missions = achievements.filter(({ metric }) => metric === "topic_passed");
  return {
    generales: inGroup(general),
    mundos: catalogo.materias.map(materia => ({ id: materia.id, nombre: materia.nombre, principales: inGroup(subject(materia), materia.id),
      parciales: materia.capitulos.map(({ id }) => ({ id, nombre: capitulos[id].nombre, logros: inGroup(term(id), id),
        misiones: missions.flatMap(({ id: key, icon, requirement }) => capitulos[id].temas.map(tema =>
          ({ id: `${key}:${tema.id}`, icono: icon, nombre: tema.nombre, requisito: requirement, obtenido: superado(tema.id) }))) })) }))
  };
}

// Medals that are won, not bought. Nothing new is saved: they come from the game. `items` says which medal each thing gives.
export function medalAwards({ catalogo: { materias }, capitulos, datos, superado, materiaDeIntento, items }) {
  const { subject, term } = measures({ capitulos, datos, superado, materiaDeIntento });
  // The medals of a term carry its number.
  const wonTerms = (materia, metric) => materia.capitulos.flatMap(({ id }, index) =>
    term(id)[metric]().earned ? [Number(/parcial(\d+)$/u.exec(id)?.[1] ?? index + 1)] : []);
  const medal = (metric, subjectId = null) => items.find(item => item.earnedBy === metric && item.subject === subjectId);
  const perTerm = (item, won, requirement) => item ? [{ id: item.id, times: won.length, won, requirement, unit: ["parcial", "parciales"] }] : [];
  const final = medal("final_boss_beaten");
  return [
    ...materias.flatMap(materia => perTerm(medal("term_passed", materia.id),
      wonTerms(materia, "term_passed").map(number => ({ number, text: `parcial ${number}` })), `Completa el parcial 1 de ${materia.nombre}.`)),
    ...perTerm(medal("boss_beaten"), materias.flatMap(materia =>
      wonTerms(materia, "boss_beaten").map(number => ({ number, subject: materia.id, text: `${materia.nombre}, parcial ${number}` }))), "Vence al jefe de un parcial."),
    // The final boss closes the whole year: a single medal.
    ...(final ? [{ id: final.id, times: materias.filter(materia => subject(materia).final_boss_beaten().earned).length,
      requirement: "Vence a un Dragón.", unit: ["Dragón", "Dragones"] }] : [])
  ];
}

export function logrosObtenidos({ generales, mundos }) {
  const obtenidos = generales.filter(logro => logro.obtenido);
  for (const mundo of mundos) {
    for (const parcial of mundo.parciales) {
      const contexto = `${mundo.nombre} · ${parcial.nombre}`;
      for (const logro of [...parcial.misiones, ...parcial.logros]) if (logro.obtenido) obtenidos.push({ ...logro, contexto });
    }
    for (const logro of mundo.principales) if (logro.obtenido) obtenidos.push({ ...logro, contexto: mundo.nombre });
  }
  return obtenidos;
}
