import { browserStorage, safeStorage } from "./data/browser-storage.mjs";
import { accessFromCopy, isPlayer, offlineCopy } from "./models/access.mjs";
import { createContentCache } from "./data/content-cache.mjs";
import { loadContent } from "./data/content-loader.mjs";
import { setContent } from "./models/content-store.mjs";
import { createCloud } from "./data/cloud.mjs";
import { openAdultPanel } from "./controllers/adult-panel.mjs";
import { accessKey, gameKey, gameSpace, moveAccount, sessionKey } from "./data/player-storage.mjs";

moveAccount(safeStorage());
const cloud = createCloud({ storage: browserStorage, status: () => {} });
const form = document.querySelector("#access-form");
const notice = document.querySelector("#notice-access");
const screen = document.querySelector("#access-valequest");
const { sprites, content: bundled, images: bundledImages, supabase } = JSON.parse(document.querySelector("#valequest-data").textContent);
const entryLoki = document.querySelector("#access-loki");
const accessPhrase = document.querySelector("#access-phrase");
const passwordField = document.querySelector("#access-key");

function lokiSays(pose, phrase) {
  entryLoki.src = (sprites.states[pose] ?? sprites.states.idle).src;
  accessPhrase.textContent = phrase;
}
function notify(text, error = false) {
  notice.textContent = text;
  notice.classList.toggle("error", error);
}
lokiSays("welcome", "¡Hola! Te estaba esperando.");
document.querySelector("#access-view").addEventListener("change", event => {
  passwordField.type = event.target.checked ? "text" : "password";
});

window.addEventListener("storage", event => {
  if (event.key !== sessionKey) return;
  const username = text => {
    try { return JSON.parse(text)?.user?.id; } catch { return null; }
  };
  if (username(event.oldValue) !== username(event.newValue)) location.reload();
});

function signOut() {
  if (!cloud.signOut()) return;
  browserStorage.removeItem(accessKey);
  location.reload();
}

const contentCache = createContentCache(supabase.environment);

async function show(access, offline = false) {
  // Before the game or the panel start: both read saved games against it.
  setContent(await loadContent({ bundled, bundledImages, cache: contentCache, remote: cloud.content, offline }));
  if (!isPlayer(access)) {
    browserStorage.removeItem(accessKey);
    await openAdultPanel(document.querySelector("#panel-adult"), cloud, access, signOut);
  } else {
    document.body.dataset.gameProfile = access.profiles[0].id;
    document.body.dataset.playerName = access.name;
    document.body.dataset.offline = String(offline);
    await import("./controllers/game.mjs");
    if (!offline) browserStorage.setItem(accessKey, JSON.stringify(offlineCopy(access)));
    document.querySelector("#game").hidden = false;
  }
  screen.hidden = true;
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  notify("Entrando…");
  lokiSays("thinking", "Abriendo la puerta…");
  try {
    const access = await cloud.signInWithPassword(form.elements.username.value.trim(), form.elements.password.value);
    form.reset();
    await show(access);
  } catch (error) {
    form.elements.password.value = "";
    lokiSays("encourage", "Revisa los datos, ¡tú puedes!");
    notify([400, 401].includes(error.status) ? "Revisa el usuario y la contraseña." : error.message, true);
  } finally { button.disabled = false; }
});

if (cloud.hasSession()) {
  const button = form.querySelector("button");
  button.disabled = true;
  notify("Recuperando la sesión…");
  lokiSays("thinking", "Buscando tu partida…");
  try {
    let access;
    let offline = false;
    try {
      access = await cloud.access();
    } catch (error) {
      const cache = JSON.parse(browserStorage.getItem(accessKey));
      if ((error.status && error.status < 500) || !cache?.username || !cache?.profile || cache.username !== cloud.sessionUserId()) throw error;
      const space = gameSpace(cache.profile, browserStorage);
      if (!space.getItem(gameKey)) throw error;
      access = accessFromCopy(cache);
      offline = true;
    }
    await show(access, offline);
  } catch (error) { lokiSays("encourage", "Entra de nuevo, ¡aquí estoy!"); notify(error.message, true); }
  finally { button.disabled = false; }
}
