// Screens after a boss fight: victory, defeat, detailed result and history. They only draw what they receive.
import { escapar as e } from "./dialogs.mjs";
import { attemptScore, copperOf, questionOf } from "../models/boss-attempt.mjs";
import { permiteTraduccion, traduccion } from "../models/translations.mjs";
import { rulesOf } from "../models/game-rules.mjs";
import { textoMonedas } from "../models/coins.mjs";
import { tituloDesafio } from "./sheet-view.mjs";
import { boton, icono, textoSolucion, textoSolucionTraducido } from "./question-view.mjs";

const starsHtml = n => `<span class="estrellas-cierre" role="img" aria-label="${n} de 3 estrellas">${[1, 2, 3].map(i => `<i data-llena="${i <= n}">★</i>`).join("")}</span>`;

export function victoryScreen({ attempt, creature, subject, firstWin }) {
  const { golem, right, total } = attemptScore(attempt);
  const copper = copperOf(attempt);
  const rewards = [attempt.xpGanada ? `${attempt.xpGanada} XP` : "", copper ? `Monedas del combate: ${textoMonedas(copper)}` : "",
    firstWin ? `Premio por derrotar al ${creature.name} por primera vez: ${textoMonedas(firstWin.cantidad)}` : ""].filter(Boolean);
  return `<header class="rpg-hero desafios-portada hero-compacto"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(creature.name)} · ${e(subject.nombre)}</p><h1 id="titulo-rpg" tabindex="-1">¡Victoria!</h1></div></div></header>
    <div class="shell cierre-cuerpo"><section class="cierre-combate" data-cierre="victoria">
      <div class="grupo-escena" data-grupo="victory" role="img" aria-label="Vale, Loki y Haru celebran juntos"></div>
      <div class="cierre-texto"><h2>¡Derrotaron al ${e(creature.name)}!</h2>
        <p>${right} de ${total} aciertos${golem ? ` ${starsHtml(golem.estrellas)}` : ""}</p>
        ${attempt.anticipado ? `<p>Terminaste al asegurar el ${rulesOf(attempt).winPercent} %. Si pelean hasta el final, pueden ganar más estrellas.</p>` : ""}
        ${rewards.length ? `<ul class="cierre-premios">${rewards.map(text => `<li>${e(text)}</li>`).join("")}</ul>` : ""}
        <div class="backup-actions">${boton("ver-resultado-cierre", "Ver mi resultado", "primary", "arrow")}${boton("mapa-desafio", "Volver al mapa", "secondary", "back")}</div></div>
    </section></div>`;
}

export function defeatScreen({ attempt, creature, subject }) {
  const failedTopics = new Set(attempt.preguntas.filter(p => !p.correcta).map(p => p.temaId)).size;
  return `<header class="rpg-hero desafios-portada hero-compacto"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(creature.name)} · ${e(subject.nombre)}</p><h1 id="titulo-rpg" tabindex="-1">Descansemos un momento</h1></div></div></header>
    <div class="shell cierre-cuerpo"><section class="cierre-combate" data-cierre="caida">
      <div class="grupo-escena" data-grupo="defeat" role="img" aria-label="Vale, Loki y Haru descansan agotados"></div>
      <div class="cierre-texto"><h2>El ${e(creature.name)} ganó esta ronda</h2>
        <p>Respondiste ${attempt.indice} preguntas. Todo lo que ganaste se queda contigo, y lo que falló te dice qué reforzar.</p>
        <p class="cierre-pregunta">¿Qué hacemos ahora?</p></div>
      <div class="cierre-opciones">
        <article class="cierre-opcion"><div class="grupo-escena" data-grupo="continue" role="img" aria-label="El equipo se prepara para otra ronda"></div>
          <h3>¡Sí, otra vez!</h3><p>Los tres se recuperan y empiezas con preguntas nuevas.</p>${boton("otra-vez-combate", "¡Sí, otra vez!", "primary", "flag")}</article>
        <article class="cierre-opcion"><div class="grupo-escena" data-grupo="retreat" role="img" aria-label="El equipo se va a estudiar con sus libros"></div>
          <h3>Primero voy a estudiar</h3><p>Loki te lleva a repasar ${failedTopics === 1 ? "el tema que falló" : "los temas que fallaron"}.</p>${boton("estudiar-tras-combate", "Primero voy a estudiar", "secondary", "book")}</article>
      </div>
      <p class="cierre-enlace">${boton("ver-resultado-cierre", "Ver mi resultado", "plain", "arrow")}</p>
    </section></div>`;
}

