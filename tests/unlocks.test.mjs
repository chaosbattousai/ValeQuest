// Locks of the golem and the dragon, and gold of the golem of chosen topics.
import { firstTerm } from "../scripts/content.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { finalBossBeaten, finalBossState, golemStateOf, fullGolemBeaten, pendingMissions, goldPerTopic, eligibleTopics } from "../src/models/unlocks.mjs";
import { originalRules } from "../src/models/game-rules.mjs";
import { rewardGolem, rewardChosenGolem, rewardGolems } from "../src/models/rewards.mjs";

// The smallest attempt that `bossResult` takes for a victory (all right) or a defeat.
const attempt = ({ selection = ["p1"], type = "boss", fight = true, victory = true, chosenTopics, subjectId = "m" } = {}) => {
  const questions = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, topicId: "t", correct: victory || i < 2 }));
  return { type, fight, subjectId, selection, questions, index: 10, fallen: !victory, ...(chosenTopics ? { chosenTopics } : {}) };
};
const term = (id, n) => ({ id, name: id, topics: Array.from({ length: n }, (_, i) => ({ id: `${id}-t${i}`, name: `Tema ${i}`,
  questions: [{ id: `${id}-t${i}-q`, inExams: true }] })) });

test("el gólem completo se reconoce solo en combates completos con victoria", () => {
  assert.equal(fullGolemBeaten([attempt()], "p1"), true);
  assert.equal(fullGolemBeaten([attempt({ chosenTopics: ["p1-t0"] })], "p1"), false, "el elegido no cuenta");
  assert.equal(fullGolemBeaten([attempt({ victory: false })], "p1"), false);
  assert.equal(fullGolemBeaten([attempt({ fight: false, type: "dragon" })], "p1"), false, "un Dragón no es un gólem");
  assert.equal(fullGolemBeaten([attempt({ selection: ["p2"] })], "p1"), false);
  assert.equal(fullGolemBeaten(undefined, "p1"), false);
});

test("estadoGolem: misiones pendientes, vencido y parcial sin temas", () => {
  const cap = term("p1", 3);
  const passed = new Set(["p1-t0", "p1-t1", "p1-t2"]);
  assert.deepEqual(golemStateOf(cap, id => passed.has(id), []), { can: true, beaten: false, pending: [] });
  const some = new Set(["p1-t0"]);
  const part = golemStateOf(cap, id => some.has(id), []);
  assert.equal(part.can, false);
  assert.deepEqual(part.pending.map(t => t.id), ["p1-t1", "p1-t2"]);
  const earned = golemStateOf(cap, () => false, [attempt()]);
  assert.deepEqual([earned.can, earned.beaten, earned.pending.length], [true, true, 3], "lo ya vencido se puede volver a desafiar");
  assert.equal(golemStateOf({ id: "p0", topics: [] }, () => true, []).can, false, "sin temas no hay gólem");
  assert.deepEqual(pendingMissions(cap, () => true), []);
});

test("temasElegibles: superados y con preguntas aptas", () => {
  const cap = term("p1", 3);
  cap.topics[1].questions = [{ id: "x", inExams: false }];
  assert.deepEqual(eligibleTopics(cap, () => true).map(t => t.id), ["p1-t0", "p1-t2"]);
  assert.deepEqual(eligibleTopics(cap, id => id === "p1-t0").map(t => t.id), ["p1-t0"]);
});

test("estadoDragon exige el gólem completo de todos los parciales", () => {
  const subject = { id: "m", terms: [{ id: "p1" }, { id: "p2" }] };
  assert.deepEqual(finalBossState(subject, [attempt({ selection: ["p1"] })]), { can: false, missing: ["p2"] });
  assert.deepEqual(finalBossState(subject, [attempt({ selection: ["p1"] }), attempt({ selection: ["p2"] })]), { can: true, missing: [] });
  assert.equal(finalBossState(subject, [attempt({ selection: ["p1"] }), attempt({ selection: ["p2"], chosenTopics: ["p2-t0"] })]).can, false);
  assert.deepEqual(finalBossState({ id: "m", terms: [] }, []), { can: false, missing: [] }, "sin parciales no hay dragón");
  assert.equal(finalBossState({ id: "m", terms: [{ id: "p1" }] }, [attempt()]).can, true, "un solo parcial");
});

