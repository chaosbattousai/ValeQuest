import { firstTerm } from "../scripts/content.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { evaluate, normalizeText, optionSequence, solution } from "../src/models/exercises.mjs";
import { createLoki } from "../src/views/loki-view.mjs";
import { noteHelp, createMission, pendingOf, prepareReinforcement, recordCheck, restoreMission } from "../src/models/missions.mjs";
import { openGameStorage } from "../src/data/game-storage.mjs";
import { gameKey } from "../src/data/player-storage.mjs";
import { conceptsForReview, mastery } from "../src/models/mastery.mjs";

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const { topics } = firstTerm("sociales");
const sprites = read("../assets/loki/states.json");
const [firstTopic] = topics;
const questions = topics.flatMap(topic => topic.questions);
const byType = type => questions.find(question => question.type === type);
const ids = mission => [...mission.phases.practice, ...mission.phases.challenge];

test("dominio y repaso respetan evidencia mínima, peso reciente y umbral temporal", () => {
  const sample = (moment, status, helps = []) => ({ conceptId: "concept", moment, status, helps });
  const rightCount = [sample(1, "correct"), sample(2, "correct"), sample(3, "correct")];
  assert.equal(mastery(rightCount.slice(0, 2)), "Sin evaluar");
  assert.equal(mastery(rightCount), "100 %");
  assert.equal(mastery(rightCount.map(d => ({ ...d, status: "incorrect" }))), "0 %");
  assert.equal(mastery(rightCount.map(d => ({ ...d, helps: ["hint"] }))), "50 %");
  assert.equal(mastery([sample(1, "correct"), sample(2, "correct"), sample(3, "incorrect")]), "50 %");
  const week = 7 * 24 * 60 * 60 * 1000;
  assert.deepEqual(conceptsForReview(rightCount, {}, week + 2), []);
  assert.deepEqual(conceptsForReview(rightCount, {}, week + 3), ["concept"]);
  assert.deepEqual(conceptsForReview(rightCount, { concept: week + 3 }, week + 4), []);
  assert.deepEqual(conceptsForReview(rightCount.slice(0, 2), {}, week + 4), []);
});