// `topics` maps a topic id to its data; `best` is the best golem result; `attemptNumber` is 0 when it is not in the history.
export function resultScreen({ attempt, subject, terms, topics, best, attemptNumber, justFinished, playerName, lokiPortrait }) {
  const { golem, right, total, passed } = attemptScore(attempt);
  const missed = attempt.preguntas.filter(p => !p.correcta);
  const concepts = [...new Set(missed.map(p =>
    terms[p.capituloId].conceptos.find(c => c.id === questionOf(terms, p)?.conceptoId)?.nombre).filter(Boolean))];
  const reviewTopics = [...new Set(missed.map(p => p.temaId))];
  const solutions = attempt.preguntas.map(record => {
    const question = questionOf(terms, record);
    const translated = permiteTraduccion(terms[record.capituloId], "revision") && traduccion(question);
    return `<li><details><summary><span class="marca-respuesta" data-acierto="${record.correcta}">${record.correcta ? "Correcta" : "Para repasar"}</span>
      ${e(question.enunciado)}</summary><div>${textoSolucion(question, false, terms[record.capituloId].recursosVisuales)}${translated ? `<div class="traduccion-resultado" hidden><div class="traduccion" lang="es">${e(traduccion(question).enunciado)}</div>${textoSolucionTraducido(question)}</div>` : ""}</div></details></li>`;
  }).join("");
  return `<header class="rpg-hero desafios-portada"><div class="shell encabezado-rpg">
    <div><p class="chapter">${e(tituloDesafio(attempt.tipo, subject))} · ${e(subject.nombre)}</p>
      <h1 id="titulo-rpg" tabindex="-1">${attempt.caido ? "Te quedaste sin corazones" : attempt.combate ? "Resultado del combate" : "Resultado del simulacro"}</h1></div>
    ${boton(justFinished ? "mapa-desafio" : "historial-simulacros", justFinished ? "Volver al mapa" : "Volver al historial", "secundario-oscuro", "back")}</div></header>
    <div class="shell resultado-cuerpo">
      <section class="resultado-resumen" data-superado="${passed}"><div class="resultado-nota"><small>${attempt.combate ? "Aciertos iniciales" : "Nota del simulacro"}</small>
        <strong>${Math.round(right * 100 / total)} %</strong><span>${right} de ${total} correctas</span></div>
        <div><h2>${passed ? "¡Desafío superado!" : attempt.caido ? "Esta vez ganó el jefe" : "Ya tienes una ruta de repaso"}</h2>
          <p>${passed ? `Bien hecho, ${e(playerName)}. Puedes revisar cómo resolviste cada pregunta.`
            : attempt.caido ? `Respondiste ${attempt.indice} preguntas y todo lo que ganaste se queda contigo. Revisa lo que falló y vuelve a intentarlo: saldrán preguntas nuevas.`
              : "Revisa las soluciones y practica estos temas antes de volver a intentarlo."}</p>
          ${attempt.caido ? boton("jefes", "Volver a intentar", "primary", "flag") : ""}
          <p>${e(attempt.seleccion.map(id => terms[id]?.nombre).filter(Boolean).join(" · "))}
            ${attemptNumber > 0 ? ` · Intento ${attemptNumber} · ${e(new Date(attempt.fecha).toLocaleDateString("es-EC"))}` : ""}</p></div>
        ${!golem && attempt.xpGanada !== undefined ? `<p>${attempt.xpGanada} XP · ${textoMonedas(copperOf(attempt))}${attempt.oroBono ? " (incluye el premio semanal del Dragón)" : ""}</p>` : ""}
        ${lokiPortrait(passed ? "celebrate" : "encourage", { className: passed && justFinished ? "loki-resultado loki-festejo" : "loki-resultado" })}</section>
      ${golem ? `<section class="resultado-repaso"><h2>Tu aventura por temas</h2>
        <p>${golem.estrellas ? `${golem.estrellas} de 3 estrellas · ` : ""}${attempt.xpGanada ?? 0} XP · ${textoMonedas((attempt.xpGanada ?? 0) / 10 + (attempt.cobreRepetido ?? 0))} · ${golem.refuerzosCorrectos} aciertos de refuerzo</p>
        <ul>${golem.porTema.map(t => `<li>${e(topics.get(t.id)?.tema.nombre ?? t.id)}: ${t.correctas} de ${t.total} correctas en preguntas iniciales</li>`).join("")}</ul>
        ${attempt.insuficientes?.length ? `<p>Faltan preguntas en: ${attempt.insuficientes.map(t => `${e(topics.get(t.temaId)?.tema.nombre ?? t.temaId)} (${t.disponibles} disponibles)`).join(" · ")}.</p>` : ""}
        <p>Mejor resultado: ${Math.round(best.proporcion * 100)} % · ${best.estrellas} estrellas</p></section>` : ""}
      ${attempt.cobertura ? `<p>Temas cubiertos: ${attempt.cobertura.cubiertos} de ${attempt.cobertura.temas}.${attempt.coberturaReducida ? ` Por el límite de preguntas no entraron todas las de cada tema.` : ""}</p>`
        : attempt.coberturaReducida ? `<p>El límite de ${rulesOf(attempt).maxQuestions} preguntas redujo la cobertura. Se evaluaron
        ${new Set(attempt.preguntas.map(p => p.temaId)).size} de ${attempt.seleccion.reduce((n, id) => n + (terms[id]?.temas.length ?? 0), 0)} temas.</p>` : ""}
      <section class="resultado-repaso"><h2>Conceptos para reforzar</h2>
        <p>${concepts.length ? concepts.map(e).join(" · ") : "Ninguno en este intento."}</p>
        <div class="backup-actions">${reviewTopics.map((id, i) => `<button type="button" class="${i ? "secondary" : "primary"}" data-action="cambiar-tema" data-id="${e(id)}">Repasar ${e(topics.get(id).tema.nombre)}</button>`).join("")}
          ${boton("jefes", "Sala de desafíos")}${boton("historial-simulacros", "Ver historial", "plain", "book")}</div></section>
      <section class="resultado-soluciones"><h2>Revisión razonada</h2>${attempt.seleccion.some(id => permiteTraduccion(terms[id], "revision")) ? '<button type="button" class="secondary" data-action="alternar-traduccion-resultado" aria-pressed="false">Traducir al español</button>' : ""}<ol>${solutions}</ol></section>
    </div>`;
}

