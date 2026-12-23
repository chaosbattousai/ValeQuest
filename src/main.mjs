import { browserStorage } from "./data/browser-storage.mjs";
import { accessFromCopy, isPlayer, offlineCopy } from "./models/access.mjs";
import { createContentCache } from "./data/content-cache.mjs";
import { loadContent } from "./data/content-loader.mjs";
import { setContent } from "./models/content-store.mjs";
import { crearNube } from "./data/cloud.mjs";
import { abrirPanelAdulto } from "./controllers/adult-panel.mjs";
import { clavePerfil } from "./data/game-storage.mjs";
import { espacioPartida } from "./data/player-storage.mjs";

const nube = crearNube({ almacenamiento: browserStorage, estado: () => {} });
const formulario = document.querySelector("#form-acceso");
const aviso = document.querySelector("#aviso-acceso");
const pantalla = document.querySelector("#acceso-valequest");
const claveAcceso = "valequest.acceso-jugadora";
const { sprites, contenido: bundled, imagenes: bundledImages, supabase } = JSON.parse(document.querySelector("#datos-valequest").textContent);
const lokiAcceso = document.querySelector("#acceso-loki");
const fraseAcceso = document.querySelector("#acceso-frase");
const claveCampo = document.querySelector("#acceso-clave");

function lokiDice(pose, frase) {
  lokiAcceso.src = (sprites.states[pose] ?? sprites.states.idle).src;
  fraseAcceso.textContent = frase;
}
function avisar(texto, error = false) {
  aviso.textContent = texto;
  aviso.classList.toggle("error", error);
}
lokiDice("welcome", "¡Hola! Te estaba esperando.");
document.querySelector("#acceso-ver").addEventListener("change", evento => {
  claveCampo.type = evento.target.checked ? "text" : "password";
});

window.addEventListener("storage", evento => {
  if (evento.key !== "valequest.sesion.nube") return;
  const usuario = texto => {
    try { return JSON.parse(texto)?.user?.id; } catch { return null; }
  };
  if (usuario(evento.oldValue) !== usuario(evento.newValue)) location.reload();
});

function salir() {
  if (!nube.salir()) return;
  browserStorage.removeItem(claveAcceso);
  location.reload();
}

const contentCache = createContentCache(supabase.entorno);

async function mostrar(acceso, sinConexion = false) {
  // Before the game or the panel start: both read saved games against it.
  setContent(await loadContent({ bundled, bundledImages, cache: contentCache, remote: nube.content, offline: sinConexion }));
  if (!isPlayer(acceso)) {
    browserStorage.removeItem(claveAcceso);
    await abrirPanelAdulto(document.querySelector("#panel-adulto"), nube, acceso, salir);
  } else {
    document.body.dataset.perfilJuego = acceso.profiles[0].id;
    document.body.dataset.nombreJugador = acceso.name;
    document.body.dataset.sinConexion = String(sinConexion);
    await import("./controllers/game.mjs");
    if (!sinConexion) browserStorage.setItem(claveAcceso, JSON.stringify(offlineCopy(acceso)));
    document.querySelector("#juego").hidden = false;
  }
  pantalla.hidden = true;
}

formulario.addEventListener("submit", async evento => {
  evento.preventDefault();
  const boton = formulario.querySelector("button");
  boton.disabled = true;
  avisar("Entrando…");
  lokiDice("thinking", "Abriendo la puerta…");
  try {
    const acceso = await nube.iniciarSesion(formulario.elements.usuario.value.trim(), formulario.elements.clave.value);
    formulario.reset();
    await mostrar(acceso);
  } catch (error) {
    formulario.elements.clave.value = "";
    lokiDice("encourage", "Revisa los datos, ¡tú puedes!");
    avisar([400, 401].includes(error.status) ? "Revisa el usuario y la contraseña." : error.message, true);
  } finally { boton.disabled = false; }
});

if (nube.tieneSesion()) {
  const boton = formulario.querySelector("button");
  boton.disabled = true;
  avisar("Recuperando la sesión…");
  lokiDice("thinking", "Buscando tu partida…");
  try {
    let acceso;
    let sinConexion = false;
    try {
      acceso = await nube.acceso();
    } catch (error) {
      const cache = JSON.parse(browserStorage.getItem(claveAcceso));
      if ((error.status && error.status < 500) || !cache?.usuario || !cache?.perfil || cache.usuario !== nube.usuarioSesion()) throw error;
      const espacio = espacioPartida(cache.perfil, browserStorage);
      if (!espacio.getItem(clavePerfil)) throw error;
      acceso = accessFromCopy(cache);
      sinConexion = true;
    }
    await mostrar(acceso, sinConexion);
  } catch (error) { lokiDice("encourage", "Entra de nuevo, ¡aquí estoy!"); avisar(error.message, true); }
  finally { boton.disabled = false; }
}
