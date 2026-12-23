// Home: the adventures in progress, a suggestion and the worlds. It only draws what it receives.
import { escapar as e } from "./dialogs.mjs";
import { subjectLook } from "./subject-look.mjs";
import { icono } from "./question-view.mjs";

const stageNames = { leccion: "Lección", practica: "Práctica", reto: "Reto", refuerzo: "Refuerzo", resumen: "Resumen" };
const statusText = ({ boss, mission, finished }) => boss ? `Simulacro en pausa · pregunta ${boss.indice + 1} de ${boss.preguntas.length}`
  : mission.pausada ? "En pausa" : finished ? "Misión terminada" : "En curso";

function adventureCard(a) {
  const done = a.boss ? a.boss.indice : a.result.respondidas;
  const total = a.boss ? a.boss.preguntas.length : a.result.total;
  const detail = a.boss ? `${statusText(a)} · ${done} de ${total} respondidas`
    : `${stageNames[a.mission.etapa] ?? "Aventura"} · ${done} de ${total} respondidas · ${a.result.aciertos} correctas`;
  return `<article class="inicio-aventura">
      <div class="inicio-aventura-cabecera"><span class="inicio-etiqueta">${e(a.subject.nombre)} <span aria-hidden="true">·</span> ${e(a.term.nombre)}</span>
        <span class="inicio-estado">${e(statusText(a))}</span></div>
      <h3>${e(a.topic.nombre)}</h3><p>${e(detail)}</p>
      <progress max="${total || 1}" value="${Math.min(done, total)}" aria-label="${e(`Avance de ${a.topic.nombre}`)}"></progress>
      <button type="button" class="primary" data-action="continuar-materia" data-id="${e(a.subject.id)}">Continuar aventura ${icono("arrow")}</button>
    </article>`;
}

function worldCard({ subject, terms, missions, done }) {
  const visual = subjectLook(subject.look);
  return `<button class="mundo-card" type="button" data-action="abrir-mundo" data-id="${e(subject.id)}" aria-label="Explorar ${e(subject.nombre)}" style="${visual.style}">
      <span class="mundo-card-arte" aria-hidden="true"><svg viewBox="0 0 72 72">${visual.drawing}</svg><span>${e(visual.motto)}</span></span>
      <span class="mundo-card-cuerpo"><span class="mundo-card-titulo"><b>${e(subject.nombre)}</b><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></span>
        <span class="mundo-card-detalle">${terms} ${terms === 1 ? "parcial" : "parciales"} · ${missions} ${missions === 1 ? "misión" : "misiones"}</span>
        <span class="mundo-card-progreso"><progress max="${missions || 1}" value="${done}" aria-label="${e(`Misiones superadas de ${subject.nombre}`)}"></progress><small>${done} de ${missions} misiones superadas · ${Math.round(done * 100 / Math.max(1, missions))} % explorado</small></span>
      </span></button>`;
}

// What Loki suggests: reinforce a finished mission, go on with the last one, or start.
export function suggestion(adventures, subjects) {
  const pending = adventures.find(a => a.toReinforce);
  if (pending) return `Quedan ${pending.result.total - pending.result.aciertos} preguntas por reforzar en ${pending.subject.nombre}. Puedes volver a ellas cuando quieras.`;
  if (adventures.length) return `Tu siguiente paso está en ${adventures[0].subject.nombre}. Sigue justo donde lo dejaste.`;
  return subjects.length ? `Elige ${subjects[0].nombre} y empezamos una aventura a la vez.`
    : "Cuando haya un nuevo mundo en el catálogo, aquí podremos explorarlo juntas.";
}

// `shelf` holds the medals the player shows.
export function homeScreen({ playerName, avatar, xp, adventures, worlds, message, shelf, lokiPortrait }) {
  const toReinforce = adventures.find(a => a.toReinforce);
  const worldCards = worlds.filter(world => world.missions).map(worldCard).join("");
  const empty = worldCards
    ? `<div class="inicio-aventura-vacia"><svg class="icon" aria-hidden="true"><use href="#i-compass"/></svg><h3>El camino empieza aquí</h3><p>Aún no hay una aventura guardada. Elige un mundo para comenzar; tu progreso se irá guardando.</p></div>`
    : `<div class="inicio-aventura-vacia"><p>No hay aventuras disponibles todavía.</p></div>`;
  return `<header class="inicio-hero"><div class="shell inicio-hero-inner"><div class="inicio-hero-copy">
      <p class="chapter">TU AVENTURA TE ESPERA</p><h1>¡Hola, ${e(playerName)}!</h1><p>Tu próximo descubrimiento comienza en este reino.</p>
      <div class="inicio-nivel"><span class="inicio-insignia-nivel"><small>NIVEL</small><b>${Math.floor(xp / 100) + 1}</b></span>
        <span class="inicio-xp"><span class="inicio-xp-detalle"><b>Experiencia global</b><span>${xp % 100} / 100 XP</span></span><progress max="100" value="${xp % 100}" aria-label="Experiencia global del nivel"></progress></span>
      </div></div>
      <div class="inicio-companeros" aria-label="${e(playerName)} y Loki, listos para la aventura">
        ${playerName === "Vale" ? `<figure class="inicio-personaje inicio-vale"><img src="${avatar}" alt="">${shelf}<figcaption>${e(playerName)}</figcaption></figure>` : ""}
        <figure class="inicio-personaje inicio-loki">${lokiPortrait("idle", { alt: "Loki, compañero husky" })}<figcaption>Loki</figcaption></figure>
      </div></div></header>
    <main class="shell inicio-contenido">
      <div class="inicio-tablero">
        <section class="inicio-aventuras" aria-labelledby="titulo-aventuras"><div class="inicio-seccion-titulo"><div><p class="inicio-kicker">TU CAMINO</p><h2 id="titulo-aventuras">Continuar aventura</h2></div><span class="inicio-contador">${adventures.length} ${adventures.length === 1 ? "aventura" : "aventuras"}</span></div>
          ${adventures.map(adventureCard).join("") || empty}</section>
        <aside class="inicio-recomendacion" aria-labelledby="titulo-recomendacion"><figure class="inicio-recomendacion-loki">${lokiPortrait(toReinforce ? "encourage" : "idle", { alt: "" })}</figure>
          <div class="inicio-recomendacion-texto"><p class="inicio-kicker">LOKI TE ACOMPAÑA</p><h2 id="titulo-recomendacion">Una sugerencia para hoy</h2><p>${e(message)}</p>
          ${toReinforce ? `<button type="button" class="secondary" data-action="continuar-materia" data-id="${e(toReinforce.subject.id)}">Retomar ${e(toReinforce.subject.nombre)}</button>` : ""}</div></aside>
      </div>
      <section class="inicio-mundos" aria-labelledby="titulo-mundos"><div class="inicio-seccion-titulo"><div><p class="inicio-kicker">DESCUBRE Y APRENDE</p><h2 id="titulo-mundos">Tus mundos</h2></div></div>
        <div class="mundos">${worldCards || "<p>Los mundos aparecerán aquí cuando estén incluidos en el catálogo.</p>"}</div></section>
    </main>`;
}
