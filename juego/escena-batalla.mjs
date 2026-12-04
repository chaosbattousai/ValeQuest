// Escena de combate por turnos: jefe arriba a la derecha, el equipo abajo a la izquierda.
// Las imágenes son variables CSS (ver compilar-juego.mjs); aquí solo se cambia data-pose y data-anim.
// Sin lógica de puntuación: recibe vida, corazones y el resultado del turno ya calculados.

const e = texto => String(texto).replace(/[&<>"']/gu, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Pose en reposo según la vida del jefe. `weak` es la pose de grietas o herido; `defeated` cuando ya no le queda vida.
export function posesEnReposo({ restante, total }) {
  if (restante <= 0) return { jefe: "defeated", equipo: "victory" };
  return { jefe: restante / Math.max(1, total) <= .45 ? "weak" : "idle", equipo: "idle" };
}

// Cada turno ataca un integrante, en orden; en el golpe final atacan los tres.
export const quienAtaca = (equipo, turno) => equipo[((turno % equipo.length) + equipo.length) % equipo.length];

// Siempre 5 corazones: cada error vacía una fracción, así el último queda vacío justo cuando ya no se puede llegar al 80 %.
export const CORAZONES_VISIBLES = 5;
const CORAZON = '<path d="M12 21.2S2.6 15.3 2.6 8.7C2.6 5.5 5 3.2 7.9 3.2c1.7 0 3.2.9 4.1 2.2.9-1.3 2.4-2.2 4.1-2.2 2.9 0 5.3 2.3 5.3 5.5 0 6.6-9.4 12.5-9.4 12.5Z"/>';
export const llenadoCorazones = ({ restantes, total }) => Math.max(0, Math.min(1, restantes / Math.max(1, total))) * CORAZONES_VISIBLES;
export const etiquetaCorazones = corazones => {
  const unidades = Math.round(llenadoCorazones(corazones) * 10) / 10;
  return `Te quedan ${String(unidades).replace(".", ",")} de ${CORAZONES_VISIBLES} corazones`;
};
const iconosCorazones = corazones => {
  const lleno = llenadoCorazones(corazones);
  return Array.from({ length: CORAZONES_VISIBLES }, (_, i) => {
    const parte = Math.max(0, Math.min(1, lleno - i));
    return `<span class="corazon" aria-hidden="true"><svg viewBox="0 0 24 24" class="corazon-vacio">${CORAZON}</svg><svg viewBox="0 0 24 24" class="corazon-lleno" style="clip-path:inset(0 ${(100 - parte * 100).toFixed(1)}% 0 0)">${CORAZON}</svg></span>`;
  }).join("");
};
const corazonesHtml = corazones =>
  `<p class="corazones"><span>Tus corazones</span> <span role="img" aria-label="${etiquetaCorazones(corazones)}">${iconosCorazones(corazones)}</span></p>`;

const vidaHtml = ({ nombre, restante, total }) =>
  `<label class="medidor-rpg medidor-jefe"><span>Vida del ${e(nombre)} <b>${restante} / ${total}</b></span><progress max="${total}" value="${restante}" aria-label="Vida del ${e(nombre)}"></progress></label>`;

// `inicio` son los datos que se ven al empezar; si hay animación, el HUD se actualiza en el momento del golpe.
export function escenaHtml({ criatura, nombreCriatura, nombreCorto, equipo, fase, etiquetaFase, pregunta, vida, corazones, aviso, golpe, poses }) {
  const personajes = [...equipo].reverse().map(({ id }) => `<div class="pj" data-pj="${id}" data-pose="${poses.equipo}" aria-hidden="true"></div>`).join("");
  const precarga = [...equipo.flatMap(({ id }) => ["idle", "attack", "miss", "hurt", "defeat", "victory"].map(p => `<i class="pj" data-pj="${id}" data-pose="${p}"></i>`)),
    ...["idle", "hit", "attack", "weak", "defeated"].map(p => `<i class="jefe-escena" data-criatura="${criatura}" data-pose="${p}"></i>`)].join("");
  return `<section class="escena-batalla" data-criatura="${criatura}" data-fase="${fase}" aria-labelledby="titulo-rpg">
    <div class="escena-lienzo"><div class="jefe-escena" data-criatura="${criatura}" data-pose="${poses.jefe}" aria-hidden="true"></div>${personajes}
      <div class="precarga" aria-hidden="true">${precarga}</div></div>
    <div class="escena-hud escena-hud-jefe"><p class="chapter">${e(etiquetaFase)}</p>
      <h1 id="titulo-rpg" tabindex="-1">${e(nombreCriatura)}</h1>
      ${vidaHtml({ nombre: nombreCorto, ...vida })}
      <label class="medidor-rpg global-rpg"><span>Pregunta ${pregunta.numero} de ${pregunta.total}</span><progress max="${pregunta.total}" value="${pregunta.respondidas}" aria-label="Preguntas respondidas"></progress></label>
      ${aviso ? `<p class="aviso-golpe" data-golpe="${golpe}" role="status">${e(aviso)}</p>` : ""}</div>
    <div class="escena-hud escena-hud-equipo" data-golpe="${golpe === "vale"}">${corazonesHtml(corazones)}</div>
  </section>`;
}

let temporizadores = [];
export const cancelarTurno = () => { temporizadores.forEach(clearTimeout); temporizadores = []; };
const en = (ms, accion) => temporizadores.push(setTimeout(accion, ms));
function animar(elemento, nombre) {
  elemento.removeAttribute("data-anim");
  void elemento.offsetWidth; // reinicia la animación aunque se repita
  elemento.dataset.anim = nombre;
}
function actualizarHud(raiz, { vida, corazones }) {
  if (vida) {
    const barra = raiz.querySelector(".medidor-jefe progress");
    if (barra) barra.value = vida.restante;
    const cifra = raiz.querySelector(".medidor-jefe b");
    if (cifra) cifra.textContent = `${vida.restante} / ${vida.total}`;
  }
  if (corazones) {
    const marca = raiz.querySelector(".corazones [role='img']");
    if (marca) {
      marca.innerHTML = iconosCorazones(corazones);
      marca.setAttribute("aria-label", etiquetaCorazones(corazones));
    }
  }
}

// Reproduce la secuencia de un turno. `despues` tiene la vida y los corazones finales; `reposo`, las poses al terminar.
export function jugarTurno(raiz, { atacante, acierto, final, sinDano = false, despues, reposo }, { reducirMovimiento = false, alTerminar = () => {} } = {}) {
  cancelarTurno();
  const jefe = raiz.querySelector(".jefe-escena");
  const equipo = [...raiz.querySelectorAll(".pj[data-pj]")].filter(p => p.parentElement.classList.contains("escena-lienzo"));
  const pj = id => equipo.find(p => p.dataset.pj === id);
  const volver = () => {
    for (const p of equipo) { p.dataset.pose = reposo.equipo; p.removeAttribute("data-anim"); }
    jefe.dataset.pose = reposo.jefe; jefe.removeAttribute("data-anim");
    actualizarHud(raiz, despues);
  };
  if (reducirMovimiento) { volver(); alTerminar(); return; }
  if (final) {
    for (const p of equipo) { p.dataset.pose = "attack"; animar(p, "saltar"); }
    en(420, () => { jefe.dataset.pose = "hit"; animar(jefe, "golpeado"); actualizarHud(raiz, { vida: despues.vida }); });
    en(950, () => { for (const p of equipo) { p.removeAttribute("data-anim"); p.dataset.pose = "idle"; } jefe.dataset.pose = "defeated"; animar(jefe, "derrumbe"); });
    en(1600, () => { volver(); alTerminar(); });
  } else if (acierto) {
    const quien = pj(atacante);
    quien.dataset.pose = "attack"; animar(quien, "saltar");
    en(420, () => { jefe.dataset.pose = "hit"; animar(jefe, "golpeado"); actualizarHud(raiz, { vida: despues.vida }); });
    en(1000, () => { volver(); alTerminar(); });
  } else {
    const quien = pj(atacante);
    quien.dataset.pose = "miss"; animar(quien, "fallar");
    if (sinDano) { en(900, () => { volver(); alTerminar(); }); return; } // el refuerzo no cuesta corazones
    en(500, () => { jefe.dataset.pose = "attack"; animar(jefe, "embestir"); });
    en(850, () => { quien.dataset.pose = "hurt"; animar(quien, "herido"); actualizarHud(raiz, { corazones: despues.corazones }); });
    en(1650, () => { volver(); alTerminar(); });
  }
}
