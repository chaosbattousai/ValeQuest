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

const textoPendientes = n => n ? `Tienes ${n} ${n === 1 ? "cambio" : "cambios"} sin guardar.` : "";

export function htmlPrecios({ articulos, base, ajustes, editados, guardando = false }) {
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
      const nombre = e(articulo.nombre);
      return `<li data-id="${e(articulo.id)}"><span class="pp-nombre">${nombre}</span>
        ${cambiado ? `<mark class="pp-ajustado">ajustado · original ${e(textoMonedas(original))}</mark>` : ""}
        <label class="pp-campo">Precio en cobre <input type="number" min="1" max="${PRECIO_MAX}" step="1" inputmode="numeric" data-precio="${e(articulo.id)}" aria-label="Precio de ${nombre} en cobre" value="${precio}"></label>
        <output class="pp-vista" data-vista="${e(articulo.id)}">= ${e(textoMonedas(precio))}</output>
        <button type="button" class="secondary" data-precios="restablecer" data-id="${e(articulo.id)}" aria-label="Restablecer ${nombre}"${cambiado || editados.has(articulo.id) ? "" : " disabled"}>Restablecer</button></li>`;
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
    <div class="pp-pie"><p role="status" class="pp-estado">${guardando ? "Guardando…" : textoPendientes(pendientes)}</p>
      <button type="button" class="secondary" data-precios="descartar"${pendientes && !guardando ? "" : " disabled"}>Descartar</button>
      <button type="button" class="primary" data-precios="guardar"${pendientes && !guardando ? "" : " disabled"}>Guardar cambios (${pendientes})</button></div>`;
}

export function montarPrecios(raiz, { catalogoTienda, nube }) {
  const editados = new Map(); // id → precio nuevo | null (restablecer)
  const invalidos = new Set(); // campos con texto que no es un precio: mientras haya alguno no se puede guardar
  let guardando = false;
  let mensaje = "";

  const articulos = () => catalogoTienda.articulos();
  const base = () => catalogoTienda.preciosBase();
  const ajustes = () => catalogoTienda.ajustesPrecio();
  const originales = () => articulos().map(articulo => ({ ...articulo, precio: base().get(articulo.id) ?? articulo.precio }));
  const pendientes = () => { const { guardar, borrar } = cambiosDePrecios(originales(), ajustes(), editados); return guardar.length + borrar.length; };

  // Los avisos van en una región viva que ya existe en la página antes de cambiar su texto, para que se anuncien.
  function decir(texto) {
    const estado = raiz.querySelector(".pp-estado");
    if (!estado) return;
    estado.textContent = "";
    requestAnimationFrame(() => { estado.textContent = texto; });
  }

  function pintar({ foco = null } = {}) {
    const abiertas = new Set([...raiz.querySelectorAll("details.pp-categoria[open]")].map(d => d.dataset.ranura));
    const activo = foco ?? (raiz.contains(document.activeElement) ? document.activeElement : null);
    const id = activo?.dataset?.precio ?? activo?.dataset?.id ?? activo?.closest?.("li[data-id]")?.dataset.id;
    const lote = activo?.closest?.("[data-lote]")?.dataset.lote;
    const accion = activo?.dataset?.precios;
    invalidos.clear();
    raiz.innerHTML = htmlPrecios({ articulos: articulos(), base: base(), ajustes: ajustes(), editados, guardando });
    for (const detalles of raiz.querySelectorAll("details.pp-categoria")) detalles.open = abiertas.has(detalles.dataset.ranura);
    if (mensaje) decir(mensaje);
    // El foco vuelve al mismo control; si quedó deshabilitado, al campo del mismo artículo o al del lote.
    const candidatos = [
      accion && `[data-precios="${accion}"]${id ? `[data-id="${CSS.escape(id)}"]` : ""}`,
      id && `[data-precio="${CSS.escape(id)}"]`,
      lote && `[data-lote="${CSS.escape(lote)}"] [name="cantidad"]`
    ].filter(Boolean);
    for (const selector of candidatos) {
      const objetivo = raiz.querySelector(selector);
      if (objetivo && !objetivo.disabled) { objetivo.focus({ preventScroll: true }); break; }
    }
  }

  function actualizarPie() {
    const n = pendientes();
    const bloqueado = guardando || invalidos.size > 0;
    const botonGuardar = raiz.querySelector('[data-precios="guardar"]');
    botonGuardar.disabled = !n || bloqueado;
    botonGuardar.textContent = `Guardar cambios (${n})`;
    raiz.querySelector('[data-precios="descartar"]').disabled = !n || guardando;
    if (!mensaje) raiz.querySelector(".pp-estado").textContent = invalidos.size ? "Corrige los campos marcados antes de guardar." : textoPendientes(n);
  }

  raiz.addEventListener("input", evento => {
    const campo = evento.target.closest("[data-precio]");
    if (!campo) return;
    const id = campo.dataset.precio;
    const precio = aCobre(campo.valueAsNumber, 1);
    const vista = raiz.querySelector(`[data-vista="${CSS.escape(id)}"]`);
    mensaje = "";
    if (precio === null) {
      invalidos.add(id);
      campo.setAttribute("aria-invalid", "true");
      if (vista) vista.textContent = `Escribe un número entero de 1 a ${PRECIO_MAX}.`;
      actualizarPie();
      return;
    }
    invalidos.delete(id);
    campo.removeAttribute("aria-invalid");
    editados.set(id, precio);
    if (vista) vista.textContent = `= ${textoMonedas(precio)}`;
    const restablecer = raiz.querySelector(`[data-precios="restablecer"][data-id="${CSS.escape(id)}"]`);
    if (restablecer) restablecer.disabled = false;
    actualizarPie();
  });

  raiz.addEventListener("submit", evento => {
    const formulario = evento.target.closest("[data-lote]");
    if (!formulario) return;
    evento.preventDefault();
    const datos = new FormData(formulario);
    const precio = aCobre(Number(datos.get("cantidad")), Number(datos.get("unidad")));
    if (precio === null) { mensaje = `Escribe un precio entero de 1 a ${PRECIO_MAX} de cobre como máximo.`; pintar({ foco: formulario }); return; }
    const nuevos = fijarCategoria(articulos(), formulario.dataset.lote, precio);
    for (const [id, valor] of nuevos) editados.set(id, valor);
    mensaje = `Se fijó ${textoMonedas(precio)} para ${nuevos.size} ${nuevos.size === 1 ? "artículo" : "artículos"}. Pulsa «Guardar cambios» para aplicarlo.`;
    pintar({ foco: formulario });
  });

  raiz.addEventListener("click", async evento => {
    const boton = evento.target.closest("[data-precios]");
    if (!boton || boton.disabled) return;
    const accion = boton.dataset.precios;
    if (accion === "restablecer") { editados.set(boton.dataset.id, null); mensaje = ""; pintar({ foco: boton }); }
    else if (accion === "restablecer-categoria") {
      for (const articulo of articulos().filter(a => a.ranura === boton.dataset.ranura && a.en_venta)) editados.set(articulo.id, null);
      mensaje = ""; pintar({ foco: boton.closest("[data-lote]") });
    } else if (accion === "descartar") { editados.clear(); mensaje = ""; pintar(); }
    else if (accion === "guardar" && !guardando && !invalidos.size) {
      const { guardar, borrar } = cambiosDePrecios(originales(), ajustes(), editados);
      if (!guardar.length && !borrar.length) return;
      guardando = true;
      pintar({ foco: boton });
      try {
        if (guardar.length) await nube.guardarPrecios(guardar);
        if (borrar.length) await nube.borrarPrecios(borrar);
        const vigentes = ajustes();
        for (const id of borrar) vigentes.delete(id);
        for (const { id, precio } of guardar) vigentes.set(id, precio);
        // Solo se descartan los cambios enviados; lo que se escribió mientras se guardaba se conserva.
        for (const { id, precio } of guardar) if (editados.get(id) === precio) editados.delete(id);
        for (const id of borrar) if (editados.get(id) === null || editados.get(id) === base().get(id)) editados.delete(id);
        mensaje = "Precios guardados. Vale los verá la próxima vez que abra la tienda.";
        catalogoTienda.fijarPrecios([...vigentes].map(([id, precio]) => ({ id, precio })));
      } catch (error) {
        mensaje = `No se pudieron guardar los precios (${error.message}). Tus cambios siguen aquí; vuelve a intentarlo.`;
      } finally {
        guardando = false;
        pintar({ foco: raiz.querySelector('[data-precios="guardar"]') });
      }
    }
  });

  pintar();
  // Otros repintados (carga del catálogo, editor de equipamiento) no deben pisar lo que se está escribiendo.
  return { refrescar() { if (!raiz.contains(document.activeElement) || !document.activeElement.matches("input, select")) pintar(); } };
}
