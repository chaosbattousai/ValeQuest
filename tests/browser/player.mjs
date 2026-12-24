// Plays scenarios in real Chrome with a fixed clock and a fixed random sequence, so two runs of the same code are identical.
// Build first: node scripts/build.mjs --pages
// Each test takes an optional file and writes there every screen and saved game: to compare a refactor, record before and after.
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { firstTerm, readContent } from "../../scripts/content.mjs";
import { buildContent } from "../../src/models/content-model.mjs";
import { gameFrom, recordsOf } from "../../src/models/game-records.mjs";
import { createMission, recordCheck } from "../../src/models/missions.mjs";
import { evaluate, optionSequence } from "../../src/models/exercises.mjs";
import { selectBoss, initialLives } from "../../src/models/boss-rules.mjs";

const traceFile = process.argv[2];
export const root = new URL("../../", import.meta.url);
const server = createServer((request, response) => {
  if (request.url !== "/") { response.statusCode = 404; return response.end(); }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(readFileSync(new URL(".valequest-pages/index.html", root)));
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));

// A player who already passed every mission of Sociales and beat its golem: every challenge is open.
export const term = firstTerm("sociales");
const content = readContent(), contentVersion = content.version;
const { terms } = buildContent(content); // the steps look up the right answers here
export const right = ({ type, answer }) => ({ "single_choice": answer.optionId, "multiple_choice": answer.optionIds, "true_false": answer.value,
  written: answer.accepted?.[0], order: answer.order })[type] ?? answer.matches;
let seed = 1;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
export function passedMission(topic) {
  const mission = createMission(topic, [], random);
  mission.id = `passed-${topic.id}`; // its own id is random
  for (const [id, record] of Object.entries(mission.questions)) {
    const question = topic.questions.find(item => item.id === id);
    record.draft = right(question);
    recordCheck(mission, question, record, evaluate(question, record.draft), undefined, 1000);
  }
  return mission;
}
const chosen = selectBoss(term, list => list, (question, topic) => {
  const { options, items } = optionSequence(question, random);
  return { id: question.id, termId: term.id, topicId: topic.id, options, items, draft: null, answer: right(question), correct: true };
});
export const wonGolem = { id: "g1", subjectId: "sociales", type: "boss", selection: [term.id], ...chosen, index: chosen.questions.length, fight: true,
  starRules: 2, date: "2026-12-06T10:00:00.000Z", lives: initialLives(chosen.questions) };
export const unanswered = attempt => ({ ...attempt, index: 0, date: undefined, questions: attempt.questions.map(item => ({ ...item, answer: null, correct: null })) });
export const newGame = (extra = {}) => JSON.parse(JSON.stringify({ version: 2, activeTopicId: null, missions: {}, preferences: {}, xpIds: [], exams: [wonGolem],
  history: Object.fromEntries(term.topics.map(topic => [topic.id, [passedMission(topic)]])), ...extra }));

const browser = await chromium.launch({ channel: "chrome", headless: true });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

async function play(scenario, game, steps, store) {
  const trace = [];
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", reducedMotion: "reduce" });
  let revision = 1;
  await context.route("https://*.supabase.co/**", route => {
    const request = route.request(), url = new URL(request.url());
    const send = json => route.fulfill({ json, headers: cors });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.pathname.includes("player-sign-in")) return send({ access_token: "t", refresh_token: "r", user: { id: "player" } });
    if (url.pathname.endsWith("my_access")) return send({ user_id: "player", name: "Vale", role: "player", permissions: ["play", "view_progress"], profiles: [{ id: "p", name: "Vale" }] });
    if (url.pathname.endsWith("read_game")) return send({ profile_id: "p", revision, game: recordsOf(game) });
    if (url.pathname.endsWith("read_content_version")) return send(contentVersion);
    if (url.pathname.endsWith("save_game")) { game = gameFrom(request.postDataJSON().p_game); return send(++revision); }
    if (url.pathname.endsWith("read_store")) return send(store);
    return send([]);
  });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.setFixedTime(new Date("2026-12-20T15:00:00Z"));
  await page.addInitScript(() => {
    let state = 7;
    Math.random = () => (state = state * 16807 % 2147483647) / 2147483647;
    crypto.getRandomValues = list => { for (let i = 0; i < list.length; i++) list[i] = Math.floor(Math.random() * 4294967296); return list; };
  });
  await page.addInitScript(value => { window.testTerms = value; }, terms);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(key => /valequest\.game(?!\.)/u.test(key)))));
  async function snap(step) {
    if (!traceFile) return;
    trace.push({ step: `${scenario}: ${step}`, ...await page.evaluate(() => {
      const visible = selector => { const node = document.querySelector(selector); return node && !node.hidden ? node.innerHTML.replace(/data:[^"')\s]+/gu, "data:") : null; };
      const active = document.activeElement;
      return { view: document.querySelector("#rpg-screen").dataset.view, screen: visible("#rpg-screen"), map: visible("#map-global"), home: visible("#home-global"),
        study: visible("#adventure-global"), loki: visible("#loki"), scroll: Math.round(document.querySelector("#scroller").scrollTop),
        dialog: document.querySelector("#lookup").open ? visible("#lookup") : null, topbar: document.querySelector(".topbar").inert,
        focus: `${active.tagName}#${active.id} ${active.dataset.action ?? ""} ${active.dataset.id ?? ""}` };
    }), game: await saved() });
  }
  // Clicks through the page's own events; the last visible one, because a dialog comes after the screen behind it.
  async function press(action, id) {
    await page.locator(`[data-action="${action}"]${id ? `[data-id="${id}"]` : ""}`).filter({ visible: true }).last().click();
    await snap(`${action}${id ? ` ${id}` : ""}`);
  }
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.getByLabel("Usuario o correo").fill("Vale");
  await page.getByLabel("Contraseña", { exact: true }).fill("Clave-ficticia");
  await page.getByRole("button", { name: "Entrar a la aventura" }).click();
  await page.locator("#game").waitFor().catch(async () => { throw new Error(`The game did not open: ${await page.locator("#notice-access").innerText()} ${errors.join(" ")}`); });
  await page.waitForFunction(() => !document.querySelector("#game").inert);
  await steps({ page, press, scenario, snap, saved, title: () => page.locator("#title-rpg").textContent(), text: selector => page.locator(selector).innerText() });
  assert.deepEqual(errors, [], scenario);
  await context.close();
  return trace;
}

export const openMap = async ({ page }) => { await page.getByRole("button", { name: /Estudios Sociales/u }).first().click(); await page.locator('[data-action="go-golem"]').first().waitFor(); };


export async function runScenarios(label, scenarios, store = { schema: 1, slots: [], items: [], fits: [] }) {
  try {
    // Each scenario has its own browser context, so they run at the same time.
    const results = await Promise.allSettled(Object.entries(scenarios).map(([name, [game, steps]]) => play(name, game, steps, store)));
    const failed = Object.keys(scenarios).flatMap((name, i) => results[i].status === "rejected" ? [`${name}: ${results[i].reason.stack}`] : []);
    if (failed.length) throw new Error(failed.join("\n\n"));
    const trace = results.flatMap(result => result.value);
    if (traceFile) writeFileSync(traceFile, JSON.stringify(trace));
    console.log(`${label}: ${Object.keys(scenarios).length} scenarios played in Chrome${traceFile ? `, ${trace.length} steps recorded` : ""}.`);
  } finally { await browser.close(); server.close(); }
}
