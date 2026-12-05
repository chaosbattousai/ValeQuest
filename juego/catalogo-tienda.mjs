import { ranurasEquipo } from "./compras.mjs";
import { definirAjustesRender } from "./motor-equipo.mjs";
import { aplicarPrecios, precioValido } from "./precios.mjs";

const selectorImagen = "[data-imagen-tienda]:not([href])";
const rutaValida = ruta => typeof ruta === "string" && /^[a-z0-9_/-]+\.png$/u.test(ruta);

const tiposRender = ["simple", "capas", "bolso", "alas", "aura"];
const claveAjuste = /^(cat|acc):[a-z0-9-]+(\|(haru|loki)\|[a-z]+)?$/u;
const objeto = valor => valor !== null && typeof valor === "object" && !Array.isArray(valor);

function validarRender(lista) {
  if (!Array.isArray(lista) || !lista.every(definicion => definicion && typeof definicion.id === "string"
    && tiposRender.includes(definicion.tipo) && objeto(definicion.capas) && objeto(definicion.config ?? {})
    && Object.values(definicion.capas).flat().every(ruta => rutaValida(ruta)))) {
    throw new Error("Las definiciones gráficas no son válidas.");
  }
  return new Map(lista.map(definicion => [definicion.id, { ...definicion, config: definicion.config ?? {} }]));
}

function validarAjustes(lista) {
  if (!Array.isArray(lista) || !lista.every(fila => claveAjuste.test(fila?.clave) && objeto(fila.valores))) {
    throw new Error("Los ajustes gráficos no son válidos.");
  }
  return new Map(lista.map(fila => [fila.clave, fila.valores]));
}

function validarCatalogo(catalogo) {
  if (!Array.isArray(catalogo) || !catalogo.every(accesorio =>
    accesorio && /^[a-z0-9-]+$/u.test(accesorio.id) && typeof accesorio.id === "string"
    && typeof accesorio.nombre === "string" && ranurasEquipo.includes(accesorio.ranura)
    && Number.isSafeInteger(accesorio.precio) && accesorio.precio > 0
    && rutaValida(accesorio.imagen) && rutaValida(accesorio.capa)
    && typeof accesorio.en_venta === "boolean"
  ) || new Set(catalogo.map(accesorio => accesorio.id)).size !== catalogo.length) {
    throw new Error("El catálogo de la tienda no es válido.");
  }
  return catalogo;
}

