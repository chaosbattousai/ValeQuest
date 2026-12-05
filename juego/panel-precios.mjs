// Tarjeta «Precios de la tienda» del panel adulto: editar el precio de cada artículo o fijar uno para una categoría.
import { escapar as e } from "./ayudas.mjs";
import { COBRE_POR_ORO, COBRE_POR_PLATA, textoMonedas } from "./monedas.mjs";
import { PRECIO_MAX, aCobre, cambiosDePrecios, fijarCategoria } from "./precios.mjs";
import { categorias } from "./tienda.mjs";

const unidades = [[1, "de cobre"], [COBRE_POR_PLATA, "de plata"], [COBRE_POR_ORO, "de oro"]];

// Precio que se muestra de un artículo: el editado sin guardar, o el vigente.
function precioActual(articulo, base, editados) {
  if (!editados.has(articulo.id)) return articulo.precio;
  return editados.get(articulo.id) ?? base.get(articulo.id) ?? articulo.precio;
}

export function htmlPrecios({ articulos, base, ajustes, editados }) {
  const enVenta = articulos.filter(articulo => articulo.en_venta);
  if (!enVenta.length) return "<p class=\"pa-nota\">El catálogo todavía no está disponible. Abre esta tarjeta con conexión para ver los artículos.</p>";
  const originales = articulos.map(articulo => ({ ...articulo, precio: base.get(articulo.id) ?? articulo.precio }));
  const { guardar, borrar } = cambiosDePrecios(originales, ajustes, editados);
  const pendientes = guardar.length + borrar.length;
  const secciones = Object.entries(categorias).map(([ranura, titulo]) => {
    const lista = enVenta.filter(articulo => articulo.ranura === ranura);
    if (!lista.length) return "";
    const ajustados = lista.filter(articulo => precioActual(articulo, base, editados) !== (base.get(articulo.id) ?? articulo.precio)).length;
    const filas = lista.map(articulo => {
      const precio = precioActual(articulo, base, editados);
      const original = base.get(articulo.id) ?? articulo.precio;
      const cambiado = precio !== original;
      return `<li data-id="${e(articulo.id)}"><span class="pp-nombre">${e(articulo.nombre)}</span>
        ${cambiado ? `<mark class="pp-ajustado">ajustado · original ${e(textoMonedas(original))}</mark>` : ""}
        <label class="pp-campo">Precio en cobre <input type="number" min="1" max="${PRECIO_MAX}" step="1" inputmode="numeric" data-precio="${e(articulo.id)}" value="${precio}"></label>
        <output class="pp-vista" data-vista="${e(articulo.id)}">= ${e(textoMonedas(precio))}</output>
        <button type="button" class="secondary" data-precios="restablecer" data-id="${e(articulo.id)}"${cambiado ? "" : " disabled"}>Restablecer</button></li>`;
    }).join("");
    return `<details class="pp-categoria" data-ranura="${e(ranura)}"><summary><span><b>${e(titulo)}</b>
        <small>${lista.length} ${lista.length === 1 ? "artículo" : "artículos"}${ajustados ? ` · ${ajustados} con precio ajustado` : ""}</small></span></summary>
      <form class="pp-lote" data-lote="${e(ranura)}"><label>Mismo precio para todos <input name="cantidad" type="number" min="1" step="1" inputmode="numeric" required></label>
        <label>Moneda <select name="unidad">${unidades.map(([valor, nombre]) => `<option value="${valor}">${nombre}</option>`).join("")}</select></label>
        <button type="submit" class="secondary">Fijar a los ${lista.length}</button>
        <button type="button" class="secondary" data-precios="restablecer-categoria" data-ranura="${e(ranura)}">Restablecer la categoría</button></form>
      <ul class="pp-lista">${filas}</ul></details>`;
  }).join("");
  return `<p class="pa-nota">Los precios están en monedas de cobre (10 de cobre = 1 de plata; 10 de plata = 1 de oro). Lo que Vale ya compró no cambia.</p>
    ${secciones}
    <div class="pp-pie"><p role="status" class="pp-estado">${pendientes ? `Tienes ${pendientes} ${pendientes === 1 ? "cambio" : "cambios"} sin guardar.` : ""}</p>
      <button type="button" class="secondary" data-precios="descartar"${pendientes ? "" : " disabled"}>Descartar</button>
      <button type="button" class="primary" data-precios="guardar"${pendientes ? "" : " disabled"}>Guardar cambios (${pendientes})</button></div>`;
}

