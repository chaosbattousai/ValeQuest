// Games, copies and sync state saved before version 1.8.0 used Spanish names. This is the only place that still knows them:
// it turns that data into the current names. What it does not recognise is kept as it is, and ids and answers are never touched.
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

const same = value => value;
const each = convert => value => Array.isArray(value) ? value.map(convert) : value;
const byId = convert => value => isRecord(value) ? Object.fromEntries(Object.entries(value).map(([id, inner]) => [id, convert(inner)])) : value;
const oneOf = names => value => Object.hasOwn(names, value) ? names[value] : value;
// `fields`: old name -> new name, or -> [new name, how to convert the value].
const shape = fields => value => isRecord(value) ? Object.fromEntries(Object.entries(value).map(([name, inner]) => {
  const [current, convert] = Object.hasOwn(fields, name) ? [fields[name]].flat() : [name];
  return [current, (convert ?? same)(inner)];
})) : value;
// The first pattern that matches gives the new start of the text.
const startingWith = names => text => {
  if (typeof text !== "string") return text;
  const [old, current] = names.find(([start]) => text.startsWith(start)) ?? ["", ""];
  return current + text.slice(old.length);
};

const wholeHelps = { solucion: "solution", concepto: "concept", ejemplo: "example", glosario: "glossary" };
// Also used for the helps of the database, until every device writes the current codes.
export const currentHelp = help => Object.hasOwn(wholeHelps, help) ? wholeHelps[help] : startingWith([["pista-", "hint-"], ["tabla-", "table-"]])(help);
const helps = each(currentHelp);

const status = oneOf({ correcta: "correct", incorrecta: "incorrect", incompleta: "incomplete", vacia: "empty" });
const stage = oneOf({ leccion: "lesson", practica: "practice", reto: "challenge", resumen: "summary", refuerzo: "reinforcement" });
const order = shape({ opciones: "options", elementos: "items" });
const check = shape({ estado: ["status", status], respuesta: "answer", filas: "rows", ayudas: ["helps", helps], momento: "moment" });
const card = shape({ orden: ["order", order], borrador: "draft", revision: ["check", check], revisiones: ["checks", each(check)], acertada: "solved",
  pistasVistas: "hintsSeen", ayudas: ["helps", helps], ayudaEn: "helpedAt", editadoEn: "editedAt" });
const round = shape({ indice: "index", finalizado: "finished",
  ejercicios: ["exercises", each(shape({ preguntaId: "questionId", ficha: ["card", card] }))] });
const phases = shape({ practica: "practice", reto: "challenge" });
const mission = shape({ repaso: "review", oroRepaso: "reviewGold", entrenamientoLibre: "freeTraining", fases: ["phases", phases], indices: ["indexes", phases],
  etapa: ["stage", stage], pausada: "paused", preguntas: ["questions", byId(card)], refuerzo: ["reinforcement", round],
  refuerzosAnteriores: ["previousReinforcements", each(round)], ayudas: ["helps", helps] });

const attemptQuestion = shape({ capituloId: "termId", temaId: "topicId", fase: "phase", opciones: "options", elementos: "items", borrador: "draft",
  respuesta: "answer", correcta: "correct", editadoEn: "editedAt", fecha: "date", refuerzo: "reinforcement" });
const attempt = shape({ materiaId: "subjectId", tipo: ["type", oneOf({ jefe: "boss" })], seleccion: "selection", temasElegidos: "chosenTopics", indice: "index",
  vidas: "lives", combate: "fight", caido: "fallen", anticipado: "early", siguiendo: "following", fecha: "date", previstas: "planned",
  cobertura: ["coverage", shape({ temas: "topics", cubiertos: "covered" })], coberturaReducida: "reducedCoverage",
  insuficientes: ["insufficient", each(shape({ temaId: "topicId", disponibles: "available" }))], xpGanada: "xpEarned", cobreRepetido: "repeatedCopper",
  oroBono: "bonusGold", reglasEstrellas: "starRules", preguntas: ["questions", each(attemptQuestion)] });

const rewardId = startingWith([["mision:", "mission:"], ["golem-tema:", "golem-topic:"], ["repaso:", "review:"], ["combate:", "fight:"]]);
const milestoneId = startingWith([["mundo:", "subject:"], ["parcial:", "term:"], ["enfrentar-jefe:", "face-boss:"],
  ["enfrentar-dragon:veces", "face-dragon:times"], ["enfrentar-dragon:banco-", "face-dragon:bank-"], ["enfrentar-dragon:", "face-dragon:"]]);
const slots = { alas: "wings", mochila: "backpack", cabeza: "head", cuello: "neck", medalla: "medal", escudo: "shield" };
const wornItem = shape({ momento: "moment" });
const outfit = value => isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, worn]) =>
  [key.replace(/(?<=-)[a-z]+$/u, oneOf(slots)), wornItem(worn)])) : value;
const grade = shape({ materiaId: "subjectId", capituloId: "termId", fecha: "date", nota: "grade", maximo: "max", formato: "format", observaciones: "remarks", conceptos: "concepts" });

const preferences = shape({ lokiMovil: "lokiPhone", lokiEscritorio: "lokiDesktop", equipoTienda: ["storeEquipment", outfit], medallasLucidas: "displayedMedals",
  idiomas: "languages", repasos: "reviews", sesionesMateria: ["subjectSessions", byId(shape({ temaId: "topicId", actualizado: "updated" }))] });
const game = shape({ economia: "economy", temaActivo: "activeTopicId", misiones: ["missions", byId(mission)], historial: ["history", byId(each(mission))],
  preferencias: ["preferences", preferences], estrellasTema: "topicStars",
  premios: ["rewards", each(shape({ id: ["id", rewardId], cantidad: "count", momento: "moment" }))],
  compras: ["purchases", each(shape({ accesorio: "accessory", precio: "price", momento: "moment" }))],
  ajustesOro: ["coinAdjustments", each(shape({ cantidad: "count", motivo: "reason", momento: "moment" }))],
  hitosLogros: ["achievementMilestones", each(milestoneId)],
  simulacros: ["exams", each(attempt)], simulacroActivo: ["activeExam", attempt], simulacrosMateria: ["examsBySubject", byId(attempt)],
  simulacrosAlternativos: ["otherExams", each(attempt)], simulacrosAbandonados: "abandonedExams",
  notasReales: ["schoolGrades", each(grade)],
  notasLocales: ["localGrades", each(shape({ perfil: "profile", nota: ["grade", grade], anterior: ["previous", grade] }))] });

// Only data with the old names is changed: the current one comes back untouched.
export const currentGame = value => isRecord(value) && Object.hasOwn(value, "misiones") ? game(value) : value;
export const currentCopy = value => isRecord(value) && value.formato === "valequest-progreso"
  ? { format: "valequest-progress", profileId: value.perfilId, profile: currentGame(value.perfil) } : currentGame(value);
export const currentSyncState = shape({ perfil: "profile", pendiente: "pending", comprasConfirmadas: "confirmedPurchases",
  envio: ["sending", shape({ datos: ["data", currentGame] })] });
export const currentAccess = shape({ perfil: "profile", usuario: "username", nombre: "name" });