test("quien ya ganó un Dragón puede volver a desafiarlo", () => {
  const subject = { id: "m", terms: [{ id: "p1" }, { id: "p2" }] };
  const dragon = attempt({ type: "dragon", fight: false, selection: ["p1", "p2"] });
  assert.equal(finalBossBeaten([dragon], "m"), true);
  assert.equal(finalBossBeaten([attempt({ type: "dragon", fight: false, victory: false })], "m"), false);
  assert.equal(finalBossBeaten([dragon], "other"), false);
  assert.equal(finalBossState(subject, [dragon]).can, true, "lo ya ganado se respeta aunque falten gólems");
});

test("oroPorTema: 80 % de la porción, redondeado hacia abajo", () => {
  assert.equal(originalRules.bossReward, 100);
  assert.equal(goldPerTopic(12), 6);
  assert.equal(goldPerTopic(18), 4);
  assert.equal(goldPerTopic(1), 80);
  assert.equal(goldPerTopic(0), 0);
  assert.equal(goldPerTopic(200), 0, "con demasiados temas la porción se redondea a 0");
});

const total = data => (data.rewards ?? []).reduce((s, p) => s + p.count, 0);

test("gólem elegido: paga por tema nuevo, una sola vez, y nada si el completo ya se cobró", () => {
  const data = {};
  assert.equal(rewardChosenGolem(data, "p1", ["a", "b", "c"], 12), 18);
  assert.equal(rewardChosenGolem(data, "p1", ["a", "b", "c"], 12), 0, "repetir no paga");
  assert.equal(rewardChosenGolem(data, "p1", ["c", "d"], 12), 6, "solo el tema nuevo");
  const alreadyComplete = { rewards: [{ id: "golem:p1", count: 100, moment: 1 }] };
  assert.equal(rewardChosenGolem(alreadyComplete, "p1", ["a"], 12), 0, "el completo ya se cobró");
  assert.equal(total(alreadyComplete), 100);
});

test("gólem completo paga el resto y nunca se supera el 100 por parcial", () => {
  const middle = {};
  rewardChosenGolem(middle, "p1", ["a", "b", "c", "d", "e", "f"], 12); // 6 × 6 = 36
  assert.equal(rewardGolem(middle, "p1"), 64);
  assert.equal(total(middle), 100);
  assert.equal(rewardGolem(middle, "p1"), 0, "una sola vez");
  const all = {};
  rewardChosenGolem(all, "p1", Array.from({ length: 12 }, (_, i) => `t${i}`), 12); // 12 × 6 = 72
  assert.equal(rewardGolem(all, "p1"), 28);
  assert.equal(total(all), 100);
  assert.equal(rewardGolem({}, "p1"), 100, "sin elegidos paga lo de siempre");
  const leftover = { rewards: Array.from({ length: 12 }, (_, i) => ({ id: `golem-topic:p1:t${i}`, count: 9, moment: 1 })) };
  assert.equal(rewardGolem(leftover, "p1"), 0, "si ya se cobró casi todo no inventa un pago negativo");
});

test("premiarGolems procesa los intentos en orden y no duplica", () => {
  const complete = attempt();
  const chosen = attempt({ chosenTopics: ["t0", "t1"] });
  const a = {};
  const newA = rewardGolems(a, "p1", 12, [chosen, complete]);
  assert.deepEqual(newA.map(p => p.count), [6, 6, 88]);
  assert.equal(total(a), 100);
  assert.deepEqual(rewardGolems(a, "p1", 12, [chosen, complete]), [], "repetir no duplica");
  const b = {};
  const newB = rewardGolems(b, "p1", 12, [complete, chosen]);
  assert.deepEqual(newB.map(p => p.count), [100], "elegido después del completo no paga");
  assert.equal(total(b), 100);
  assert.deepEqual(rewardGolems({}, "p1", 12, [attempt({ victory: false }), attempt({ selection: ["p2"] })]), [], "derrotas y otros parciales no pagan");
});

