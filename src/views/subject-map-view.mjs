// Map of the whole subject: a village for each term along the path and the dragon's lair at the end.
// It only writes HTML; whoever calls it works out the state (which term is chosen, what is missing).
import { escape as e } from "./dialogs.mjs";

const plural = (n, one, several) => n === 1 ? one : several;
const position = point => `--node-x:${(point.x * 100).toFixed(2)}%;--node-y:${(point.y * 100).toFixed(2)}%`;

export function subjectMapHtml({ subject, terms, dragon, selected, points, drawing, companions = "", padlock = "•" }) {
  const total = terms.length;
  const beaten = terms.filter(term => term.golemBeaten).length;
  const nodes = terms.map((term, i) => {
    const status = term.golemBeaten ? "status-passed" : "status-available";
    const chosen = term.id === selected;
    const label = `Parcial ${i + 1}: ${e(term.name)}. ${term.passed} de ${term.total} misiones superadas. ${term.stars} de ${term.maxStars} estrellas. ${term.golemBeaten ? "Gólem vencido" : "Gólem pendiente"}`;
    return `<button type="button" class="map-node ${status}${chosen ? " selected" : ""}" style="${position(points[i])}"
      data-action="select-term" data-id="${e(term.id)}" aria-pressed="${chosen}" aria-label="${label}">
      <span class="map-milestone">${drawing(i, false)}<span class="map-seal" aria-hidden="true">${term.golemBeaten ? "✓" : i + 1}</span></span>
      <span class="map-node-title">${e(term.name)}</span></button>`;
  }).join("");
  const chosenDragon = selected === "dragon";
  const finalBossNode = `<button type="button" class="map-node map-node-dragon ${dragon.can ? "status-available" : "status-locked"}${chosenDragon ? " selected" : ""}"
      style="${position(points[total])}" data-action="select-term" data-id="dragon" aria-pressed="${chosenDragon}"
      aria-label="${e(subject.finalBoss.name)}: ${dragon.can ? "listo para enfrentarlo" : "bloqueado hasta vencer el gólem completo de cada parcial"}">
      <span class="map-milestone">${drawing(0, true)}<span class="map-seal" aria-hidden="true">${dragon.can ? "!" : padlock}</span></span>
      <span class="map-node-title">${e(subject.finalBoss.name)}</span></button>`;

  const index = terms.findIndex(term => term.id === selected);
  const term = index >= 0 ? terms[index] : null;
  const panel = term ? `<p class="map-kicker">PARCIAL ${index + 1} DE ${total}</p><h2 id="map-stop-title">${e(term.name)}</h2>
      <p class="map-status ${term.golemBeaten ? "status-green" : "status-gold"}">${term.golemBeaten ? "Gólem vencido" : "Gólem pendiente"}</p>
      <div class="map-attempt"><b>Misiones</b><span>${term.passed} de ${term.total} misiones superadas</span>
        <progress max="${term.total || 1}" value="${term.passed}" aria-label="Misiones superadas de ${e(term.name)}"></progress></div>
      <div class="map-stars"><small>Estrellas</small><b>${term.stars} de ${term.maxStars} estrellas</b></div>
      <p class="map-golem">${e(term.golemText)}</p>
      <button type="button" class="primary map-action" data-action="enter-term" data-id="${e(term.id)}">Entrar al parcial</button>
      <button type="button" class="plain map-secondary" data-action="go-golem" data-id="${e(term.id)}">Enfrentarse al gólem</button>`
    : `<p class="map-kicker">FINAL DEL CAMINO</p><h2 id="map-stop-title">${e(subject.finalBoss.name)}</h2>
      <p class="map-status ${dragon.can ? "status-gold" : "status-closed"}">${dragon.can ? "Listo para enfrentarlo" : "Bloqueado"}</p>
      ${dragon.can ? `<p>Es el examen acumulativo de la materia.</p>
        <button type="button" class="primary map-action" data-action="bosses" data-mode="dragon">Enfrentar al Dragón</button>`
        : `<p>El Dragón espera al final del camino. Antes vence al gólem completo de ${plural(dragon.names.length, "este parcial", "estos parciales")}:</p>
          <ul>${dragon.names.map(name => `<li>${e(name)}</li>`).join("")}</ul>${total ? "" : "<p>Todavía no hay parciales en esta materia.</p>"}`}`;

  const companionsPlace = term ? points[index] : null;
  return `<div class="shell campaign"><header class="campaign-header">
    <div class="campaign-title"><p class="chapter">${e(subject.name)}</p><h1 id="map-title" tabindex="-1">Camino de la materia</h1>
      <p>Elige un parcial para entrar a su mapa. Al final del camino te espera el Dragón.</p></div>
    <div class="campaign-progress"><div><b>Gólems vencidos</b><span>${beaten} de ${total} ${plural(total, "parcial", "parciales")}</span></div>
      <progress max="${total || 1}" value="${beaten}" aria-label="Gólems vencidos de ${e(subject.name)}"></progress>
      <button type="button" class="primary" data-action="continue-subject" data-id="${e(subject.id)}">Continuar aventura</button></div></header>
    <div class="campaign-layout"><section class="map-frame" aria-label="Mapa de la materia"><div class="map-canvas map-canvas-subject" role="group"
        aria-label="Camino con ${total} ${plural(total, "parcial", "parciales")} y el Dragón al final">
      ${nodes}${finalBossNode}
      ${companions && companionsPlace ? `<span class="map-companions" aria-hidden="true" style="${position(companionsPlace)}">${companions}</span>` : ""}
    </div><div class="map-legend" aria-label="Estados"><span><i class="legend-check">✓</i> Gólem vencido</span><span><i class="legend-available">1</i> Parcial disponible</span><span><i class="legend-current">!</i> Dragón</span></div></section>
    <aside class="map-detail" aria-live="polite" aria-labelledby="map-stop-title">${panel}</aside></div></div>`;
}

export const travellers = (avatar, pet) => `<img src="${avatar}" alt="">${pet}`;
