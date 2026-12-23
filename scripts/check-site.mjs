import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { readContent } from "./content.mjs";

const root = new URL("../", import.meta.url);
const read = file => readFileSync(new URL(file, root), "utf8");
const html = read(".valequest-pages/index.html");
const opening = '<script id="valequest-data" type="application/json">';
const home = html.indexOf(opening);
const end = home < 0 ? -1 : html.indexOf("</script>", home + opening.length);
const block = home < 0 || end < 0 ? null : html.slice(home + opening.length, end);
assert.ok(block, "Faltan los datos educativos compilados.");
const { content, images } = JSON.parse(block);
const original = readContent();
assert.equal(content.version, original.version, "La página lleva otra versión del contenido.");
assert.equal(content.tables.content_sources, undefined, "La página incluye las fuentes del material.");
for (const [name, rows] of Object.entries(original.tables)) {
  if (name === "content_sources") continue;
  assert.deepEqual(content.tables[name], rows.map(({ editor_note: _, ...row }) => row), name);
}
assert.deepEqual(Object.keys(images).sort(), [...new Set(original.tables.content_images.map(({ file }) => file))].sort(), "Faltan imágenes.");
const privateFiles = /^(?:assets\/store|material|documentacion|pruebas|references|dist|\.valequest-pages|\.publicacion-preparada)\/|^(?:valequest-(?:progreso|rescate|migracion)|ValeQuest-backup)/iu;
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0");
assert.deepEqual(tracked.filter(file => privateFiles.test(file)), [], "Git contiene archivos privados.");

assert.doesNotMatch(JSON.stringify(content), /en tu prueba|errores de tu prueba|en la prueba marcaste|te equivocaste en la prueba|guía de estudios sociales de vale/iu);
assert.deepEqual(readdirSync(new URL("../.valequest-pages/", import.meta.url)).sort(),
  ["index.html", "loki-icon.png", "manifest.webmanifest", "service-worker.js"].sort());
console.log("Compilación pública: preguntas, respuestas e identificadores conservados y referencias personales conocidas retiradas.");
