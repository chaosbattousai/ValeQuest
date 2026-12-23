// The names of what the game keeps in this browser. Each player has their own space, so two accounts never mix.
import { currentAccess, currentGame, currentSyncState } from "../models/legacy-game.mjs";

export const gameKey = "valequest.game";
export const syncKey = "valequest.sync";
export const earlierCopyKey = "valequest.game.earlier";
export const sessionKey = "valequest.session";
export const accessKey = "valequest.access";

// Before version 1.8.0 the names and the contents were in Spanish. The game stays also where it was, as a safety copy.
const playerNames = [["valequest.perfil", gameKey, currentGame], ["valequest.entrenamiento", gameKey, currentGame],
  ["valequest.estado.nube", syncKey, currentSyncState], ["valequest.perfil.antes-del-acceso", earlierCopyKey, currentGame]];
const accountNames = [["valequest.sesion.nube", sessionKey, session => session], ["valequest.acceso-jugadora", accessKey, currentAccess]];

const parsed = text => { try { return JSON.parse(text); } catch { return null; } };
// A text that cannot be read moves as it is: whoever opens it gives the warning.
const converted = (text, convert) => parsed(text) === null ? text : JSON.stringify(convert(parsed(text)));

// Who is signed in: it moves for good, or signing out would bring the old session back.
export function moveAccount(storage) {
  for (const [old, current, convert] of accountNames) {
    const text = storage.getItem(old);
    if (text === null) continue;
    if (storage.getItem(current) === null) storage.setItem(current, converted(text, convert));
    storage.removeItem(old);
  }
}

export function gameSpace(profile, storage = localStorage) {
  const own = key => `${key}:${profile}`;
  // The first versions had a single game, without the player in the name.
  const single = parsed(storage.getItem("valequest.estado.nube"))?.perfil === profile;
  for (const [old, current, convert] of playerNames) {
    if (storage.getItem(own(current)) !== null) continue;
    const text = storage.getItem(own(old)) ?? (single ? storage.getItem(old) : null);
    if (text !== null) storage.setItem(own(current), converted(text, convert));
  }
  const names = new Set([gameKey, syncKey, earlierCopyKey]), target = key => names.has(key) ? own(key) : key;
  return {
    getItem: key => storage.getItem(target(key)),
    setItem: (key, value) => storage.setItem(target(key), value),
    removeItem: key => storage.removeItem(target(key))
  };
}
