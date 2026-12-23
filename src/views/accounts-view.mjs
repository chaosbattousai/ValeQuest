import { escapar as e } from "./dialogs.mjs";
import { can } from "../models/access.mjs";

const card = (title, body) => `<section class="pa-tarjeta"><header class="pa-tarjeta-cab"><div><h2>${title}</h2></div></header>${body}</section>`;
const option = (id, name, selected) => `<option value="${e(id)}"${id === selected ? " selected" : ""}>${e(name)}</option>`;
const passwordField = (label, name, required = true) =>
  `<label>${label} <input name="${name}" type="password" autocomplete="new-password" minlength="8" maxlength="72"${required ? " required" : ""}></label>`;
const checks = (legend, name, items, chosen, disabled = false) => `<fieldset class="ac-checks"${disabled ? " disabled" : ""}><legend>${legend}</legend>${items.map(item =>
  `<label><input type="checkbox" name="${name}" value="${e(item.id)}"${chosen.includes(item.id) ? " checked" : ""}${item.fixed ? " disabled" : ""}> ${e(item.name)}</label>`).join("")}</fieldset>`;

function accountRow(account, { roles, access }) {
  const role = roles.find(item => item.id === account.role_id);
  return `<tr><th scope="row">${e(account.name)}</th><td>${e(account.login ?? "Sin usuario")}</td><td>${e(role.name)}</td>
    <td><button type="button" data-edit-account="${e(account.user_id)}" aria-label="Editar ${e(account.name)}">Editar</button>
    ${account.user_id === access.userId ? "" : `<button type="button" data-delete-account="${e(account.user_id)}" aria-label="Eliminar ${e(account.name)}">Eliminar</button>`}</td></tr>`;
}

export function accountsList({ accounts, roles }, access) {
  return `<div class="ac-scroll"><table class="pv-tabla"><thead><tr><th scope="col">Nombre</th><th scope="col">Usuario</th><th scope="col">Rol</th><th scope="col">Acciones</th></tr></thead>
    <tbody>${accounts.map(account => accountRow(account, { roles, access })).join("")}</tbody></table></div>
    <button type="button" class="primary" data-accounts="new-account">Nueva cuenta</button>`;
}

// `account` is null for a new one; `role` is the role chosen in the form.
export function accountForm({ roles }, access, account, role) {
  const player = role === "player", own = account?.user_id === access.userId;
  const choices = account && player ? roles.filter(item => item.id === "player")
    : roles.filter(item => item.can_assign || (!account && item.id === "player"));
  return `<form id="account-form" class="adult-form"><h3>${account ? `Editar ${e(account.name)}` : "Nueva cuenta"}</h3>
    <label>Rol <select name="role"${own || choices.length < 2 ? " disabled" : ""}>${choices.map(item => option(item.id, item.name, role)).join("")}</select></label>
    <label>Nombre <input name="name" required maxlength="40" value="${e(account?.name ?? "")}"></label>
    ${player ? `<label>Usuario <input name="username" required minlength="3" maxlength="30" autocapitalize="none" autocomplete="off" spellcheck="false" value="${e(account?.login ?? "")}"></label>
      ${account ? "" : passwordField("Contraseña", "password")}`
    : `<label>Correo <input name="email" type="email" required maxlength="254" autocomplete="off" value="${e(account?.login ?? "")}"></label>
      ${passwordField(account ? "Nueva contraseña (opcional)" : "Contraseña", "password", !account)}
      ${checks("Jugadores", "profiles", access.profiles, account?.profile_ids ?? access.profiles.map(item => item.id), own)}`}
    <div><button type="submit" class="primary">Guardar cuenta</button> <button type="button" data-accounts="cancel-account">Cancelar</button></div></form>`;
}

export function rolesList({ roles, permissions }) {
  const names = role => role.id === "player" ? "Jugar" : permissions.filter(item => role.permission_ids.includes(item.id)).map(item => item.name).join(", ");
  return `<ul class="pv-lista ac-roles">${roles.map(role => `<li><strong>${e(role.name)}</strong><p>${e(names(role))}</p>
    ${role.is_locked ? "" : `<button type="button" data-edit-role="${e(role.id)}" aria-label="Editar rol ${e(role.name)}">Editar</button>
      <button type="button" data-delete-role="${e(role.id)}" aria-label="Eliminar rol ${e(role.name)}">Eliminar</button>`}</li>`).join("")}</ul>
    <button type="button" class="primary" data-accounts="new-role">Nuevo rol</button>`;
}

export function roleForm({ permissions }, access, role) {
  // Every role sees the progress; a permission the editor lacks cannot be given.
  const items = permissions.map(item => ({ ...item, fixed: item.id === "view_progress" || !can(access, item.id) }));
  return `<form id="role-form" class="adult-form"><h3>${role ? `Editar ${e(role.name)}` : "Nuevo rol"}</h3>
    <label>Nombre <input name="name" required maxlength="40" value="${e(role?.name ?? "")}"></label>
    ${checks("Permisos", "permissions", items, ["view_progress", ...role?.permission_ids ?? []])}
    <div><button type="submit" class="primary">Guardar rol</button> <button type="button" data-accounts="cancel-role">Cancelar</button></div></form>`;
}

export const accountsShell = access => `
  ${can(access, "manage_accounts") ? card("Cuentas", '<div class="ac-accounts"></div><div class="ac-account-form"></div>') : ""}
  ${can(access, "reset_player_password") ? card("Contraseña del juego", `<form id="password-form" class="adult-form">
    <label>Jugador <select name="profile"></select></label>
    ${passwordField("Nueva contraseña", "password")}${passwordField("Repetir contraseña", "repeat")}
    <button type="submit" class="primary">Cambiar contraseña</button></form>`) : ""}
  ${can(access, "manage_roles") ? card("Roles", '<div class="ac-role-list"></div><div class="ac-role-form"></div>') : ""}`;
export const profileOptions = (profiles, selected) => profiles.map(item => option(item.id, item.name, selected)).join("");
