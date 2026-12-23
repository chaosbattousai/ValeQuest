import { escape as e } from "./dialogs.mjs";
import { starsHtml } from "./stars-view.mjs";
import { mastery } from "../models/mastery.mjs";
import { coinPurse, button, icon } from "./question-view.mjs";
import { coinsBadge } from "./coins-view.mjs";
import { levelOf } from "../models/game-rules.mjs";
import { petPortrait } from "./pet-view.mjs";

const figures = {
  star: '<path d="m32 10 6 13 15 2-11 10 3 15-13-7-13 7 3-15-11-10 15-2Z"/>',
  laurel: '<path class="figure-line" d="M24 52C8 42 9 28 16 17m24 35c16-10 15-24 8-35"/><path d="M13 20c-5-8 1-13 5-12 3 6 0 10-5 12Zm38 0c5-8-1-13-5-12-3 6 0 10 5 12ZM14 34c-8-3-8-11-5-13 6 3 8 8 5 13Zm36 0c8-3 8-11 5-13-6 3-8 8-5 13ZM21 46c-9 0-13-8-10-11 7 0 11 4 10 11Zm22 0c9 0 13-8 10-11-7 0-11 4-10 11ZM24 24l8-6 8 6-8 14Z"/>',
  trophy: '<path d="M20 13h24v10c0 11-5 17-12 17s-12-6-12-17Zm8 27h8v10h9v5H19v-5h9Z"/><path class="figure-line" d="M20 18H10v6c0 7 5 10 12 10m22-16h10v6c0 7-5 10-12 10"/>',
  castle: '<path d="M8 51V22h5v5h6v-5h5v12h16V22h5v5h6v-5h5v29ZM24 34V13h5v6h6v-6h5v21"/><path class="figure-line" d="M29 51V40a3 3 0 0 1 6 0v11M11 54h42"/>',
  book: '<path d="M32 18c-8-6-17-7-24-5v34c9-2 17 0 24 6 7-6 15-8 24-6V13c-8-2-16-1-24 5Z"/><path class="figure-line" d="M32 18v35m-18-30c4 0 9 1 12 3m-12 6c4 0 9 1 12 3m12-9c3-2 8-3 12-3m-12 12c3-2 8-3 12-3"/>',
  flag: '<path d="M17 15c10-7 19 7 31 0v22c-12 7-21-7-31 0Z"/><path class="figure-line" d="M17 12v41m-8 0h16"/>',
  shield: '<path d="M32 9 51 17v16c0 9-8 18-19 23-11-5-19-14-19-23V17Z"/><path class="figure-line" d="m32 20 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>',
  dragon: '<path d="M13 52q4-15 19-19l-7-6-8 2-8-8 14-6 3-9 7 10 12 3 9 12-5 12 5 10-12 2-8-9-8 7Z"/><circle cx="36" cy="26" r="2" fill="#4f365e"/><path class="figure-line" d="m14 23 7-2"/>',
  coin: '<circle cx="32" cy="32" r="21"/><circle class="figure-line" cx="32" cy="32" r="15"/><path d="m32 22 7 10-7 10-7-10Z" fill="#765033"/>',
  none: '<circle class="figure-line" cx="32" cy="32" r="18"/><path class="figure-line" d="m19 45 26-26"/>'
};

export function collectionArt(type) {
  return `<svg class="art-collection" viewBox="0 0 64 64" aria-hidden="true">${figures[type] ?? figures.none}</svg>`;
}

export function createAchievementNotices(banner, announcement) {
  const duration = 4200;
  const announced = new Set();
  const queue = [];

  function next() {
    const achievement = queue.shift();
    if (!achievement) return;
    const card = document.createElement("div");
    card.className = "notice-achievement-card";
    card.style.setProperty("--duration-notice", `${duration}ms`);
    card.innerHTML = `<span class="badge-rpg">${collectionArt(achievement.icon)}</span>
      <div class="notice-achievement-text"><span>${e(achievement.label ?? "Logro conseguido")}</span><strong>${e(achievement.name)}</strong>
      ${achievement.context ? `<small>${e(achievement.context)}</small>` : ""}</div>`;
    banner.replaceChildren(card);
    banner.hidden = false;
    announcement.textContent = [achievement.label ?? "Logro conseguido", achievement.name, achievement.context].filter(Boolean).join(". ");
    setTimeout(() => {
      banner.hidden = true;
      banner.replaceChildren();
      announcement.textContent = "";
      next();
    }, duration);
  }

  return achievements => {
    for (const achievement of achievements) {
      if (announced.has(achievement.id)) continue;
      announced.add(achievement.id);
      queue.push(achievement);
    }
    if (banner.hidden) next();
  };
}

