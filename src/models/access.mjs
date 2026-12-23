// What the signed-in account may do. The server enforces it; the screens use it to show only what works.
export function readAccess(row) {
  const valid = row?.user_id && Array.isArray(row.permissions) && Array.isArray(row.profiles) && row.profiles.length > 0;
  if (!valid) throw Object.assign(new Error("La cuenta no tiene acceso a ValeQuest."), { status: 403 });
  return { userId: row.user_id, name: row.name, role: row.role, permissions: row.permissions, profiles: row.profiles };
}
export const can = (access, permission) => access.permissions.includes(permission);
export const isPlayer = access => can(access, "play");
export const canSeeAccounts = access => ["manage_accounts", "manage_roles", "reset_player_password"].some(id => can(access, id));

export const canEditContent = access => can(access, "edit_content");

// The device keeps this so a player can open the game without connection.
export const offlineCopy = access => ({ profile: access.profiles[0].id, username: access.userId, name: access.name });
export const accessFromCopy = copy => ({ userId: copy.username, name: copy.name ?? "Vale", role: "player",
  permissions: ["play", "view_progress"], profiles: [{ id: copy.profile, name: copy.name ?? "Vale" }] });
