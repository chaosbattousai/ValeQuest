// The store in this device: the last copy that was read, so it works without connection, and its pictures.
import { buildStore, emptyStore, isImagePath, isStore } from "../models/store-model.mjs";

const picturesToPaint = "[data-store-image]:not([href])";

// Private pictures: downloaded once with the session, kept in the browser and put wherever one appears.
function createPictures({ root, space, url, download }) {
  const requested = new Map(), ready = new Map();
  const cache = Promise.resolve().then(() => globalThis.caches?.open(`valequest.store:${space}`)).catch(() => null);
  async function load(path) {
    const store = await cache, address = `${url}/storage/v1/object/authenticated/store-images/${path}`;
    const saved = await store?.match(address).catch(() => null);
    if (saved) return URL.createObjectURL(await saved.blob());
    const picture = await download(path);
    if (picture.type !== "image/png") throw new Error("Unexpected picture format");
    await store?.put(address, new Response(picture)).catch(() => {});
    return URL.createObjectURL(picture);
  }
  async function paint(element) {
    const path = element.dataset.storeImage;
    if (!isImagePath(path)) return;
    if (!requested.has(path)) requested.set(path, load(path).catch(() => { requested.delete(path); return null; }));
    const source = await requested.get(path);
    if (!source) return;
    ready.set(path, source);
    if (element.isConnected) element.setAttribute("href", source);
  }
  new MutationObserver(changes => {
    for (const { addedNodes } of changes) for (const node of addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches(picturesToPaint)) void paint(node);
      node.querySelectorAll(picturesToPaint).forEach(paint);
    }
  }).observe(root, { childList: true, subtree: true });
  // Already downloaded ones go in at once, so redrawing does not flicker.
  function paintReady(area) {
    for (const element of area.querySelectorAll(picturesToPaint)) if (ready.has(element.dataset.storeImage)) element.setAttribute("href", ready.get(element.dataset.storeImage));
  }
  return { paintAll: () => root.querySelectorAll(picturesToPaint).forEach(paint), paintReady };
}

export function createStoreCatalogue({ data, storage, space, url, root, onChange }) {
  const key = `valequest.store:${space}`, pictures = createPictures({ root, space, url, download: data.image });
  let rows = null, store = emptyStore, status = "loading", request;
  function use(next) {
    rows = next;
    store = next ? buildStore(next) : emptyStore;
  }
  try {
    const saved = JSON.parse(storage.getItem(key));
    if (isStore(saved)) { use(saved); status = "ready"; }
    // Copies of the versions before 1.6.0.
    for (const name of ["tienda", "render", "precios"]) storage.removeItem(`valequest.${name}:${space}`);
    void globalThis.caches?.delete(`valequest.tienda:${space}`).catch(() => {});
  } catch { /* without a copy it is loaded */ }

  async function load() {
    try {
      const latest = await data.read();
      if (!isStore(latest)) throw new Error("La tienda no es válida.");
      use(latest);
      status = "ready";
      try { storage.setItem(key, JSON.stringify(latest)); } catch { /* it works without a copy */ }
    } catch (error) {
      if ([401, 403].includes(error.status)) {
        use(null);
        try { storage.removeItem(key); } catch { /* nothing to remove */ }
      }
      status = "offline";
    }
    onChange();
    if (status === "ready") pictures.paintAll();
  }
  const refresh = () => request ??= load().finally(() => { request = null; });
  return {
    items: () => store.items, slots: () => store.slots, status: () => status, paintReady: pictures.paintReady,
    // As they are in the database, for the editors; `null` until they are read.
    rows: () => rows,
    refresh,
    // After saving: a reading that was already on its way could bring what there was before.
    reload: () => Promise.resolve(request).then(refresh)
  };
}