export function montarPrecios(raiz, { catalogoTienda, nube }) {
  const editados = new Map(); // id → precio nuevo | null (restablecer)
  let guardando = false;
  let mensaje = "";

  const articulos = () => catalogoTienda.articulos();
  const base = () => catalogoTienda.preciosBase();
  const ajustes = () => catalogoTienda.ajustesPrecio();
  const originales = () => articulos().map(articulo => ({ ...articulo, precio: base().get(articulo.id) ?? articulo.precio }));

  function pintar() {
    const abiertas = new Set([...raiz.querySelectorAll("details.pp-categoria[open]")].map(d => d.dataset.ranura));
    const foco = raiz.contains(document.activeElement) ? document.activeElement : null;
    const enfocado = foco?.dataset?.precio ? `[data-precio="${CSS.escape(foco.dataset.precio)}"]`
      : foco?.dataset?.precios ? `[data-precios="${foco.dataset.precios}"]${foco.dataset.id ? `[data-id="${CSS.escape(foco.dataset.id)}"]` : ""}` : null;
    raiz.innerHTML = htmlPrecios({ articulos: articulos(), base: base(), ajustes: ajustes(), editados });
    for (const detalles of raiz.querySelectorAll("details.pp-categoria")) detalles.open = abiertas.has(detalles.dataset.ranura);
    if (mensaje) raiz.querySelector(".pp-estado").textContent = mensaje;
    if (enfocado) raiz.querySelector(enfocado)?.focus({ preventScroll: true });
  }

  function actualizarPie() {
    const { guardar, borrar } = cambiosDePrecios(originales(), ajustes(), editados);
    const pendientes = guardar.length + borrar.length;
    raiz.querySelector('[data-precios="guardar"]').disabled = !pendientes || guardando;
    raiz.querySelector('[data-precios="guardar"]').textContent = `Guardar cambios (${pendientes})`;
    raiz.querySelector('[data-precios="descartar"]').disabled = !pendientes || guardando;
    if (!mensaje || /^Tienes/u.test(mensaje)) {
      raiz.querySelector(".pp-estado").textContent = pendientes ? `Tienes ${pendientes} ${pendientes === 1 ? "cambio" : "cambios"} sin guardar.` : "";
    }
  }

  raiz.addEventListener("input", evento => {
    const campo = evento.target.closest("[data-precio]");
    if (!campo) return;
    const id = campo.dataset.precio;
    const precio = aCobre(campo.valueAsNumber, 1);
    const vista = raiz.querySelector(`[data-vista="${CSS.escape(id)}"]`);
    mensaje = "";
    if (precio === null) {
      campo.setAttribute("aria-invalid", "true");
      if (vista) vista.textContent = `Escribe un número entero de 1 a ${PRECIO_MAX}.`;
      return;
    }
    campo.removeAttribute("aria-invalid");
    editados.set(id, precio);
    if (vista) vista.textContent = `= ${textoMonedas(precio)}`;
    actualizarPie();
  });

  raiz.addEventListener("submit", evento => {
    const formulario = evento.target.closest("[data-lote]");
    if (!formulario) return;
    evento.preventDefault();
    const datos = new FormData(formulario);
    const precio = aCobre(Number(datos.get("cantidad")), Number(datos.get("unidad")));
    if (precio === null) { mensaje = `Escribe un precio entero de 1 a ${PRECIO_MAX} de cobre como máximo.`; pintar(); return; }
    const nuevos = fijarCategoria(articulos(), formulario.dataset.lote, precio);
    for (const [id, valor] of nuevos) editados.set(id, valor);
    mensaje = `Se fijó ${textoMonedas(precio)} para ${nuevos.size} ${nuevos.size === 1 ? "artículo" : "artículos"}. Pulsa «Guardar cambios» para aplicarlo.`;
    pintar();
  });

  raiz.addEventListener("click", async evento => {
    const boton = evento.target.closest("[data-precios]");
    if (!boton) return;
    const accion = boton.dataset.precios;
    if (accion === "restablecer") { editados.set(boton.dataset.id, null); mensaje = ""; pintar(); }
    else if (accion === "restablecer-categoria") {
      for (const articulo of articulos().filter(a => a.ranura === boton.dataset.ranura && a.en_venta)) editados.set(articulo.id, null);
      mensaje = ""; pintar();
    } else if (accion === "descartar") { editados.clear(); mensaje = ""; pintar(); }
    else if (accion === "guardar" && !guardando) {
      const { guardar, borrar } = cambiosDePrecios(originales(), ajustes(), editados);
      if (!guardar.length && !borrar.length) return;
      guardando = true;
      boton.disabled = true;
      raiz.querySelector(".pp-estado").textContent = "Guardando…";
      try {
        if (guardar.length) await nube.guardarPrecios(guardar);
        if (borrar.length) await nube.borrarPrecios(borrar);
        const vigentes = ajustes();
        for (const id of borrar) vigentes.delete(id);
        for (const { id, precio } of guardar) vigentes.set(id, precio);
        editados.clear();
        mensaje = "Precios guardados. Vale los verá la próxima vez que abra la tienda.";
        catalogoTienda.fijarPrecios([...vigentes].map(([id, precio]) => ({ id, precio })));
      } catch (error) {
        mensaje = `No se pudieron guardar los precios (${error.message}). Tus cambios siguen aquí; vuelve a intentarlo.`;
      } finally {
        guardando = false;
        pintar();
      }
    }
  });

  pintar();
  return { refrescar: pintar };
}