export function historyScreen({ attempts, topics }) {
  const rows = attempts.map((attempt, i) => {
    const { right, total } = attemptScore(attempt);
    return `<li><button type="button" data-action="resultado-simulacro" data-id="${i}" class="historial-intento">
      <span>${e(tituloDesafio(attempt.tipo, topics.get(attempt.preguntas[0].temaId)?.materia))}<small>${e(topics.get(attempt.preguntas[0].temaId)?.materia.nombre ?? "")} · ${e(new Date(attempt.fecha).toLocaleDateString("es-EC"))} · Intento ${i + 1}</small></span>
      <b>${right} / ${total}${attempt.caido ? " · cayó" : ""}</b>${icono("arrow")}</button></li>`;
  }).reverse().join("");
  return `<header class="rpg-hero desafios-portada"><div class="shell encabezado-rpg">
    <div><h1 id="titulo-rpg" tabindex="-1">Historial de simulacros</h1></div>
    ${boton("jefes", "Volver", "secundario-oscuro", "back")}</div></header>
    <div class="shell resultado-cuerpo"><section class="resultado-soluciones">
    ${rows ? `<ol class="historial-lista">${rows}</ol>` : "<p>Tus resultados aparecerán aquí cuando termines un simulacro.</p>"}</section></div>`;
}
