// The store: calls to the server. `request(path, options, asBlob)` is the authenticated call.
import { createTableRequests, imageName } from "./table-requests.mjs";

const bucket = "/storage/v1/object";
const maxImageBytes = 1024 * 1024;

export function createStoreData(request) {
  const { rpc, update, remove, upload } = createTableRequests(request);
  return {
    read: () => rpc("read_store"),
    image: path => request(`${bucket}/authenticated/valequest-tienda/${path.split("/").map(encodeURIComponent).join("/")}`, { cache: "no-store" }, true),
    async uploadImage(file) {
      if (file.type !== "image/png") throw new Error("Usa una imagen PNG.");
      const path = `items/${await imageName(file, maxImageBytes)}`;
      await upload(`${bucket}/valequest-tienda/${path}`, file);
      return path;
    },
    saveSlot: ({ id, revision, name, position }) => update("store_slots", { id, revision }, { name, position }),
    saveItem: item => rpc("save_store_item", { p_item: item }),
    deleteItem: ({ id, revision }) => remove("store_items", { id, revision }),
    savePrices: items => rpc("save_store_prices", { p_prices: { items } }),
    saveFits: fits => rpc("save_store_fits", { p_fits: { fits } })
  };
}
