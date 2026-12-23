// Keeps the game in the storage of this browser.
import { exportar, leer, nuevoPerfil, validarPerfil } from "../models/saved-game.mjs";

export const clavePerfil = "valequest.perfil";
const claveAnterior = "valequest.entrenamiento";
const avisoMemoria = "Puedes jugar. En este navegador, el avance de esta sesión solo dura mientras la página esté abierta. Descarga una copia antes de cerrar.";

export function abrirPerfil({ almacenamiento, temas, informar, ahora = Date.now }) {
  let datos = nuevoPerfil();
  let ultimo = null;
  let disponible = true;
  function avisar(texto) {
    disponible = false;
    informar(texto);
  }

  try {
    const espacio = almacenamiento();
    ultimo = espacio.getItem(clavePerfil);
    const anterior = ultimo === null ? espacio.getItem(claveAnterior) : null;
    if (ultimo !== null || anterior !== null) {
      try {
        datos = leer(ultimo ?? anterior, temas, ahora());
      } catch {
        avisar("Esta versión no puede leer el progreso guardado. Puedes jugar y descargar una copia de esta sesión. El archivo anterior sigue guardado en el navegador.");
      }
    }
  } catch {
    avisar(avisoMemoria);
  }

  function guardar() {
    if (!disponible) return false;
    try {
      const espacio = almacenamiento();
      if (espacio.getItem(clavePerfil) !== ultimo) {
        avisar("El progreso cambió en otra ventana. Descarga una copia de esta sesión antes de cerrar.");
        return false;
      }
      const texto = JSON.stringify(datos);
      if (texto === ultimo) return true;
      espacio.setItem(clavePerfil, texto);
      if (espacio.getItem(clavePerfil) !== texto) throw new Error("No se pudo verificar la escritura");
      ultimo = texto;
      return true;
    } catch {
      avisar(avisoMemoria);
      return false;
    }
  }

  return {
    get datos() { return datos; },
    guardar,
    exportar: perfilId => exportar(datos, perfilId),
    leerCopia(texto, perfilId) {
      return leer(texto, temas, ahora(), perfilId);
    },
    importar(candidato) {
      if (!validarPerfil(candidato, temas)) throw new Error("La copia es incompatible o está dañada.");
      datos = candidato;
      // Una copia restaurada queda disponible en memoria incluso con almacenamiento bloqueado.
      return guardar();
    }
  };
}
