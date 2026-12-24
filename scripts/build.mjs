import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { imageSource, readContent } from "./content.mjs";
import { validateCatalogue } from "./check-content.mjs";
import { normalizeSprites } from "../src/views/loki-sprites.mjs";

const root = new URL("../", import.meta.url);
const route = file => new URL(file, root);
const read = file => readFileSync(route(file), "utf8");
const json = file => JSON.parse(read(file));
const dataUrl = (content, type) => `data:${type};base64,${Buffer.from(content).toString("base64")}`;
const resource = (file, type) => dataUrl(readFileSync(route(file)), type);
const serialize = value => JSON.stringify(value).replace(/</gu, "\\u003c");

validateCatalogue();
// The page carries the content for playing without connection. Sources and editor notes stay in the database.
const { tables: { content_sources: _, ...tables }, ...content } = readContent();
content.tables = { ...tables, questions: tables.questions.map(({ editor_note: _, ...question }) => question) };
const images = Object.fromEntries(tables.content_images.map(({ file }) => [file, imageSource(file)]));
assert.doesNotMatch(JSON.stringify(content), /en tu prueba|errores de tu prueba|en la prueba marcaste|te equivocaste en la prueba|guía de estudios sociales de vale/iu,
  "El contenido público contiene referencias a resultados personales.");
const forPages = process.argv.includes("--pages");
const chosenEnvironment = process.argv.find(a => a.startsWith("--environment="))?.slice("--environment=".length) ?? "prod";
const environments = JSON.parse(read("src/config/environments.json"));
assert.ok(Object.hasOwn(environments, chosenEnvironment), `Entorno desconocido: ${chosenEnvironment}`);
const isDev = chosenEnvironment !== "prod";
// In dev the site shares its origin (github.io) with prod: the storage is kept apart and the screen says so.
const devIsolation = isDev ? `<script>(function(){var p="dev:",s=window.localStorage;Object.defineProperty(window,"localStorage",{value:{getItem:function(k){return s.getItem(p+k)},setItem:function(k,v){s.setItem(p+k,v)},removeItem:function(k){s.removeItem(p+k)}}})})();</script>` : "";
const devNotice = isDev ? `<div class="notice-dev" role="note">ENTORNO DE PRUEBAS · no es el juego de Vale</div>` : "";
function petData(name) {
  const data = json(`assets/${name}/states.json`);
  const { width, height } = data.canvas;
  for (const pose of Object.keys(data.states)) {
    for (const slot of ["head", "neck"]) {
      const anchor = data.anchors?.[pose]?.[slot];
      assert.ok(anchor === null || (Array.isArray(anchor) && anchor.length === 4 && anchor.every(Number.isFinite)
        && anchor[0] >= 0 && anchor[0] <= width && anchor[1] >= 0 && anchor[1] <= height
        && anchor[2] > 0), `Anclaje inválido: ${name}/${pose}/${slot}`);
    }
  }
  return { ...data, width, height };
}

const sprites = normalizeSprites(petData("loki"));
for (const pose of Object.values(sprites.states)) {
  assert.match(pose.src, /^[a-z]+\.png$/u);
  pose.src = resource(`assets/loki/${pose.src}`, "image/png");
}
const haru = petData("haru");
haru.states = Object.fromEntries(["welcome", "idle", "selling", "celebrate"].map(status => {
  const file = haru.states[status];
  assert.match(file, /^[a-z]+\.png$/u);
  return [status, { src: resource(`assets/haru/${file}`, "image/png") }];
}));

