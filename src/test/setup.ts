// Node 22+ defines a global `localStorage` that is undefined unless the process
// runs with --localstorage-file. Vitest's jsdom environment does not override that
// own property, so tests using Web Storage would fail. Provide a minimal in-memory
// implementation for the test suite.
if (!globalThis.localStorage) {
  const store = new Map<string, string>()
  const storage: Storage = {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: key => store.get(String(key)) ?? null,
    key: index => Array.from(store.keys())[index] ?? null,
    removeItem: key => {
      store.delete(String(key))
    },
    setItem: (key, value) => {
      store.set(String(key), String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
}
