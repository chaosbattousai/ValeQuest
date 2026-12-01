import { escapar as e } from "./ayudas.mjs";
import { bolsaOro, boton, icono } from "./vista.mjs";
import { arteAccesorio, nombresMascotas, retratoMascota } from "./accesorios.mjs";
import { saldoTienda, tieneAccesorio } from "./compras.mjs";

export const indicadorTienda = oro => `${bolsaOro(oro)} <span>Oro disponible <strong>${oro}</strong></span>`;

export function pantallaTienda({ accesorios, datos, haru, equipo, pendiente, aviso }) {
  return `<header class="rpg-hero tienda-portada">
    <div class="shell tienda-portada-interior">
      <div class="tienda-intro">
        ${boton("volver-tienda", "Volver", "secundario-oscuro", "back")}
        <h1 id="titulo-rpg" tabindex="-1">Tienda de Haru</h1>
        <p>Accesorios para Haru y Loki</p>
        <div class="tienda-saldo">${indicadorTienda(saldoTienda(datos))}</div>
      </div>
      <div class="tienda-mostrador">
        ${retratoMascota(haru, "welcome", equipo, accesorios, { id: "haru-tienda", alt: "Haru, dueño de la tienda" })}
      </div>
    </div>
  </header>
  <section class="shell tienda-catalogo" aria-labelledby="titulo-catalogo-tienda">
    <div class="tienda-catalogo-cabecera">
      <h2 id="titulo-catalogo-tienda">Catálogo</h2>
      ${boton("mochila-desde-tienda", "Ver mochila", "secondary")}
    </div>
    <p id="aviso-compra-tienda" class="tienda-aviso" role="status">${e(aviso)}</p>
    <ul class="tienda-vitrina">${listaTienda(datos, accesorios, pendiente)}</ul>
  </section>`;
}

export function listaTienda(datos, accesorios, pendiente) {
  const oro = saldoTienda(datos);
  const compras = new Map((datos.compras ?? []).map(compra => [compra.accesorio, compra]));
  return accesorios.map(({ id, nombre, ranura, arte, precio, agarre }) => {
    const compra = compras.get(id);
    return `
        <li class="tienda-accesorio" data-accesorio="${e(id)}">
          <div class="tienda-exhibidor">
            <svg viewBox="0 0 96 96" aria-hidden="true">${arteAccesorio(arte)}</svg>
          </div>
          <div class="tienda-accesorio-texto">
            <p class="tienda-ranura">${e(ranura === "cuello" ? "Cuello" : "Cabeza")}</p>
            <h3>${e(nombre)}</h3>
            <p class="tienda-precio">${icono("moneda")} <strong>${precio}</strong> <span>oro</span></p>
            <div class="tienda-acciones">
              ${compra
                ? `<span class="tienda-estado-objeto" tabindex="-1">${pendiente(compra.id) ? "Pendiente de sincronizar" : "En tu mochila"}</span>`
                : oro >= precio
                  ? `<button type="button" class="primary" data-action="comprar-accesorio" data-id="${e(id)}" aria-label="Comprar ${e(nombre)}">Comprar</button>`
                  : `<span class="tienda-estado-objeto">Te falta${precio - oro === 1 ? " 1 moneda" : `n ${precio - oro} monedas`}</span>`}
              ${agarre ? `<button type="button" class="plain tienda-probar" data-action="probar-accesorio" data-id="${e(id)}"
                aria-label="Probar ${e(nombre)}">Probar</button>` : ""}
            </div>
          </div>
        </li>`;
  }).join("");
}

export function confirmarAccesorio(accesorio, oro) {
  return `<p><strong>${e(accesorio.nombre)}</strong> cuesta ${accesorio.precio} monedas de oro.</p>
    <p>Te quedarán <strong>${oro - accesorio.precio} monedas</strong>.</p>
    <div class="backup-actions">
      ${boton("cancelar-compra", "Cancelar")}
      <button type="button" class="primary" data-action="confirmar-compra" data-id="${e(accesorio.id)}">Confirmar compra</button>
    </div>`;
}

export function probadorAccesorio(accesorio, mascotas, equipo, catalogo) {
  return `<fieldset class="probador">
    <legend>¿Quién se lo prueba?</legend>
    <div class="probador-opciones">${Object.entries(nombresMascotas).map(([id, nombre], indice) =>
      `<label><input type="radio" name="probador-mascota" value="${id}" ${indice === 0 ? "checked" : ""}>${nombre}</label>`
    ).join("")}</div>
    <div class="probador-retratos">${Object.entries(nombresMascotas).map(([id, nombre]) =>
      `<div class="probador-retrato" data-probador="${id}">${retratoMascota(mascotas[id], "idle",
        { ...equipo[id], [accesorio.ranura]: accesorio.id }, catalogo, { alt: `${nombre} con ${accesorio.nombre}` })}</div>`
    ).join("")}</div>
  </fieldset>`;
}

export function mochilaTienda(animal, mascotas, equipo, catalogo, datos) {
  const adquiridos = catalogo.filter(accesorio => accesorio.agarre && tieneAccesorio(datos, accesorio.id));
  if (!adquiridos.length) return `<p>Los accesorios que compres aparecerán aquí.</p>${boton("tienda", "Ir a la tienda", "secondary", "tienda")}`;
  return `<div class="probador-opciones" role="group" aria-label="Mascota para equipar">
    ${Object.entries(nombresMascotas).map(([id, nombre]) => `<button type="button" class="secondary"
      data-action="elegir-mascota-equipo" data-id="${id}" aria-pressed="${animal === id}">${nombre}</button>`).join("")}
  </div>
  <div class="equipo-prueba-cuerpo">
    <div class="equipo-prueba-retrato">${retratoMascota(mascotas[animal], "idle", equipo[animal], catalogo, { alt: nombresMascotas[animal] })}</div>
    <ul class="equipo-prueba-accesorios">${adquiridos.map(({ id, nombre, ranura, arte }) => {
      const puesto = equipo[animal][ranura] === id;
      return `<li><button type="button" class="secondary equipo-prueba-objeto" data-action="alternar-accesorio-tienda" data-id="${e(id)}"
        aria-pressed="${puesto}">
        <svg viewBox="0 0 96 96" aria-hidden="true">${arteAccesorio(arte)}</svg>
        <span><b>${e(nombre)}</b><small>${puesto ? "Quitar" : "Equipar"}</small></span>
      </button></li>`;
    }).join("")}</ul>
  </div>`;
}
