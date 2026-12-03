import { crearNube } from "./nube.mjs";
import { abrirPanelAdulto } from "./panel-adulto.mjs";
import { clavePerfil } from "./perfil.mjs";
import { espacioPartida } from "./espacio-partida.mjs";

const almacenamiento = {
  getItem: clave => localStorage.getItem(clave),
  setItem: (clave, valor) => localStorage.setItem(clave, valor),
  removeItem: clave => localStorage.removeItem(clave)
};
const nube = crearNube({ almacenamiento, estado: () => {} });
const formulario = document.querySelector("#form-acceso");
const aviso = document.querySelector("#aviso-acceso");
const pantalla = document.querySelector("#acceso-valequest");
const claveAcceso = "valequest.acceso-jugadora";
const { sprites } = JSON.parse(document.querySelector("#datos-valequest").textContent);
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
  almacenamiento.removeItem(claveAcceso);
  location.reload();
}

async function mostrar(acceso, sinConexion = false) {
  if (acceso.rol === "adulto") {
    almacenamiento.removeItem(claveAcceso);
    await abrirPanelAdulto(document.querySelector("#panel-adulto"), nube, acceso, salir);
  } else {
    const { perfil_id: perfil, usuario_id: usuario } = acceso;
    document.body.dataset.perfilJuego = perfil;
    document.body.dataset.nombreJugador = nube.nombreSesion();
    document.body.dataset.sinConexion = String(sinConexion);
    await import("./entrenamiento.mjs");
    if (!sinConexion) almacenamiento.setItem(claveAcceso, JSON.stringify({ perfil, usuario }));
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
      const cache = JSON.parse(almacenamiento.getItem(claveAcceso));
      if ((error.status && error.status < 500) || !cache?.usuario || !cache?.perfil || cache.usuario !== nube.usuarioSesion()) throw error;
      const espacio = espacioPartida(cache.perfil, almacenamiento);
      if (!espacio.getItem(clavePerfil)) throw error;
      acceso = { rol: "jugadora", perfil_id: cache.perfil, usuario_id: cache.usuario };
      sinConexion = true;
    }
    await mostrar(acceso, sinConexion);
  } catch (error) { lokiDice("encourage", "Entra de nuevo, ¡aquí estoy!"); avisar(error.message, true); }
  finally { boton.disabled = false; }
}
