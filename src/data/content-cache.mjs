// The content this device downloaded, in IndexedDB: too big for localStorage.
const request = action => new Promise((resolve, reject) => {
  action.onsuccess = () => resolve(action.result);
  action.onerror = () => reject(action.error);
});

export function createContentCache(environment, factory = globalThis.indexedDB) {
  let opening;
  const open = () => opening ??= new Promise((resolve, reject) => {
    if (!factory) return reject(new Error("IndexedDB is not available"));
    const opened = factory.open(`valequest-content-${environment}`, 1);
    opened.onupgradeneeded = () => { opened.result.createObjectStore("content"); opened.result.createObjectStore("images"); };
    opened.onsuccess = () => resolve(opened.result);
    opened.onerror = opened.onblocked = () => reject(opened.error ?? new Error("IndexedDB is blocked"));
  });
  const store = async (name, mode) => (await open()).transaction(name, mode).objectStore(name);
  return {
    read: async () => request((await store("content", "readonly")).get("current")),
    write: async content => request((await store("content", "readwrite")).put(content, "current")),
    readImage: async file => request((await store("images", "readonly")).get(file)),
    writeImage: async (file, source) => request((await store("images", "readwrite")).put(source, file))
  };
}
