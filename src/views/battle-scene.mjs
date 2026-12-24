// The battle by turns: the boss at the top right, the team at the bottom left.
// The pictures are CSS variables (see scripts/build.mjs); here only data-pose and data-anim change.
// No scoring: it receives the health, the hearts and the result of the turn already worked out.

const e = text => String(text).replace(/[&<>"']/gu, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Resting pose for the health of the boss. `weak` is the cracked or wounded pose; `defeated` when no health is left.
export function restingPoses({ remaining, total }) {
  if (remaining <= 0) return { boss: "defeated", team: "victory" };
  return { boss: remaining / Math.max(1, total) <= .45 ? "weak" : "idle", team: "idle" };
}

// One member of the team attacks each turn, in order; the three of them attack in the final blow.
export const whoAttacks = (team, turn) => team[((turn % team.length) + team.length) % team.length];

// Always 5 hearts: each mistake empties a part, so the last one is empty exactly when winning is no longer possible.
export const VISIBLE_HEARTS = 5;
const HEART = '<path d="M12 21.2S2.6 15.3 2.6 8.7C2.6 5.5 5 3.2 7.9 3.2c1.7 0 3.2.9 4.1 2.2.9-1.3 2.4-2.2 4.1-2.2 2.9 0 5.3 2.3 5.3 5.5 0 6.6-9.4 12.5-9.4 12.5Z"/>';
export const heartFill = ({ remaining, total }) => Math.max(0, Math.min(1, remaining / Math.max(1, total))) * VISIBLE_HEARTS;
export const heartsLabel = hearts => {
  const units = Math.round(heartFill(hearts) * 10) / 10;
  return `Te quedan ${String(units).replace(".", ",")} de ${VISIBLE_HEARTS} corazones`;
};
const heartIcons = hearts => {
  const full = heartFill(hearts);
  return Array.from({ length: VISIBLE_HEARTS }, (_, i) => {
    const part = Math.max(0, Math.min(1, full - i));
    return `<span class="heart" aria-hidden="true"><svg viewBox="0 0 24 24" class="heart-empty">${HEART}</svg><svg viewBox="0 0 24 24" class="heart-full" style="clip-path:inset(0 ${(100 - part * 100).toFixed(1)}% 0 0)">${HEART}</svg></span>`;
  }).join("");
};
const heartsHtml = hearts =>
  `<p class="hearts"><span>Tus corazones</span> <span role="img" aria-label="${heartsLabel(hearts)}">${heartIcons(hearts)}</span></p>`;

const healthHtml = ({ name, remaining, total }) =>
  `<label class="meter-rpg meter-boss"><span>Vida del ${e(name)} <b>${remaining} / ${total}</b></span><progress max="${total}" value="${remaining}" aria-label="Vida del ${e(name)}"></progress></label>`;

// `initial` is what is shown at the start; with an animation, the numbers change at the moment of the blow.
export function sceneHtml({ creature, creatureName, shortName, team, phase, phaseLabel, question, health, hearts, notice, blow, poses }) {
  const characters = [...team].reverse().map(({ id }) => `<div class="pj" data-pj="${id}" data-pose="${poses.team}" aria-hidden="true"></div>`).join("");
  const preload = [...team.flatMap(({ id }) => ["idle", "attack", "miss", "hurt", "defeat", "victory"].map(p => `<i class="pj" data-pj="${id}" data-pose="${p}"></i>`)),
    ...["idle", "hit", "attack", "weak", "defeated"].map(p => `<i class="boss-scene" data-creature="${creature}" data-pose="${p}"></i>`)].join("");
  return `<section class="scene-battle" data-creature="${creature}" data-phase="${phase}" aria-labelledby="title-rpg">
    <div class="scene-canvas"><div class="boss-scene" data-creature="${creature}" data-pose="${poses.boss}" aria-hidden="true"></div>${characters}
      <div class="preload" aria-hidden="true">${preload}</div></div>
    <div class="scene-hud scene-hud-boss"><p class="chapter">${e(phaseLabel)}</p>
      <h1 id="title-rpg" tabindex="-1">${e(creatureName)}</h1>
      ${healthHtml({ name: shortName, ...health })}
      <label class="meter-rpg global-rpg"><span>Pregunta ${question.number} de ${question.total}</span><progress max="${question.total}" value="${question.answered}" aria-label="Preguntas respondidas"></progress></label>
      ${notice ? `<p class="notice-blow" data-blow="${blow}" role="status">${e(notice)}</p>` : ""}</div>
    <div class="scene-hud scene-hud-team" data-blow="${blow === "vale"}">${heartsHtml(hearts)}</div>
  </section>`;
}

let timers = [];
export const cancelTurn = () => { timers.forEach(clearTimeout); timers = []; };
const at = (ms, action) => timers.push(setTimeout(action, ms));
function animar(item, name) {
  item.removeAttribute("data-anim");
  void item.offsetWidth; // starts the animation again even when it repeats
  item.dataset.anim = name;
}
function updateHud(root, { health, hearts }) {
  if (health) {
    const bar = root.querySelector(".meter-boss progress");
    if (bar) bar.value = health.remaining;
    const figure = root.querySelector(".meter-boss b");
    if (figure) figure.textContent = `${health.remaining} / ${health.total}`;
  }
  if (hearts) {
    const mark = root.querySelector(".hearts [role='img']");
    if (mark) {
      mark.innerHTML = heartIcons(hearts);
      mark.setAttribute("aria-label", heartsLabel(hearts));
    }
  }
}

// Plays the sequence of a turn. `after` has the final health and hearts; `rest`, the poses at the end.
export function playTurn(root, { attacker, right, final, withoutDamage = false, after, rest }, { reduceMotion = false, onFinish = () => {} } = {}) {
  cancelTurn();
  const boss = root.querySelector(".boss-scene");
  const team = [...root.querySelectorAll(".pj[data-pj]")].filter(p => p.parentElement.classList.contains("scene-canvas"));
  const pj = id => team.find(p => p.dataset.pj === id);
  const goBack = () => {
    for (const p of team) { p.dataset.pose = rest.team; p.removeAttribute("data-anim"); }
    boss.dataset.pose = rest.boss; boss.removeAttribute("data-anim");
    updateHud(root, after);
  };
  if (reduceMotion) { goBack(); onFinish(); return; }
  if (final) {
    for (const p of team) { p.dataset.pose = "attack"; animar(p, "jump"); }
    at(420, () => { boss.dataset.pose = "hit"; animar(boss, "hurt"); updateHud(root, { health: after.health }); });
    at(950, () => { for (const p of team) { p.removeAttribute("data-anim"); p.dataset.pose = "idle"; } boss.dataset.pose = "defeated"; animar(boss, "collapse"); });
    at(1600, () => { goBack(); onFinish(); });
  } else if (right) {
    const who = pj(attacker);
    who.dataset.pose = "attack"; animar(who, "jump");
    at(420, () => { boss.dataset.pose = "hit"; animar(boss, "hurt"); updateHud(root, { health: after.health }); });
    at(1000, () => { goBack(); onFinish(); });
  } else {
    const who = pj(attacker);
    who.dataset.pose = "miss"; animar(who, "miss");
    if (withoutDamage) { at(900, () => { goBack(); onFinish(); }); return; } // reinforcement costs no hearts
    at(500, () => { boss.dataset.pose = "attack"; animar(boss, "charge"); });
    at(850, () => { who.dataset.pose = "hurt"; animar(who, "hurt"); updateHud(root, { hearts: after.hearts }); });
    at(1650, () => { goBack(); onFinish(); });
  }
}
