// Keeps the game in the storage of this browser.
import { exportGame, read, newGame, validateProfile } from "../models/saved-game.mjs";
import { gameKey } from "./player-storage.mjs";

const memoryNotice = "Puedes jugar. En este navegador, el avance de esta sesión solo dura mientras la página esté abierta. Descarga una copia antes de cerrar.";

export function openGameStorage({ storage, topics, report, now = Date.now }) {
  let data = newGame();
  let last = null;
  let available = true;
  function notify(text) {
    available = false;
    report(text);
  }

  try {
    const space = storage();
    last = space.getItem(gameKey);
    if (last !== null) {
      try {
        data = read(last, topics, now());
      } catch {
        notify("Esta versión no puede leer el progreso guardado. Puedes jugar y descargar una copia de esta sesión. El archivo anterior sigue guardado en el navegador.");
      }
    }
  } catch {
    notify(memoryNotice);
  }

  function save() {
    if (!available) return false;
    try {
      const space = storage();
      if (space.getItem(gameKey) !== last) {
        notify("El progreso cambió en otra ventana. Descarga una copia de esta sesión antes de cerrar.");
        return false;
      }
      const text = JSON.stringify(data);
      if (text === last) return true;
      space.setItem(gameKey, text);
      if (space.getItem(gameKey) !== text) throw new Error("No se pudo verificar la escritura");
      last = text;
      return true;
    } catch {
      notify(memoryNotice);
      return false;
    }
  }

  return {
    get data() { return data; },
    save,
    exportGame: profileId => exportGame(data, profileId),
    readCopy(text, profileId) {
      return read(text, topics, now(), profileId);
    },
    importGame(candidate) {
      if (!validateProfile(candidate, topics)) throw new Error("La copia es incompatible o está dañada.");
      data = candidate;
      // A restored copy is available in memory even when the storage is blocked.
      return save();
    }
  };
}
