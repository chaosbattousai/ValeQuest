// Mapa global de la materia: posiciones de los pueblos y el refugio del dragón, y el HTML de la vista.
import { test } from "node:test";
import assert from "node:assert/strict";
import { puntosMateria, rutaMateria } from "../src/views/map-drawing.mjs";
import { htmlMapaMateria } from "../src/views/subject-map-view.mjs";

const dentro = ({ x, y }) => x > 0 && x < 1 && y > 0 && y < 1;
const distancia = (a, b) => Math.hypot((a.x - b.x) * 1536, (a.y - b.y) * 1024);

test("puntosMateria coloca un pueblo por parcial y el dragón al final de la ruta", () => {
  assert.deepEqual(puntosMateria(0).length, 1, "sin parciales solo queda el dragón");
  assert.deepEqual(puntosMateria(-2), []);
  assert.deepEqual(puntosMateria(NaN), []);
  const final = rutaMateria.at(-1);
  for (let n = 1; n <= 12; n++) {
    const puntos = puntosMateria(n);
    assert.equal(puntos.length, n + 1, `${n} parciales + dragón`);
    assert.ok(puntos.every(dentro), `${n}: dentro del lienzo`);
    assert.deepEqual([puntos.at(-1).x, puntos.at(-1).y], final, `${n}: el dragón está al final del camino`);
    const minimo = Math.min(...puntos.flatMap((a, i) => puntos.slice(i + 1).map(b => distancia(a, b))));
    if (n <= 6) assert.ok(minimo >= 110, `${n} parciales: los nodos (112 px) no se tapan, separación ${minimo.toFixed(0)} px`);
  }
});

test("los pueblos siguen el orden del camino (de la esquina inferior izquierda al refugio)", () => {
  for (const n of [1, 3, 6, 9]) {
    const puntos = puntosMateria(n);
    const indices = puntos.map(({ x, y }) => rutaMateria.reduce((mejor, [rx, ry], i) =>
      Math.hypot(rx - x, ry - y) < Math.hypot(rutaMateria[mejor][0] - x, rutaMateria[mejor][1] - y) ? i : mejor, 0));
    assert.deepEqual(indices, [...indices].sort((a, b) => a - b), `${n}: orden creciente a lo largo de la ruta`);
  }
});

const parcial = (id, extra = {}) => ({ id, nombre: `Parcial <${id}>`, superadas: 2, total: 5, estrellas: 7, estrellasMax: 15, golemVencido: false, golemTexto: "Te faltan 3 misiones", ...extra });
const base = { materia: { finalBoss: { name: "Dragón Examen" }, id: "m", nombre: "Estudios <Sociales>" }, dragon: { puede: false, faltan: ["a"], nombres: ["Parcial <a>"] }, seleccionado: "a",
  dibujo: i => `<svg data-i="${i}"></svg>`, companeros: "" };

test("el mapa muestra un nodo por parcial y uno para el dragón, con nombres escapados", () => {
  const html = htmlMapaMateria({ ...base, parciales: [parcial("a"), parcial("b", { golemVencido: true })], puntos: puntosMateria(2) });
  assert.equal((html.match(/class="mapa-nodo /gu) ?? []).length, 3);
  assert.match(html, /data-action="seleccionar-parcial" data-id="a"/u);
  assert.match(html, /data-action="seleccionar-parcial" data-id="dragon"/u);
  assert.match(html, /mapa-lienzo-materia/u);
  assert.doesNotMatch(html, /<Sociales>|Parcial <a>/u, "nada sin escapar");
  assert.match(html, /Estudios &lt;Sociales&gt;/u);
  assert.match(html, /estado-superada/u, "el parcial con gólem vencido se marca");
  assert.match(html, /aria-label="[^"]*Parcial 1[^"]*2 de 5 misiones[^"]*"/u);
});

test("el panel del parcial seleccionado permite entrar y desafiar al gólem", () => {
  const html = htmlMapaMateria({ ...base, parciales: [parcial("a")], puntos: puntosMateria(1) });
  assert.match(html, /data-action="entrar-parcial" data-id="a"/u);
  assert.match(html, /data-action="ir-golem" data-id="a"/u);
  assert.match(html, /2 de 5 misiones/u);
  assert.match(html, /7 de 15 estrellas/u);
  assert.match(html, /Te faltan 3 misiones/u);
});

test("el dragón seleccionado explica qué falta o deja desafiarlo", () => {
  const bloqueado = htmlMapaMateria({ ...base, seleccionado: "dragon", parciales: [parcial("a")], puntos: puntosMateria(1) });
  assert.match(bloqueado, /Parcial &lt;a&gt;/u);
  assert.match(bloqueado, /gólem completo/u);
  assert.doesNotMatch(bloqueado, /data-modo="dragon"/u);
  const listo = htmlMapaMateria({ ...base, seleccionado: "dragon", dragon: { puede: true, faltan: [], nombres: [] }, parciales: [parcial("a", { golemVencido: true })], puntos: puntosMateria(1) });
  assert.match(listo, /data-action="jefes" data-modo="dragon"/u);
});

test("sin parciales no rompe y con muchos reparte los nodos", () => {
  const vacio = htmlMapaMateria({ ...base, seleccionado: "dragon", parciales: [], puntos: puntosMateria(0) });
  assert.equal((vacio.match(/class="mapa-nodo /gu) ?? []).length, 1);
  const muchos = Array.from({ length: 9 }, (_, i) => parcial(`p${i}`));
  const html = htmlMapaMateria({ ...base, seleccionado: "p3", parciales: muchos, puntos: puntosMateria(9) });
  assert.equal((html.match(/class="mapa-nodo /gu) ?? []).length, 10);
  assert.ok([...html.matchAll(/--nodo-x:([\d.]+)%;--nodo-y:([\d.]+)%/gu)].every(([, x, y]) => x > 0 && x < 100 && y > 0 && y < 100));
});

test("el título del mapa global puede recibir el foco al abrirlo", () => {
  const html = htmlMapaMateria({ ...base, parciales: [parcial("a")], puntos: puntosMateria(1) });
  assert.match(html, /<h1 id="mapa-titulo" tabindex="-1">/u);
});
