// Mapa global de la materia: un pueblo por parcial a lo largo del camino y el refugio del dragón al final.
// Solo genera HTML; el estado (qué parcial está elegido, qué falta) lo calcula quien lo llama.
import { escapar as e } from "./dialogs.mjs";

const plural = (n, uno, varios) => n === 1 ? uno : varios;
const posicion = punto => `--nodo-x:${(punto.x * 100).toFixed(2)}%;--nodo-y:${(punto.y * 100).toFixed(2)}%`;

export function htmlMapaMateria({ materia, parciales, dragon, seleccionado, puntos, dibujo, companeros = "", candado = "•" }) {
  const total = parciales.length;
  const vencidos = parciales.filter(parcial => parcial.golemVencido).length;
  const nodos = parciales.map((parcial, i) => {
    const estado = parcial.golemVencido ? "estado-superada" : "estado-disponible";
    const elegido = parcial.id === seleccionado;
    const etiqueta = `Parcial ${i + 1}: ${e(parcial.nombre)}. ${parcial.superadas} de ${parcial.total} misiones superadas. ${parcial.estrellas} de ${parcial.estrellasMax} estrellas. ${parcial.golemVencido ? "Gólem vencido" : "Gólem pendiente"}`;
    return `<button type="button" class="mapa-nodo ${estado}${elegido ? " seleccionado" : ""}" style="${posicion(puntos[i])}"
      data-action="seleccionar-parcial" data-id="${e(parcial.id)}" aria-pressed="${elegido}" aria-label="${etiqueta}">
      <span class="mapa-hito">${dibujo(i, false)}<span class="mapa-sello" aria-hidden="true">${parcial.golemVencido ? "✓" : i + 1}</span></span>
      <span class="mapa-nodo-titulo">${e(parcial.nombre)}</span></button>`;
  }).join("");
  const dragonElegido = seleccionado === "dragon";
  const nodoDragon = `<button type="button" class="mapa-nodo mapa-nodo-dragon ${dragon.puede ? "estado-disponible" : "estado-bloqueada"}${dragonElegido ? " seleccionado" : ""}"
      style="${posicion(puntos[total])}" data-action="seleccionar-parcial" data-id="dragon" aria-pressed="${dragonElegido}"
      aria-label="${e(materia.finalBoss.name)}: ${dragon.puede ? "listo para enfrentarlo" : "bloqueado hasta vencer el gólem completo de cada parcial"}">
      <span class="mapa-hito">${dibujo(0, true)}<span class="mapa-sello" aria-hidden="true">${dragon.puede ? "!" : candado}</span></span>
      <span class="mapa-nodo-titulo">${e(materia.finalBoss.name)}</span></button>`;

  const indice = parciales.findIndex(parcial => parcial.id === seleccionado);
  const parcial = indice >= 0 ? parciales[indice] : null;
  const panel = parcial ? `<p class="mapa-kicker">PARCIAL ${indice + 1} DE ${total}</p><h2 id="mapa-parada-titulo">${e(parcial.nombre)}</h2>
      <p class="mapa-estado ${parcial.golemVencido ? "estado-verde" : "estado-dorado"}">${parcial.golemVencido ? "Gólem vencido" : "Gólem pendiente"}</p>
      <div class="mapa-intento"><b>Misiones</b><span>${parcial.superadas} de ${parcial.total} misiones superadas</span>
        <progress max="${parcial.total || 1}" value="${parcial.superadas}" aria-label="Misiones superadas de ${e(parcial.nombre)}"></progress></div>
      <div class="mapa-estrellas"><small>Estrellas</small><b>${parcial.estrellas} de ${parcial.estrellasMax} estrellas</b></div>
      <p class="mapa-golem">${e(parcial.golemTexto)}</p>
      <button type="button" class="primary mapa-accion" data-action="entrar-parcial" data-id="${e(parcial.id)}">Entrar al parcial</button>
      <button type="button" class="plain mapa-secundaria" data-action="ir-golem" data-id="${e(parcial.id)}">Enfrentarse al gólem</button>`
    : `<p class="mapa-kicker">FINAL DEL CAMINO</p><h2 id="mapa-parada-titulo">${e(materia.finalBoss.name)}</h2>
      <p class="mapa-estado ${dragon.puede ? "estado-dorado" : "estado-cerrado"}">${dragon.puede ? "Listo para enfrentarlo" : "Bloqueado"}</p>
      ${dragon.puede ? `<p>Es el examen acumulativo de la materia.</p>
        <button type="button" class="primary mapa-accion" data-action="jefes" data-modo="dragon">Enfrentar al Dragón</button>`
        : `<p>El Dragón espera al final del camino. Antes vence al gólem completo de ${plural(dragon.nombres.length, "este parcial", "estos parciales")}:</p>
          <ul>${dragon.nombres.map(nombre => `<li>${e(nombre)}</li>`).join("")}</ul>${total ? "" : "<p>Todavía no hay parciales en esta materia.</p>"}`}`;

  const sitioCompaneros = parcial ? puntos[indice] : null;
  return `<div class="shell campana"><header class="campana-cabecera">
    <div class="campana-titulo"><p class="chapter">${e(materia.nombre)}</p><h1 id="mapa-titulo" tabindex="-1">Camino de la materia</h1>
      <p>Elige un parcial para entrar a su mapa. Al final del camino te espera el Dragón.</p></div>
    <div class="campana-progreso"><div><b>Gólems vencidos</b><span>${vencidos} de ${total} ${plural(total, "parcial", "parciales")}</span></div>
      <progress max="${total || 1}" value="${vencidos}" aria-label="Gólems vencidos de ${e(materia.nombre)}"></progress>
      <button type="button" class="primary" data-action="continuar-materia" data-id="${e(materia.id)}">Continuar aventura</button></div></header>
    <div class="campana-layout"><section class="mapa-marco" aria-label="Mapa de la materia"><div class="mapa-lienzo mapa-lienzo-materia" role="group"
        aria-label="Camino con ${total} ${plural(total, "parcial", "parciales")} y el Dragón al final">
      ${nodos}${nodoDragon}
      ${companeros && sitioCompaneros ? `<span class="mapa-companeros" aria-hidden="true" style="${posicion(sitioCompaneros)}">${companeros}</span>` : ""}
    </div><div class="mapa-leyenda" aria-label="Estados"><span><i class="leyenda-check">✓</i> Gólem vencido</span><span><i class="leyenda-disponible">1</i> Parcial disponible</span><span><i class="leyenda-actual">!</i> Dragón</span></div></section>
    <aside class="mapa-detalle" aria-live="polite" aria-labelledby="mapa-parada-titulo">${panel}</aside></div></div>`;
}

export const travellers = (avatar, pet) => `<img src="${avatar}" alt="">${pet}`;
