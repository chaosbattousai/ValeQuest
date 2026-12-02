import { escapar as e } from "./ayudas.mjs";
import { dominio } from "./dominio.mjs";
import { evidenciasDe } from "./evidencias.mjs";
import { pendientesDe } from "./misiones.mjs";
import { evaluarTema, compararEntrenamientos, prioridadEntrenamiento } from "./recomendaciones.mjs";
import { saldoTienda } from "./compras.mjs";
import { crearCatalogoTienda } from "./catalogo-tienda.mjs";
import { montarEditorEquipo } from "./editor-equipo.mjs";

const fechaLocal = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeZone: "America/Guayaquil" });
const porcentaje = (valor, maximo) => Math.round(100 * valor / maximo);
const escala = valor => {
  const numero = Number.parseInt(valor, 10);
  return Number.isFinite(numero) ? `<meter min="0" max="100" value="${numero}" aria-label="Dominio: ${numero} %"></meter> <strong>${numero} %</strong>` : "Sin evaluar";
};

export function analizarPartida(datos, temas, ahora = Date.now()) {
  const evidencias = evidenciasDe(datos, temas);
  const temasAnalizados = [...temas.values()].map(({ materia, modulo, tema }) => {
    const muestras = evidencias.filter(m => m.temaId === tema.id);
    const mision = datos.misiones[tema.id];
    const pendientes = mision ? pendientesDe(mision).filter(id => mision.preguntas[id]?.revisiones.some(r => r.estado === "incorrecta")).length : 0;
    const info = evaluarTema(muestras, pendientes, ahora);
    const conceptos = new Set(info.conceptos);
    for (const nota of datos.notasReales ?? []) {
      if (nota.capituloId === modulo.id) for (const concepto of nota.conceptos ?? []) {
        if (tema.preguntas.some(p => p.conceptoId === concepto)) conceptos.add(concepto);
      }
    }
    return { materia, modulo, tema, info, conceptos, prioridad: prioridadEntrenamiento(info, muestras, pendientes) };
  });
  const refuerzos = temasAnalizados.filter(t => t.info.dificultad || t.conceptos.size).sort(compararEntrenamientos);
  const semanas = new Map();
  for (const muestra of evidenciasDe(datos, temas, { historial: true })) {
    // Ecuador continental mantiene UTC−05:00 durante todo el año.
    const fecha = new Date(muestra.momento - 5 * 3600000);
    fecha.setUTCDate(fecha.getUTCDate() - (fecha.getUTCDay() + 6) % 7);
    const lunes = fecha.toISOString().slice(0, 10);
    const semana = semanas.get(lunes) ?? { total: 0, aciertos: 0 };
    semana.total++;
    if (muestra.estado === "correcta") semana.aciertos++;
    semanas.set(lunes, semana);
  }
  return { evidencias, temasAnalizados, refuerzos, semanas: [...semanas].sort(([a], [b]) => a.localeCompare(b)).slice(-8) };
}

