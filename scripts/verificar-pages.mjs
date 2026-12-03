import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const leer = archivo => readFileSync(new URL(archivo, raiz), "utf8");
const html = leer(".valequest-pages/index.html");
const apertura = '<script id="datos-valequest" type="application/json">';
const inicio = html.indexOf(apertura);
const fin = inicio < 0 ? -1 : html.indexOf("</script>", inicio + apertura.length);
const bloque = inicio < 0 || fin < 0 ? null : html.slice(inicio + apertura.length, fin);
assert.ok(bloque, "Faltan los datos educativos compilados.");
const { catalogo, capitulos } = JSON.parse(bloque);
const original = JSON.parse(leer("contenido/catalogo.json"));
assert.deepEqual(catalogo, original, "Cambió el catálogo de materias y parciales.");
const privados = /^(?:assets\/store|material|documentacion|pruebas|references|dist|\.valequest-pages|\.publicacion-preparada)\/|^(?:valequest-(?:progreso|rescate|migracion)|ValeQuest-respaldo)/iu;
const versionados = execFileSync("git", ["ls-files", "-z"], { cwd: raiz, encoding: "utf8" }).split("\0");
assert.deepEqual(versionados.filter(archivo => privados.test(archivo)), [], "Git contiene archivos privados.");

for (const materia of original.materias) {
  for (const entrada of materia.capitulos) {
    const anterior = JSON.parse(leer(`contenido/${entrada.archivo}`));
    const publicado = capitulos[entrada.id];
    assert.deepEqual(publicado.temas.map(tema => tema.id), anterior.temas.map(tema => tema.id));
    for (const [indice, tema] of anterior.temas.entries()) {
      const preguntas = publicado.temas[indice].preguntas;
      assert.equal(preguntas.length, tema.preguntas.length, tema.id);
      for (const [posicion, pregunta] of tema.preguntas.entries()) {
        const { pistaOriginal: anteriorPista, ...anteriorPregunta } = pregunta;
        const { pistaOriginal: publicaPista, ...publicaPregunta } = preguntas[posicion];
        assert.deepEqual(publicaPregunta, anteriorPregunta, pregunta.id);
        const prevista = anteriorPista?.replace(/ \(En la prueba marcaste [FV]\.\)/gu, "");
        assert.equal(publicaPista, prevista, pregunta.id);
      }
    }
    for (const fuente of publicado.fuentes ?? []) {
      assert.equal(fuente.archivo, undefined, "Una fuente incluye una ruta de material original.");
      assert.equal(fuente.sha256, undefined, "Una fuente incluye una huella del material original.");
    }
  }
}

assert.doesNotMatch(JSON.stringify(capitulos), /en tu prueba|errores de tu prueba|en la prueba marcaste|te equivocaste en la prueba|guía de estudios sociales de vale/iu);
assert.deepEqual(readdirSync(new URL("../.valequest-pages/", import.meta.url)).sort(),
  ["index.html", "loki-icono.png", "manifest.webmanifest", "service-worker.js"].sort());
console.log("Compilación pública: preguntas, respuestas e identificadores conservados y referencias personales conocidas retiradas.");