export const challengeTitle = (type, subject) => type === "dragon" ? subject?.finalBoss.name ?? "Examen final" : "Jefe del parcial";

function attribute(subject, terms, evidence, xpIds, passed, errors, starsOf) {
  const modules = subject.terms.map(c => terms[c.id]);
  const topics = modules.flatMap(c => c.topics);
  const samples = evidence.filter(d => d.subjectId === subject.id);
  const practised = new Set(samples.map(d => d.topicId)).size;
  const xp = topics.flatMap(t => t.questions).filter(p => xpIds.has(p.id)).length * 10;
  const { level, progress, needed } = levelOf(xp);
  const knowledge = mastery(samples);
  const value = Number.parseInt(knowledge, 10);
  const breakdown = modules.map(c => {
    const progress = c.topics.filter(t => passed(t.id)).length;
    const details = c.topics.map(t => {
      const topicData = samples.filter(d => d.topicId === t.id);
      const pending = errors(t.id);
      const concepts = [...new Set(t.questions.map(p => p.conceptId))].map(id =>
        `<li>${e(c.concepts.find(concept => concept.id === id).name)} · ${mastery(topicData.filter(d => d.conceptId === id))}</li>`).join("");
      return `<details><summary>${e(t.name)} ${starsHtml(starsOf(t.id))} <small>${mastery(topicData)}</small></summary>
        <p>${passed(t.id) ? "Misión superada" : "Misión por superar"} · ${topicData.length} de ${t.questions.length} preguntas evaluadas${pending ? ` · ${pending} por reforzar` : ""}</p><ul>${concepts}</ul></details>`;
    }).join("");
    return `<details class="card-term"><summary>${e(c.name)} <small>${progress} de ${c.topics.length} misiones superadas</small></summary>
      <div class="card-topics">${details}</div></details>`;
  }).join("");
  return `<section class="card-attribute" data-subject="${e(subject.id)}">
    <div class="attribute-header"><div class="badge-rpg">${collectionArt("book")}</div>
      <div><h3>${e(subject.name)}</h3><p>Nivel ${level} de asignatura · ${xp} XP acumulados</p></div></div>
    <div class="attribute-meters">
      <label class="meter-rpg"><span>XP de asignatura <b>${progress} / ${needed} XP</b></span>
        <progress max="${needed}" value="${progress}"></progress></label>
      <div class="meter-rpg mastery-rpg"><span>Dominio estimado <b>${e(knowledge)}</b></span>
        ${Number.isFinite(value) ? `<progress max="100" value="${value}" aria-label="Dominio estimado de ${e(subject.name)}"></progress>` : ""}</div>
    </div>
    <p class="card-coverage">Cobertura · ${practised} de ${topics.length} temas con práctica</p>
    ${breakdown}
  </section>`;
}

function achievementCards(achievements) {
  return `<div class="gallery-achievements">${achievements.map(({ id, icon, name, requirement, earned }) =>
    `<article data-achievement="${e(id)}" data-earned="${earned}">
      <span class="badge-rpg">${collectionArt(icon)}</span><div><b>${e(name)}</b>
      <small>${earned ? "Obtenido" : e(requirement)}</small></div></article>`).join("")}</div>`;
}

const countAchievements = achievements => `${achievements.filter(l => l.earned).length} de ${achievements.length}`;