// The import map gives an identifier to each module of the engine.
// Chrome can resolve them also when the file is opened with file://.
const sourceFolder = route("src/");
const imports = {};
function embedModule(url) {
  const name = `@valequest/${url.pathname.split("/").at(-1).slice(0, -4)}`;
  if (Object.hasOwn(imports, name)) return name;
  imports[name] = null;
  const code = readFileSync(url, "utf8").replace(/(\bfrom\s+|\bimport\s*\()["'](\.\.?\/[a-z/.-]+\.mjs)["']/gu,
    (_, from, dependency) => `${from}"${embedModule(new URL(dependency, url))}"`);
  imports[name] = dataUrl(code, "text/javascript;charset=utf-8");
  return name;
}
const entry = embedModule(new URL("main.mjs", sourceFolder));
const backdrop = resource("assets/scenes/path.webp", "image/webp");
const homeBackdrop = resource("assets/scenes/home.webp", "image/webp");
const termMapImage = resource("assets/scenes/term-map.webp", "image/webp");
const subjectMapImage = resource("assets/scenes/subject-map.webp", "image/webp");
const challengeRoomImage = resource("assets/scenes/challenge-room.webp", "image/webp");
const libraryBackdrop = resource("assets/scenes/library.webp", "image/webp");
const avatar = resource("assets/vale/avatar-anime.png", "image/png");
// Battle pictures: team, creatures, backdrops and group screens, described in src/config/battle-pictures.json.
// A new creature only adds its entry there; a missing pose stops the build.
const battleConfig = json("src/config/battle-pictures.json");
const webp = file => { assert.match(file, /^assets\/[\w\-/]+\.webp$/u, `Imagen de combate inválida: ${file}`); return resource(file, "image/webp"); };
// The poses travel once, as CSS variables; the game only changes the data-pose attribute.
const battleImages = {};
const battle = {
  team: Object.entries(battleConfig.team).map(([id, { name, folder, prefix }]) => {
    for (const pose of battleConfig.teamPoses) battleImages[`${id}-${pose}`] = webp(`${folder}/${prefix}_${pose}.webp`);
    return { id, name };
  }),
  teamPoses: battleConfig.teamPoses,
  creatures: Object.fromEntries(Object.entries(battleConfig.creatures).map(([id, { folder, poses, backdrop }]) => {
    for (const [pose, file] of Object.entries(poses)) battleImages[`${id}-${pose}`] = webp(`${folder}/${file}.webp`);
    battleImages[`backdrop-${id}`] = webp(backdrop);
    return [id, { poses: Object.keys(poses) }];
  }))
};
for (const [screen, file] of Object.entries(battleConfig.group)) battleImages[`group-${screen}`] = webp(file);
const battleVariables = Object.entries(battleImages).map(([id, url]) => `--img-${id}:url("${url}")`).join(";");
const battleRules = [
  ...battle.team.flatMap(({ id }) => battle.teamPoses.map(pose => `.pj[data-pj="${id}"][data-pose="${pose}"]{background-image:var(--img-${id}-${pose})}`)),
  ...Object.entries(battle.creatures).flatMap(([id, { poses }]) => [
    `.scene-battle[data-creature="${id}"]{--background-scene:var(--img-backdrop-${id})}`,
    ...poses.map(pose => `.boss-scene[data-creature="${id}"][data-pose="${pose}"]{background-image:var(--img-${id}-${pose})}`)]),
  ...Object.keys(battleConfig.group).map(screen => `.group-scene[data-group="${screen}"]{background-image:var(--img-group-${screen})}`)
].join("\n");
const dragon = battleImages["dragon-idle"];
const golem = battleImages["golem-idle"];
const css = `:root{--backdrop:url("${backdrop}");--backdrop-global:url("${homeBackdrop}");--map-sociales:url("${termMapImage}");--map-subject:url("${subjectMapImage}");--room-challenges:url("${challengeRoomImage}");--backdrop-library:url("${libraryBackdrop}");${battleVariables}}\n${battleRules}\n${read("src/views/styles/game.css")}\n${read("src/views/styles/rpg.css")}
${read("src/views/styles/panel.css")}`;
const appVersion = read("VERSION").trim();
assert.match(appVersion, /^\d+\.\d+\.\d+$/, "VERSION debe tener el formato mayor.menor.parche.");
const builtTemplate = read("src/views/page.html")
  .replace("<!-- isolation -->", () => devIsolation)
  .replace("<!-- notice-dev -->", () => devNotice)
  .replace("<!-- styles -->", () => `<style>\n${css}\n</style>`)
  .replace("<!-- data -->", () => `<script id="valequest-data" type="application/json">${serialize({ supabase: { ...environments[chosenEnvironment], environment: chosenEnvironment }, content, images, sprites, avatar, dragon, golem, battle, haru })}</script>`)
  .replace("<!-- modules -->", () => `<script type="importmap">${serialize({ imports })}</script>
  <script type="module">import "${entry}";</script>`);

const fingerprint = createHash("sha256").update(builtTemplate).digest("hex").slice(0, 8);
const visibleVersion = `${appVersion}+${fingerprint}`;
// In prod the version is not shown; it stays in the page and appears in «Cuenta y progreso».
const html = builtTemplate.replaceAll("__APP_VERSION__", visibleVersion).replace('class="app-version"', isDev ? 'class="app-version"' : 'class="app-version app-version-hidden"');

if (forPages) {
  const folder = route(".valequest-pages/");
  mkdirSync(folder, { recursive: true });
  const expectedFiles = new Set(["index.html", "service-worker.js", "manifest.webmanifest", "loki-icon.png"]);
  assert.ok(readdirSync(folder).every(name => expectedFiles.has(name)),
    "La carpeta de compilación contiene archivos ajenos. Revisa su contenido antes de compilar.");
  const record = `<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('./service-worker.js').catch(() => {});</script>`;
  const page = html.replace("</head>", '<link rel="manifest" href="./manifest.webmanifest"><meta name="theme-color" content="#281c40"></head>')
    .replace("</body>", `${record}</body>`);
  const version = createHash("sha256").update(page).update(read("src/pwa/manifest.webmanifest"))
    .update(read("src/pwa/service-worker.js"))
    .update(readFileSync(route("assets/loki/idle.png"))).digest("hex").slice(0, 20);
  writeFileSync(new URL("index.html", folder), page, "utf8");
  writeFileSync(new URL("service-worker.js", folder), read("src/pwa/service-worker.js").replace("__VERSION__", version), "utf8");
  copyFileSync(route("src/pwa/manifest.webmanifest"), new URL("manifest.webmanifest", folder));
  copyFileSync(route("assets/loki/idle.png"), new URL("loki-icon.png", folder));
  console.log(`Compilación local para Pages · v${visibleVersion} · ${Math.round(Buffer.byteLength(page) / 1024)} KiB · ${version}`);
} else {
  mkdirSync(route("dist/"), { recursive: true });
  writeFileSync(route("dist/valequest.html"), html, "utf8");
  writeFileSync(route("index.html"), html, "utf8");
  console.log(`index.html y dist/valequest.html · ${Math.round(Buffer.byteLength(html) / 1024)} KiB cada uno`);
}
