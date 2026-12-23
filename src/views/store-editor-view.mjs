// HTML of the store in the family panel.
import { escapar as e } from "./dialogs.mjs";
import { itemThumbnail } from "./medal-case-view.mjs";
import { COBRE_POR_ORO, COBRE_POR_PLATA, textoMonedas } from "../models/coins.mjs";
import { awards, imagesOf, kindLayers } from "../models/store-records.mjs";
import { MAX_PRICE } from "../models/store-model.mjs";

const option = (value, label, selected) => `<option value="${e(value)}"${value === (selected ?? "") ? " selected" : ""}>${e(label)}</option>`;
const units = [[1, "de cobre"], [COBRE_POR_PLATA, "de plata"], [COBRE_POR_ORO, "de oro"]];
const kindNames = { simple: "Una imagen", layered: "Delante y detrás", bag: "Bolso", wings: "Alas", aura: "Aura" };
const roleNames = { icon: "Icono", front: "Delante", back: "Detrás", body: "Bolso", left: "Ala izquierda", right: "Ala derecha", base: "Base", particle: "Partículas" };
const awardNames = { term_passed: "Completar un parcial", boss_beaten: "Vencer a un jefe", final_boss_beaten: "Vencer al jefe final" };
export const priceText = copper => `= ${textoMonedas(copper)}`;

export function storeShell({ slots, slot }) {
  const { name, position } = slots.find(({ id }) => id === slot);
  return `<nav class="ce-sections" aria-label="Categorías">${slots.map(({ id, name: label }) =>
    `<button type="button" data-store-slot="${id}"${id === slot ? ' aria-current="true"' : ""}>${e(label)}</button>`).join("")}</nav>
    <div class="se-list">
      <div class="se-tools">
        <form class="adult-form" data-store-form="slot"><label>Categoría <input name="name" required maxlength="40" value="${e(name)}"></label>
          <label>Orden <input name="position" type="number" step="1" required value="${position}"></label><button type="submit">Guardar</button></form>
        <form class="adult-form" data-store-form="prices"><label>Mismo precio para todos <input name="amount" type="number" min="1" step="1" inputmode="numeric" required></label>
          <label>Moneda <select name="unit">${units.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}</select></label><button type="submit">Fijar</button></form>
      </div>
      <button type="button" class="primary" data-store="new">Nuevo artículo</button>
      <div class="se-rows"></div>
      <div class="se-pending" hidden><button type="button" data-store="discard">Descartar</button> <button type="button" class="primary" data-store="save-prices"></button></div>
    </div><div class="ce-form"></div>`;
}

export function storeRows(rows, drafts) {
  if (!rows.length) return "<p>Nada por aquí.</p>";
  return `<ul class="pv-lista ce-rows">${rows.map(row => {
    const price = drafts.get(row.id) ?? row.price, name = e(row.name), status = row.earned_by ? "Se gana" : row.for_sale ? "" : "Sin vender";
    return `<li><span class="se-icon">${itemThumbnail(row)}</span><span>${name}${status ? ` <b class="ce-status">${status}</b>` : ""}</span>
      ${row.earned_by ? "" : `<span class="se-price"><input type="number" min="1" max="${MAX_PRICE}" step="1" inputmode="numeric" data-store-price="${e(row.id)}" aria-label="Precio de ${name} en cobre" value="${price}">
        <output>${priceText(price)}</output></span>`}
      <span class="ce-actions"><button type="button" data-store-edit="${e(row.id)}" aria-label="Editar ${name}">Editar</button>
      <button type="button" data-store-delete="${e(row.id)}" aria-label="Eliminar ${name}">Eliminar</button></span></li>`;
  }).join("")}</ul>`;
}

const savedImage = path => `<svg class="se-image" viewBox="0 0 96 96" aria-hidden="true"><image data-imagen-tienda="${e(path)}" width="96" height="96"/></svg>`;
const imageField = (role, paths, { several, optional } = {}) => `<div class="se-file"><label>${roleNames[role]}${optional ? " (opcional)" : ""} <input type="file" name="image-${role}" accept="image/png"${several ? " multiple" : ""}></label>${paths.map(savedImage).join("")}</div>`;
export const layerFields = (kind, item) => kindLayers[kind].map(layer => imageField(layer.role, imagesOf(item, layer.role), layer)).join("");

export function itemForm({ item, slots, subjects }) {
  return `<form class="adult-form" data-store-form="item" novalidate><h3>${item.id ? "Editar" : "Nuevo"} artículo</h3><div class="ce-fields">
      <label>Nombre <input name="name" required maxlength="80" value="${e(item.name ?? "")}"></label>
      <label>Categoría <select name="slot_id">${slots.map(({ id, name }) => option(id, name, item.slot_id)).join("")}</select></label>
      <label>Precio en cobre <input name="price" type="number" min="1" max="${MAX_PRICE}" step="1" required value="${item.price}"></label>
      <label class="ce-check"><input type="checkbox" name="for_sale"${item.for_sale ? " checked" : ""}> A la venta</label>
      <fieldset data-store-medal><legend>Medalla</legend><div class="ce-fields">
        <label>Se gana al <select name="earned_by">${option("", "—", item.earned_by)}${awards.map(id => option(id, awardNames[id], item.earned_by)).join("")}</select></label>
        <label data-store-subject>Materia <select name="subject_id">${option("", "—", item.subject_id)}${subjects.map(({ id, name }) => option(id, name, item.subject_id)).join("")}</select></label>
        <label>Número: horizontal <input name="number_x" type="number" min="0" max="256" step="1" value="${item.number_x ?? ""}"></label>
        <label>Número: vertical <input name="number_y" type="number" min="0" max="256" step="1" value="${item.number_y ?? ""}"></label></div></fieldset>
      <label>Dibujo <select name="kind">${Object.keys(kindLayers).map(id => option(id, kindNames[id], item.kind)).join("")}</select></label>
      ${imageField("icon", item.icon ? [item.icon] : [])}
      <div class="se-layers ce-wide">${layerFields(item.kind, item)}</div>
    </div><button type="submit" class="primary">Guardar</button> <button type="button" data-store="cancel">Cancelar</button></form>`;
}

export const unavailable = status => `<p class="pa-nota">${status === "loading" ? "Cargando…" : "Sin conexión."}</p>`;
