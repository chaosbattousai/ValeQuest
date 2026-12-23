// Progress copy (download and restore) and the account dialog.
import { accountDialog, backupDialog, restoreDialog } from "../views/backup-view.mjs";
import { validPurchases } from "../models/purchases.mjs";
import { earlierCopyKey } from "../data/player-storage.mjs";

const $ = selector => document.querySelector(selector);

function download(content, name, holder) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  link.download = name;
  holder.append(link); // inside the dialog: the page behind it is inert
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

// `store` is the saved game of this browser (perfil.mjs); `storage`, the browser storage of this account.
export function createBackupController(app, { store, storage, profile }) {
  const { dialogBox } = app;
  let chosen = null; // copy already checked, waiting for the confirmation

  function open(origin, message = "") {
    chosen = null;
    app.dialog.show("Copia de progreso", backupDialog(message), origin);
  }
  dialogBox.addEventListener("change", async ({ target: field }) => {
    if (field.id !== "file-progress" || !field.files.length) return;
    const stillHere = () => field.isConnected && dialogBox.open;
    let copy;
    try { copy = store.readCopy(await field.files[0].text(), profile); }
    catch (error) {
      const message = error.message === "La copia pertenece a otra cuenta de ValeQuest." ? error.message : "La copia es incompatible o está dañada.";
      if (stillHere()) open(field, `${message} Tu progreso actual sigue disponible.`);
      return;
    }
    if (!stillHere()) return;
    chosen = copy;
    app.dialog.show("Restaurar progreso", restoreDialog(), field);
  });
  function restore() {
    if (!chosen) return;
    chosen.coinAdjustments = app.game().coinAdjustments;
    if (!validPurchases(chosen)) return open(null, "La copia contiene compras que el oro de este perfil no cubre. Tu partida actual sigue disponible.");
    store.importGame(chosen);
    chosen = null;
    app.prepareGame();
    dialogBox.addEventListener("close", () => {
      app.openLastTopic(true);
      app.bosses.showBattle();
    }, { once: true });
    app.dialog.close(false);
  }

  return {
    actions: {
      backup: origin => open(origin), import: restore,
      export: () => download(store.exportGame(profile), "valequest-progress.json", dialogBox),
      "export-game-before-access": () => {
        const copy = storage.getItem(earlierCopyKey);
        if (copy) download(copy, "valequest-progress-previous.json", dialogBox);
      },
      "account-cloud": origin => app.dialog.show("Cuenta y progreso", accountDialog({ status: $("#status-cloud").textContent,
        version: $(".app-version")?.textContent.replace(/^v/, "") ?? "", hasEarlierCopy: Boolean(storage.getItem(earlierCopyKey)) }), origin),
      "close-session-cloud": () => {
        if (app.cloud.signOut()) location.reload();
        else $("#notice-close-cloud").textContent = "Se está enviando el progreso. Espera un momento y vuelve a intentar.";
      }
    }
  };
}
