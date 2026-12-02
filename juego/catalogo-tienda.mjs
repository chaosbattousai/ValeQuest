import { ranurasEquipo } from "./compras.mjs";

const selectorImagen = "[data-imagen-tienda]:not([href])";
const rutaValida = ruta => typeof ruta === "string" && /^[a-z0-9_/-]+\.png$/u.test(ruta);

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
  let estado = catalogo.length ? "listo" : "cargando";
  let peticion;
  const imagenes = new Map();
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
      catalogo = validarCatalogo(await nube.leerTienda());
      estado = "listo";
      try { almacenamiento.setItem(clave, JSON.stringify(catalogo)); } catch {}
    } catch (error) {
      if ([401, 403].includes(error.status)) {
        catalogo = [];
        try { almacenamiento.removeItem(clave); } catch {}
      }
      estado = "sin-conexion";
    }
    actualizarVista();
    if (estado === "listo") raiz.querySelectorAll(selectorImagen).forEach(pintar);
  }

  return {
    articulos: () => catalogo,
    estado: () => estado,
    actualizar() {
      peticion ??= cargar().finally(() => { peticion = null; });
      return peticion;
    }
  };
}
