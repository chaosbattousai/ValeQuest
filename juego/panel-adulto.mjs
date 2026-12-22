import { escapar as e } from "./ayudas.mjs";
import { crearCatalogoTienda } from "./catalogo-tienda.mjs";
import { montarEditorEquipo } from "./editor-equipo.mjs";
import { montarPrecios } from "./panel-precios.mjs";
import { analizarPartida, analizarProgreso } from "./analisis-panel.mjs";
import { adjustmentsView, vistaAvance, vistaJuego, vistaNotas, vistaResumen } from "./panel-vistas.mjs";

export async function abrirPanelAdulto(raiz, nube, acceso, salir) {
  const { catalogo, capitulos, supabase, sprites, haru, avatar } = JSON.parse(document.querySelector("#datos-valequest").textContent);
  const modulos = new Map();
  const temas = new Map();
  for (const materia of catalogo.materias) for (const cap of materia.capitulos) {
    const modulo = capitulos[cap.id];
    modulos.set(cap.id, { modulo, materia, etiqueta: `${materia.nombre} · ${cap.nombre ?? modulo.nombre ?? cap.id}` });
    for (const tema of modulo.temas) temas.set(tema.id, { materia, modulo, tema });
  }
  let datos;
  async function actualizar() {
    const partida = await nube.leerPartida();
    if (partida.perfil_id !== acceso.perfil_id) throw new Error("La partida no corresponde a este acceso.");
    datos = partida.datos;
  }
  await actualizar();
  const puedeEditar = acceso.editar_notas;
  const opciones = [...modulos].map(([id, cap]) => `<option value="${e(id)}">${e(cap.etiqueta)}</option>`).join("");
  const secciones = [["resumen", "Resumen", "🏠"], ["avance", "Avance del año", "📈"], ["notas", "Notas reales", "📝"], ["juego", "Juego", "🎮"]];
  raiz.innerHTML = `<aside class="pa-lateral">
      <div class="pa-marca"><span class="pa-logo" aria-hidden="true">⚔️</span><div><strong>ValeQuest</strong><small>Panel de seguimiento</small></div></div>
      <nav class="pv-pestanas" role="tablist" aria-orientation="vertical" aria-label="Secciones del panel">
        ${secciones.map(([id, nombre, icono], i) =>
          `<button type="button" role="tab" id="pestana-${id}" aria-controls="vista-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-pestana="${id}"><span aria-hidden="true">${icono}</span> ${nombre}</button>`).join("")}
      </nav>
      <div class="pa-lateral-pie">
        <button type="button" data-panel="actualizar">🔄 Actualizar</button>
        <button type="button" data-panel="salir">🚪 Cerrar sesión</button>
      </div>
    </aside>
    <div class="pa-principal">
      <header class="pa-superior">
        <div><h1 tabindex="-1">Seguimiento de Vale</h1><p class="pa-migas">Panel <span aria-hidden="true">/</span> <span id="pa-seccion">Resumen</span></p></div>
        <div class="pa-perfil">${avatar ? `<img src="${e(avatar)}" alt="">` : '<span class="pa-perfil-inicial" aria-hidden="true">V</span>'}<span><strong>Vale</strong><small class="pa-perfil-estado"></small></span></div>
      </header>
      <p class="panel-estado" role="status"></p>
      <div class="pa-contenido">
        <div id="vista-resumen" role="tabpanel" aria-labelledby="pestana-resumen" class="panel-resumen"></div>
        <div id="vista-avance" role="tabpanel" aria-labelledby="pestana-avance" class="panel-avance" hidden></div>
        <div id="vista-notas" role="tabpanel" aria-labelledby="pestana-notas" hidden>
          <section class="pa-tarjeta"><header class="pa-tarjeta-cab"><div><h2>Notas reales</h2></div></header>
          <div class="panel-resultados"></div>
          ${puedeEditar ? `<details id="panel-editar-nota"><summary>Registrar o editar una nota</summary>
          <form id="panel-nota" class="adult-form"><label>Parcial <select name="parcial">${opciones}</select></label>
            <label>Fecha <input name="fecha" type="date" required></label>
            <label>Tipo de evaluación <input name="formato" required maxlength="80" placeholder="Examen, parcial o prueba"></label>
            <div class="panel-notas-escala"><label>Nota obtenida <input name="nota" type="number" min="0" step="any" required></label>
            <label>Nota máxima <input name="maximo" type="number" min="0.01" step="any" value="10" required></label></div>
            <label>Conceptos por reforzar <select name="conceptos" multiple></select></label>
            <label>Observaciones <textarea name="observaciones" maxlength="1000" rows="3"></textarea></label>
            <div><button type="submit" class="primary">Guardar nota</button> <button type="button" data-panel="nota-nueva">Nueva nota</button></div>
          </form></details>` : ""}</section>
        </div>
        <div id="vista-juego" role="tabpanel" aria-labelledby="pestana-juego" hidden>
          <div class="panel-juego"></div>
          <section class="pa-tarjeta"><details id="panel-editor-equipo"><summary><span><h2>Editor de equipamiento</h2></span></summary>
            <div class="eq-raiz"></div></details></section>
          <section class="pa-tarjeta"><details id="panel-precios"><summary><span><h2>Precios de la tienda</h2></span></summary>
            <div class="pp-raiz"></div></details></section>
          <section class="pa-tarjeta"><header class="pa-tarjeta-cab"><div><h2>Cuenta de Vale</h2><p>Usuario del juego <strong>Vale</strong></p></div></header>
          <div class="panel-gestion"><form id="panel-oro" class="adult-form"><h3>Reponer monedas</h3>
            <label>Cantidad <input name="cantidad" type="number" min="1" max="10000" required></label>
            <label>Moneda <select name="unidad"><option value="1">de cobre</option><option value="10">de plata</option><option value="100">de oro</option></select></label>
            <label>Motivo del ajuste <input name="motivo" required maxlength="200"></label><div><button class="primary" type="submit">Guardar monedas</button> <button type="button" data-panel="new-adjustment">Nueva reposición</button></div><div class="panel-adjustments"></div></form>
          <form id="panel-clave" class="adult-form"><h3>Contraseña de Vale</h3>
            <label>Nueva contraseña <input name="clave" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label>
            <label>Repetir contraseña <input name="repetir" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label>
            <button class="primary" type="submit">Establecer contraseña</button></form></div></section>
        </div>
      </div>
    </div>`;
  const $ = selector => raiz.querySelector(selector);
  const estado = $(".panel-estado");
  const notaForm = $("#panel-nota");
  let anterior = null;
  let nuevaId = null;
  let ajusteId = null;
  let editedAdjustment = null;

  const mascotas = { loki: sprites, haru };
  let editorEquipo = null;
  let editorPrecios = null;
  const almacen = (() => { try { window.localStorage.getItem("valequest.editor"); return window.localStorage; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; } })();
  const catalogoTienda = crearCatalogoTienda({ nube, almacenamiento: almacen, espacio: `${supabase.entorno}:${nube.usuarioSesion()}:editor`,
    url: supabase.url, raiz, actualizarVista: () => { editorEquipo?.refrescar(); editorPrecios?.refrescar(); pintarJuego(); } });
  let analisis = null;

  function pintarJuego() {
    if (!analisis) return;
    $(".panel-adjustments").innerHTML = adjustmentsView(datos.ajustesOro ?? []);
    $(".panel-juego").innerHTML = vistaJuego(analisis, datos, { mascotas, catalogo: catalogoTienda.articulos() });
  }
  function graficas() {
    const { refuerzos } = analizarPartida(datos, temas);
    analisis = analizarProgreso(datos, temas, { catalogoMaterias: catalogo.materias });
    $(".panel-resumen").innerHTML = vistaResumen(analisis, refuerzos);
    $(".panel-avance").innerHTML = vistaAvance(analisis);
    $(".panel-resultados").innerHTML = vistaNotas(datos, modulos, puedeEditar);
    const { diasDesdeUltima } = analisis.actividad;
    $(".pa-perfil-estado").textContent = diasDesdeUltima === null ? "Aún no practica" : diasDesdeUltima === 0 ? "Practicó hoy" : diasDesdeUltima === 1 ? "Practicó ayer" : `Última práctica hace ${diasDesdeUltima} días`;
    pintarJuego();
  }
  function elegirPestana(id, enfocar = false) {
    for (const boton of raiz.querySelectorAll("[data-pestana]")) {
      const activa = boton.dataset.pestana === id;
      boton.setAttribute("aria-selected", String(activa));
      boton.tabIndex = activa ? 0 : -1;
      raiz.querySelector(`#vista-${boton.dataset.pestana}`).hidden = !activa;
      if (activa) $("#pa-seccion").textContent = boton.textContent.trim().replace(/^\S+\s/u, "");
      if (activa && enfocar) boton.focus();
    }
    try { sessionStorage.setItem("valequest.panel-pestana", id); } catch {}
  }
  raiz.querySelector(".pv-pestanas").addEventListener("click", evento => {
    const boton = evento.target.closest("[data-pestana]");
    if (boton) elegirPestana(boton.dataset.pestana);
  });
  raiz.querySelector(".pv-pestanas").addEventListener("keydown", evento => {
    const botones = [...raiz.querySelectorAll("[data-pestana]")];
    const actual = botones.findIndex(boton => boton.getAttribute("aria-selected") === "true");
    const siguiente = { ArrowRight: actual + 1, ArrowDown: actual + 1, ArrowLeft: actual - 1, ArrowUp: actual - 1, Home: 0, End: botones.length - 1 }[evento.key];
    if (siguiente === undefined) return;
    evento.preventDefault();
    elegirPestana(botones[(siguiente + botones.length) % botones.length].dataset.pestana, true);
  });

  function conceptosNota(seleccion = []) {
    const { modulo } = modulos.get(notaForm.elements.parcial.value);
    notaForm.elements.conceptos.innerHTML = modulo.conceptos.map(({ id, nombre }) =>
      `<option value="${e(id)}"${seleccion.includes(id) ? " selected" : ""}>${e(nombre)}</option>`).join("");
  }
  function editarNota(nota) {
    anterior = nota ?? null;
    nuevaId = null;
    notaForm.reset();
    if (nota) {
      for (const campo of ["fecha", "formato", "nota", "maximo", "observaciones"]) notaForm.elements[campo].value = nota[campo];
      notaForm.elements.parcial.value = nota.capituloId;
      $("#panel-editar-nota").open = true;
    }
    conceptosNota(nota?.conceptos);
  }
  const coinForm = $("#panel-oro");
  function editAdjustment(adjustment) {
    editedAdjustment = adjustment ?? null;
    ajusteId = null;
    coinForm.reset();
    if (!adjustment) return;
    coinForm.elements.cantidad.value = adjustment.cantidad;
    coinForm.elements.unidad.value = "1";
    coinForm.elements.motivo.value = adjustment.motivo;
    coinForm.elements.cantidad.focus();
  }
  async function removeRecord(question, operation, afterwards) {
    if (!window.confirm(question)) return;
    estado.textContent = "Eliminando…";
    try {
      await operation();
      afterwards();
      await actualizar(); graficas();
      estado.textContent = "Eliminado.";
    } catch (error) { estado.textContent = error.message; }
  }
  notaForm?.elements.parcial.addEventListener("change", () => conceptosNota());
  if (notaForm) conceptosNota();
  raiz.addEventListener("click", async evento => {
    const boton = evento.target.closest("button");
    if (boton?.dataset.nota) editarNota(datos.notasReales.find(n => n.id === boton.dataset.nota));
    if (boton?.dataset.panel === "nota-nueva") editarNota();
    if (boton?.dataset.panel === "new-adjustment") editAdjustment();
    const findAdjustment = id => datos.ajustesOro.find(x => x.id === id);
    if (boton?.dataset.editAdjustment) editAdjustment(findAdjustment(boton.dataset.editAdjustment));
    if (boton?.dataset.deleteAdjustment) {
      await removeRecord("¿Eliminar esta reposición?", () => nube.familyRecords.deleteAdjustment(findAdjustment(boton.dataset.deleteAdjustment)), () => editAdjustment());
    }
    if (boton?.dataset.deleteGrade) {
      await removeRecord("¿Eliminar esta nota?", () => nube.familyRecords.deleteGrade(datos.notasReales.find(n => n.id === boton.dataset.deleteGrade)), () => editarNota());
    }
    if (boton?.dataset.panel === "salir") salir();
    if (boton?.dataset.panel === "actualizar") {
      boton.disabled = true;
      try { await actualizar(); graficas(); estado.textContent = "Partida actualizada."; }
      catch (error) { estado.textContent = error.message; }
      finally { boton.disabled = false; }
    }
  });
  $("#panel-oro").addEventListener("input", () => { ajusteId = null; });
  raiz.addEventListener("submit", async evento => {
    evento.preventDefault();
    const form = evento.target;
    const boton = form.querySelector("button[type=submit], button.primary");
    const valores = new FormData(form);
    const p_perfil = acceso.perfil_id;
    boton.disabled = true;
    estado.textContent = "Guardando…";
    try {
      if (form.id === "panel-nota") {
        const capituloId = valores.get("parcial");
        const nota = { id: anterior?.id ?? (nuevaId ??= crypto.randomUUID()), capituloId, materiaId: modulos.get(capituloId).materia.id,
          fecha: valores.get("fecha"), formato: valores.get("formato").trim(), nota: Number(valores.get("nota")),
          maximo: Number(valores.get("maximo")), conceptos: valores.getAll("conceptos"), observaciones: valores.get("observaciones").trim() };
        if (nota.nota > nota.maximo || !nota.formato) throw new Error("Revisa el tipo de evaluación y la escala de la nota.");
        if (anterior) await nube.familyRecords.updateGrade({ ...nota, revision: anterior.revision });
        else await nube.familyRecords.createGrade(p_perfil, nota);
        editarNota();
        $("#panel-editar-nota").open = false;
      } else if (form.id === "panel-oro") {
        const cantidad = Number(valores.get("cantidad")) * Number(valores.get("unidad") ?? 1);
        const motivo = valores.get("motivo").trim();
        if (cantidad > 10000 || !motivo) throw new Error(motivo ? "Máximo: 100 de oro por reposición." : "Escribe el motivo.");
        if (editedAdjustment) await nube.familyRecords.updateAdjustment({ ...editedAdjustment, cantidad, motivo });
        else await nube.familyRecords.createAdjustment(p_perfil, { id: ajusteId ??= crypto.randomUUID(), cantidad, motivo });
        editAdjustment();
      } else if (form.id === "panel-clave") {
        if (valores.get("clave") !== valores.get("repetir")) throw new Error("Las contraseñas no coinciden.");
        await nube.operarPerfil("valequest_establecer_clave", { p_perfil, p_clave: valores.get("clave") });
        form.reset();
      }
      estado.textContent = "Cambios guardados.";
      try { await actualizar(); graficas(); }
      catch { estado.textContent = "Cambios guardados. Pulsa Actualizar para ver la partida."; }
    } catch (error) { estado.textContent = error.message; }
    finally { boton.disabled = false; }
  });
  const detallesEditor = $("#panel-editor-equipo");
  detallesEditor.addEventListener("toggle", () => {
    if (!detallesEditor.open || editorEquipo) return;
    editorEquipo = montarEditorEquipo(detallesEditor.querySelector(".eq-raiz"), { mascotas, catalogoTienda, nube, avisar: () => {} });
    void catalogoTienda.actualizar();
  });
  const detallesPrecios = $("#panel-precios");
  detallesPrecios.addEventListener("toggle", () => {
    if (!detallesPrecios.open || editorPrecios) return;
    editorPrecios = montarPrecios(detallesPrecios.querySelector(".pp-raiz"), { catalogoTienda, nube });
    void catalogoTienda.actualizar();
  });
  graficas();
  void catalogoTienda.actualizar();
  try { const guardada = sessionStorage.getItem("valequest.panel-pestana"); if (guardada && raiz.querySelector(`#pestana-${guardada}`)) elegirPestana(guardada); } catch {}
  raiz.hidden = false;
  $("h1").focus();
}
