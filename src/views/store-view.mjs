// HTML of the store, the fitting room and the backpack.
import { escape as e } from "./dialogs.mjs";
import { coinsBadge, priceBadge } from "./coins-view.mjs";
import { storeBalance, hasAccessory } from "../models/purchases.mjs";
import { itemThumbnail, medalCase } from "./medal-case-view.mjs";
import { coinsText } from "../models/coins.mjs";
import { itemLayers, petPortrait } from "./pet-view.mjs";
import { isWorn, petNames } from "../models/store-model.mjs";
import { coinPurse, button, icon } from "./question-view.mjs";

export const balanceBadge = copper => `${coinPurse(copper)} <span class="balance-coins" data-copper="${copper}">Tienes ${coinsBadge(copper)}</span>`;

// `state`: { slots, items, game, isPending, category, status }
export function storeScreen({ haru, outfit, notice, ...state }) {
  return `<header class="rpg-hero store-cover">
    <div class="shell store-cover-interior">
      <div class="store-intro">
        ${button("back-to-store", "Volver", "secondary-dark", "back")}
        <h1 id="title-rpg" tabindex="-1">Tienda de Haru</h1>
        <p>Accesorios para Haru y Loki</p>
        <div class="store-balance">${balanceBadge(storeBalance(state.game))}</div>
      </div>
      <div class="store-counter">
        ${petPortrait(haru, "welcome", outfit, state.items, { id: "haru-store", alt: "Haru, dueño de la tienda" })}
      </div>
    </div>
  </header>
  <section class="shell store-catalogue" aria-labelledby="title-catalogue-store">
    <div class="store-catalogue-header">
      <h2 id="title-catalogue-store">Catálogo</h2>
      <label>Categoría
        <select id="category-store">${categoryOptions(state)}</select>
      </label>
      ${button("backpack-from-store", "Ver mochila", "secondary")}
    </div>
    <p id="notice-purchase-store" class="store-notice" role="status">${e(notice)}</p>
    <div class="store-showcase">${storeShelves(state)}</div>
  </section>`;
}
export const categoryOptions = ({ slots, category }) => `
          <option value="">Todas</option>
          ${slots.map(({ id, name }) => `<option value="${id}"${id === category ? " selected" : ""}>${e(name)}</option>`).join("")}
        `;

const emptyText = { loading: "Cargando accesorios…", offline: "Conéctate para cargar el catálogo.", ready: "Todavía no hay accesorios a la venta." };
export function storeShelves({ slots, items, game, isPending, category, status }) {
  const forSale = items.filter(item => item.forSale);
  if (!forSale.length) return `<p role="status">${emptyText[status]}</p>`;
  const balance = storeBalance(game), purchases = new Map((game.purchases ?? []).map(purchase => [purchase.accessory, purchase]));
  const action = ({ id, name, price }) => {
    const purchase = purchases.get(id);
    if (purchase) return `<span class="store-status-item" tabindex="-1">${isPending(purchase.id) ? "Pendiente de sincronizar" : "En tu mochila"}</span>`;
    return balance >= price ? `<button type="button" class="primary" data-action="buy-accessory" data-id="${e(id)}" aria-label="Comprar ${e(name)}">Comprar</button>`
      : `<span class="store-status-item">${price - balance === 1 ? "Te falta" : "Te faltan"} ${coinsText(price - balance)}</span>`;
  };
  const card = item => `
        <li class="store-accessory" data-accessory="${e(item.id)}">
          <div class="store-stand">
            ${itemThumbnail(item)}
          </div>
          <div class="store-accessory-text">
            <h4>${e(item.name)}</h4>
            <p class="store-price">${icon("moneda")} ${priceBadge(item.price)}</p>
            <div class="store-actions">
              ${action(item)}
              <button type="button" class="plain store-try" data-action="try-accessory" data-id="${e(item.id)}"
                aria-label="Probar ${e(item.name)}">Probar</button>
            </div>
          </div>
        </li>`;
  return slots.filter(({ id }) => !category || category === id).map(({ id, name }) => {
    const own = forSale.filter(item => item.slot === id);
    return own.length ? `<section class="store-category" aria-labelledby="category-store-${id}">
      <h3 id="category-store-${id}">${e(name)}</h3>
      <ul class="store-items">${own.map(card).join("")}</ul>
    </section>` : "";
  }).join("") || '<p role="status">No hay accesorios a la venta en esta categoría.</p>';
}

