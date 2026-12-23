// Dialogs of the progress copy and the account. They only draw what they receive.
import { escapar as e } from "./dialogs.mjs";
import { boton } from "./question-view.mjs";

export const backupDialog = message => `<p>Descarga tu progreso para conservarlo o continuar en otro dispositivo.</p>
    <div class="backup-actions">${boton("exportar", "Descargar copia", "primary")}</div>
    <label class="backup-file">Importar una copia<input type="file" id="archivo-progreso" accept=".json,application/json"></label>
    <p role="status">${e(message)}</p>`;
export const restoreDialog = () => `<p>La copia ocupará el lugar del perfil de esta ventana. Puedes descargar tu progreso actual antes.</p>
    <div class="backup-actions">
      ${boton("exportar", "Descargar progreso actual")}
      ${boton("respaldo", "Cancelar")}
      ${boton("importar", "Restaurar esta copia", "primary")}
    </div>`;
export const accountDialog = ({ status, version, hasEarlierCopy }) => `<p>${e(status)}</p>
      <p><small>Versión ${e(version)}</small></p>
      ${boton("exportar", "Descargar progreso")}
      ${hasEarlierCopy ? boton("exportar-antes-acceso", "Descargar copia anterior") : ""}
      <p id="aviso-cerrar-nube" role="status"></p>${boton("cerrar-sesion-nube", "Cerrar sesión")}`;

export const saveWarning = text => `<p>${e(text)}</p>${boton("respaldo", "Copia de progreso", "secondary")}`;
