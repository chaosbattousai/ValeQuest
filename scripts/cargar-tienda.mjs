import { readFile, readdir } from "node:fs/promises";

const raiz = new URL("../assets/store/", import.meta.url);
// Precios en cobre (100 de cobre = 1 de oro): medalla 1 oro 5 plata, pañuelo 2 oro, sombrero 2 oro 5 plata, mochila 3 oro,
// escudo 4 oro, alas 5 oro 5 plata y aura 6 oro 5 plata.
const categorias = {
  aura: ["aura", 650, "Aura"],
  bag: ["mochila", 300, "Mochila"],
  head: ["cabeza", 250, "Sombrero"],
  medals: ["medalla", 150, "Medalla"],
  neck: ["cuello", 200, "Pañuelo"],
  shield: ["escudo", 400, "Escudo"],
  wings: ["alas", 550, "Alas"]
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

const colorBolso = {
  charizard: ["#9a5a2a", "#4a2a12", "#d9b45a"], haunter: ["#7a4cb0", "#3a1d63", "#cfc3e6"],
  kirby: ["#d97aa0", "#8a3a60", "#f4d36b"], link: ["#3b5fa8", "#1f3566", "#d9b45a"],
  luigi: ["#4aa043", "#215a1f", "#d8d8d8"], pokeball: ["#c8353a", "#5a1215", "#e8e8e8"]
};
const rutaPng = /^[a-z0-9_/-]+\.png$/u;

async function listar(directorio) {
  return (await readdir(new URL(directorio, raiz), { withFileTypes: true })).map(entrada => ({
    nombre: entrada.name, directorio: entrada.isDirectory()
  }));
}

// Cada accesorio es una carpeta con icon.png y sus capas, o un PNG suelto que sirve de icono y de capa frontal.
async function entradasDe(carpeta) {
  const todas = await listar(carpeta + "/");
  const entradas = [];
  for (const entrada of todas) {
    if (entrada.directorio) {
      if (carpeta === "medals") {
        for (const medalla of await listar(`${carpeta}/${entrada.nombre}/`)) {
          if (!medalla.directorio) entradas.push({ nombre: medalla.nombre.slice(0, -4), imagen: `${carpeta}/${entrada.nombre}/${medalla.nombre}`, capas: [] });
        }
        continue;
      }
      const archivos = (await listar(`${carpeta}/${entrada.nombre}/`)).map(archivo => archivo.nombre);
      if (!archivos.includes("icon.png")) throw new Error(`Falta icon.png en ${carpeta}/${entrada.nombre}.`);
      entradas.push({ nombre: entrada.nombre, imagen: `${carpeta}/${entrada.nombre}/icon.png`,
        capas: archivos.filter(archivo => archivo !== "icon.png").sort().map(archivo => `${carpeta}/${entrada.nombre}/${archivo}`),
        carpeta: `${carpeta}/${entrada.nombre}` });
    } else if (entrada.nombre.endsWith(".png") && !todas.some(otra => otra.directorio && otra.nombre === entrada.nombre.slice(0, -4))) {
      // Un PNG con carpeta homónima es el icono original duplicado: se omite (icon.png lo sustituye).
      entradas.push({ nombre: entrada.nombre.slice(0, -4), imagen: `${carpeta}/${entrada.nombre}`, capas: [] });
    }
  }
  return entradas.sort((a, b) => a.imagen.localeCompare(b.imagen));
}

function definirRender(carpeta, ranura, entrada, tema) {
  const capaDe = nombre => entrada.capas.find(ruta => ruta.endsWith(`/${nombre}.png`));
  if (ranura === "aura") {
    const particulas = entrada.capas.filter(ruta => /\/particle_\d+\.png$/u.test(ruta));
    return { tipo: "aura", capas: { base: capaDe("base"), particulas }, config: {} };
  }
  if (ranura === "alas" && entrada.carpeta) return { tipo: "alas", capas: { left: capaDe("left"), right: capaDe("right") }, config: {} };
  if (ranura === "mochila" && entrada.carpeta) {
    const [color, borde, hebilla] = colorBolso[tema] ?? colorBolso.charizard;
    return { tipo: "bolso", capas: { body: capaDe("body") }, config: { bolso: { color, borde, hebilla: { color: hebilla } } } };
  }
  if (entrada.carpeta && capaDe("front")) {
    return { tipo: "capas", capas: { back: capaDe("back"), front: capaDe("front") }, config: {} };
  }
  return { tipo: "simple", capas: { front: entrada.imagen }, config: {} };
}

const archivos = new Set();
const catalogo = [];
const render = [];
for (const [carpeta, [ranura, precio, etiqueta]] of Object.entries(categorias)) {
  for (const entrada of await entradasDe(carpeta)) {
    const tema = carpeta === "aura" ? entrada.nombre
      : entrada.nombre.replace(/^(bag|medal|bandana|shield|wings)_|_(hat|cap)$/gu, "");
    const definicion = definirRender(carpeta, ranura, entrada, tema);
    for (const ruta of [entrada.imagen, ...Object.values(definicion.capas).flat().filter(Boolean)]) {
      if (!rutaPng.test(ruta)) throw new Error(`Ruta de imagen no válida: ${ruta}`);
      archivos.add(ruta);
    }
    if (definicion.tipo === "capas" && !definicion.capas.back) delete definicion.capas.back;
    const detalle = nombres[tema] ?? "de " + tema[0].toUpperCase() + tema.slice(1).replaceAll("_", " ");
    // `capa` conserva la imagen única de respaldo para clientes sin definición de render.
    const capa = ranura === "aura" ? definicion.capas.base : entrada.imagen;
    const id = `${carpeta}-${tema.replaceAll("_", "-")}`;
    catalogo.push({ id, nombre: `${etiqueta} ${detalle}`, ranura, precio, imagen: entrada.imagen, capa,
      // Las medallas académicas y de combate se ganan con logros; no se venden.
      en_venta: !/^medals\/(academic|boss)\//u.test(entrada.imagen) });
    render.push({ id, ...definicion });
  }
}
if (new Set(catalogo.map(objeto => objeto.id)).size !== catalogo.length) {
  throw new Error("Hay accesorios con identificadores duplicados.");
}
for (const ranura of Object.values(categorias).map(([ranura]) => ranura)) {
  if (!catalogo.some(objeto => objeto.ranura === ranura)) throw new Error(`No hay accesorios en ${ranura}.`);
}
const listaArchivos = [...archivos].sort();

if (process.argv.includes("--inventario")) {
  console.log(JSON.stringify({ archivos: listaArchivos, catalogo, render }));
} else {
  const nombreEntorno = process.argv.find(arg => arg.startsWith("--entorno="))?.split("=")[1] ?? "dev";
  const entornos = JSON.parse(await readFile(new URL("../juego/entornos.json", import.meta.url), "utf8"));
  const entorno = Object.hasOwn(entornos, nombreEntorno) ? entornos[nombreEntorno] : null;
  const clave = process.env.SUPABASE_SECRET_KEY;
  if (!process.argv.includes("--subir") || !entorno || !(clave?.startsWith("sb_secret_") || clave?.startsWith("eyJ"))) {
    throw new Error("Usa --inventario o --subir --entorno=dev|prod con SUPABASE_SECRET_KEY (sb_secret_ o service_role JWT; el almacenamiento exige el JWT) del proyecto elegido.");
  }
  async function enviar(ruta, headers, body) {
    const respuesta = await fetch(entorno.url + ruta, {
      method: "POST", headers: { apikey: clave, ...(clave.startsWith("eyJ") ? { Authorization: `Bearer ${clave}` } : {}), ...headers }, body, signal: AbortSignal.timeout(15000)
    });
    if (!respuesta.ok) throw new Error(`${ruta}: Supabase respondió HTTP ${respuesta.status}.`);
  }
  const soloCatalogo = process.argv.includes("--solo-catalogo"); // actualiza precios sin volver a subir imágenes ni definiciones de render
  for (let inicio = 0; inicio < listaArchivos.length && !soloCatalogo; inicio += 6) {
    await Promise.all(listaArchivos.slice(inicio, inicio + 6).map(async archivo => enviar(
      `/storage/v1/object/valequest-tienda/${archivo}`, { "Content-Type": "image/png", "x-upsert": "true" },
      await readFile(new URL(archivo, raiz))
    )));
  }
  await enviar("/rest/v1/valequest_catalogo_tienda?on_conflict=id", {
    "Content-Type": "application/json", Prefer: "resolution=merge-duplicates"
  }, JSON.stringify(catalogo));
  if (!soloCatalogo) await enviar("/rest/v1/valequest_render_accesorio?on_conflict=id", {
    "Content-Type": "application/json", Prefer: "resolution=merge-duplicates"
  }, JSON.stringify(render));
  console.log(soloCatalogo ? `${catalogo.length} accesorios actualizados en ${nombreEntorno} (imágenes y render sin cambios).`
    : `${catalogo.length} accesorios y ${listaArchivos.length} imágenes guardados en ${nombreEntorno}.`);
}
