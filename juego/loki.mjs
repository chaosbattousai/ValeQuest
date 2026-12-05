import { normalizarSprites } from "./sprites-loki.mjs";

const transitorias = { happy: 2300, encourage: 2800, celebrate: 3800 };
const frases = {
  idle: "Estoy contigo en esta misión.",
  thinking: "Vamos a buscar una pista.",
  explaining: "Veamos cómo se resuelve.",
  happy: "¡Lo resolviste!",
  celebrate: "¡Misión terminada! Bien hecho.",
  encourage: "Respira. Podemos revisarlo juntos.",
  sleep: "Aquí estaré cuando regreses."
};

export function crearLoki({ raiz, imagen, frase, recursos, movimientoReducido, alCambiarPose }) {
  recursos = normalizarSprites(recursos);
  for (const { src } of Object.values(recursos.states)) {
    const precarga = new Image();
    precarga.src = src;
  }
  imagen.width = recursos.width;
  imagen.height = recursos.height;

  let pose;
  let contexto;
  let reposo = frases.idle;
  let ayudaAbierta = false;
  let pausada = false;
  let parpadeo;
  let inactividad;
  let transicion;
  let fraseTransitoria = null; // texto propio de una reacción puntual

  function cancelar() {
    clearTimeout(parpadeo);
    clearTimeout(inactividad);
    clearTimeout(transicion);
  }

  function mostrar(estado) {
    if (pose !== estado) {
      pose = estado;
      raiz.dataset.pose = estado;
      imagen.src = recursos.states[estado].src;
      alCambiarPose?.(estado);
    }
    const texto = estado === "idle" || estado === "blink" ? reposo : fraseTransitoria ?? frases[estado];
    if (frase.textContent !== texto) frase.textContent = texto;
  }

  function planearReposo() {
    clearTimeout(parpadeo);
    clearTimeout(inactividad);
    if (ayudaAbierta || pausada) return;
    inactividad = setTimeout(() => {
      cancelar();
      mostrar("sleep");
    }, 45000);
    programarParpadeo();
  }

  function programarParpadeo() {
    if (movimientoReducido.matches) return;
    parpadeo = setTimeout(() => {
      if (pose !== "idle") return;
      mostrar("blink");
      parpadeo = setTimeout(() => {
        mostrar("idle");
        programarParpadeo();
      }, 170);
    }, 6200 + Math.random() * 3200);
  }

  function volver() {
    cancelar();
    fraseTransitoria = null;
    if (pausada) {
      mostrar("sleep");
    } else {
      mostrar("idle");
      planearReposo();
    }
  }

  movimientoReducido.addEventListener("change", () => {
    if (pose === "idle" || pose === "blink") volver();
  });

  volver();
  return {
    cambiarContexto(id, mensaje) {
      if (contexto === id) return;
      contexto = id;
      reposo = mensaje;
      ayudaAbierta = false;
      volver();
    },
    activar() {
      if (pausada || ayudaAbierta || Object.hasOwn(transitorias, pose)) return;
      if (pose === "sleep" || pose === "blink") mostrar("idle");
      planearReposo();
    },
    abrirAyuda(esPista = false) {
      cancelar();
      ayudaAbierta = true;
      mostrar(esPista ? "thinking" : "explaining");
    },
    cerrarAyuda() {
      if (!ayudaAbierta) return;
      ayudaAbierta = false;
      volver();
    },
    reaccionar(estado, texto = null) {
      if (!Object.hasOwn(transitorias, estado) || ayudaAbierta || pausada) return;
      cancelar();
      fraseTransitoria = texto;
      mostrar(estado);
      transicion = setTimeout(volver, transitorias[estado]);
    },
    pausar(nuevoEstado) {
      pausada = nuevoEstado;
      volver();
    }
  };
}
