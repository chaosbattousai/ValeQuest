// HTML of the store, the fitting room and the backpack.
import { escapar as e } from "./dialogs.mjs";
import { marcadorMonedas, marcadorPrecio } from "./coins-view.mjs";
import { saldoTienda, tieneAccesorio } from "../models/purchases.mjs";
import { itemThumbnail, medalCase } from "./medal-case-view.mjs";
import { textoMonedas } from "../models/coins.mjs";
import { itemLayers, petPortrait } from "./pet-view.mjs";
import { isWorn, petNames } from "../models/store-model.mjs";
import { bolsaOro, boton, icono } from "./question-view.mjs";

export const balanceBadge = copper => `${bolsaOro(copper)} <span class="saldo-monedas" data-cobre="${copper}">Tienes ${marcadorMonedas(copper)}</span>`;

// `state`: { slots, items, game, isPending, category, status }
export function storeScreen({ haru, outfit, notice, ...state }) {
  return `<header class="rpg-hero tienda-portada">
    <div class="shell tienda-portada-interior">
      <div class="tienda-intro">
        ${boton("volver-tienda", "Volver", "secundario-oscuro", "back")}
        <h1 id="titulo-rpg" tabindex="-1">Tienda de Haru</h1>
        <p>Accesorios para Haru y Loki</p>
        <div class="tienda-saldo">${balanceBadge(saldoTienda(state.game))}</div>
      </div>
      <div class="tienda-mostrador">
        ${petPortrait(haru, "welcome", outfit, state.items, { id: "haru-tienda", alt: "Haru, dueño de la tienda" })}
      </div>
    </div>
  </header>
  <section class="shell tienda-catalogo" aria-labelledby="titulo-catalogo-tienda">
    <div class="tienda-catalogo-cabecera">
      <h2 id="titulo-catalogo-tienda">Catálogo</h2>
      <label>Categoría
        <select id="categoria-tienda">${categoryOptions(state)}</select>
      </label>
      ${boton("mochila-desde-tienda", "Ver mochila", "secondary")}
    </div>
    <p id="aviso-compra-tienda" class="tienda-aviso" role="status">${e(notice)}</p>
    <div class="tienda-vitrina">${storeShelves(state)}</div>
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
  const balance = saldoTienda(game), purchases = new Map((game.compras ?? []).map(purchase => [purchase.accesorio, purchase]));
  const action = ({ id, name, price }) => {
    const purchase = purchases.get(id);
    if (purchase) return `<span class="tienda-estado-objeto" tabindex="-1">${isPending(purchase.id) ? "Pendiente de sincronizar" : "En tu mochila"}</span>`;
    return balance >= price ? `<button type="button" class="primary" data-action="comprar-accesorio" data-id="${e(id)}" aria-label="Comprar ${e(name)}">Comprar</button>`
      : `<span class="tienda-estado-objeto">${price - balance === 1 ? "Te falta" : "Te faltan"} ${textoMonedas(price - balance)}</span>`;
  };
  const card = item => `
        <li class="tienda-accesorio" data-accesorio="${e(item.id)}">
          <div class="tienda-exhibidor">
            ${itemThumbnail(item)}
          </div>
          <div class="tienda-accesorio-texto">
            <h4>${e(item.name)}</h4>
            <p class="tienda-precio">${icono("moneda")} ${marcadorPrecio(item.price)}</p>
            <div class="tienda-acciones">
              ${action(item)}
              <button type="button" class="plain tienda-probar" data-action="probar-accesorio" data-id="${e(item.id)}"
                aria-label="Probar ${e(item.name)}">Probar</button>
            </div>
          </div>
        </li>`;
  return slots.filter(({ id }) => !category || category === id).map(({ id, name }) => {
    const own = forSale.filter(item => item.slot === id);
    return own.length ? `<section class="tienda-categoria" aria-labelledby="categoria-tienda-${id}">
      <h3 id="categoria-tienda-${id}">${e(name)}</h3>
      <ul class="tienda-articulos">${own.map(card).join("")}</ul>
    </section>` : "";
  }).join("") || '<p role="status">No hay accesorios a la venta en esta categoría.</p>';
}

export const purchaseDialog = (item, balance) => `<p><strong>${e(item.name)}</strong> cuesta ${textoMonedas(item.price)}.</p>
    <p>Te quedarán <strong>${textoMonedas(balance - item.price)}</strong>.</p>
    <div class="backup-actions">
      ${boton("cancelar-compra", "Cancelar")}
      <button type="button" class="primary" data-action="confirmar-compra" data-id="${e(item.id)}">Confirmar compra</button>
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
  return `<fieldset class="probador" data-accesorio="${e(item.id)}">
    <legend>¿Quién se lo prueba?</legend>
    <div class="probador-opciones">${Object.entries(petNames).map(([id, name]) =>
      `<label><input type="radio" name="probador-mascota" value="${id}"${id === pet ? " checked" : ""}>${name}</label>`).join("")}</div>
    <div class="probador-opciones">
      <label class="probador-pose">Pose <select name="probador-pose" data-mascota="${pet}">${poseOptions(pets[pet], "idle")}</select></label>
      <label><input type="radio" name="probador-vista" value="conjunto" checked>Con mi equipo</label>
      <label><input type="radio" name="probador-vista" value="solo">Solo este accesorio</label>
    </div>
    <p class="probador-nota" role="status">${note}</p>
    <div class="probador-retratos"><div class="probador-retrato">${portrait}</div></div>
    <div class="probador-vitrina">${medals}</div>
  </fieldset>`;
}

// Medals are not here: they live in the medal case.
export function backpack(pet, pets, outfits, items, game) {
  const owned = items.filter(item => isWorn(item) && tieneAccesorio(game, item.id));
  if (!owned.length) return `<p>Los accesorios que compres aparecerán aquí. Las medallas se eligen en el medallero.</p>${boton("tienda", "Ir a la tienda", "secondary", "tienda")}`;
  return `<div class="probador-opciones" role="group" aria-label="Mascota para equipar">
    ${Object.entries(petNames).map(([id, name]) => `<button type="button" class="secondary"
      data-action="elegir-mascota-equipo" data-id="${id}" aria-pressed="${pet === id}">${name}</button>`).join("")}
  </div>
  <div class="equipo-prueba-cuerpo">
    <div class="equipo-prueba-retrato">${petPortrait(pets[pet], "idle", outfits[pet], items, { alt: petNames[pet] })}</div>
    <ul class="equipo-prueba-accesorios">${owned.map(item => {
      const worn = outfits[pet][item.slot] === item.id;
      return `<li><button type="button" class="secondary equipo-prueba-objeto" data-action="alternar-accesorio-tienda" data-id="${e(item.id)}"
        aria-pressed="${worn}">
        ${itemThumbnail(item)}
        <span><b>${e(item.name)}</b><small>${worn ? "Quitar" : "Equipar"}</small></span>
      </button></li>`;
    }).join("")}</ul>
  </div>`;
}
