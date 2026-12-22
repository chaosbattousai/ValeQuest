// Accounts and roles: calls to the server. `request(path, options)` is the authenticated call.
export function createAccountsData(request) {
  const call = (path, body) => request(path, { method: "POST", body: JSON.stringify(body) });
  const rpc = (name, body = {}) => call(`/rest/v1/rpc/${name}`, body);
  const server = body => call("/functions/v1/accounts", body);
  return {
    overview: () => rpc("accounts_overview"),
    createAccount: ({ name, role, profiles, username, email, password }) => server({ action: "create", name, role, password,
      ...(role === "player" ? { username } : { email, profiles }) }),
    updateAccount: ({ userId, revision, name, role, profiles, username }) => rpc("update_account", { p_user: userId, p_revision: revision,
      p_name: name, p_role: role, p_profiles: role === "player" ? null : profiles, p_username: role === "player" ? username : null }),
    changeLogin: ({ userId, email, password }) => server({ action: "change_login", user_id: userId, email, password }),
    deleteAccount: ({ userId, revision, confirmation = null }) => rpc("delete_account", { p_user: userId, p_revision: revision, p_confirmation: confirmation }),
    setPlayerPassword: (profileId, password) => rpc("valequest_establecer_clave", { p_perfil: profileId, p_clave: password }),
    saveRole: ({ id = null, revision = null, name, permissions }) => rpc("save_role", { p_role: id, p_revision: revision, p_name: name, p_permissions: permissions }),
    deleteRole: ({ id, revision }) => rpc("delete_role", { p_role: id, p_revision: revision })
  };
}