// --- Cards of the challenge room ---
import { finalBossCardHtml, golemCardsHtml } from "../src/views/boss-cards-view.mjs";

const baseGolem = { term: { boss: { name: "Gólem Ancestral" }, id: "p1", name: "Primer parcial", topics: [{ id: "a" }, { id: "b" }, { id: "c" }] }, fullGold: 100, goldPerTopic: 6,
  maxQuestions: 60, evaluatedTopics: 3, active: false, art: "" };

test("gólem bloqueado: avisa cuántas misiones faltan, las enlaza y no ofrece iniciar", () => {
  const html = golemCardsHtml({ ...baseGolem, status: { can: false, beaten: false, pending: [{ id: "b", name: "Tema <B>" }, { id: "c", name: "Tema C" }] }, eligible: [{ id: "a", name: "Tema A" }] });
  assert.match(html, /Te faltan 2 misiones/u);
  assert.match(html, /data-action="change-topic" data-id="b"/u);
  assert.match(html, /Tema &lt;B&gt;/u, "nombres escapados");
  assert.doesNotMatch(html, /data-action="start-boss"/u);
  assert.match(html, /name="topic-chosen" value="a"/u, "el elegido sí se ofrece con los temas superados");
  assert.doesNotMatch(html, /value="b"/u);
  assert.match(html, /data-action="start-boss-chosen"/u);
});

test("gólem con una sola misión pendiente usa el singular", () => {
  const html = golemCardsHtml({ ...baseGolem, status: { can: false, beaten: false, pending: [{ id: "c", name: "Tema C" }] }, eligible: [] });
  assert.match(html, /Te falta 1 misión/u);
});

test("gólem habilitado o ya vencido muestra el botón y el resto de la información", () => {
  const ready = golemCardsHtml({ ...baseGolem, status: { can: true, beaten: false, pending: [] }, eligible: [{ id: "a", name: "A" }] });
  assert.match(ready, /data-action="start-boss"[^>]*>[^<]*(<[^>]+>)*Desafiar al jefe/u);
  assert.doesNotMatch(ready, /Te falt/u);
  const beaten = golemCardsHtml({ ...baseGolem, status: { can: true, beaten: true, pending: [{ id: "b", name: "B" }] }, eligible: [] });
  assert.match(beaten, /Volver a desafiar/u);
  assert.match(beaten, /data-action="start-boss"/u, "lo ya vencido se puede repetir aunque falten misiones");
});

test("el gólem de temas elegidos explica el oro y qué falta cuando no hay temas superados", () => {
  const without = golemCardsHtml({ ...baseGolem, status: { can: false, beaten: false, pending: [{ id: "a", name: "A" }] }, eligible: [] });
  assert.match(without, /Supera la misión de al menos un tema/u);
  assert.doesNotMatch(without, /data-action="start-boss-chosen"/u);
  const withGame = golemCardsHtml({ ...baseGolem, status: { can: false, beaten: false, pending: [] }, eligible: [{ id: "a", name: "A" }] });
  assert.match(withGame, /6 monedas de cobre/u, "muestra lo que paga cada tema nuevo");
  assert.match(withGame, /no desbloquea al Dragón/u);
});

test("la sala sin temas evaluables no ofrece desafiar", () => {
  const html = golemCardsHtml({ ...baseGolem, evaluatedTopics: 0, status: { can: true, beaten: false, pending: [] }, eligible: [] });
  assert.doesNotMatch(html, /data-action="start-boss"/u);
});

test("dragón bloqueado nombra los parciales que faltan; habilitado deja iniciar", () => {
  const entry = { subject: { id: "m", finalBoss: { name: "Dragón Examen" }, name: "Materia", terms: [{ id: "p1" }, { id: "p2" }] }, name: "Dragón Examen", nameOf: id => ({ p1: "Primer parcial", p2: "Segundo <parcial>" })[id],
    active: false, art: "", options: "<label>opciones</label>" };
  const locked = finalBossCardHtml({ ...entry, status: { can: false, missing: ["p2"] } });
  assert.match(locked, /Segundo &lt;parcial&gt;/u);
  assert.match(locked, /gólem completo/u);
  assert.doesNotMatch(locked, /start-dragon/u);
  assert.doesNotMatch(locked, /opciones/u);
  const ready = finalBossCardHtml({ ...entry, status: { can: true, missing: [] } });
  assert.match(ready, /data-action="start-dragon"/u);
  assert.match(ready, /opciones/u);
  const isPaused = finalBossCardHtml({ ...entry, active: true, status: { can: true, missing: [] } });
  assert.doesNotMatch(isPaused, /start-dragon/u);
});

