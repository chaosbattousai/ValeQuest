import { can, canEditContent, canSeeAccounts } from "../models/access.mjs";
import { escapar as e } from "./dialogs.mjs";

// The illustrated portrait belongs to Vale; any other player gets an initial.
export function playerBadge({ profiles }, player, avatar) {
  const picture = avatar && player.name === "Vale" ? `<img src="${e(avatar)}" alt="">` : `<span class="pa-perfil-inicial" aria-hidden="true">${e([...player.name][0])}</span>`;
  const name = profiles.length > 1
    ? `<select aria-label="Jugador">${profiles.map(({ id, name }) => `<option value="${e(id)}"${id === player.id ? " selected" : ""}>${e(name)}</option>`).join("")}</select>`
    : `<strong>${e(player.name)}</strong>`;
  return `${picture}<span>${name}<small class="pa-perfil-estado"></small></span>`;
}

// Fixed structure of the adult panel. Each part appears only with its permission.
export function panelShell({ access, player, terms, avatar }) {
  const secciones = [["resumen", "Resumen", "🏠"], ["avance", "Avance del año", "📈"], ["notas", "Notas reales", "📝"], ["juego", "Juego", "🎮"],
    ...canEditContent(access) ? [["contenido", "Contenido", "📚"]] : [],
    ...canSeeAccounts(access) ? [["cuentas", "Cuentas", "🔑"]] : []];
  return `<aside class="pa-lateral">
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
        <div><h1 tabindex="-1">Seguimiento de ${e(player.name)}</h1><p class="pa-migas">Panel <span aria-hidden="true">/</span> <span id="pa-seccion">Resumen</span></p></div>
        <div class="pa-perfil">${playerBadge(access, player, avatar)}</div>
      </header>
      <p class="panel-estado" role="status"></p>
      <div class="pa-contenido">
        <div id="vista-resumen" role="tabpanel" aria-labelledby="pestana-resumen" class="panel-resumen"></div>
        <div id="vista-avance" role="tabpanel" aria-labelledby="pestana-avance" class="panel-avance" hidden></div>
        <div id="vista-notas" role="tabpanel" aria-labelledby="pestana-notas" hidden>
          <section class="pa-tarjeta"><header class="pa-tarjeta-cab"><div><h2>Notas reales</h2></div></header>
          <div class="panel-resultados"></div>
          ${can(access, "edit_grades") ? `<details id="panel-editar-nota"><summary>Registrar o editar una nota</summary>
          <form id="panel-nota" class="adult-form"><label>Parcial <select name="parcial">${terms.map(({ id, name }) => `<option value="${e(id)}">${e(name)}</option>`).join("")}</select></label>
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
          ${can(access, "edit_equipment") ? `<section class="pa-tarjeta"><details id="panel-editor-equipo"><summary><span><h2>Editor de equipamiento</h2></span></summary>
            <div class="eq-raiz"></div></details></section>` : ""}
          ${can(access, "edit_store") ? `<section class="pa-tarjeta"><details id="panel-tienda"><summary><span><h2>Tienda</h2></span></summary>
            <div class="store-editor"></div></details></section>` : ""}
          ${can(access, "adjust_coins") ? `<section class="pa-tarjeta"><header class="pa-tarjeta-cab"><div><h2>Reponer monedas</h2></div></header>
          <form id="panel-oro" class="adult-form">
            <label>Cantidad <input name="cantidad" type="number" min="1" max="10000" required></label>
            <label>Moneda <select name="unidad"><option value="1">de cobre</option><option value="10">de plata</option><option value="100">de oro</option></select></label>
            <label>Motivo del ajuste <input name="motivo" required maxlength="200"></label><div><button class="primary" type="submit">Guardar monedas</button> <button type="button" data-panel="new-adjustment">Nueva reposición</button></div><div class="panel-adjustments"></div></form></section>` : ""}
        </div>
        ${canEditContent(access) ? '<div id="vista-contenido" role="tabpanel" aria-labelledby="pestana-contenido" hidden></div>' : ""}
        ${canSeeAccounts(access) ? '<div id="vista-cuentas" role="tabpanel" aria-labelledby="pestana-cuentas" hidden></div>' : ""}
      </div>
    </div>`;
}

export const conceptChoices = (concepts, chosen) => concepts.map(({ id, nombre }) =>
  `<option value="${e(id)}"${chosen.includes(id) ? " selected" : ""}>${e(nombre)}</option>`).join("");
