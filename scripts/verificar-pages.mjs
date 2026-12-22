import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { readContent } from "./content.mjs";

const raiz = new URL("../", import.meta.url);
const leer = archivo => readFileSync(new URL(archivo, raiz), "utf8");
const html = leer(".valequest-pages/index.html");
const apertura = '<script id="datos-valequest" type="application/json">';
const inicio = html.indexOf(apertura);
const fin = inicio < 0 ? -1 : html.indexOf("</script>", inicio + apertura.length);
const bloque = inicio < 0 || fin < 0 ? null : html.slice(inicio + apertura.length, fin);
assert.ok(bloque, "Faltan los datos educativos compilados.");
const { contenido, imagenes } = JSON.parse(bloque);
const original = readContent();
assert.equal(contenido.version, original.version, "La página lleva otra versión del contenido.");
assert.equal(contenido.tables.content_sources, undefined, "La página incluye las fuentes del material.");
for (const [nombre, filas] of Object.entries(original.tables)) {
  if (nombre === "content_sources") continue;
  assert.deepEqual(contenido.tables[nombre], filas.map(({ editor_note: _, ...fila }) => fila), nombre);
}
assert.deepEqual(Object.keys(imagenes).sort(), [...new Set(original.tables.content_images.map(({ file }) => file))].sort(), "Faltan imágenes.");
const privados = /^(?:assets\/store|material|documentacion|pruebas|references|dist|\.valequest-pages|\.publicacion-preparada)\/|^(?:valequest-(?:progreso|rescate|migracion)|ValeQuest-respaldo)/iu;
const versionados = execFileSync("git", ["ls-files", "-z"], { cwd: raiz, encoding: "utf8" }).split("\0");
assert.deepEqual(versionados.filter(archivo => privados.test(archivo)), [], "Git contiene archivos privados.");

assert.doesNotMatch(JSON.stringify(contenido), /en tu prueba|errores de tu prueba|en la prueba marcaste|te equivocaste en la prueba|guía de estudios sociales de vale/iu);
assert.deepEqual(readdirSync(new URL("../.valequest-pages/", import.meta.url)).sort(),
  ["index.html", "loki-icono.png", "manifest.webmanifest", "service-worker.js"].sort());
console.log("Compilación pública: preguntas, respuestas e identificadores conservados y referencias personales conocidas retiradas.");
