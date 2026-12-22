// A made-up game that uses everything a saved game can hold, over the real study content.
import { firstTerm, gameContent } from "../scripts/content.mjs";

const term = firstTerm("sociales"), [topic, otherTopic] = term.temas;
const finalBossSubject = "sociales", moment = Date.parse("2026-12-05T15:30:00.250Z"), date = "2026-12-05T15:40:00.125Z";
const ofType = type => term.temas.flatMap(({ preguntas }) => preguntas).find(({ tipo }) => tipo === type);
const [choice, statement, written, match, order] = ["opcion-multiple", "verdadero-falso", "escrita", "unir", "ordenar"].map(ofType);
const ids = list => (list ?? []).map(({ id }) => id).reverse();
const shown = question => ({ opciones: ids(question.opciones), elementos: ids(question.elementos) });
const pairs = Object.fromEntries(match.elementos.map(({ id }, i) => [id, i ? match.opciones[0].id : ""]));

const check = (respuesta, estado = "correcta", extra = {}) => ({ estado, respuesta, ayudas: [], momento: moment, ...extra });
const card = (question, revisiones = [], extra = {}) => {
  const { ayudas, momento, ...last } = revisiones.at(-1) ?? {};
  return { orden: shown(question), borrador: null, revision: revisiones.length ? last : null, acertada: last.estado === "correcta", pistasVistas: 0,
    ayudas: [], ayudaEn: 0, revisiones, ...extra };
};
const round = (id, finalizado) => ({ id, indice: 0, finalizado, ejercicios: [{ baseId: choice.id, preguntaId: written.id, ficha: card(written, [check("marzo")]) }] });
export const mission = (id, extra = {}) => ({ id, repaso: false, passPercent: 80, oroRepaso: 2, fases: { practica: [choice.id, statement.id, order.id], reto: [match.id, written.id] },
  indices: { practica: 2, reto: 1 }, etapa: "reto", pausada: true,
  preguntas: {
    [choice.id]: card(choice, [check("opcion-2", "incorrecta", { ayudas: ["linea"] }), check("opcion-1")], { pistasVistas: 1, ayudas: ["linea", "pista"], ayudaEn: moment }),
    [statement.id]: card(statement, [check(false, "incorrecta")], { editadoEn: moment }),
    [order.id]: card(order, [], { borrador: ids(order.elementos) }),
    [match.id]: card(match, [check(pairs, "incorrecta", { filas: Object.fromEntries(Object.keys(pairs).map((key, i) => [key, i === 1])) })], { borrador: pairs }),
    [written.id]: card(written, [], { borrador: "mar" })
  }, refuerzo: null, refuerzosAnteriores: [], ayudas: ["linea"], ...extra });

const fightQuestion = (question, respuesta, correcta, extra = {}) => ({ id: question.id, capituloId: term.id, temaId: term.temas.find(({ preguntas }) => preguntas.includes(question)).id,
  opciones: shown(question).opciones, elementos: shown(question).elementos, borrador: null, respuesta, correcta, ...extra });
const rules = { winPercent: 80, twoStarPercent: 90, threeStarPercent: 100, topicPercent: 50, maxQuestions: 30, maxReinforcements: 5 };
const fight = (id, extra = {}) => ({ id, tipo: "jefe", materiaId: finalBossSubject, seleccion: [term.id], indice: 1, vidas: 3, combate: true, insuficientes: [], rules,
  preguntas: [fightQuestion(choice, "opcion-1", true, { fase: "Defensa", editadoEn: moment, fecha: date }), fightQuestion(statement, null, null, { borrador: true, refuerzo: true })], ...extra });

export const boughtItem = "test-cap", wonMedal = "test-medal";
export const fullGame = {
  version: 2, economia: 2, temaActivo: topic.id,
  // The current round without an earlier one, and the other way round.
  misiones: { [topic.id]: mission("m2", { refuerzo: round("r1", false), etapa: "refuerzo" }), [otherTopic.id]: mission("m3", { entrenamientoLibre: true, etapa: "leccion", pausada: false }) },
  historial: { [topic.id]: [mission("m0", { refuerzosAnteriores: [round("r2", true), round("r3", true)], etapa: "resumen" }), mission("m1", { etapa: "practica" })] },
  preferencias: { lokiMovil: false, lokiEscritorio: true, equipoTienda: { "haru-cabeza": { id: boughtItem, momento: moment }, "loki-cuello": { id: null, momento: moment } },
    medallasLucidas: [`${wonMedal}#${finalBossSubject}:2`, `${wonMedal}#3`, wonMedal], idiomas: { [term.id]: true }, repasos: { [choice.conceptoId]: moment },
    sesionesMateria: { [finalBossSubject]: { temaId: topic.id, actualizado: moment } } },
  xpIds: [written, choice, match].map(({ id }) => id), estrellasTema: { [topic.id]: 3 },
  premios: [[`mision:${topic.id}`, 10], [`golem-tema:${term.id}:${topic.id}`, 5], [`golem:${term.id}`, 50], [`dragon:${finalBossSubject}:2026-12-05`, 100], ["repaso:2026-12-05", 2], [`combate:${date}`, 3]]
    .map(([id, cantidad]) => ({ id, cantidad, momento: moment })),
  compras: [{ id: "purchase-1", accesorio: boughtItem, precio: 20, momento: moment }],
  hitosLogros: [`mundo:${finalBossSubject}`, `parcial:${term.id}`, `enfrentar-jefe:${term.id}`, `enfrentar-dragon:veces3-${finalBossSubject}`, `enfrentar-dragon:banco-${finalBossSubject}`, `enfrentar-dragon:${finalBossSubject}`],
  simulacros: [
    fight("b1", { fecha: date, cobertura: { temas: 2, cubiertos: 1 }, coberturaReducida: true, insuficientes: [{ temaId: topic.id, disponibles: 1 }], temasElegidos: [otherTopic.id, topic.id], previstas: 2, xpGanada: 1, cobreRepetido: 1, oroBono: 50, reglasEstrellas: 2, caido: true, anticipado: true, siguiendo: true }),
    // Before attempts had an id, hearts or rules.
    (({ id, vidas, combate, insuficientes, rules: _, ...old }) => ({ ...old, fecha: date, tipo: "dragon" }))(fight("old"))],
  simulacroActivo: fight("b2"), simulacrosMateria: { [finalBossSubject]: fight("b3", { tipo: "dragon" }) }, simulacrosAlternativos: [fight("b4"), fight("b5")], simulacrosAbandonados: ["b6", "b7"]
};

// The content and the two store items the game mentions.
export async function loadWhatTheGameUses(db) {
  const { contentSql, readContent } = await import("../scripts/content.mjs");
  await db.exec(contentSql(readContent()));
  await db.exec(`insert into public.store_items (id, slot_id, name, price, for_sale, kind, icon, earned_by, subject_id) values
    ('${boughtItem}', 'head', 'Gorra', 20, true, 'simple', 'a.png', null, null), ('${wonMedal}', 'medal', 'Medalla', 9, false, 'simple', 'b.png', 'term_passed', '${finalBossSubject}')`);
}
