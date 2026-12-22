// Controller of the store in the family panel: items, their prices and the categories. `notify` shows the status line.
import { itemForm, layerFields, priceText, storeRows, storeShell } from "./store-editor-view.mjs";
import { inCopper, priceChanges, samePrice } from "./store-model.mjs";
import { itemProblem, itemProblems, itemRow, kindLayers, newItem } from "./store-records.mjs";

export function mountStoreEditor(root, { data, catalogue, subjects, notify, dialogs = window }) {
  const drafts = new Map(); // id -> price not saved yet
  const invalid = new Set(); // prices being typed that are not a price
  let slot = null, editing = null;
  const $ = selector => root.querySelector(selector);
  const items = () => catalogue.rows().items;
  const inSlot = () => items().filter(item => item.slot_id === slot);

  function paintPending() {
    const count = priceChanges(items(), drafts).length;
    $(".se-pending").hidden = !count && !invalid.size;
    $('[data-store="save-prices"]').textContent = `Guardar precios (${count})`;
    $('[data-store="save-prices"]').disabled = invalid.size > 0;
  }
  function paintRows() {
    invalid.clear();
    $(".se-rows").innerHTML = storeRows(inSlot(), drafts);
    catalogue.paintReady(root);
    paintPending();
  }
  function paint() {
    const rows = catalogue.rows();
    if (!rows) { root.innerHTML = `<p class="pa-nota">${catalogue.status() === "loading" ? "Cargando…" : "Sin conexión."}</p>`; return; }
    if (!rows.slots.some(({ id }) => id === slot)) slot = rows.slots[0].id;
    editing = null;
    root.innerHTML = storeShell({ slots: rows.slots, slot });
    paintRows();
  }

  // ---- Form of an item
  function showFields() {
    const form = $('[data-store-form="item"]'), medal = form.elements.slot_id.value === "medal", earned = medal && form.elements.earned_by.value;
    form.querySelector("[data-store-medal]").hidden = !medal;
    form.querySelector("[data-store-subject]").hidden = earned !== "term_passed";
    form.elements.for_sale.disabled = Boolean(earned);
  }
  function open(item) {
    editing = item;
    $(".ce-form").innerHTML = itemForm({ item, slots: catalogue.rows().slots, subjects });
    catalogue.paintReady(root);
    $(".se-list").hidden = true;
    showFields();
    $('[data-store-form="item"] input').focus();
  }
  async function saveItem(form) {
    const typed = { ...Object.fromEntries(new FormData(form)), for_sale: form.elements.for_sale.checked && !form.elements.for_sale.disabled };
    const files = Object.fromEntries(["icon", ...kindLayers[typed.kind].map(({ role }) => role)]
      .map(role => [role, [...form.elements[`image-${role}`].files]]).filter(([, chosen]) => chosen.length));
    const problem = itemProblem(editing, itemRow(editing, typed), Object.keys(files));
    if (problem) throw new Error(itemProblems[problem]);
    const images = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([role, chosen]) => [role, await Promise.all(chosen.map(data.uploadImage))])));
    await data.saveItem(itemRow(editing, typed, images));
    slot = typed.slot_id;
  }

  async function change(button, operation, done = "Cambios guardados.") {
    button.disabled = true;
    notify("Guardando…");
    try {
      await operation();
      await catalogue.reload();
      notify(catalogue.status() === "ready" ? done : "Cambios guardados. Pulsa Actualizar.");
      paint();
    } catch (error) { notify(error.message); }
    finally { button.disabled = false; }
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { store: action, storeSlot, storeEdit, storeDelete } = button.dataset, find = id => items().find(item => item.id === id);
    if (storeSlot) { slot = storeSlot; paint(); $(`[data-store-slot="${slot}"]`).focus(); }
    if (storeEdit) open(find(storeEdit));
    if (storeDelete && dialogs.confirm(`¿Eliminar «${find(storeDelete).name}»?`)) void change(button, () => data.deleteItem(find(storeDelete)), "Eliminado.");
    if (action === "new") open(newItem(slot));
    if (action === "cancel") { paint(); $('[data-store="new"]').focus(); }
    if (action === "discard") { drafts.clear(); paintRows(); }
    if (action === "save-prices") void change(button, async () => { await data.savePrices(priceChanges(items(), drafts)); drafts.clear(); });
  });
  root.addEventListener("input", event => {
    const { storePrice: id } = event.target.dataset;
    if (!id) return;
    const price = inCopper(event.target.valueAsNumber, 1);
    if (price) { drafts.set(id, price); invalid.delete(id); } else invalid.add(id);
    event.target.toggleAttribute("aria-invalid", !price);
    event.target.nextElementSibling.textContent = price ? priceText(price) : itemProblems.price;
    paintPending();
  });
  root.addEventListener("change", event => {
    const { name, value } = event.target;
    if (!editing) return;
    if (name === "kind") { $(".se-layers").innerHTML = layerFields(value, editing); catalogue.paintReady(root); }
    if (["slot_id", "earned_by"].includes(name)) showFields();
  });
  root.addEventListener("submit", event => {
    event.preventDefault();
    event.stopPropagation(); // the panel has its own submit handler
    const { target: form, submitter } = event, values = new FormData(form), kind = form.dataset.storeForm;
    if (kind === "item") void change(submitter, () => saveItem(form));
    if (kind === "slot") {
      const row = catalogue.rows().slots.find(({ id }) => id === slot);
      void change(submitter, () => data.saveSlot({ ...row, name: values.get("name").trim(), position: Number(values.get("position")) }));
    }
    if (kind === "prices") {
      const price = inCopper(Number(values.get("amount")), Number(values.get("unit")));
      if (!price) return notify(itemProblems.price);
      for (const [id, same] of samePrice(items(), slot, price)) drafts.set(id, same);
      paintRows();
    }
  });
  paint();
  // The catalogue changed: what is being written stays.
  return { refresh() { if (!editing && !root.contains(document.activeElement) || !$(".se-rows")) paint(); } };
}