test("un temasElegidos que no es lista no cuenta como completo ni paga", () => {
  const odd = { ...attempt(), chosenTopics: "x" };
  assert.equal(fullGolemBeaten([odd], "p1"), false);
  assert.deepEqual(rewardGolems({}, "p1", 12, [odd]), []);
});

test("el gólem elegido solo paga temas del parcial, sin repetir", () => {
  const data = {};
  const added = rewardGolems(data, "p1", ["a", "b", "c"], [attempt({ chosenTopics: ["a", "zz", "a", "other"] })]);
  assert.deepEqual(added.map(p => p.id), ["golem-topic:p1:a"]);
  assert.equal(added[0].count, goldPerTopic(3));
});

// --- Saved game: a copy must not bring wrong chosenTopics ---
import { openGameStorage } from "../src/data/game-storage.mjs";
import { gameKey } from "../src/data/player-storage.mjs";
import { optionSequence } from "../src/models/exercises.mjs";

test("el perfil acepta un gólem elegido válido y rechaza un temasElegidos que no es lista de textos", () => {
  const sociales = firstTerm("sociales");
  const correctOf = p => p.type === "single_choice" ? p.answer.optionId : p.type === "multiple_choice" ? p.answer.optionIds
    : p.type === "true_false" ? p.answer.value : p.type === "written" ? p.answer.accepted[0]
      : p.type === "order" ? p.answer.order : p.answer.matches;
  const chosen = sociales.topics.flatMap(t => t.questions.slice(0, 1).map(p => ({ p, t }))).slice(0, 5);
  const victory = extra => ({ id: "v", subjectId: "sociales", type: "boss", selection: [sociales.id], index: 5, fight: true, date: "2026-12-01T10:00:00.000Z",
    questions: chosen.map(({ p, t }) => { const o = optionSequence(p);
      return { id: p.id, termId: sociales.id, topicId: t.id, options: o.options, items: o.items, draft: null, answer: correctOf(p), correct: true }; }), ...extra });
  const load = exam => {
    const values = new Map(); const notices = [];
    const storage = () => ({ getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) });
    const options = { storage, topics: new Map(sociales.topics.map(t => [t.id, t])), report: m => notices.push(m) };
    const initial = openGameStorage(options);
    values.set(gameKey, JSON.stringify({ ...initial.data, exams: [exam] }));
    openGameStorage({ ...options, report: m => notices.push(m) });
    return notices;
  };
  assert.deepEqual(load(victory({})), [], "sin temasElegidos (los antiguos) carga");
  assert.deepEqual(load(victory({ chosenTopics: [chosen[0].t.id] })), [], "un gólem elegido válido carga");
  for (const bad of ["x", 5, null, [1], [{}]]) assert.notDeepEqual(load(victory({ chosenTopics: bad })), [], `temasElegidos ${JSON.stringify(bad)} debe rechazarse`);
});

test("la tarjeta del dragón explica que cubre todos los temas de los parciales elegidos", () => {
  const entry = { subject: { id: "m", finalBoss: { name: "Dragón Examen" }, name: "Materia", terms: [{ id: "p1" }] }, name: "Dragón Examen", nameOf: id => id, active: false, art: "", options: "<label>x</label>", maxQuestions: 60 };
  const ready = finalBossCardHtml({ ...entry, status: { can: true, missing: [] } });
  assert.match(ready, /todos los temas de los parciales que elijas/u);
  assert.match(ready, /al menos una pregunta de cada uno/u);
  assert.match(ready, /hasta 60 preguntas/u);
});