function resultados(datos, modulos, puedeEditar) {
  const notas = [...(datos.notasReales ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return notas.length ? `<ul class="panel-lista">${notas.map(nota => {
    const simulacro = (datos.simulacros ?? []).filter(i => i.seleccion.length === 1 && i.seleccion[0] === nota.capituloId
      && typeof i.fecha === "string" && i.fecha.slice(0, 10) <= nota.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    const comparacion = simulacro ? `Simulacro anterior ${porcentaje(simulacro.preguntas.filter(p => p.correcta).length, simulacro.preguntas.length)} %` : "Sin simulacro comparable";
    return `<li><strong>${e(modulos.get(nota.capituloId)?.etiqueta ?? nota.capituloId)}</strong> · ${e(nota.fecha)} · ${e(nota.formato)}
      <p>Nota real ${nota.nota}/${nota.maximo} (${porcentaje(nota.nota, nota.maximo)} %) · ${comparacion}</p>
      ${nota.observaciones ? `<p>${e(nota.observaciones)}</p>` : ""}
      ${puedeEditar ? `<button type="button" data-nota="${e(nota.id)}">Editar nota</button>` : ""}</li>`;
  }).join("")}</ul>` : "<p>Aún no hay notas reales registradas.</p>";
}

export async function abrirPanelAdulto(raiz, nube, acceso, salir) {
  const { catalogo, capitulos, supabase, sprites, haru } = JSON.parse(document.querySelector("#datos-valequest").textContent);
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
  raiz.innerHTML = `<header class="panel-cabecera"><div><p>ValeQuest</p><h1 tabindex="-1">Seguimiento de Vale</h1></div>
    <div><button type="button" data-panel="actualizar">Actualizar</button> <button type="button" data-panel="salir">Cerrar sesión</button></div></header>
    <p class="panel-estado" role="status"></p><div class="panel-resumen"></div>
    <section><h2>Notas reales</h2><div class="panel-resultados"></div>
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
    <section><details id="panel-editor-equipo"><summary><h2>Editor de equipamiento</h2></summary>
      <p>Ajusta cómo se ven los accesorios sobre Loki y Haru. Los cambios se guardan en Supabase y se reflejan en todas las pantallas.</p>
      <div class="eq-raiz"></div></details></section>
    <section><h2>Cuenta y oro</h2><p>Usuario del juego <strong>Vale</strong></p><div class="panel-ajustes"></div>
    <div class="panel-gestion"><form id="panel-oro" class="adult-form"><h3>Reponer oro</h3>
      <label>Monedas <input name="cantidad" type="number" min="1" max="10000" required></label>
      <label>Motivo del ajuste <input name="motivo" required maxlength="200"></label><button class="primary" type="submit">Añadir oro</button></form>
    <form id="panel-clave" class="adult-form"><h3>Contraseña de Vale</h3>
      <label>Nueva contraseña <input name="clave" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label>
      <label>Repetir contraseña <input name="repetir" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label>
      <button class="primary" type="submit">Establecer contraseña</button></form></div></section>`;
  const $ = selector => raiz.querySelector(selector);
  const estado = $(".panel-estado");
  const notaForm = $("#panel-nota");
  let anterior = null;
  let nuevaId = null;
  let ajusteId = null;

  function graficas() {
    const { evidencias, temasAnalizados, refuerzos, semanas } = analizarPartida(datos, temas);
    $(".panel-resumen").innerHTML = `<section><h2>Qué reforzar</h2>${refuerzos.length ? `<ol class="panel-lista panel-refuerzos">${refuerzos.map(({ materia, modulo, tema, info, conceptos }) => {
      const nombres = [...conceptos].map(id => modulo.conceptos.find(c => c.id === id)?.nombre ?? id);
      return `<li><div><strong>${e(tema.nombre)}</strong><span>${e(materia.nombre)}</span></div><p>${e(info.motivo || "Marcado en una evaluación real.")}
        ${nombres.length ? ` ${e(nombres.join(", "))}.` : ""}</p></li>`;
    }).join("")}</ol>` : "<p>Aún no hay dificultades registradas. El dominio aparece cuando se reúne suficiente práctica.</p>"}</section>
    <section><h2>Dominio y práctica</h2><div class="panel-graficas"><div><h3>Dominio por materia</h3>
      ${catalogo.materias.map(materia => `<details><summary>${e(materia.nombre)} <span>${escala(dominio(evidencias.filter(m => m.materiaId === materia.id)))}</span></summary>
        <ul class="panel-lista">${temasAnalizados.filter(t => t.materia.id === materia.id).map(t => `<li>${e(t.tema.nombre)} <span>${escala(t.info.conocimiento)}</span></li>`).join("")}</ul></details>`).join("")}
      </div><div><h3>Aciertos por semana</h3>${semanas.length ? `<ul class="panel-lista">${semanas.map(([lunes, s]) => `<li>${e(lunes)} <meter min="0" max="${s.total}" value="${s.aciertos}" aria-label="${s.aciertos} de ${s.total} aciertos"></meter> <strong>${s.aciertos}/${s.total}</strong></li>`).join("")}</ul>` : "<p>Aún no hay práctica registrada.</p>"}</div></div></section>`;
    $(".panel-resultados").innerHTML = resultados(datos, modulos, puedeEditar);
    const ajustes = [...(datos.ajustesOro ?? [])].reverse();
    $(".panel-ajustes").innerHTML = `<p>Saldo <strong>${saldoTienda(datos)} monedas</strong></p>${ajustes.length ? `<details><summary>Historial de reposiciones</summary>
      <ul class="panel-lista">${ajustes.map(a => `<li>+${a.cantidad} · ${e(a.motivo)} · ${e(fechaLocal.format(a.momento))}</li>`).join("")}</ul></details>` : ""}`;
  }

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
  notaForm?.elements.parcial.addEventListener("change", () => conceptosNota());
  if (notaForm) conceptosNota();
  raiz.addEventListener("click", async evento => {
    const boton = evento.target.closest("button");
    if (boton?.dataset.nota) editarNota(datos.notasReales.find(n => n.id === boton.dataset.nota));
    if (boton?.dataset.panel === "nota-nueva") editarNota();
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
        await nube.operarPerfil("valequest_guardar_nota", { p_perfil, p_nota: nota, p_anterior: anterior });
        editarNota();
        $("#panel-editar-nota").open = false;
      } else if (form.id === "panel-oro") {
        await nube.operarPerfil("valequest_reponer_oro", { p_perfil, p_id: ajusteId ??= crypto.randomUUID(),
          p_cantidad: Number(valores.get("cantidad")), p_motivo: valores.get("motivo").trim() });
        form.reset();
        ajusteId = null;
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
  let editorEquipo = null;
  const detallesEditor = $("#panel-editor-equipo");
  detallesEditor.addEventListener("toggle", () => {
    if (!detallesEditor.open || editorEquipo) return;
    const contenedor = detallesEditor.querySelector(".eq-raiz");
    let almacen;
    try { almacen = window.localStorage; almacen.getItem("valequest.editor"); } catch { almacen = { getItem: () => null, setItem() {}, removeItem() {} }; }
    const catalogoTienda = crearCatalogoTienda({ nube, almacenamiento: almacen, espacio: `${supabase.entorno}:${nube.usuarioSesion()}:editor`,
      url: supabase.url, raiz: contenedor, actualizarVista: () => editorEquipo?.refrescar() });
    editorEquipo = montarEditorEquipo(contenedor, { mascotas: { loki: sprites, haru }, catalogoTienda, nube, avisar: () => {} });
    void catalogoTienda.actualizar();
  });
  graficas();
  raiz.hidden = false;
  $("h1").focus();
}