export const purchaseDialog = (item, balance) => `<p><strong>${e(item.name)}</strong> cuesta ${coinsText(item.price)}.</p>
    <p>Te quedarán <strong>${coinsText(balance - item.price)}</strong>.</p>
    <div class="backup-actions">
      ${button("cancelar-purchase", "Cancelar")}
      <button type="button" class="primary" data-action="confirm-purchase" data-id="${e(item.id)}">Confirmar compra</button>
    </div>`;

const poseNames = { idle: "Reposo", happy: "Contento", welcome: "Saludo", sleep: "Dormido", thinking: "Pensando",
  celebrate: "Celebra", explaining: "Explica", encourage: "Anima", selling: "Vende", proud: "Orgulloso" };
export const posesOf = pet => Object.keys(pet.states).filter(pose => pose !== "blink");
export const poseName = pose => poseNames[pose] ?? pose;
export const poseOptions = (pet, chosen) => posesOf(pet).map(pose => `<option value="${pose}"${pose === chosen ? " selected" : ""}>${poseName(pose)}</option>`).join("");

// Trying something on changes nothing in the real outfit. `alone`: without the rest of the outfit.
export function fittingPreview(item, { pet, pose, alone }, pets, outfits, items) {
  const medal = !isWorn(item), outfit = { ...(alone ? {} : outfits[pet]), [item.slot]: item.id };
  return {
    portrait: petPortrait(pets[pet], pose, outfit, items, { alt: `${petNames[pet]} con ${item.name}` }),
    medals: medal ? medalCase([item], item.id) : "",
    note: medal ? "Las medallas se exhiben en la vitrina, no se visten."
      : itemLayers(item, pets[pet], pose).length ? "" : "En esta pose el accesorio se oculta, pero sigue equipado."
  };
}
export function fittingRoom(item, pets, outfits, items) {
  const pet = Object.keys(petNames)[0], { portrait, medals, note } = fittingPreview(item, { pet, pose: "idle", alone: false }, pets, outfits, items);
  return `<fieldset class="fitting" data-accessory="${e(item.id)}">
    <legend>¿Quién se lo prueba?</legend>
    <div class="fitting-options">${Object.entries(petNames).map(([id, name]) =>
      `<label><input type="radio" name="fitting-pet" value="${id}"${id === pet ? " checked" : ""}>${name}</label>`).join("")}</div>
    <div class="fitting-options">
      <label class="fitting-pose">Pose <select name="fitting-pose" data-pet="${pet}">${poseOptions(pets[pet], "idle")}</select></label>
      <label><input type="radio" name="fitting-view" value="set" checked>Con mi equipo</label>
      <label><input type="radio" name="fitting-view" value="only">Solo este accesorio</label>
    </div>
    <p class="fitting-grade" role="status">${note}</p>
    <div class="fitting-portraits"><div class="fitting-portrait">${portrait}</div></div>
    <div class="fitting-showcase">${medals}</div>
  </fieldset>`;
}

// Medals are not here: they live in the medal case.
export function backpack(pet, pets, outfits, items, game) {
  const owned = items.filter(item => isWorn(item) && hasAccessory(game, item.id));
  if (!owned.length) return `<p>Los accesorios que compres aparecerán aquí. Las medallas se eligen en el medallero.</p>${button("store", "Ir a la tienda", "secondary", "store")}`;
  return `<div class="fitting-options" role="group" aria-label="Mascota para equipar">
    ${Object.entries(petNames).map(([id, name]) => `<button type="button" class="secondary"
      data-action="choose-pet-equipment" data-id="${id}" aria-pressed="${pet === id}">${name}</button>`).join("")}
  </div>
  <div class="equipment-test-body">
    <div class="equipment-test-portrait">${petPortrait(pets[pet], "idle", outfits[pet], items, { alt: petNames[pet] })}</div>
    <ul class="equipment-test-accessories">${owned.map(item => {
      const worn = outfits[pet][item.slot] === item.id;
      return `<li><button type="button" class="secondary equipment-test-item" data-action="toggle-accessory-store" data-id="${e(item.id)}"
        aria-pressed="${worn}">
        ${itemThumbnail(item)}
        <span><b>${e(item.name)}</b><small>${worn ? "Quitar" : "Equipar"}</small></span>
      </button></li>`;
    }).join("")}</ul>
  </div>`;
}
