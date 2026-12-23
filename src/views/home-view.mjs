// Home: the adventures in progress, a suggestion and the worlds. It only draws what it receives.
import { escape as e } from "./dialogs.mjs";
import { subjectLook } from "./subject-look.mjs";
import { icon } from "./question-view.mjs";

const stageNames = { lesson: "Lección", practice: "Práctica", challenge: "Reto", reinforcement: "Refuerzo", summary: "Resumen" };
const statusText = ({ boss, mission, finished }) => boss ? `Simulacro en pausa · pregunta ${boss.index + 1} de ${boss.questions.length}`
  : mission.paused ? "En pausa" : finished ? "Misión terminada" : "En curso";

function adventureCard(a) {
  const done = a.boss ? a.boss.index : a.result.answered;
  const total = a.boss ? a.boss.questions.length : a.result.total;
  const detail = a.boss ? `${statusText(a)} · ${done} de ${total} respondidas`
    : `${stageNames[a.mission.stage] ?? "Aventura"} · ${done} de ${total} respondidas · ${a.result.rightCount} correctas`;
  return `<article class="home-adventure">
      <div class="home-adventure-header"><span class="home-label">${e(a.subject.name)} <span aria-hidden="true">·</span> ${e(a.term.name)}</span>
        <span class="home-status">${e(statusText(a))}</span></div>
      <h3>${e(a.topic.name)}</h3><p>${e(detail)}</p>
      <progress max="${total || 1}" value="${Math.min(done, total)}" aria-label="${e(`Avance de ${a.topic.name}`)}"></progress>
      <button type="button" class="primary" data-action="continue-subject" data-id="${e(a.subject.id)}">Continuar aventura ${icon("arrow")}</button>
    </article>`;
}

function worldCard({ subject, terms, missions, done }) {
  const picture = subjectLook(subject.look);
  return `<button class="world-card" type="button" data-action="open-world" data-id="${e(subject.id)}" aria-label="Explorar ${e(subject.name)}" style="${picture.style}">
      <span class="world-card-art" aria-hidden="true"><svg viewBox="0 0 72 72">${picture.drawing}</svg><span>${e(picture.motto)}</span></span>
      <span class="world-card-body"><span class="world-card-title"><b>${e(subject.name)}</b><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></span>
        <span class="world-card-detail">${terms} ${terms === 1 ? "parcial" : "parciales"} · ${missions} ${missions === 1 ? "misión" : "misiones"}</span>
        <span class="world-card-progress"><progress max="${missions || 1}" value="${done}" aria-label="${e(`Misiones superadas de ${subject.name}`)}"></progress><small>${done} de ${missions} misiones superadas · ${Math.round(done * 100 / Math.max(1, missions))} % explorado</small></span>
      </span></button>`;
}

// What Loki suggests: reinforce a finished mission, go on with the last one, or start.
export function suggestion(adventures, subjects) {
  const pending = adventures.find(a => a.toReinforce);
  if (pending) return `Quedan ${pending.result.total - pending.result.rightCount} preguntas por reforzar en ${pending.subject.name}. Puedes volver a ellas cuando quieras.`;
  if (adventures.length) return `Tu siguiente paso está en ${adventures[0].subject.name}. Sigue justo donde lo dejaste.`;
  return subjects.length ? `Elige ${subjects[0].name} y empezamos una aventura a la vez.`
    : "Cuando haya un nuevo mundo en el catálogo, aquí podremos explorarlo juntas.";
}

// `shelf` holds the medals the player shows.
export function homeScreen({ playerName, avatar, xp, adventures, worlds, message, shelf, lokiPortrait }) {
  const toReinforce = adventures.find(a => a.toReinforce);
  const worldCards = worlds.filter(world => world.missions).map(worldCard).join("");
  const empty = worldCards
    ? `<div class="home-adventure-empty"><svg class="icon" aria-hidden="true"><use href="#i-compass"/></svg><h3>El camino empieza aquí</h3><p>Aún no hay una aventura guardada. Elige un mundo para comenzar; tu progreso se irá guardando.</p></div>`
    : `<div class="home-adventure-empty"><p>No hay aventuras disponibles todavía.</p></div>`;
  return `<header class="home-hero"><div class="shell home-hero-inner"><div class="home-hero-copy">
      <p class="chapter">TU AVENTURA TE ESPERA</p><h1>¡Hola, ${e(playerName)}!</h1><p>Tu próximo descubrimiento comienza en este reino.</p>
      <div class="home-level"><span class="home-badge-level"><small>NIVEL</small><b>${Math.floor(xp / 100) + 1}</b></span>
        <span class="home-xp"><span class="home-xp-detail"><b>Experiencia global</b><span>${xp % 100} / 100 XP</span></span><progress max="100" value="${xp % 100}" aria-label="Experiencia global del nivel"></progress></span>
      </div></div>
      <div class="home-companions" aria-label="${e(playerName)} y Loki, listos para la aventura">
        ${playerName === "Vale" ? `<figure class="home-character home-vale"><img src="${avatar}" alt="">${shelf}<figcaption>${e(playerName)}</figcaption></figure>` : ""}
        <figure class="home-character home-loki">${lokiPortrait("idle", { alt: "Loki, compañero husky" })}<figcaption>Loki</figcaption></figure>
      </div></div></header>
    <main class="shell home-content">
      <div class="home-board">
        <section class="home-adventures" aria-labelledby="title-adventures"><div class="home-section-title"><div><p class="home-kicker">TU CAMINO</p><h2 id="title-adventures">Continuar aventura</h2></div><span class="home-counter">${adventures.length} ${adventures.length === 1 ? "aventura" : "aventuras"}</span></div>
          ${adventures.map(adventureCard).join("") || empty}</section>
        <aside class="home-recommendation" aria-labelledby="title-recommendation"><figure class="home-recommendation-loki">${lokiPortrait(toReinforce ? "encourage" : "idle", { alt: "" })}</figure>
          <div class="home-recommendation-text"><p class="home-kicker">LOKI TE ACOMPAÑA</p><h2 id="title-recommendation">Una sugerencia para hoy</h2><p>${e(message)}</p>
          ${toReinforce ? `<button type="button" class="secondary" data-action="continue-subject" data-id="${e(toReinforce.subject.id)}">Retomar ${e(toReinforce.subject.name)}</button>` : ""}</div></aside>
      </div>
      <section class="home-worlds" aria-labelledby="title-worlds"><div class="home-section-title"><div><p class="home-kicker">DESCUBRE Y APRENDE</p><h2 id="title-worlds">Tus mundos</h2></div></div>
        <div class="worlds">${worldCards || "<p>Los mundos aparecerán aquí cuando estén incluidos en el catálogo.</p>"}</div></section>
    </main>`;
}
