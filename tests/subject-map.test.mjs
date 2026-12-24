// Map of the whole subject: positions of the villages and the dragon's lair, and the HTML of the view.
import { test } from "node:test";
import assert from "node:assert/strict";
import { subjectPoints, subjectRoute } from "../src/views/map-drawing.mjs";
import { subjectMapHtml } from "../src/views/subject-map-view.mjs";

const inside = ({ x, y }) => x > 0 && x < 1 && y > 0 && y < 1;
const distance = (a, b) => Math.hypot((a.x - b.x) * 1536, (a.y - b.y) * 1024);

test("puntosMateria coloca un pueblo por parcial y el dragón al final de la ruta", () => {
  assert.deepEqual(subjectPoints(0).length, 1, "sin parciales solo queda el dragón");
  assert.deepEqual(subjectPoints(-2), []);
  assert.deepEqual(subjectPoints(NaN), []);
  const final = subjectRoute.at(-1);
  for (let n = 1; n <= 12; n++) {
    const points = subjectPoints(n);
    assert.equal(points.length, n + 1, `${n} parciales + dragón`);
    assert.ok(points.every(inside), `${n}: dentro del lienzo`);
    assert.deepEqual([points.at(-1).x, points.at(-1).y], final, `${n}: el dragón está al final del camino`);
    const min = Math.min(...points.flatMap((a, i) => points.slice(i + 1).map(b => distance(a, b))));
    if (n <= 6) assert.ok(min >= 110, `${n} parciales: los nodos (112 px) no se tapan, separación ${min.toFixed(0)} px`);
  }
});

test("los pueblos siguen el orden del camino (de la esquina inferior izquierda al refugio)", () => {
  for (const n of [1, 3, 6, 9]) {
    const points = subjectPoints(n);
    const indexes = points.map(({ x, y }) => subjectRoute.reduce((best, [rx, ry], i) =>
      Math.hypot(rx - x, ry - y) < Math.hypot(subjectRoute[best][0] - x, subjectRoute[best][1] - y) ? i : best, 0));
    assert.deepEqual(indexes, [...indexes].sort((a, b) => a - b), `${n}: orden creciente a lo largo de la ruta`);
  }
});

const term = (id, extra = {}) => ({ id, name: `Parcial <${id}>`, passed: 2, total: 5, stars: 7, maxStars: 15, golemBeaten: false, golemText: "Te faltan 3 misiones", ...extra });
const base = { subject: { finalBoss: { name: "Dragón Examen" }, id: "m", name: "Estudios <Sociales>" }, dragon: { can: false, missing: ["a"], names: ["Parcial <a>"] }, selected: "a",
  drawing: i => `<svg data-i="${i}"></svg>`, companions: "" };

test("el mapa muestra un nodo por parcial y uno para el dragón, con nombres escapados", () => {
  const html = subjectMapHtml({ ...base, terms: [term("a"), term("b", { golemBeaten: true })], points: subjectPoints(2) });
  assert.equal((html.match(/class="map-node /gu) ?? []).length, 3);
  assert.match(html, /data-action="select-term" data-id="a"/u);
  assert.match(html, /data-action="select-term" data-id="dragon"/u);
  assert.match(html, /map-canvas-subject/u);
  assert.doesNotMatch(html, /<Sociales>|Parcial <a>/u, "nada sin escapar");
  assert.match(html, /Estudios &lt;Sociales&gt;/u);
  assert.match(html, /status-passed/u, "el parcial con gólem vencido se marca");
  assert.match(html, /aria-label="[^"]*Parcial 1[^"]*2 de 5 misiones[^"]*"/u);
});

test("el panel del parcial seleccionado permite entrar y desafiar al gólem", () => {
  const html = subjectMapHtml({ ...base, terms: [term("a")], points: subjectPoints(1) });
  assert.match(html, /data-action="enter-term" data-id="a"/u);
  assert.match(html, /data-action="go-golem" data-id="a"/u);
  assert.match(html, /2 de 5 misiones/u);
  assert.match(html, /7 de 15 estrellas/u);
  assert.match(html, /Te faltan 3 misiones/u);
});

test("el dragón seleccionado explica qué falta o deja desafiarlo", () => {
  const locked = subjectMapHtml({ ...base, selected: "dragon", terms: [term("a")], points: subjectPoints(1) });
  assert.match(locked, /Parcial &lt;a&gt;/u);
  assert.match(locked, /gólem completo/u);
  assert.doesNotMatch(locked, /data-mode="dragon"/u);
  const ready = subjectMapHtml({ ...base, selected: "dragon", dragon: { can: true, missing: [], names: [] }, terms: [term("a", { golemBeaten: true })], points: subjectPoints(1) });
  assert.match(ready, /data-action="bosses" data-mode="dragon"/u);
});

test("sin parciales no rompe y con muchos reparte los nodos", () => {
  const empty = subjectMapHtml({ ...base, selected: "dragon", terms: [], points: subjectPoints(0) });
  assert.equal((empty.match(/class="map-node /gu) ?? []).length, 1);
  const many = Array.from({ length: 9 }, (_, i) => term(`p${i}`));
  const html = subjectMapHtml({ ...base, selected: "p3", terms: many, points: subjectPoints(9) });
  assert.equal((html.match(/class="map-node /gu) ?? []).length, 10);
  assert.ok([...html.matchAll(/--node-x:([\d.]+)%;--node-y:([\d.]+)%/gu)].every(([, x, y]) => x > 0 && x < 100 && y > 0 && y < 100));
});

test("el título del mapa global puede recibir el foco al abrirlo", () => {
  const html = subjectMapHtml({ ...base, terms: [term("a")], points: subjectPoints(1) });
  assert.match(html, /<h1 id="map-title" tabindex="-1">/u);
});