export function crearCatalogoTienda({ nube, almacenamiento, espacio, url, raiz, actualizarVista }) {
  const clave = `valequest.tienda:${espacio}`;
  let catalogo = [];
  try { catalogo = validarCatalogo(JSON.parse(almacenamiento.getItem(clave))); } catch {}
  const claveRender = `valequest.render:${espacio}`;
  let renders = new Map(), ajustes = new Map();
  try {
    const guardado = JSON.parse(almacenamiento.getItem(claveRender));
    renders = validarRender(guardado.render);
    ajustes = validarAjustes(guardado.ajustes);
  } catch { renders = new Map(); ajustes = new Map(); }
  const unir = lista => lista.map(accesorio => renders.has(accesorio.id) ? { ...accesorio, render: renders.get(accesorio.id) } : accesorio);
  // Precios fijados por el adulto: prevalecen sobre los del catálogo base y se guardan en caché para trabajar sin conexión.
  const clavePrecios = `valequest.precios:${espacio}`;
  let base = catalogo;
  let precios = [];
  try {
    const guardados = JSON.parse(almacenamiento.getItem(clavePrecios));
    if (Array.isArray(guardados)) precios = guardados.filter(fila => fila && typeof fila.id === "string" && precioValido(fila.precio));
  } catch {}
  const recalcular = () => { catalogo = aplicarPrecios(unir(base), precios); };
  recalcular();
  definirAjustesRender(ajustes);
  let estado = catalogo.length ? "listo" : "cargando";
  let peticion;
  const imagenes = new Map();
  const resueltas = new Map();
  const cache = Promise.resolve().then(() => globalThis.caches?.open(clave)).catch(() => null);

  async function descargar(ruta) {
    const almacen = await cache;
    const destino = `${url}/storage/v1/object/authenticated/valequest-tienda/${ruta}`;
    const guardada = await almacen?.match(destino).catch(() => null);
    if (guardada) return URL.createObjectURL(await guardada.blob());
    const imagen = await nube.descargarImagenTienda(ruta);
    if (imagen.type !== "image/png") throw new Error("Formato de imagen inesperado.");
    await almacen?.put(destino, new Response(imagen)).catch(() => {});
    return URL.createObjectURL(imagen);
  }

  async function pintar(elemento) {
    const ruta = elemento.dataset.imagenTienda;
    if (!rutaValida(ruta)) return;
    if (!imagenes.has(ruta)) imagenes.set(ruta, descargar(ruta).catch(() => {
      imagenes.delete(ruta);
      return null;
    }));
    const src = await imagenes.get(ruta);
    if (src) resueltas.set(ruta, src);
    if (src && elemento.isConnected) elemento.setAttribute("href", src);
  }

  const observador = new MutationObserver(cambios => {
    for (const cambio of cambios) for (const nodo of cambio.addedNodes) {
      if (nodo.nodeType !== 1) continue;
      if (nodo.matches(selectorImagen)) void pintar(nodo);
      nodo.querySelectorAll(selectorImagen).forEach(pintar);
    }
  });
  observador.observe(raiz, { childList: true, subtree: true });

  async function cargar() {
    try {
      base = validarCatalogo(await nube.leerTienda());
      // La definición gráfica es opcional: sin ella cada accesorio usa su imagen única de respaldo.
      const [definiciones, filas, filasPrecios] = await Promise.all([nube.leerRender().catch(() => null), nube.leerAjustes().catch(() => null),
        nube.leerPrecios?.().catch(() => null)]);
      // Los precios del adulto son opcionales: si no se pueden leer se conservan los últimos conocidos.
      if (Array.isArray(filasPrecios)) precios = filasPrecios.filter(fila => fila && typeof fila.id === "string" && precioValido(fila.precio));
      try { if (definiciones) renders = validarRender(definiciones); } catch {}
      try { if (filas) ajustes = validarAjustes(filas); } catch {}
      definirAjustesRender(ajustes);
      recalcular();
      estado = "listo";
      try {
        almacenamiento.setItem(clave, JSON.stringify(base));
        if (Array.isArray(filasPrecios)) almacenamiento.setItem(clavePrecios, JSON.stringify(precios));
        almacenamiento.setItem(claveRender, JSON.stringify({ render: [...renders.values()],
          ajustes: [...ajustes].map(([clave, valores]) => ({ clave, valores })) }));
      } catch {}
    } catch (error) {
      if ([401, 403].includes(error.status)) {
        catalogo = [];
        base = [];
        precios = [];
        try { almacenamiento.removeItem(clave); almacenamiento.removeItem(clavePrecios); } catch {}
      }
      estado = "sin-conexion";
    }
    actualizarVista();
    if (estado === "listo") raiz.querySelectorAll(selectorImagen).forEach(pintar);
  }

  return {
    articulos: () => catalogo,
    ajustes: () => ajustes,
    // Precios originales del catálogo y ajustes del adulto, para el panel.
    preciosBase: () => new Map(base.map(articulo => [articulo.id, articulo.precio])),
    ajustesPrecio: () => new Map(precios.filter(fila => base.some(articulo => articulo.id === fila.id)).map(fila => [fila.id, fila.precio])),
    // Reemplaza los ajustes tras guardarlos en la nube y los conserva en la caché.
    fijarPrecios(filas) {
      precios = Array.isArray(filas) ? filas.filter(fila => fila && typeof fila.id === "string" && precioValido(fila.precio)) : [];
      recalcular();
      try { almacenamiento.setItem(clavePrecios, JSON.stringify(precios)); } catch {}
      actualizarVista();
    },
    // Dirección ya descargada de una imagen, para repintar sin parpadeo.
    imagenResuelta: ruta => resueltas.get(ruta),
    // El editor guarda ajustes ya confirmados en Supabase para verlos en todas las pantallas.
    aplicarAjustes(nuevos) { ajustes = nuevos; definirAjustesRender(ajustes); actualizarVista(); },
    estado: () => estado,
    actualizar() {
      peticion ??= cargar().finally(() => { peticion = null; });
      return peticion;
    }
  };
}
