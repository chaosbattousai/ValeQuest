// Dialogs of the progress copy and the account. They only draw what they receive.
import { escape as e } from "./dialogs.mjs";
import { button } from "./question-view.mjs";

export const backupDialog = message => `<p>Descarga tu progreso para conservarlo o continuar en otro dispositivo.</p>
    <div class="backup-actions">${button("export", "Descargar copia", "primary")}</div>
    <label class="backup-file">Importar una copia<input type="file" id="file-progress" accept=".json,application/json"></label>
    <p role="status">${e(message)}</p>`;
export const restoreDialog = () => `<p>La copia ocupará el lugar del perfil de esta ventana. Puedes descargar tu progreso actual antes.</p>
    <div class="backup-actions">
      ${button("export", "Descargar progreso actual")}
      ${button("backup", "Cancelar")}
      ${button("import", "Restaurar esta copia", "primary")}
    </div>`;
export const accountDialog = ({ status, version, hasEarlierCopy }) => `<p>${e(status)}</p>
      <p><small>Versión ${e(version)}</small></p>
      ${button("export", "Descargar progreso")}
      ${hasEarlierCopy ? button("export-game-before-access", "Descargar copia anterior") : ""}
      <p id="notice-close-cloud" role="status"></p>${button("close-session-cloud", "Cerrar sesión")}`;

export const saveWarning = text => `<p>${e(text)}</p>${button("backup", "Copia de progreso", "secondary")}`;
