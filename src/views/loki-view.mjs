import { normalizeSprites } from "./loki-sprites.mjs";

const transient = { happy: 2300, encourage: 2800, celebrate: 3800 };
const phrases = {
  idle: "Estoy contigo en esta misión.",
  thinking: "Vamos a buscar una pista.",
  explaining: "Veamos cómo se resuelve.",
  happy: "¡Lo resolviste!",
  celebrate: "¡Misión terminada! Bien hecho.",
  encourage: "Respira. Podemos revisarlo juntos.",
  sleep: "Aquí estaré cuando regreses."
};

export function createLoki({ root, image, phrase, resources, reducedMotion, onPoseChange }) {
  resources = normalizeSprites(resources);
  for (const { src } of Object.values(resources.states)) {
    const preload = new Image();
    preload.src = src;
  }
  image.width = resources.width;
  image.height = resources.height;

  let pose;
  let context;
  let rest = phrases.idle;
  let helpIsOpen = false;
  let paused = false;
  let blink;
  let inactivity;
  let transition;
  let transientPhrase = null; // text of a single reaction

  function cancel() {
    clearTimeout(blink);
    clearTimeout(inactivity);
    clearTimeout(transition);
  }

  function show(status) {
    if (pose !== status) {
      pose = status;
      root.dataset.pose = status;
      image.src = resources.states[status].src;
      onPoseChange?.(status);
    }
    const text = status === "idle" || status === "blink" ? rest : transientPhrase ?? phrases[status];
    if (phrase.textContent !== text) phrase.textContent = text;
  }

  function planRest() {
    clearTimeout(blink);
    clearTimeout(inactivity);
    if (helpIsOpen || paused) return;
    inactivity = setTimeout(() => {
      cancel();
      show("sleep");
    }, 45000);
    scheduleBlink();
  }

  function scheduleBlink() {
    if (reducedMotion.matches) return;
    blink = setTimeout(() => {
      if (pose !== "idle") return;
      show("blink");
      blink = setTimeout(() => {
        show("idle");
        scheduleBlink();
      }, 170);
    }, 6200 + Math.random() * 3200);
  }

  function goBack() {
    cancel();
    transientPhrase = null;
    if (paused) {
      show("sleep");
    } else {
      show("idle");
      planRest();
    }
  }

  reducedMotion.addEventListener("change", () => {
    if (pose === "idle" || pose === "blink") goBack();
  });

  goBack();
  return {
    changeContext(id, message) {
      if (context === id) return;
      context = id;
      rest = message;
      helpIsOpen = false;
      goBack();
    },
    activate() {
      if (paused || helpIsOpen || Object.hasOwn(transient, pose)) return;
      if (pose === "sleep" || pose === "blink") show("idle");
      planRest();
    },
    openHelp(isHint = false) {
      cancel();
      helpIsOpen = true;
      show(isHint ? "thinking" : "explaining");
    },
    closeHelp() {
      if (!helpIsOpen) return;
      helpIsOpen = false;
      goBack();
    },
    react(status, text = null) {
      if (!Object.hasOwn(transient, status) || helpIsOpen || paused) return;
      cancel();
      transientPhrase = text;
      show(status);
      transition = setTimeout(goBack, transient[status]);
    },
    pause(newStatus) {
      paused = newStatus;
      goBack();
    }
  };
}
