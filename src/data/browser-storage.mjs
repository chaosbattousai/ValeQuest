// The storage of this browser. Some browsers refuse even to read it: `safeStorage` then keeps nothing.
export const browserStorage = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: key => localStorage.removeItem(key)
};

export function safeStorage() {
  try {
    browserStorage.getItem("valequest.editor");
    return browserStorage;
  } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; }
}

// What only this tab remembers, such as the open section of the panel.
export const tabStorage = {
  read(key) { try { return sessionStorage.getItem(key); } catch { return null; } },
  write(key, value) { try { sessionStorage.setItem(key, value); } catch { /* the panel works without it */ } }
};
