import { escapar as e } from "./ayudas.mjs";
import { bolsaOro, boton, icono } from "./vista.mjs";
import { accesorioEquipable, miniaturaAccesorio, nombresMascotas, retratoMascota, vitrinaMedallas } from "./accesorios.mjs";
import { saldoTienda, tieneAccesorio } from "./compras.mjs";
import { costePlata, marcadorMonedas, textoMonedas } from "./monedas.mjs";
import { capasDeAccesorio } from "./motor-equipo.mjs";

export const indicadorTienda = plata => `${bolsaOro(plata)} <span class="saldo-monedas" data-plata="${plata}">Tienes ${marcadorMonedas(plata)}</span>`;
const categorias = {
  cabeza: "Sombreros", cuello: "Pañuelos", mochila: "Mochilas",
  medalla: "Medallas", escudo: "Escudos", alas: "Alas", aura: "Auras"
};

export function pantallaTienda({ accesorios, datos, haru, equipo, pendiente, aviso, categoria, estado }) {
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
      <label>Categoría
        <select id="categoria-tienda">
          <option value="">Todas</option>
          ${Object.entries(categorias).map(([id, nombre]) =>
            `<option value="${id}"${id === categoria ? " selected" : ""}>${nombre}</option>`).join("")}
        </select>
      </label>
      ${boton("mochila-desde-tienda", "Ver mochila", "secondary")}
    </div>
    <p id="aviso-compra-tienda" class="tienda-aviso" role="status">${e(aviso)}</p>
    <div class="tienda-vitrina">${listaTienda(datos, accesorios, pendiente, categoria, estado)}</div>
  </section>`;
}

export function listaTienda(datos, accesorios, pendiente, categoria, estado) {
  const enVenta = accesorios.filter(objeto => objeto.en_venta);
  if (!enVenta.length) {
    const mensaje = estado === "cargando" ? "Cargando accesorios…"
      : estado === "sin-conexion" ? "Conéctate para cargar el catálogo." : "Todavía no hay accesorios a la venta.";
    return `<p role="status">${mensaje}</p>`;
  }
  const plata = saldoTienda(datos);
  const compras = new Map((datos.compras ?? []).map(compra => [compra.accesorio, compra]));
  const tarjeta = accesorio => {
    const { id, nombre, precio } = accesorio;
    const compra = compras.get(id);
    return `
        <li class="tienda-accesorio" data-accesorio="${e(id)}">
          <div class="tienda-exhibidor">
            ${miniaturaAccesorio(accesorio)}
          </div>
          <div class="tienda-accesorio-texto">
            <h4>${e(nombre)}</h4>
            <p class="tienda-precio">${icono("moneda")} <strong>${precio}</strong> <span>de oro</span></p>
            <div class="tienda-acciones">
              ${compra
                ? `<span class="tienda-estado-objeto" tabindex="-1">${pendiente(compra.id) ? "Pendiente de sincronizar" : "En tu mochila"}</span>`
                : plata >= costePlata(precio)
                  ? `<button type="button" class="primary" data-action="comprar-accesorio" data-id="${e(id)}" aria-label="Comprar ${e(nombre)}">Comprar</button>`
                  : `<span class="tienda-estado-objeto">${costePlata(precio) - plata === 1 ? "Te falta" : "Te faltan"} ${textoMonedas(costePlata(precio) - plata)}</span>`}
              ${accesorioEquipable(accesorio) ? `<button type="button" class="plain tienda-probar" data-action="probar-accesorio" data-id="${e(id)}"
                aria-label="Probar ${e(nombre)}">Probar</button>` : ""}
            </div>
          </div>
        </li>`;
  };
  const secciones = Object.entries(categorias).filter(([ranura]) => !categoria || categoria === ranura).map(([ranura, nombre]) => {
    const articulos = enVenta.filter(objeto => objeto.ranura === ranura);
    if (!articulos.length) return "";
    return `<section class="tienda-categoria" aria-labelledby="categoria-tienda-${ranura}">
      <h3 id="categoria-tienda-${ranura}">${nombre}</h3>
      <ul class="tienda-articulos">${articulos.map(tarjeta).join("")}</ul>
    </section>`;
  }).join("");
  return secciones || '<p role="status">No hay accesorios a la venta en esta categoría.</p>';
}

export function confirmarAccesorio(accesorio, plata) {
  return `<p><strong>${e(accesorio.nombre)}</strong> cuesta ${textoMonedas(costePlata(accesorio.precio))}.</p>
    <p>Te quedarán <strong>${textoMonedas(plata - costePlata(accesorio.precio))}</strong>.</p>
    <div class="backup-actions">
      ${boton("cancelar-compra", "Cancelar")}
      <button type="button" class="primary" data-action="confirmar-compra" data-id="${e(accesorio.id)}">Confirmar compra</button>
    </div>`;
}

const nombresPose = { idle: "Reposo", happy: "Contento", welcome: "Saludo", sleep: "Dormido", thinking: "Pensando",
  celebrate: "Celebra", explaining: "Explica", encourage: "Anima", selling: "Vende", proud: "Orgulloso" };
const posesDe = mascota => Object.keys(mascota.states).filter(pose => pose !== "blink");

export function probadorAccesorio(accesorio, mascotas, equipo, catalogo) {
  const inicial = Object.keys(nombresMascotas)[0];
  const marco = document.createElement("div");
  marco.innerHTML = `<fieldset class="probador" data-accesorio="${e(accesorio.id)}">
    <legend>¿Quién se lo prueba?</legend>
    <div class="probador-opciones">${Object.entries(nombresMascotas).map(([id, nombre]) =>
      `<label><input type="radio" name="probador-mascota" value="${id}" ${id === inicial ? "checked" : ""}>${nombre}</label>`).join("")}</div>
    <div class="probador-opciones">
      <label class="probador-pose">Pose <select name="probador-pose"></select></label>
      <label><input type="radio" name="probador-vista" value="conjunto" checked>Con mi equipo</label>
      <label><input type="radio" name="probador-vista" value="solo">Solo este accesorio</label>
    </div>
    <p class="probador-nota" role="status"></p>
    <div class="probador-retratos"><div class="probador-retrato"></div></div>
    <div class="probador-vitrina"></div>
  </fieldset>`;
  const probador = marco.firstElementChild;
  actualizarProbador(probador, accesorio, mascotas, equipo, catalogo);
  return marco.innerHTML;
}

// Redibuja el probador según el personaje, la pose y la vista elegidos. No modifica el equipo real.
export function actualizarProbador(probador, accesorio, mascotas, equipo, catalogo) {
  const mascota = probador.querySelector('[name="probador-mascota"]:checked').value;
  const selector = probador.querySelector('[name="probador-pose"]');
  const poses = posesDe(mascotas[mascota]);
  if (selector.dataset.mascota !== mascota) {
    const anterior = selector.value;
    selector.dataset.mascota = mascota;
    selector.innerHTML = poses.map(pose => `<option value="${pose}">${nombresPose[pose] ?? pose}</option>`).join("");
    selector.value = poses.includes(anterior) ? anterior : "idle";
  }
  const pose = selector.value;
  const solo = probador.querySelector('[name="probador-vista"]:checked').value === "solo";
  const puesto = solo ? { [accesorio.ranura]: accesorio.id } : { ...equipo[mascota], [accesorio.ranura]: accesorio.id };
  probador.querySelector(".probador-retrato").innerHTML = retratoMascota(mascotas[mascota], pose, puesto, catalogo,
    { alt: `${nombresMascotas[mascota]} con ${accesorio.nombre}` });
  const medalla = accesorio.ranura === "medalla";
  probador.querySelector(".probador-vitrina").innerHTML = medalla ? vitrinaMedallas([accesorio], accesorio.id) : "";
  const visible = medalla || capasDeAccesorio(accesorio, mascotas[mascota], mascota, pose).length > 0;
  probador.querySelector(".probador-nota").textContent = medalla ? "Las medallas se exhiben en la vitrina, no se visten."
    : visible ? "" : "En esta pose el accesorio se oculta, pero sigue equipado.";
}

export function mochilaTienda(animal, mascotas, equipo, catalogo, datos, logros = []) {
  const adquiridos = catalogo.filter(accesorio => accesorioEquipable(accesorio) && tieneAccesorio(datos, accesorio.id));
  const vitrina = vitrinaMedallas(adquiridos.filter(a => a.ranura === "medalla"), equipo[animal].medalla, logros, catalogo);
  if (!adquiridos.length) return `<p>Los accesorios que compres aparecerán aquí.</p>${boton("tienda", "Ir a la tienda", "secondary", "tienda")}${vitrina}`;
  return `<div class="probador-opciones" role="group" aria-label="Mascota para equipar">
    ${Object.entries(nombresMascotas).map(([id, nombre]) => `<button type="button" class="secondary"
      data-action="elegir-mascota-equipo" data-id="${id}" aria-pressed="${animal === id}">${nombre}</button>`).join("")}
  </div>
  <div class="equipo-prueba-cuerpo">
    <div class="equipo-prueba-retrato">${retratoMascota(mascotas[animal], "idle", equipo[animal], catalogo, { alt: nombresMascotas[animal] })}</div>
    <ul class="equipo-prueba-accesorios">${adquiridos.map(accesorio => {
      const { id, nombre, ranura } = accesorio;
      const puesto = equipo[animal][ranura] === id;
      return `<li><button type="button" class="secondary equipo-prueba-objeto" data-action="alternar-accesorio-tienda" data-id="${e(id)}"
        aria-pressed="${puesto}">
        ${miniaturaAccesorio(accesorio)}
        <span><b>${e(nombre)}</b><small>${puesto ? "Quitar" : ranura === "medalla" ? "Destacar" : "Equipar"}</small></span>
      </button></li>`;
    }).join("")}</ul>
  </div>
  ${vitrina}`;
}
