import { can, canEditContent, canSeeAccounts } from "../models/access.mjs";
import { escape as e } from "./dialogs.mjs";

// The illustrated portrait belongs to Vale; any other player gets an initial.
export function playerBadge({ profiles }, player, avatar) {
  const picture = avatar && player.name === "Vale" ? `<img src="${e(avatar)}" alt="">` : `<span class="pa-profile-initial" aria-hidden="true">${e([...player.name][0])}</span>`;
  const name = profiles.length > 1
    ? `<select aria-label="Jugador">${profiles.map(({ id, name }) => `<option value="${e(id)}"${id === player.id ? " selected" : ""}>${e(name)}</option>`).join("")}</select>`
    : `<strong>${e(player.name)}</strong>`;
  return `${picture}<span>${name}<small class="pa-profile-status"></small></span>`;
}

// Fixed structure of the adult panel. Each part appears only with its permission.
export function panelShell({ access, player, terms, avatar }) {
  const sections = [["summary", "Resumen", "🏠"], ["progress", "Avance del año", "📈"], ["grades", "Notas reales", "📝"], ["game", "Juego", "🎮"],
    ...canEditContent(access) ? [["content", "Contenido", "📚"]] : [],
    ...canSeeAccounts(access) ? [["accounts", "Cuentas", "🔑"]] : []];
  return `<aside class="pa-sidebar">
      <div class="pa-brand"><span class="pa-logo" aria-hidden="true">⚔️</span><div><strong>ValeQuest</strong><small>Panel de seguimiento</small></div></div>
      <nav class="pv-tabs" role="tablist" aria-orientation="vertical" aria-label="Secciones del panel">
        ${sections.map(([id, name, icon], i) =>
          `<button type="button" role="tab" id="tab-${id}" aria-controls="view-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${id}"><span aria-hidden="true">${icon}</span> ${name}</button>`).join("")}
      </nav>
      <div class="pa-sidebar-footer">
        <button type="button" data-panel="update">🔄 Actualizar</button>
        <button type="button" data-panel="sign-out">🚪 Cerrar sesión</button>
      </div>
    </aside>
    <div class="pa-main">
      <header class="pa-top">
        <div><h1 tabindex="-1">Seguimiento de ${e(player.name)}</h1><p class="pa-breadcrumbs">Panel <span aria-hidden="true">/</span> <span id="pa-section">Resumen</span></p></div>
        <div class="pa-profile">${playerBadge(access, player, avatar)}</div>
      </header>
      <p class="panel-status" role="status"></p>
      <div class="pa-content">
        <div id="view-summary" role="tabpanel" aria-labelledby="tab-summary" class="panel-summary"></div>
        <div id="view-progress" role="tabpanel" aria-labelledby="tab-progress" class="panel-progress" hidden></div>
        <div id="view-grades" role="tabpanel" aria-labelledby="tab-grades" hidden>
          <section class="pa-card"><header class="pa-card-head"><div><h2>Notas reales</h2></div></header>
          <div class="panel-results"></div>
          ${can(access, "edit_grades") ? `<details id="panel-edit-grade"><summary>Registrar o editar una nota</summary>
          <form id="panel-grade" class="adult-form"><label>Parcial <select name="term">${terms.map(({ id, name }) => `<option value="${e(id)}">${e(name)}</option>`).join("")}</select></label>
            <label>Fecha <input name="date" type="date" required></label>
            <label>Tipo de evaluación <input name="format" required maxlength="80" placeholder="Examen, parcial o prueba"></label>
            <div class="panel-grades-scale"><label>Nota obtenida <input name="grade" type="number" min="0" step="any" required></label>
            <label>Nota máxima <input name="max" type="number" min="0.01" step="any" value="10" required></label></div>
            <label>Conceptos por reforzar <select name="concepts" multiple></select></label>
            <label>Observaciones <textarea name="remarks" maxlength="1000" rows="3"></textarea></label>
            <div><button type="submit" class="primary">Guardar nota</button> <button type="button" data-panel="grade-new">Nueva nota</button></div>
          </form></details>` : ""}</section>
        </div>
        <div id="view-game" role="tabpanel" aria-labelledby="tab-game" hidden>
          <div class="panel-game"></div>
          ${can(access, "edit_equipment") ? `<section class="pa-card"><details id="panel-editor-equipment"><summary><span><h2>Editor de equipamiento</h2></span></summary>
            <div class="eq-root"></div></details></section>` : ""}
          ${can(access, "edit_store") ? `<section class="pa-card"><details id="panel-store"><summary><span><h2>Tienda</h2></span></summary>
            <div class="store-editor"></div></details></section>` : ""}
          ${can(access, "adjust_coins") ? `<section class="pa-card"><header class="pa-card-head"><div><h2>Reponer monedas</h2></div></header>
          <form id="panel-gold" class="adult-form">
            <label>Cantidad <input name="count" type="number" min="1" max="10000" required></label>
            <label>Moneda <select name="unit"><option value="1">de cobre</option><option value="10">de plata</option><option value="100">de oro</option></select></label>
            <label>Motivo del ajuste <input name="reason" required maxlength="200"></label><div><button class="primary" type="submit">Guardar monedas</button> <button type="button" data-panel="new-adjustment">Nueva reposición</button></div><div class="panel-adjustments"></div></form></section>` : ""}
        </div>
        ${canEditContent(access) ? '<div id="view-content" role="tabpanel" aria-labelledby="tab-content" hidden></div>' : ""}
        ${canSeeAccounts(access) ? '<div id="view-accounts" role="tabpanel" aria-labelledby="tab-accounts" hidden></div>' : ""}
      </div>
    </div>`;
}

export const conceptChoices = (concepts, chosen) => concepts.map(({ id, name }) =>
  `<option value="${e(id)}"${chosen.includes(id) ? " selected" : ""}>${e(name)}</option>`).join("");
