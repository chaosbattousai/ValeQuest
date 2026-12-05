import { resultadoJefe } from "./jefes.mjs";
import { bonificaciones } from "./premios.mjs";

export function registrarHito(datos, id) {
  const hitos = datos.hitosLogros ??= [];
  if (hitos.includes(id)) return false;
  hitos.push(id);
  return true;
}

export function registrarEncuentro(datos, intento, materiaId) {
  if (intento.tipo === "jefe" && intento.seleccion[0]) {
    registrarHito(datos, `enfrentar-jefe:${intento.seleccion[0]}`);
  } else if (intento.tipo === "dragon" && materiaId) {
    registrarHito(datos, `enfrentar-dragon:${materiaId}`);
  }
}

// Logros del Dragón: enfrentarlo varias veces y haber visto todo su banco. Los hitos usan el prefijo `enfrentar-dragon:`
// que ya acepta el validador del perfil, y se guardan para no perderse si el banco crece.
export const VECES_DRAGON = [3, 10];

export function progresoDragon(materia, capitulos, simulacros, materiaDeIntento) {
  const dragones = (simulacros ?? []).filter(intento => intento.tipo === "dragon" && materiaDeIntento(intento) === materia.id);
  const banco = new Set(materia.capitulos.flatMap(({ id }) => (capitulos[id]?.temas ?? []).flatMap(tema =>
    (tema.preguntas ?? []).filter(pregunta => pregunta.aptaParaSimulacro !== false).map(pregunta => pregunta.id))));
  const vistas = new Set(dragones.flatMap(intento => intento.preguntas.map(pregunta => pregunta.id)).filter(id => banco.has(id)));
  return { veces: dragones.length, bancoTotal: banco.size, bancoVisto: vistas.size };
}

