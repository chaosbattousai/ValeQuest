import { can, canEditContent, canSeeAccounts } from "./access.mjs";
import { mountAccounts } from "./accounts-panel.mjs";
import { escapar as e } from "./ayudas.mjs";
import { mountContentEditor } from "./content-editor.mjs";
import { currentContent } from "./content-store.mjs";
import { mountEquipmentEditor } from "./equipment-editor.mjs";
import { createStoreCatalogue } from "./store-catalogue.mjs";
import { mountStoreEditor } from "./store-editor.mjs";
import { analizarPartida, analizarProgreso } from "./analisis-panel.mjs";
import { panelShell, playerBadge } from "./panel-shell.mjs";
import { adjustmentsView, vistaAvance, vistaJuego, vistaNotas, vistaResumen } from "./panel-vistas.mjs";

export async function abrirPanelAdulto(raiz, nube, access, salir) {
  const { supabase, sprites, haru, avatar } = JSON.parse(document.querySelector("#datos-valequest").textContent);
  const { catalogo, capitulos, images } = currentContent();
  const modulos = new Map();
  const temas = new Map();
  for (const materia of catalogo.materias) for (const cap of materia.capitulos) {
    const modulo = capitulos[cap.id];
    modulos.set(cap.id, { modulo, materia, etiqueta: `${materia.nombre} · ${cap.nombre ?? modulo.nombre ?? cap.id}` });
    for (const tema of modulo.temas) temas.set(tema.id, { materia, modulo, tema });
  }
  let datos;
  let profileId = access.profiles[0].id;
  try { const saved = sessionStorage.getItem("valequest.panel-player"); if (access.profiles.some(p => p.id === saved)) profileId = saved; } catch {}
  const player = () => access.profiles.find(p => p.id === profileId);
  async function actualizar() {
    const requested = profileId;
    const partida = await nube.leerPartida(requested);
    if (partida.perfil_id !== requested) throw new Error("La partida no corresponde a este acceso.");
    if (requested === profileId) datos = partida.datos;
  }
  await actualizar();
  const puedeEditar = can(access, "edit_grades");
  const adjustsCoins = can(access, "adjust_coins");
  raiz.innerHTML = panelShell({ access, player: player(), terms: [...modulos].map(([id, { etiqueta }]) => ({ id, name: etiqueta })), avatar });
  const $ = selector => raiz.querySelector(selector);
  const estado = $(".panel-estado");
  const notaForm = $("#panel-nota");
  let anterior = null;
  let nuevaId = null;
  let ajusteId = null;
  let editedAdjustment = null;

  const mascotas = { loki: sprites, haru };
  let equipmentEditor = null, storeEditor = null;
  const almacen = (() => { try { window.localStorage.getItem("valequest.editor"); return window.localStorage; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; } })();
  const catalogue = createStoreCatalogue({ data: nube.store, storage: almacen, space: `${supabase.entorno}:${nube.usuarioSesion()}:editor`,
    url: supabase.url, root: raiz, onChange: () => { equipmentEditor?.refresh(); storeEditor?.refresh(); pintarJuego(); } });
  let analisis = null;

  function pintarJuego() {
    if (!analisis) return;
    if (adjustsCoins) $(".panel-adjustments").innerHTML = adjustmentsView(datos.ajustesOro ?? []);
    $(".panel-juego").innerHTML = vistaJuego(analisis, datos, { mascotas, catalogo: catalogue.items() });
  }
  function graficas() {
    const { refuerzos } = analizarPartida(datos, temas);
    analisis = analizarProgreso(datos, temas, { catalogoMaterias: catalogo.materias });
    $(".panel-resumen").innerHTML = vistaResumen(analisis, refuerzos);
    $(".panel-avance").innerHTML = vistaAvance(analisis);
    $(".panel-resultados").innerHTML = vistaNotas(datos, modulos, puedeEditar);
    paintActivity();
    pintarJuego();
  }
  function paintActivity() {
    const { diasDesdeUltima } = analisis.actividad;
    $(".pa-perfil-estado").textContent = diasDesdeUltima === null ? "Aún no practica" : diasDesdeUltima === 0 ? "Practicó hoy" : diasDesdeUltima === 1 ? "Practicó ayer" : `Última práctica hace ${diasDesdeUltima} días`;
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
    coinForm?.reset();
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
      try { await refreshAccess(); await Promise.all([actualizar(), accountsPanel?.reload(access), contentEditor?.reload(), catalogue.reload()]); graficas(); estado.textContent = "Partida actualizada."; }
      catch (error) { estado.textContent = error.message; }
      finally { boton.disabled = false; }
    }
  });
  coinForm?.addEventListener("input", () => { ajusteId = null; });
  raiz.addEventListener("submit", async evento => {
    evento.preventDefault();
    const form = evento.target;
    const boton = form.querySelector("button[type=submit], button.primary");
    const valores = new FormData(form);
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
        else await nube.familyRecords.createGrade(profileId, nota);
        editarNota();
        $("#panel-editar-nota").open = false;
      } else if (form.id === "panel-oro") {
        const cantidad = Number(valores.get("cantidad")) * Number(valores.get("unidad") ?? 1);
        const motivo = valores.get("motivo").trim();
        if (cantidad > 10000 || !motivo) throw new Error(motivo ? "Máximo: 100 de oro por reposición." : "Escribe el motivo.");
        if (editedAdjustment) await nube.familyRecords.updateAdjustment({ ...editedAdjustment, cantidad, motivo });
        else await nube.familyRecords.createAdjustment(profileId, { id: ajusteId ??= crypto.randomUUID(), cantidad, motivo });
        editAdjustment();
      }
      estado.textContent = "Cambios guardados.";
      try { await actualizar(); graficas(); }
      catch { estado.textContent = "Cambios guardados. Pulsa Actualizar para ver la partida."; }
    } catch (error) { estado.textContent = error.message; }
    finally { boton.disabled = false; }
  });
  function paintHeader() {
    $(".pa-perfil").innerHTML = playerBadge(access, player(), avatar);
    $("h1").textContent = `Seguimiento de ${player().name}`;
    paintActivity();
  }
  // Accounts and players can change while the panel is open.
  async function refreshAccess() {
    access = await nube.acceso();
    if (!player()) { profileId = access.profiles[0].id; await actualizar(); clearForms(); graficas(); }
    paintHeader();
    return access;
  }
  function clearForms() { if (notaForm) editarNota(); editAdjustment(); }
  $(".pa-perfil").addEventListener("change", async event => {
    const previous = profileId;
    profileId = event.target.value;
    event.target.disabled = true;
    try {
      await actualizar();
      clearForms(); graficas();
      try { sessionStorage.setItem("valequest.panel-player", profileId); } catch {}
      estado.textContent = "";
    } catch (error) { profileId = previous; estado.textContent = error.message; }
    paintHeader();
    $(".pa-perfil select")?.focus();
  });
  const accountsPanel = canSeeAccounts(access)
    ? mountAccounts($("#vista-cuentas"), { data: nube.accounts, access, notify: text => { estado.textContent = text; }, onChange: refreshAccess }) : null;
  accountsPanel?.reload().catch(error => { estado.textContent = error.message; });
  const contentEditor = canEditContent(access)
    ? mountContentEditor($("#vista-contenido"), { data: nube.content, images, notify: text => { estado.textContent = text; } }) : null;
  contentEditor?.reload().catch(error => { estado.textContent = error.message; });
  const equipmentSection = $("#panel-editor-equipo"), storeSection = $("#panel-tienda");
  equipmentSection?.addEventListener("toggle", () => {
    if (equipmentSection.open) equipmentEditor ??= mountEquipmentEditor(equipmentSection.querySelector(".eq-raiz"), { pets: mascotas, catalogue, data: nube.store });
  });
  storeSection?.addEventListener("toggle", () => {
    if (storeSection.open) storeEditor ??= mountStoreEditor(storeSection.querySelector(".store-editor"), { data: nube.store, catalogue,
      subjects: catalogo.materias.map(({ id, nombre }) => ({ id, name: nombre })), notify: text => { estado.textContent = text; } });
  });
  graficas();
  void catalogue.refresh();
  try { const guardada = sessionStorage.getItem("valequest.panel-pestana"); if (guardada && raiz.querySelector(`#pestana-${guardada}`)) elegirPestana(guardada); } catch {}
  raiz.hidden = false;
  $("h1").focus();
}
