import { readFile, readdir } from "node:fs/promises";

const raiz = new URL("../assets/store/", import.meta.url);
const categorias = {
  aura: ["aura", 65, "Aura"],
  bag: ["mochila", 30, "Mochila"],
  head: ["cabeza", 25, "Sombrero"],
  medals: ["medalla", 15, "Medalla"],
  neck: ["cuello", 20, "Pañuelo"],
  shield: ["escudo", 40, "Escudo"],
  wings: ["alas", 55, "Alas"]
};
const nombres = {
  english: "de Inglés", french: "de Francés", language: "de Lengua",
  math: "de Matemáticas", science: "de Ciencias", social_studies: "de Sociales",
  boss_victory: "del Jefe", dragon_victory: "del Dragón", celestial: "celestiales",
  hylian: "hyliano", hylia: "de Hylia", hylian_shield: "del Escudo Hyliano",
  hyrule: "de Hyrule", hyrule_explorer: "de Exploración de Hyrule",
  king_boo: "de Rey Boo", kirby_sleep: "nocturno de Kirby", kirby_sword: "de espada de Kirby",
  master_sword: "de la Espada Maestra", masterball: "de la Master Ball",
  miracle_star: "de la Estrella Milagrosa", pokeball: "de la Poké Ball",
  pokemon: "de Pokémon", rupee: "de la Rupia", triforce: "de la Trifuerza",
  trifuerza: "de la Trifuerza", valequest: "de ValeQuest", warp: "estela estelar",
  charizard_cap: "de Charizard", haunter_hood: "de Haunter", hylian_hood: "hyliano"
};

async function pngEn(directorio, prefijo = "") {
  const entradas = await readdir(directorio, { withFileTypes: true });
  const rutas = await Promise.all(entradas.map(entrada => {
    const ruta = prefijo + entrada.name;
    if (entrada.isDirectory()) return pngEn(new URL(ruta + "/", raiz), ruta + "/");
    if (entrada.isFile() && /^[a-z0-9_/-]+\.png$/u.test(ruta)) return ruta;
    return [];
  }));
  return rutas.flat().sort();
}

const archivos = [];
const catalogo = [];
for (const [carpeta, [ranura, precio, etiqueta]] of Object.entries(categorias)) {
  const rutas = await pngEn(new URL(carpeta + "/", raiz), carpeta + "/");
  archivos.push(...rutas);
  for (const imagen of rutas) {
    if (carpeta === "aura" && !imagen.endsWith("/icon.png")) continue;
    const tema = carpeta === "aura" ? imagen.split("/")[1]
      : imagen.split("/").at(-1).slice(0, -4).replace(/^(bag|medal|bandana|shield|wings)_|_(hat|cap)$/gu, "");
    const capa = carpeta === "aura" ? `aura/${tema}/base.png` : imagen;
    if (!rutas.includes(capa)) throw new Error(`Falta la capa de ${imagen}.`);
    const detalle = nombres[tema] ?? "de " + tema[0].toUpperCase() + tema.slice(1).replaceAll("_", " ");
    catalogo.push({
      id: `${carpeta}-${tema.replaceAll("_", "-")}`,
      nombre: `${etiqueta} ${detalle}`, ranura, precio, imagen, capa, en_venta: true
    });
  }
}
if (new Set(catalogo.map(objeto => objeto.id)).size !== catalogo.length) {
  throw new Error("Hay accesorios con identificadores duplicados.");
}
for (const ranura of Object.values(categorias).map(([ranura]) => ranura)) {
  if (!catalogo.some(objeto => objeto.ranura === ranura)) throw new Error(`No hay accesorios en ${ranura}.`);
}

if (process.argv.includes("--inventario")) {
  console.log(JSON.stringify({ archivos, catalogo }));
} else {
  const nombreEntorno = process.argv.find(arg => arg.startsWith("--entorno="))?.split("=")[1] ?? "dev";
  const entornos = JSON.parse(await readFile(new URL("../juego/entornos.json", import.meta.url), "utf8"));
  const entorno = Object.hasOwn(entornos, nombreEntorno) ? entornos[nombreEntorno] : null;
  const clave = process.env.SUPABASE_SECRET_KEY;
  if (!process.argv.includes("--subir") || !entorno || !clave?.startsWith("sb_secret_")) {
    throw new Error("Usa --inventario o --subir --entorno=dev|prod con SUPABASE_SECRET_KEY del proyecto elegido.");
  }
  async function enviar(ruta, headers, body) {
    const respuesta = await fetch(entorno.url + ruta, {
      method: "POST", headers: { apikey: clave, ...headers }, body, signal: AbortSignal.timeout(15000)
    });
    if (!respuesta.ok) throw new Error(`${ruta}: Supabase respondió HTTP ${respuesta.status}.`);
  }
  for (let inicio = 0; inicio < archivos.length; inicio += 6) {
    await Promise.all(archivos.slice(inicio, inicio + 6).map(async archivo => enviar(
      `/storage/v1/object/valequest-tienda/${archivo}`, { "Content-Type": "image/png", "x-upsert": "true" },
      await readFile(new URL(archivo, raiz))
    )));
  }
  await enviar("/rest/v1/valequest_catalogo_tienda?on_conflict=id", {
    "Content-Type": "application/json", Prefer: "resolution=merge-duplicates"
  }, JSON.stringify(catalogo));
  console.log(`${catalogo.length} accesorios y ${archivos.length} imágenes guardados en ${nombreEntorno}.`);
}