export function registrarLogrosDragon(datos, materia, capitulos, materiaDeIntento) {
  const { veces, bancoTotal, bancoVisto } = progresoDragon(materia, capitulos, datos.simulacros, materiaDeIntento);
  let cambio = false;
  for (const meta of VECES_DRAGON) {
    if (veces >= meta && registrarHito(datos, `enfrentar-dragon:veces${meta}-${materia.id}`)) cambio = true;
  }
  if (bancoTotal > 0 && bancoVisto >= bancoTotal && registrarHito(datos, `enfrentar-dragon:banco-${materia.id}`)) cambio = true;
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

const logro = (id, icono, nombre, requisito, obtenido) => ({ id, icono, nombre, requisito, obtenido });

export function galeriaDeLogros({ catalogo, capitulos, datos, superado, materiaDeIntento }) {
  const xp = datos.xpIds?.length ?? 0;
  const terminados = datos.simulacros ?? [];
  const intentos = [...terminados, datos.simulacroActivo, ...Object.values(datos.simulacrosMateria ?? {}),
    ...(datos.simulacrosAlternativos ?? [])].filter(Boolean);
  const hitos = new Set(datos.hitosLogros);
  const generales = [
    logro("primer-acierto", "estrella", "Primera respuesta acertada", "Resuelve tu primera pregunta.", xp > 0),
    logro("diez-aciertos", "laurel", "Diez preguntas distintas resueltas", "Acierta diez preguntas diferentes.", xp >= 10),
    logro("primer-simulacro", "trofeo", "Primer simulacro terminado", "Completa un simulacro de principio a fin.", terminados.length > 0),
    logro("cien-aciertos", "estrella", "Cien preguntas distintas resueltas", "Acierta cien preguntas diferentes.", xp >= 100),
    logro("primer-repaso", "libro", "Memoria de aventurera", "Supera un repaso espaciado.", (datos.premios ?? []).some(p => p.id.startsWith("repaso:"))),
    logro("primera-compra", "moneda", "Primera compra en Haru", "Compra un accesorio en la tienda.", (datos.compras?.length ?? 0) > 0)
  ];
  const mundos = catalogo.materias.map(materia => {
    const idMundo = `mundo:${materia.id}`;
    const dragones = intentos.filter(i => i.tipo === "dragon" && materiaDeIntento(i) === materia.id);
    const idDragon = `enfrentar-dragon:${materia.id}`;
    const progresoMateria = progresoDragon(materia, capitulos, terminados, materiaDeIntento);
    const principales = [
      logro(idMundo, "castillo", "Mundo superado", "Supera todas las misiones del mundo.", hitos.has(idMundo) || mundoSuperado(materia, capitulos, superado)),
      logro(idDragon, "dragon", "Cara a cara con el Dragón", "Inicia un desafío contra el Dragón Examen.", hitos.has(idDragon) || dragones.length > 0),
      logro(`vencer-dragon:${materia.id}`, "trofeo", "Dragón superado", "Termina el desafío con al menos 80 % de aciertos.", dragones.some(i =>
        i.preguntas.length > 0 && i.indice === i.preguntas.length
        && i.preguntas.filter(p => p.correcta).length / i.preguntas.length >= bonificaciones.aprobadoDragon)),
      logro(`dragon-veces:3:${materia.id}`, "dragon", "Aprendiz de dragones", `Enfrenta al Dragón 3 veces. Llevas ${Math.min(progresoMateria.veces, 3)} de 3.`,
        hitos.has(`enfrentar-dragon:veces3-${materia.id}`) || progresoMateria.veces >= 3),
      logro(`dragon-veces:10:${materia.id}`, "trofeo", "Cazadora de dragones", `Enfrenta al Dragón 10 veces. Llevas ${Math.min(progresoMateria.veces, 10)} de 10.`,
        hitos.has(`enfrentar-dragon:veces10-${materia.id}`) || progresoMateria.veces >= 10),
      logro(`dragon-banco:${materia.id}`, "libro", "Memoria de dragón", `Ve todas las preguntas del banco del Dragón. Has visto ${progresoMateria.bancoVisto} de ${progresoMateria.bancoTotal} preguntas.`,
        hitos.has(`enfrentar-dragon:banco-${materia.id}`) || (progresoMateria.bancoTotal > 0 && progresoMateria.bancoVisto >= progresoMateria.bancoTotal))
    ];
    const parciales = materia.capitulos.map(({ id }) => {
      const capitulo = capitulos[id];
      const avance = avanceCapitulo(capitulo, superado);
      const jefes = intentos.filter(i => i.tipo === "jefe" && i.seleccion.includes(id));
      const idJefe = `enfrentar-jefe:${id}`;
      return {
        id, nombre: capitulo.nombre,
        logros: [
          logro(`parcial:${id}`, "castillo", "Parcial completado", `Supera todas sus misiones. ${avance.completadas} de ${avance.total}.`,
            hitos.has(`parcial:${id}`) || avance.superado),
          logro(idJefe, "escudo", "Cara a cara con el jefe", "Inicia el combate del parcial.", hitos.has(idJefe) || jefes.length > 0),
          logro(`vencer-jefe:${id}`, "trofeo", "Jefe del parcial vencido", "Termina un combate con victoria.", jefes.some(i => i.combate && !i.temasElegidos && resultadoJefe(i).victoria))
        ],
        misiones: capitulo.temas.map(tema => logro(`mision:${tema.id}`, "bandera", tema.nombre,
          "Supera la misión con al menos 80 % de aciertos.", superado(tema.id)))
      };
    });
    return { id: materia.id, nombre: materia.nombre, principales, parciales };
  });
  return { generales, mundos };
}

// Las medallas académicas y de combate no se compran: se ganan con estos logros. No guardan nada nuevo,
// se calculan de la partida. Añadir aquí la materia cuando se cree una nueva.
const medallaDeMateria = { sociales: "medals-social-studies", lenguaje: "medals-language", ingles: "medals-english",
  science: "medals-science", matematicas: "medals-math", frances: "medals-french" };

export function medallasDeLogro({ mundos }) {
  const cuantos = (logros, prefijo) => logros.filter(l => l.id.startsWith(prefijo) && l.obtenido).length;
  // Las medallas de parcial (materia y Gólem) llevan el número del parcial en el rombo.
  const ganadas = (mundo, prefijo) => mundo.parciales.flatMap((parcial, indice) =>
    parcial.logros.some(l => l.id === `${prefijo}:${parcial.id}` && l.obtenido)
      ? [Number(/parcial(\d+)$/u.exec(parcial.id)?.[1] ?? indice + 1)] : []);
  const porParcial = (id, lista, requisito) => ({ id, veces: lista.length, ganadas: lista, requisito, unidad: ["parcial", "parciales"] });
  const academicas = mundos.filter(mundo => medallaDeMateria[mundo.id]).map(mundo => porParcial(medallaDeMateria[mundo.id],
    ganadas(mundo, "parcial").map(numero => ({ numero, texto: `parcial ${numero}` })), `Completa el parcial 1 de ${mundo.nombre}.`));
  const golem = porParcial("medals-boss-victory", mundos.flatMap(mundo =>
    ganadas(mundo, "vencer-jefe").map(numero => ({ numero, mundo: mundo.id, texto: `${mundo.nombre}, parcial ${numero}` }))), "Vence al jefe de un parcial.");
  return [...academicas, golem,
    // El Dragón es del año completo: una sola medalla.
    { id: "medals-dragon-victory", veces: cuantos(mundos.flatMap(m => m.principales), "vencer-dragon:"),
      requisito: "Vence a un Dragón con al menos 80 %.", unidad: ["Dragón", "Dragones"] }];
}

export function logrosObtenidos({ generales, mundos }) {
  const obtenidos = generales.filter(logro => logro.obtenido);
  for (const mundo of mundos) {
    for (const parcial of mundo.parciales) {
      const contexto = `${mundo.nombre} · ${parcial.nombre}`;
      for (const logro of [...parcial.misiones, ...parcial.logros]) {
        if (logro.obtenido) obtenidos.push({ ...logro, contexto });
      }
    }
    for (const logro of mundo.principales) {
      if (logro.obtenido) obtenidos.push({ ...logro, contexto: mundo.nombre });
    }
  }
  return obtenidos;
}
