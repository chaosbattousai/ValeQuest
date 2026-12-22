// Study content: calls to the server. `request(path, options, asBlob)` is the authenticated call.
import { imageSourceFrom } from "./content-loader.mjs";

const conflict = "Hay cambios de otro editor. Pulsa Actualizar.";
// What the database refuses, in the words of the person editing.
const messages = { 23001: "Está en uso. No se puede eliminar.", 23503: "Está en uso. No se puede eliminar.", 23505: "Ya existe.",
  23514: "Revisa los datos: hay un texto vacío, demasiado largo o con formato no permitido.", 23502: "Faltan datos." };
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
    async uploadImage(file, blob) {
      try { await request(`${bucket}/lesson-images/${file}`, { method: "POST", headers: { "Content-Type": blob.type }, body: blob }); }
      // The name comes from its contents: when it is already there, it is the same picture.
      catch (error) { if (error.status !== 409 && error.codigo !== "409" && !/exists/iu.test(error.message)) throw error; }
    },
    create: (table, row) => send(`/rest/v1/${table}`, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) }),
    update: (table, record, row) => change(table, record, { method: "PATCH", body: JSON.stringify(row) }),
    remove: (table, record) => change(table, record, { method: "DELETE" }),
    saveTopic: topic => rpc("save_topic", { p_topic: topic }),
    saveQuestion: question => rpc("save_question", { p_question: question }),
    deleteQuestion: ({ id, revision }) => rpc("delete_question", { p_question: id, p_revision: revision })
  };
}
