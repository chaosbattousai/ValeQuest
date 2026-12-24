// Study content: calls to the server. `request(path, options, asBlob)` is the authenticated call.
import { imageSourceFrom } from "./content-loader.mjs";
import { createTableRequests, imageName } from "./table-requests.mjs";

const bucket = "/storage/v1/object";
const maxImageBytes = 512 * 1024;

export function createContentData(request) {
  const { rpc, create, update, remove, upload } = createTableRequests(request);
  return {
    version: () => rpc("read_content_version"),
    content: () => rpc("read_content"),
    image: async file => imageSourceFrom(file, await request(`${bucket}/authenticated/lesson-images/${file}`, {}, true)),
    async uploadImage(blob) {
      const file = await imageName(blob, maxImageBytes);
      await upload(`${bucket}/lesson-images/${file}`, blob);
      return file;
    },
    create, update, remove,
    saveTopic: topic => rpc("save_topic", { p_topic: topic }),
    saveCreature: creature => rpc("save_creature", { p_creature: creature }),
    saveQuestion: question => rpc("save_question", { p_question: question }),
    deleteQuestion: ({ id, revision }) => rpc("delete_question", { p_question: id, p_revision: revision })
  };
}