function generator(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

test("el motor corrige las 213 preguntas con las claves y variantes publicadas", () => {
  assert.equal(questions.length, 213);
  for (const question of questions) {
    const { accepted, optionId, value, matches, order } = question.answer;
    for (const answer of accepted ?? [optionId ?? value ?? matches ?? order]) {
      assert.equal(evaluate(question, answer).status, "correct", question.id);
    }
    assert.equal(evaluate(question, null).status, "empty", question.id);
    assert.ok(solution(question).every(Boolean), question.id);
  }
});

test("feedback para respuesta parcial e incorrecta, incluidos falsos y filas", () => {
  const fake = questions.find(p => p.type === "true_false" && p.answer.value === false);
  assert.equal(evaluate(fake, false).status, "correct");
  assert.equal(evaluate(fake, true).status, "incorrect");
  assert.equal(evaluate(byType("written"), "una respuesta ajena").status, "incorrect");
  const multiple = byType("single_choice");
  assert.equal(evaluate(multiple, multiple.options.find(o => o.id !== multiple.answer.optionId).id).status, "incorrect");
  const ordered = byType("order");
  const order = ordered.answer.order;
  assert.equal(evaluate(ordered, [order[0]]).status, "incomplete");
  assert.equal(evaluate(ordered, [...order].reverse()).status, "incorrect");
  for (const type of ["match", "classify"]) {
    const question = byType(type);
    const answers = question.answer.matches;
    const [first, second] = Object.keys(answers);
    const foreign = question.options.find(o => o.id !== answers[first]).id;
    assert.equal(evaluate(question, { [first]: answers[first] }).status, "incomplete");
    const result = evaluate(question, { ...answers, [first]: foreign });
    assert.equal(result.status, "incorrect");
    assert.equal(result.rows[first], false);
    assert.equal(result.rows[second], true);
  }
});

test("normaliza las variantes de escritura de Sociales y conserva tildes cuando se evalúan", () => {
  assert.equal(normalizeText(" « MONARQUÍA. » ", true), "monarquia");
  assert.notEqual(normalizeText("papá"), normalizeText("papa"));
  assert.equal(normalizeText("3,5."), normalizeText("3.5"));
  assert.equal(normalizeText("didn’t"), normalizeText("didn't"));
});

test("práctica y reto incluyen todos los formatos disponibles en la primera misión y evitan repeticiones", () => {
  for (const topic of topics) {
    const bank = new Map(topic.questions.map(p => [p.id, p]));
    for (let seed = 1; seed <= 12; seed++) {
      const mission = createMission(topic, [], generator(seed));
      const first = ids(mission);
      assert.equal(first.length, topic.missionSize ?? 8);
      assert.equal(new Set(first).size, first.length);
      assert.deepEqual(new Set(mission.phases.practice.map(id => bank.get(id).type)), new Set(topic.questions.map(p => p.type)));
      assert.deepEqual(restoreMission(topic, JSON.parse(JSON.stringify(mission))), mission);
      const second = ids(createMission(topic, first, generator(seed + 1)));
      assert.equal(new Set(second).size, first.length);
      const unavoidable = Math.max(0, 2 * first.length - bank.size);
      assert.equal(second.filter(id => first.includes(id)).length, unavoidable, topic.id);
    }
  }
  const order = byType("order");
  const disorder = optionSequence(order, () => .999);
  assert.notDeepEqual(disorder.items, order.answer.order);
  assert.deepEqual(new Set(disorder.items), new Set(order.answer.order));
});

test("la siguiente misión incluye conceptos señalados en una evaluación escolar", () => {
  const concept = firstTopic.questions.at(-1).conceptId;
  for (let seed = 1; seed <= 20; seed++) {
    const mission = createMission(firstTopic, [], generator(seed), [concept]);
    assert.ok(mission.phases.practice.some(id => firstTopic.questions.find(p => p.id === id).conceptId === concept));
  }
});

test("restaura borrador y etapa, admite bancos pequeños y protege un perfil desconocido", () => {
  const session = createMission(firstTopic, [], generator(1));
  const id = session.phases.practice[0];
  const [option] = session.questions[id].order.options;
  session.questions[id].draft = option;
  session.stage = "practice";
  session.paused = true;
  const copy = JSON.parse(JSON.stringify(session));
  assert.deepEqual(restoreMission(firstTopic, copy), session);
  copy.questions[id].draft = "id-borrado";
  assert.equal(restoreMission(firstTopic, copy), null);
  const small = { questions: [firstTopic.questions[0]] };
  assert.deepEqual(createMission(small).phases, { practice: [small.questions[0].id], challenge: [] });

  const values = new Map();
  const notices = [];
  const storage = () => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
  const options = { storage, topics: new Map(topics.map(t => [t.id, t])), report: message => notices.push(message) };
  const record = openGameStorage(options);
  record.data.missions[firstTopic.id] = session;
  record.data.activeTopicId = firstTopic.id;
  record.save();
  assert.deepEqual(openGameStorage({ ...options, report: assert.fail }).data, record.data);
  values.set(gameKey, JSON.stringify({ version: 9, missions: {} }));
  openGameStorage(options).save();
  assert.equal(JSON.parse(values.get(gameKey)).version, 9);
  const withoutPermission = openGameStorage({ ...options, storage() { throw new Error("Denegado"); } });
  withoutPermission.save();
  assert.equal(notices.length, 2);
});

test("migra la fase 2 y recupera por copia aun con almacenamiento denegado", () => {
  const old = createMission(firstTopic, [], generator(13));
  const id = old.phases.practice[0];
  old.stage = "practice";
  old.questions[id].hintsSeen = 1;
  old.questions[id].draft = old.questions[id].order.options[0];
  const previous = { version: 1, activeTopicId: firstTopic.id, missions: { [firstTopic.id]: old } };
  const values = new Map([[gameKey, JSON.stringify(previous)]]);
  const space = { getItem: key => values.get(key) ?? null, setItem: (key, fact) => values.set(key, fact) };
  const catalogue = new Map(topics.map(topic => [topic.id, topic]));
  const profile = openGameStorage({ storage: () => space, topics: catalogue, report: assert.fail });
  assert.equal(profile.save(), true);
  const migrated = profile.data.missions[firstTopic.id];
  assert.deepEqual(migrated.phases, old.phases);
  assert.deepEqual(migrated.questions[id].order, old.questions[id].order);
  assert.equal(migrated.questions[id].draft, old.questions[id].draft);
  assert.deepEqual(migrated.questions[id].helps, ["hint-1"]);

  const otherTopic = { ...firstTopic, id: "term-new" };
  const notices = [];
  const locked = openGameStorage({
    storage() { throw new Error("Denegado"); },
    topics: new Map([...catalogue, [otherTopic.id, otherTopic]]),
    report: message => notices.push(message)
  });
  assert.equal(locked.importGame(locked.readCopy(profile.exportGame())), false);
  assert.deepEqual(locked.data, profile.data);
  assert.equal(notices.length, 1);
  assert.throws(() => locked.readCopy("{"), SyntaxError);
  const damaged = JSON.parse(profile.exportGame());
  damaged.profile.missions[firstTopic.id].phases.practice[0] = "inexistente";
  assert.throws(() => locked.readCopy(JSON.stringify(damaged)), /incompatible/);
  assert.deepEqual(locked.data, profile.data);
});

test("un respaldo conserva XP por pregunta y rechaza premios duplicados o desconocidos", () => {
  const catalogue = new Map(topics.map(topic => [topic.id, topic]));
  const values = new Map();
  const space = { getItem: key => values.get(key) ?? null, setItem: (key, fact) => values.set(key, fact) };
  const profile = openGameStorage({ storage: () => space, topics: catalogue, report: assert.fail });
  profile.data.xpIds = [firstTopic.questions[0].id];
  profile.save();
  assert.deepEqual(openGameStorage({ storage: () => space, topics: catalogue, report: assert.fail }).data.xpIds,
    profile.data.xpIds);
  const copy = JSON.parse(profile.exportGame());
  copy.profile.xpIds.push(copy.profile.xpIds[0]);
  assert.throws(() => profile.readCopy(JSON.stringify(copy)), /incompatible/);
  copy.profile.xpIds = ["question-inexistente"];
  assert.throws(() => profile.readCopy(JSON.stringify(copy)), /incompatible/);
  assert.equal(profile.data.xpIds.length, 1);
});

test("con 15 de 20 repasa solo 5 y recupera un acierto sin contar dos veces la misma pregunta", () => {
  const original = Array.from({ length: 20 }, (_, i) => ({
    id: `base-${i}`, conceptId: `concept-${i}`, type: "true_false", difficulty: 1,
    answer: { value: true }, hints: ["help"]
  }));
  const variants = original.map(p => ({ ...p, id: `variant-${p.id}`, answer: { value: false } }));
  const topic = { questions: [...original, ...variants] };
  const bank = new Map(topic.questions.map(p => [p.id, p]));
  const mission = createMission({ questions: [original[0]] });
  mission.phases.practice = original.map(p => p.id);
  mission.questions = Object.fromEntries(original.map(p => [p.id, createMission({ questions: [p] }).questions[p.id]]));
  const record = (question, card, value, baseId) => {
    card.draft = value;
    recordCheck(mission, question, card, evaluate(question, value), baseId, 100);
  };
  original.forEach((p, i) => record(p, mission.questions[p.id], i < 15));
  const pending = pendingOf(mission);
  assert.deepEqual(pending, original.slice(15).map(p => p.id));
  record(original[15], mission.questions[pending[0]], true);
  assert.equal(pendingOf(mission).length, 5);

  const round = prepareReinforcement(mission, bank, 101, generator(1));
  assert.deepEqual(round.exercises.map(e => e.baseId), pending);
  assert.deepEqual(round.exercises.map(e => e.questionId), pending.map(id => `variant-${id}`));
  const [first, second] = round.exercises;
  record(bank.get(first.questionId), first.card, false, first.baseId);
  record(bank.get(first.questionId), first.card, false, first.baseId);
  assert.equal(first.card.checks.length, 1);
  assert.equal(pendingOf(mission).length, 4);
  noteHelp(second.card, "solution", 101);
  record(bank.get(second.questionId), second.card, false, second.baseId);
  assert.equal(pendingOf(mission).length, 4);
  mission.stage = "reinforcement";
  round.index = 1;
  assert.deepEqual(restoreMission(topic, JSON.parse(JSON.stringify(mission))), mission);
  assert.equal(prepareReinforcement(mission, bank, 102), round);
});

test("aplaza una repetición exacta si el concepto carece de variantes disponibles", () => {
  const question = byType("order");
  const mission = createMission({ questions: [question] });
  const card = mission.questions[question.id];
  card.draft = [...question.answer.order].reverse();
  recordCheck(mission, question, card, evaluate(question, card.draft), undefined, 20);
  assert.ok(card.helps.includes("solution"));
  const bank = new Map([[question.id, question]]);
  assert.equal(prepareReinforcement(mission, bank, 21), null);
  assert.equal(prepareReinforcement(mission, bank, 20 + 24 * 60 * 60 * 1000).exercises[0].questionId, question.id);
});

test("Loki recorre sus poses, cancela eventos al cambiar de pregunta y respeta movimiento reducido", context => {
  let now = 0;
  let counter = 0;
  const timers = new Map();
  context.mock.method(globalThis, "setTimeout", (run, wait) => {
    timers.set(++counter, { run, in: now + wait });
    return counter;
  });
  context.mock.method(globalThis, "clearTimeout", id => timers.delete(id));
  context.mock.method(Math, "random", () => 0);
  const originalImage = globalThis.Image;
  const preloads = [];
  globalThis.Image = class {
    set src(url) { preloads.push(url); }
  };
  context.after(() => {
    if (originalImage === undefined) delete globalThis.Image;
    else globalThis.Image = originalImage;
  });

  function advance(ms) {
    const end = now + ms;
    for (;;) {
      const [id, next] = [...timers].sort(([, a], [, b]) => a.in - b.in)[0] ?? [];
      if (!next || next.in > end) break;
      now = next.in;
      timers.delete(id);
      next.run();
    }
    now = end;
  }
  const root = { dataset: {} };
  const image = {};
  const phrase = {};
  const reduced = { matches: false, addEventListener(_, listen) { this.change = listen; } };
  const loki = createLoki({ root, image, phrase, resources: sprites, reducedMotion: reduced });
  const pose = status => assert.equal(root.dataset.pose, status);
  assert.equal(preloads.length, Object.keys(sprites.states).length + (sprites.states.blink ? 0 : 1));
  pose("idle");
  advance(6200);
  pose("blink");
  advance(170);
  pose("idle");
  loki.openHelp(true);
  pose("thinking");
  advance(60000);
  pose("thinking");
  loki.closeHelp();
  loki.openHelp();
  pose("explaining");
  loki.changeContext("second", "Nueva pregunta");
  pose("idle");
  assert.equal(phrase.textContent, "Nueva pregunta");
  for (const reaction of ["happy", "encourage", "celebrate"]) {
    loki.react(reaction);
    pose(reaction);
    advance(4000);
    pose("idle");
  }
  reduced.matches = true;
  reduced.change();
  advance(6200);
  pose("idle");
  advance(45000);
  pose("sleep");
  loki.activate();
  pose("idle");
  loki.pause(true);
  loki.activate();
  pose("sleep");
  loki.pause(false);
  pose("idle");
});