function showAchievements({ general, worlds }) {
  const all = [...general, ...worlds.flatMap(({ main, terms }) =>
    [...main, ...terms.flatMap(({ achievements, missions }) => [...achievements, ...missions])])];
  return `<section class="card-achievements" aria-labelledby="title-achievements">
    <header class="header-achievements"><h2 id="title-achievements">Galería de logros</h2><span>${countAchievements(all)} obtenidos</span></header>
    <details class="group-achievements" open><summary>Logros generales <small>${countAchievements(general)}</small></summary>
      ${achievementCards(general)}</details>
    ${worlds.map(({ name, main, terms }) => `
      <details class="group-achievements"><summary>${e(name)} <small>${countAchievements([...main,
        ...terms.flatMap(({ achievements, missions }) => [...achievements, ...missions])])}</small></summary>
        ${achievementCards(main)}
        ${terms.map(term => `<section class="achievements-term">
          <h3>${e(term.name)}</h3>${achievementCards(term.achievements)}
          <details><summary>Misiones <small>${countAchievements(term.missions)}</small></summary>${achievementCards(term.missions)}</details>
        </section>`).join("")}
      </details>`).join("")}
  </section>`;
}

export function characterSheet({ catalogue, terms, evidence, xpIds, gold, avatar, sprites,
  lokiOutfit, accessories, backpackPurchases, passed, errors, achievements, review, recommendations, medals, shelf, starsOf = () => 0, playerName = "Vale" }) {
  const xp = xpIds.size * 10;
  const { level, progress, needed } = levelOf(xp);
  return `<header class="rpg-hero card-cover"><div class="shell header-rpg">
    <div><p class="chapter">${e(playerName)} Y LOKI</p><h1 id="title-rpg" tabindex="-1">Ficha de aventura</h1></div>
    ${button("back-to-rpg", "Volver", "secondary-dark", "back")}</div></header>
  <div class="shell card-body">
    <aside class="card-identity"><div class="card-portraits">
      ${playerName === "Vale" ? `<div class="frame-vale-rpg"><img class="portrait-vale-rpg" src="${avatar}" alt=""></div>` : ""}
      ${petPortrait(sprites, "idle", lokiOutfit, accessories, { alt: "Loki, compañero husky", className: "portrait-loki-rpg", align: "xMidYMax" })}
      <div id="shelf-rpg">${shelf}</div>
    </div><div class="card-identity-text">
      <div class="card-level"><span class="emblem-level">${level}</span><div><h2>${e(playerName)}</h2><small>Nivel ${level} · ${xp} XP globales</small></div></div>
      <p class="card-gold">${coinPurse(gold)} <span class="balance-coins" data-copper="${gold}">Tienes ${coinsBadge(gold)}</span></p>
      <label class="meter-rpg global-rpg"><span>XP para el siguiente nivel <b>${progress} / ${needed}</b></span>
        <progress max="${needed}" value="${progress}"></progress></label>
      <section class="card-backpack" aria-labelledby="title-medals"><h3 id="title-medals">Medallero de ${e(playerName)}</h3>
        <p class="medals-help">Elige hasta 3 medallas para lucirlas junto a tu retrato y en la página principal.</p>
        <div id="medals-rpg">${medals}</div><p role="status" class="notice-medals" id="notice-medals"></p></section>
    </div></aside>
    <div class="card-content">
      <section class="card-attribute" aria-labelledby="title-equipment-store">
        <h2 id="title-equipment-store" tabindex="-1">Mochila de accesorios</h2>
        <div id="backpack-store">${backpackPurchases}</div>
      </section>
      ${showAchievements(achievements)}
      <section><h2>Atributos por asignatura</h2>${catalogue.subjects.map(m => attribute(m, terms, evidence, xpIds, passed, errors, starsOf)).join("")}
        <details class="mastery-grade"><summary>Cómo se calcula el dominio</summary><p>Requiere tres preguntas distintas. Se ponderan hasta doce respuestas, con mayor peso para las más recientes. Un acierto sin ayuda vale un punto y un acierto con ayuda vale medio.</p></details></section>
      <section class="card-review">${petPortrait(sprites, "idle", lokiOutfit, accessories)}<div><h2>Loki recomienda</h2>
        <p>${recommendations.length ? "Puedes volver a practicar estos temas." : "Cuando practiques, aquí podrás encontrar temas para repasar."}</p>
        <div class="backup-actions">${recommendations.map(({ id, name }) => `<button type="button" class="secondary" data-action="change-topic" data-id="${e(id)}">${e(name)} ${icon("arrow")}</button>`).join("")}
        ${review ? button("review-spaced", "Repasar conceptos anteriores") : ""}</div></div></section>
    </div>
  </div>`;
}
