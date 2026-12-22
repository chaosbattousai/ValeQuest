// Study content: calls to the server. `request(path, options, asBlob)` is the authenticated call.
import { imageSourceFrom } from "./content-loader.mjs";

const conflict = "Hay cambios de otro editor. Pulsa Actualizar.";
// What the database refuses, in the words of the person editing.
const messages = { 23001: "Está en uso. No se puede eliminar.", 23503: "Está en uso. No se puede eliminar.", 23505: "Ya existe.",
  23514: "Revisa los datos: hay un valor vacío, fuera de rango o con formato no permitido.", 23502: "Faltan datos." };
const maxImageBytes = 512 * 1024;
const extensions = { "image/svg+xml": "svg", "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg" };
// A file is named after its contents, so the same picture is stored once.
async function imageName(file) {
  if (!extensions[file.type]) throw new Error("Usa una imagen PNG, WebP, JPG o SVG.");
  if (file.size > maxImageBytes) throw new Error("La imagen pesa más de 512 KB.");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
  return `${[...digest].map(byte => byte.toString(16).padStart(2, "0")).join("").slice(0, 32)}.${extensions[file.type]}`;
}
const bucket = "/storage/v1/object";
const filter = ({ id, revision }) => `id=eq.${encodeURIComponent(id)}&revision=eq.${encodeURIComponent(revision)}`;

export function createContentData(request) {
  async function send(path, options) {
    try { return await request(path, options); }
    catch (error) {
      if (messages[error.codigo]) error.message = messages[error.codigo];
      throw error;
    }
  }
  const rpc = (name, body = {}) => send(`/rest/v1/rpc/${name}`, { method: "POST", body: JSON.stringify(body) });
  async function change(table, record, options) {
    const changed = await send(`/rest/v1/${table}?${filter(record)}`, { ...options, headers: { Prefer: "return=representation" } });
    if (!changed?.length) throw new Error(conflict);
  }
  return {
    version: () => rpc("read_content_version"),
    content: () => rpc("read_content"),
    image: async file => imageSourceFrom(file, await request(`${bucket}/authenticated/lesson-images/${file}`, {}, true)),
    async uploadImage(blob) {
      const file = await imageName(blob);
      try { await request(`${bucket}/lesson-images/${file}`, { method: "POST", headers: { "Content-Type": blob.type }, body: blob }); }
      // Already there: it is the same picture.
      catch (error) { if (error.status !== 409 && error.codigo !== "409" && !/exists/iu.test(error.message)) throw error; }
      return file;
    },
    create: (table, row) => send(`/rest/v1/${table}`, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) }),
    update: (table, record, row) => change(table, record, { method: "PATCH", body: JSON.stringify(row) }),
    remove: (table, record) => change(table, record, { method: "DELETE" }),
    saveTopic: topic => rpc("save_topic", { p_topic: topic }),
    saveCreature: creature => rpc("save_creature", { p_creature: creature }),
    saveQuestion: question => rpc("save_question", { p_question: question }),
    deleteQuestion: ({ id, revision }) => rpc("delete_question", { p_question: id, p_revision: revision })
  };
}
