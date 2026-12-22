// What every kind of editable record shares when it talks to the database.
const conflict = "Hay cambios de otro editor. Pulsa Actualizar.";
// What the database refuses, in the words of the person editing.
const messages = { 23001: "Está en uso. No se puede eliminar.", 23503: "Está en uso. No se puede eliminar.", 23505: "Ya existe.",
  23514: "Revisa los datos: hay un valor vacío, fuera de rango o con formato no permitido.", 23502: "Faltan datos." };
const extensions = { "image/svg+xml": "svg", "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg" };

// A file is named after its contents, so the same picture is stored once.
export async function imageName(file, maxBytes) {
  if (!extensions[file.type]) throw new Error("Usa una imagen PNG, WebP, JPG o SVG.");
  if (file.size > maxBytes) throw new Error(`La imagen pesa más de ${maxBytes / 1024} KB.`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
  return `${[...digest].map(byte => byte.toString(16).padStart(2, "0")).join("").slice(0, 32)}.${extensions[file.type]}`;
}

export function createTableRequests(request) {
  async function send(path, options) {
    try { return await request(path, options); }
    catch (error) {
      if (messages[error.codigo]) error.message = messages[error.codigo];
      throw error;
    }
  }
  // Only the revision that was read is changed: a late edit never overwrites another one.
  async function change(table, { id, revision }, options) {
    const changed = await send(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}&revision=eq.${encodeURIComponent(revision)}`,
      { ...options, headers: { Prefer: "return=representation" } });
    if (!changed?.length) throw new Error(conflict);
  }
  return {
    rpc: (name, body = {}) => send(`/rest/v1/rpc/${name}`, { method: "POST", body: JSON.stringify(body) }),
    create: (table, row) => send(`/rest/v1/${table}`, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) }),
    update: (table, record, row) => change(table, record, { method: "PATCH", body: JSON.stringify(row) }),
    remove: (table, record) => change(table, record, { method: "DELETE" }),
    async upload(path, file) {
      try { await request(path, { method: "POST", headers: { "Content-Type": file.type }, body: file }); }
      // Already there: it is the same picture.
      catch (error) { if (error.status !== 409 && error.codigo !== "409" && !/exists/iu.test(error.message)) throw error; }
    }
  };
}
