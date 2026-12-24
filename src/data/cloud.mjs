import { readAccess } from "../models/access.mjs";
import { createAccountsData } from "./accounts-data.mjs";
import { createContentData } from "./content-data.mjs";
import { createFamilyRecords } from "./family-records.mjs";
import { gameFrom, recordsOf } from "../models/game-records.mjs";
import { createStoreData } from "./store-data.mjs";
import { sessionKey, syncKey } from "./player-storage.mjs";
// The build chooses the environment (prod or dev) and puts it in the data of the game.
const builtEnvironment = (() => {
  try { return JSON.parse(globalThis.document?.querySelector("#valequest-data")?.textContent ?? "null")?.supabase; } catch { return null; }
})();

// The password is only used in the sign-in request; it is never kept.
export function createCloud({ storage, request = fetch, status, merge, environment = builtEnvironment }) {
  let session = null, connection = null, pending = false, busy = false, pause = false;
  let timer = null, delay = 2000, importCurrent, fetchCurrentData, renewal;
  const equal = (a, b) => {
    const order = value => Array.isArray(value) ? value.map(order) : value && typeof value === "object"
      ? Object.fromEntries(Object.keys(value).sort().map(k => [k, order(value[k])])) : value;
    return JSON.stringify(order(a)) === JSON.stringify(order(b));
  };
  const gameData = ({ schoolGrades, localGrades, coinAdjustments, ...data }) => data;
  const purchaseIds = data => (data.purchases ?? []).map(purchase => purchase.id);
  function schedule() {
    if (timer || !session || !connection) return;
    timer = setTimeout(() => { timer = null; void resume(importCurrent, fetchCurrentData); }, delay);
    delay = Math.min(delay * 2, 60000);
  }
  function cancel() { if (timer) clearTimeout(timer); timer = null; }
  const read = key => { try { return JSON.parse(storage.getItem(key)); } catch { return null; } };
  const write = (key, value) => storage.setItem(key, JSON.stringify(value));
  session = read(sessionKey);
  connection = read(syncKey);
  const notify = text => status(text);
  async function call(route, options = {}, authenticate = true, asImage = false) {
    if (!environment?.url || !environment?.key) throw new Error("Falta la configuración del entorno.");
    const headers = { apikey: environment.key, "Content-Type": "application/json", ...options.headers };
    if (authenticate) headers.Authorization = `Bearer ${session.access_token}`;
    const controller = new AbortController();
    const limit = setTimeout(() => controller.abort(), 12000);
    let answer;
    try { answer = await request(`${environment.url}${route}`, { ...options, headers, signal: controller.signal }); }
    finally { clearTimeout(limit); }
    if (answer.ok && asImage) return answer.blob();
    const result = await answer.json().catch(() => null);
    if (!answer.ok) {
      const error = new Error(result?.message || result?.msg || "No se pudo conectar con Supabase.");
      error.status = (asImage && Number(result?.statusCode)) || answer.status;
      error.code = result?.code;
      throw error;
    }
    return result;
  }
  async function renew() {
    if (!session?.refresh_token) throw new Error("Inicia sesión para sincronizar.");
    const username = session.user?.id;
    const renewed = await call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: session.refresh_token }) }, false);
    if (username && read(sessionKey)?.user?.id !== username) {
      throw Object.assign(new Error("La cuenta cambió en otra pestaña."), { status: 401 });
    }
    session = renewed;
    write(sessionKey, session);
  }
  async function authenticate(email, password, allowsAlias = false) {
    const isEmail = !allowsAlias || email.includes("@");
    const route = isEmail ? "/auth/v1/token?grant_type=password" : "/functions/v1/player-sign-in";
    const renewed = await call(route, { method: "POST", body: JSON.stringify(isEmail
      ? { email, password } : { username: email, password }) }, false);
    if (!renewed?.access_token || !renewed?.refresh_token) throw new Error("No se pudo iniciar sesión.");
    session = renewed;
    write(sessionKey, session);
  }
  async function api(route, options, asImage = false) {
    if (!session) throw new Error("Inicia sesión para sincronizar.");
    const token = session.access_token;
    try { return await call(route, options, true, asImage); }
    catch (error) {
      if (error.status !== 401) throw error;
      if (session.access_token === token) {
        renewal ??= renew().finally(() => { renewal = null; });
        await renewal;
      }
      return call(route, options, true, asImage);
    }
  }
  const familyRecords = createFamilyRecords(api);
  const accounts = createAccountsData(api);
  const content = createContentData(api);
  const store = createStoreData(api);
  // Grades and adjustments have their own tables; here they join the game to work out the balance and the priorities.
  // An adult can follow several players and says which one; a player only sees their own game.
  async function fetchWith(profile) {
    const game = await api("/rest/v1/rpc/read_game", { method: "POST", body: JSON.stringify(profile ? { p_profile: profile } : {}) });
    if (!game) throw new Error("La cuenta no tiene una partida vinculada. Contacta al adulto administrador.");
    return { profileId: game.profile_id, revision: game.revision, data: { ...gameFrom(game.game), ...await familyRecords.list(game.profile_id) } };
  }
  const access = async () => readAccess(await api("/rest/v1/rpc/my_access", { method: "POST", body: "{}" }));
  async function signInWithPassword(username, password) {
    await authenticate(username, password, true);
    try { return await access(); }
    catch (error) { signOut(); throw error; }
  }
  async function openGame(profile, importGame, fetchData, reuseLocal) {
    if (connection?.profile === profile && reuseLocal) return resume(importGame, fetchData);
    if (connection?.pending) throw new Error("Hay progreso pendiente que este navegador no puede recuperar automáticamente.");
    const game = await fetchWith();
    if (game.profileId !== profile) throw new Error("La cuenta no corresponde a esta partida.");
    pause = true;
    try { importGame(game.data, profile); } finally { pause = false; }
    connection = { profile, revision: game.revision, pending: false, confirmedPurchases: purchaseIds(game.data) };
    write(syncKey, connection);
    importCurrent = importGame; fetchCurrentData = fetchData;
    notify("Progreso cargado de Supabase.");
  }
  function mark(data) {
    if (!connection || pause) return;
    connection.pending = true;
    pending = true;
    try { write(syncKey, connection); }
    catch {
      notify("No se pudo guardar la cola de sincronización. Descarga una copia del progreso antes de cerrar.");
      return;
    }
    notify(session ? "Guardando progreso en la nube…" : "Progreso pendiente. Vuelve a iniciar sesión para sincronizar.");
    void send(data);
  }
  async function send(fetchData) {
    if (busy || !connection || !session) return;
    busy = true;
    let merges = 0, combined = false;
    try {
      while (pending) {
        pending = false;
        const currentData = JSON.parse(JSON.stringify(gameData(fetchData())));
        const data = connection.sending ? gameData(connection.sending.data) : currentData;
        if (!equal(data, currentData)) pending = true;
        // Keeping what was sent allows to recognise an answer that was lost after the commit.
        if (!connection.sending) { connection.sending = { revision: connection.revision, data }; write(syncKey, connection); }
        let revision;
        try {
          revision = await api("/rest/v1/rpc/save_game", {
            method: "POST", body: JSON.stringify({ p_profile: connection.profile, p_revision: connection.revision, p_game: recordsOf(data) })
          });
        } catch (error) {
          // VQ001: an adult took coins back and a purchase of this device is no longer covered; the merge removes it.
          if (!["40001", "VQ001"].includes(error.code) || !connection.sending) throw error;
          const remote = await fetchWith();
          if (remote.profileId !== connection.profile) throw error;
          if (remote.revision !== connection.sending.revision + 1 || !equal(gameFrom(recordsOf(gameData(remote.data))), gameFrom(recordsOf(data)))) {
            // Another device moved on: both games are merged and sent again.
            if (!merge || !importCurrent || merges++ >= 2) throw error;
            const joined = merge(JSON.parse(JSON.stringify(fetchData())), remote.data);
            pause = true;
            try { importCurrent(joined, connection.profile, { merge: true }); } finally { pause = false; }
            delete connection.sending;
            connection.revision = remote.revision;
            connection.confirmedPurchases = purchaseIds(remote.data);
            write(syncKey, connection);
            pending = combined = true;
            continue;
          }
          revision = remote.revision;
          pending = true;
        }
        delete connection.sending;
        connection.revision = revision;
        connection.confirmedPurchases = purchaseIds(data);
        connection.pending = pending;
        write(syncKey, connection);
      }
      cancel(); delay = 2000;
      notify(combined ? "Se combinó el avance de ambos dispositivos y se guardó en Supabase." : "Progreso guardado en Supabase.");
    } catch (error) {
      pending = true;
      notify(error.code === "40001" ? "El progreso cambió en otro dispositivo. Descarga una copia y pide ayuda al adulto antes de continuar."
        : error.code === "42501" ? "Esta cuenta solo puede consultar el progreso o editar notas. El avance del juego sigue en este navegador."
          : "Sin sincronizar. El avance sigue en este navegador; se intentará de nuevo al recuperar la conexión.");
      if (error.code !== "40001" && (!error.status || error.status >= 500 || error.status === 429)) schedule();
    } finally { busy = false; }
  }
  async function connect(email, password, importGame, fetchData) {
    if (busy) throw new Error("Espera a que termine la sincronización y vuelve a intentar.");
    const previousSession = session;
    busy = true;
    try {
      await authenticate(email, password);
      const game = await fetchWith();
      const recover = connection?.pending;
      if (recover && connection.profile !== game.profileId) {
        throw new Error("Hay progreso pendiente de otro perfil. Entra con una cuenta vinculada a ese perfil para sincronizarlo.");
      }
      if (!recover) {
        pause = true;
        try { importGame(game.data, game.profileId); } finally { pause = false; }
        connection = { profile: game.profileId, revision: game.revision, pending: false };
        connection.confirmedPurchases = purchaseIds(game.data);
        write(syncKey, connection);
      }
      importCurrent = importGame; fetchCurrentData = fetchData;
      pending = Boolean(recover);
    } catch (error) {
      session = previousSession;
      if (session) write(sessionKey, session);
      else storage.removeItem(sessionKey);
      throw error;
    } finally { busy = false; }
    if (pending) await send(fetchData);
    else notify("Progreso cargado de Supabase.");
  }
  async function resume(importGame, fetchData) {
    importCurrent = importGame ?? importCurrent; fetchCurrentData = fetchData ?? fetchCurrentData;
    if (!session || !connection || !importCurrent || !fetchCurrentData || busy) return;
    if (connection.pending) { pending = true; await send(fetchCurrentData); return; }
    busy = true;
    try {
      const game = await fetchWith();
      if (game.profileId !== connection.profile) throw new Error("La cuenta no corresponde a la partida guardada.");
      // The player may have saved while the answer was on its way.
      if (connection.pending) { pending = true; return; }
      // Without remote changes the screen being studied is not drawn again.
      const local = fetchCurrentData();
      if (game.revision !== connection.revision || !equal(game.data.schoolGrades, local.schoolGrades ?? [])
        || !equal(game.data.coinAdjustments, local.coinAdjustments ?? [])) {
        pause = true;
        try { importCurrent(game.data, connection.profile); } finally { pause = false; }
      }
      connection.revision = game.revision;
      connection.confirmedPurchases = purchaseIds(game.data);
      write(syncKey, connection);
      cancel(); delay = 2000;
      notify("Progreso cargado de Supabase.");
    } catch (error) {
      notify("Sin conexión con Supabase. El progreso queda en este navegador.");
      if (!error.status || error.status >= 500 || error.status === 429) schedule();
    } finally {
      busy = false;
      if (pending) void send(fetchCurrentData);
    }
  }
  function signOut() {
    if (busy) {
      notify("Se está enviando el progreso. Espera un momento y vuelve a intentar.");
      return false;
    }
    cancel();
    const hadPending = pending || connection?.pending;
    storage.removeItem(sessionKey);
    session = null;
    notify(hadPending
      ? "Sesión cerrada. Los cambios pendientes siguen en este navegador y se sincronizarán al entrar al mismo perfil."
      : "Sesión cerrada. El progreso queda en este navegador.");
    return true;
  }
  async function uploadLocal(fetchData) {
    if (busy || !session || !connection) {
      notify("Espera a que termine la sincronización y vuelve a intentar.");
      return;
    }
    cancel();
    busy = true;
    try {
      const game = await fetchWith();
      if (game.profileId !== connection.profile) throw new Error("La cuenta no corresponde a la partida guardada.");
      const local = fetchData();
      if (merge && importCurrent && (local.purchases?.length || game.data.purchases?.length)) {
        pause = true;
        try { importCurrent(merge(local, game.data), connection.profile, { merge: true }); } finally { pause = false; }
      }
      connection.revision = game.revision;
      connection.confirmedPurchases = purchaseIds(game.data);
      delete connection.sending;
      connection.pending = true;
      pending = true;
      write(syncKey, connection);
    } catch (error) {
      notify("No se pudo preparar la subida. El progreso sigue en este navegador; revisa la conexión y vuelve a intentar.");
      return;
    } finally { busy = false; }
    await send(fetchData);
  }
  return { connect, resume, mark, uploadLocal, signOut, familyRecords, accounts, content, store,
    signInWithPassword, access, openGame, readGame: fetchWith,
    hasSession: () => Boolean(session),
    sessionUserId: () => session?.user?.id,
    pendingPurchase: id => Boolean(connection?.pending && !connection.confirmedPurchases?.includes(id)),
    profile: () => connection?.profile ?? null,
    retry: data => { cancel(); void resume(importCurrent, data); },
    connected: () => Boolean(session && connection) };
}
