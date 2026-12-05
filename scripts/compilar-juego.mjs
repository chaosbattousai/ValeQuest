import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { validarCatalogo } from "./validar-contenido.mjs";
import { normalizarSprites } from "../juego/sprites-loki.mjs";
import { arteAccesorio, ranurasAccesorios } from "../juego/accesorios.mjs";

const raiz = new URL("../", import.meta.url);
const ruta = archivo => new URL(archivo, raiz);
const leer = archivo => readFileSync(ruta(archivo), "utf8");
const json = archivo => JSON.parse(leer(archivo));
const urlDatos = (contenido, tipo) => `data:${tipo};base64,${Buffer.from(contenido).toString("base64")}`;
const recurso = (archivo, tipo) => urlDatos(readFileSync(ruta(archivo)), tipo);
const serializar = valor => JSON.stringify(valor).replace(/</gu, "\\u003c");

validarCatalogo();
const catalogo = json("contenido/catalogo.json");
const accesorios = json("contenido/tienda.json").map(accesorio => ({ ...accesorio, en_venta: false }));
const idsAccesorios = new Set();
for (const { id, nombre, ranura, arte, precio, agarre, escala = 1 } of accesorios) {
  assert.match(id, /^[a-z0-9-]+$/u);
  assert.ok(!idsAccesorios.has(id), `Accesorio duplicado: ${id}`);
  assert.ok(typeof nombre === "string" && nombre.trim() && ranurasAccesorios.includes(ranura), `Accesorio inválido: ${id}`);
  assert.ok(arteAccesorio(arte), `Ilustración inválida: ${id}`);
  assert.ok(Number.isSafeInteger(precio) && precio > 0, `Precio inválido: ${id}`);
  if (agarre !== undefined) {
    assert.ok(Array.isArray(agarre) && agarre.length === 2
      && agarre.every(n => Number.isFinite(n) && n >= 0 && n <= 96), `Agarre inválido: ${id}`);
  }
  assert.ok(Number.isFinite(escala) && escala > 0, `Escala inválida: ${id}`);
  idsAccesorios.add(id);
}
const capitulos = Object.fromEntries(catalogo.materias.flatMap(materia =>
  materia.capitulos.map(entrada => [entrada.id, json(`contenido/${entrada.archivo}`)])
));
for (const capitulo of Object.values(capitulos)) {
  for (const visual of Object.values(capitulo.recursosVisuales ?? {})) {
    assert.match(visual.archivo, /^assets\/educativos\/[a-z0-9/-]+\.(svg|png|webp|jpg)$/u, "Ruta de imagen no permitida");
    const extension = visual.archivo.split('.').at(-1);
    const tipo = { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' }[extension];
    try {
      visual.src = recurso(visual.archivo, tipo);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      // El texto educativo sigue disponible cuando falta un recurso opcional.
    }
    delete visual.archivo;
  }
}
const paraPages = process.argv.includes("--pages");
const entornoElegido = process.argv.find(a => a.startsWith("--entorno="))?.slice(10) ?? "prod";
const entornos = JSON.parse(leer("juego/entornos.json"));
assert.ok(Object.hasOwn(entornos, entornoElegido), `Entorno desconocido: ${entornoElegido}`);
const esDev = entornoElegido !== "prod";
// En dev el sitio comparte origen (github.io) con prod: se separa el almacenamiento y se avisa en pantalla.
const aislamientoDev = esDev ? `<script>(function(){var p="dev:",s=window.localStorage;Object.defineProperty(window,"localStorage",{value:{getItem:function(k){return s.getItem(p+k)},setItem:function(k,v){s.setItem(p+k,v)},removeItem:function(k){s.removeItem(p+k)}}})})();</script>` : "";
const avisoDev = esDev ? `<div class="aviso-dev" role="note">ENTORNO DE PRUEBAS · no es el juego de Vale</div>` : "";
if (paraPages) {
  for (const capitulo of Object.values(capitulos)) {
    for (const fuente of capitulo.fuentes ?? []) {
      fuente.titulo = "Guía de estudio";
      delete fuente.archivo;
      delete fuente.sha256;
      fuente.alcance = "Contenido educativo y claves de la guía de estudio.";
    }
    for (const tema of capitulo.temas) {
      if (tema.id !== "sociales-parcial1-plu2") continue;
      tema.tituloOriginal = "10. Conflictos y fin del período";
      tema.explicacionHtml = tema.explicacionHtml
        .replace("En tu prueba fallaste justo aquí: el", "Repasemos el")
        .replace("Errores de tu prueba:", "Errores frecuentes:");
      for (const pregunta of tema.preguntas) {
        if (typeof pregunta.pistaOriginal === "string") {
          pregunta.pistaOriginal = pregunta.pistaOriginal.replace(/ \(En la prueba marcaste [FV]\.\)/gu, "");
        }
      }
    }
  }
  const contenido = JSON.stringify(capitulos);
  assert.doesNotMatch(contenido, /en tu prueba|errores de tu prueba|en la prueba marcaste|te equivocaste en la prueba|guía de estudios sociales de vale/iu,
    "El contenido público contiene referencias a resultados personales.");
}
function datosMascota(nombre) {
  const datos = json(`assets/${nombre}/states.json`);
  const { width, height } = datos.canvas;
  for (const pose of Object.keys(datos.states)) {
    for (const ranura of ["cabeza", "cuello"]) {
      const anclaje = datos.anclajes?.[pose]?.[ranura];
      assert.ok(anclaje === null || (Array.isArray(anclaje) && anclaje.length === 4 && anclaje.every(Number.isFinite)
        && anclaje[0] >= 0 && anclaje[0] <= width && anclaje[1] >= 0 && anclaje[1] <= height
        && anclaje[2] > 0), `Anclaje inválido: ${nombre}/${pose}/${ranura}`);
    }
  }
  return { ...datos, width, height };
}

const sprites = normalizarSprites(datosMascota("loki"));
for (const pose of Object.values(sprites.states)) {
  assert.match(pose.src, /^[a-z]+\.png$/u);
  pose.src = recurso(`assets/loki/${pose.src}`, "image/png");
}
const haru = datosMascota("haru");
haru.states = Object.fromEntries(["welcome", "idle", "selling", "celebrate"].map(estado => {
  const archivo = haru.states[estado];
  assert.match(archivo, /^[a-z]+\.png$/u);
  return [estado, { src: recurso(`assets/haru/${archivo}`, "image/png") }];
}));

// El mapa de importaciones asigna un identificador a cada módulo del motor.
// Chrome puede resolverlos también al abrir el archivo con file://.
const directorioMotor = ruta("juego/");
const importaciones = {};
const nombreModulo = archivo => `@valequest/${archivo.slice(0, -4)}`;
function empotrarModulo(archivo) {
  const nombre = nombreModulo(archivo);
  if (Object.hasOwn(importaciones, nombre)) return nombre;
  importaciones[nombre] = null;
  const fuente = readFileSync(new URL(archivo, directorioMotor), "utf8");
  const codigo = fuente.replace(/(\bfrom\s+|\bimport\s*\()["']\.\/([a-z-]+\.mjs)["']/gu,
    (_, desde, dependencia) => `${desde}"${empotrarModulo(dependencia)}"`);
  importaciones[nombre] = urlDatos(codigo, "text/javascript;charset=utf-8");
  return nombre;
}
const entrada = empotrarModulo("entrada-publica.mjs");
const escenario = recurso("assets/escenarios/sendero.webp", "image/webp");
const escenarioGlobal = recurso("assets/escenarios/refugio-global.webp", "image/webp");
const mapaSociales = recurso("assets/escenarios/mapa-sociales.webp", "image/webp");
const mapaMateria = recurso("assets/escenarios/mapa-materia.webp", "image/webp");
const salaDesafios = recurso("assets/escenarios/sala-desafios.webp", "image/webp");
const escenarioBiblioteca = recurso("assets/escenarios/biblioteca.webp", "image/webp");
const avatar = recurso("assets/vale/avatar-anime.png", "image/png");
// Imágenes de combate: equipo, criaturas, escenarios y pantallas de grupo, descritas en juego/batalla.json.
// Una criatura nueva solo añade su entrada allí; las poses faltantes detienen la compilación.
const configBatalla = json("juego/batalla.json");
const webp = archivo => { assert.match(archivo, /^assets\/[\w\-/]+\.webp$/u, `Imagen de combate inválida: ${archivo}`); return recurso(archivo, "image/webp"); };
// Las poses viajan una sola vez, como variables CSS; el juego solo cambia el atributo data-pose.
const imagenesBatalla = {};
const batalla = {
  equipo: Object.entries(configBatalla.equipo).map(([id, { nombre, carpeta, prefijo }]) => {
    for (const pose of configBatalla.posesEquipo) imagenesBatalla[`${id}-${pose}`] = webp(`${carpeta}/${prefijo}_${pose}.webp`);
    return { id, nombre };
  }),
  posesEquipo: configBatalla.posesEquipo,
  criaturas: Object.fromEntries(Object.entries(configBatalla.criaturas).map(([id, { nombre, carpeta, poses, escenario }]) => {
    for (const [pose, archivo] of Object.entries(poses)) imagenesBatalla[`${id}-${pose}`] = webp(`${carpeta}/${archivo}.webp`);
    imagenesBatalla[`escenario-${id}`] = webp(escenario);
    return [id, { nombre, poses: Object.keys(poses) }];
  }))
};
for (const [pantalla, archivo] of Object.entries(configBatalla.grupo)) imagenesBatalla[`grupo-${pantalla}`] = webp(archivo);
const variablesBatalla = Object.entries(imagenesBatalla).map(([id, url]) => `--img-${id}:url("${url}")`).join(";");
const reglasBatalla = [
  ...batalla.equipo.flatMap(({ id }) => batalla.posesEquipo.map(pose => `.pj[data-pj="${id}"][data-pose="${pose}"]{background-image:var(--img-${id}-${pose})}`)),
  ...Object.entries(batalla.criaturas).flatMap(([id, { poses }]) => [
    `.escena-batalla[data-criatura="${id}"]{--fondo-escena:var(--img-escenario-${id})}`,
    ...poses.map(pose => `.jefe-escena[data-criatura="${id}"][data-pose="${pose}"]{background-image:var(--img-${id}-${pose})}`)]),
  ...Object.keys(configBatalla.grupo).map(pantalla => `.grupo-escena[data-grupo="${pantalla}"]{background-image:var(--img-grupo-${pantalla})}`)
].join("\n");
const dragon = imagenesBatalla["dragon-idle"];
const golem = imagenesBatalla["golem-idle"];
const css = `:root{--escenario:url("${escenario}");--escenario-global:url("${escenarioGlobal}");--mapa-sociales:url("${mapaSociales}");--mapa-materia:url("${mapaMateria}");--sala-desafios:url("${salaDesafios}");--escenario-biblioteca:url("${escenarioBiblioteca}");${variablesBatalla}}\n${reglasBatalla}\n${leer("juego/estilos.css")}\n${leer("juego/rpg.css")}
${leer("juego/panel.css")}`;
const versionAplicacion = leer("VERSION").trim();
assert.match(versionAplicacion, /^\d+\.\d+\.\d+$/, "VERSION debe tener el formato mayor.menor.parche.");
const plantillaCompilada = leer("juego/plantilla.html")
  .replace("<!-- aislamiento -->", () => aislamientoDev)
  .replace("<!-- aviso-dev -->", () => avisoDev)
  .replace("<!-- estilos -->", () => `<style>\n${css}\n</style>`)
  .replace("<!-- datos -->", () => `<script id="datos-valequest" type="application/json">${serializar({ supabase: { ...entornos[entornoElegido], entorno: entornoElegido }, catalogo, capitulos, sprites, avatar, dragon, golem, batalla, accesorios, haru })}</script>`)
  .replace("<!-- motor -->", () => `<script type="importmap">${serializar({ imports: importaciones })}</script>
  <script type="module">import "${entrada}";</script>`);

const huella = createHash("sha256").update(plantillaCompilada).digest("hex").slice(0, 8);
const versionVisible = `${versionAplicacion}+${huella}`;
// En prod la versión no se muestra a Vale; sigue en el DOM y aparece en «Cuenta y progreso».
const html = plantillaCompilada.replaceAll("__APP_VERSION__", versionVisible).replace('class="app-version"', esDev ? 'class="app-version"' : 'class="app-version app-version-oculta"');

if (paraPages) {
  const directorio = ruta(".valequest-pages/");
  mkdirSync(directorio, { recursive: true });
  const archivosEsperados = new Set(["index.html", "service-worker.js", "manifest.webmanifest", "loki-icono.png"]);
  assert.ok(readdirSync(directorio).every(nombre => archivosEsperados.has(nombre)),
    "La carpeta de compilación contiene archivos ajenos. Revisa su contenido antes de compilar.");
  const registro = `<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('./service-worker.js').catch(() => {});</script>`;
  const pagina = html.replace("</head>", '<link rel="manifest" href="./manifest.webmanifest"><meta name="theme-color" content="#281c40"></head>')
    .replace("</body>", `${registro}</body>`);
  const version = createHash("sha256").update(pagina).update(leer("juego/pages.webmanifest"))
    .update(leer("juego/service-worker.js"))
    .update(readFileSync(ruta("assets/loki/idle.png"))).digest("hex").slice(0, 20);
  writeFileSync(new URL("index.html", directorio), pagina, "utf8");
  writeFileSync(new URL("service-worker.js", directorio), leer("juego/service-worker.js").replace("__VERSION__", version), "utf8");
  copyFileSync(ruta("juego/pages.webmanifest"), new URL("manifest.webmanifest", directorio));
  copyFileSync(ruta("assets/loki/idle.png"), new URL("loki-icono.png", directorio));
  console.log(`Compilación local para Pages · v${versionVisible} · ${Math.round(Buffer.byteLength(pagina) / 1024)} KiB · ${version}`);
} else {
  mkdirSync(ruta("dist/"), { recursive: true });
  writeFileSync(ruta("dist/valequest.html"), html, "utf8");
  writeFileSync(ruta("index.html"), html, "utf8");
  console.log(`index.html y dist/valequest.html · ${Math.round(Buffer.byteLength(html) / 1024)} KiB cada uno`);
}
