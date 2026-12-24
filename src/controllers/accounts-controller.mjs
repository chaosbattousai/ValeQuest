import { can } from "../models/access.mjs";
import { accountForm, accountsList, accountsShell, profileOptions, roleForm, rolesList } from "../views/accounts-view.mjs";

// Controller of the "Cuentas" tab. `notify` shows the status line; `onChange` reloads the caller's own access.
export function mountAccounts(root, { data, access, notify, onChange, dialogs = window }) {
  let overview = null, account = null, role = null;
  const $ = selector => root.querySelector(selector);
  const managesAccounts = can(access, "manage_accounts"), managesRoles = can(access, "manage_roles");
  root.innerHTML = accountsShell(access);

  function paint() {
    if ($("#password-form")) $("#password-form").elements.profile.innerHTML = profileOptions(access.profiles, $("#password-form").elements.profile.value);
    if (!overview) return;
    if (managesAccounts) $(".ac-accounts").innerHTML = accountsList(overview, access);
    if (managesRoles) $(".ac-role-list").innerHTML = rolesList(overview);
  }
  async function reload() {
    if (managesAccounts || managesRoles) overview = await data.overview();
    paint();
  }
  function openAccount(next, chosenRole = next?.role_id ?? "player") {
    account = next;
    $(".ac-account-form").innerHTML = accountForm(overview, access, account, chosenRole);
    $("#account-form").elements.name.focus();
  }
  function openRole(next) {
    role = next;
    $(".ac-role-form").innerHTML = roleForm(overview, access, role);
    $("#role-form").elements.name.focus();
  }
  const closeAccount = () => { account = null; $(".ac-account-form").innerHTML = ""; };
  const closeRole = () => { role = null; $(".ac-role-form").innerHTML = ""; };

  // Runs a change, then shows the saved state. When only the reload fails the change is still saved.
  async function change(operation, { button, close, done = "Cambios guardados." }) {
    if (button) button.disabled = true;
    notify("Guardando…");
    try {
      const warning = await operation();
      close?.();
      notify(warning ?? done);
      try { access = await onChange(); await reload(); }
      catch { notify("Cambios guardados. Pulsa Actualizar."); }
    } catch (error) { notify(error.message); }
    finally { if (button) button.disabled = false; }
  }

  async function saveAccount(form) {
    const values = new FormData(form);
    const chosenRole = form.elements.role.value;
    const entered = { name: values.get("name").trim(), role: chosenRole, username: values.get("username")?.trim(),
      email: values.get("email")?.trim(), password: values.get("password") ?? "",
      // Not FormData: one's own players are shown disabled, and disabled fields are left out of it.
      profiles: [...form.querySelectorAll("[name=profiles]:checked")].map(input => input.value) };
    if (chosenRole !== "player" && !entered.profiles.length) throw new Error("Elige al menos un jugador.");
    if (!account) return void await data.createAccount(entered);
    const { user_id: userId, revision, login } = account;
    await data.updateAccount({ ...entered, userId, revision });
    const email = chosenRole !== "player" && entered.email.toLowerCase() !== login ? entered.email : "";
    if (chosenRole === "player" || !(email || entered.password)) return;
    try { await data.changeLogin({ userId, email, password: entered.password }); }
    catch (error) { return `El correo y la contraseña no cambiaron. ${error.message}`; }
  }
  async function removeAccount(target, button) {
    let confirmation;
    if (target.role_id === "player") {
      const key = target.login ?? target.name;
      confirmation = dialogs.prompt(`Se borrarán la partida, las notas y las monedas de ${target.name}. Escribe «${key}» para confirmar.`);
      if (confirmation === null) return;
    } else if (!dialogs.confirm(`¿Eliminar la cuenta de ${target.name}?`)) return;
    await change(() => data.deleteAccount({ userId: target.user_id, revision: target.revision, confirmation }), { button, close: closeAccount, done: "Eliminado." });
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { editAccount, deleteAccount, editRole, deleteRole, accounts: action } = button.dataset;
    const findAccount = id => overview.accounts.find(item => item.user_id === id);
    const findRole = id => overview.roles.find(item => item.id === id);
    if (editAccount) openAccount(findAccount(editAccount));
    if (deleteAccount) void removeAccount(findAccount(deleteAccount), button);
    if (editRole) openRole(findRole(editRole));
    if (deleteRole && dialogs.confirm(`¿Eliminar el rol ${findRole(deleteRole).name}?`)) {
      void change(() => data.deleteRole(findRole(deleteRole)), { button, close: closeRole, done: "Eliminado." });
    }
    if (action === "new-account") openAccount(null);
    if (action === "new-role") openRole(null);
    if (action === "cancel-account") closeAccount();
    if (action === "cancel-role") closeRole();
  });
  root.addEventListener("change", event => {
    if (event.target.name !== "role") return;
    const form = event.target.form, { name, value } = { name: form.elements.name.value, value: event.target.value };
    openAccount(account, value);
    $("#account-form").elements.name.value = name;
    $("#account-form").elements.role.focus();
  });
  root.addEventListener("submit", event => {
    event.preventDefault();
    event.stopPropagation(); // the panel has its own submit handler
    const form = event.target, button = form.querySelector("[type=submit]"), values = new FormData(form);
    if (form.id === "account-form") void change(() => saveAccount(form), { button, close: closeAccount });
    if (form.id === "role-form") {
      const permissions = [...form.querySelectorAll("[name=permissions]:checked")].map(input => input.value);
      void change(async () => { await data.saveRole({ id: role?.id, revision: role?.revision, name: values.get("name").trim(), permissions }); }, { button, close: closeRole });
    }
    if (form.id === "password-form") void change(async () => {
      if (values.get("password") !== values.get("repeat")) throw new Error("Las contraseñas no coinciden.");
      await data.setPlayerPassword(values.get("profile"), values.get("password"));
    }, { button, close: () => form.reset() });
  });
  paint();
  return { reload: async next => { access = next ?? access; await reload(); } };
}
