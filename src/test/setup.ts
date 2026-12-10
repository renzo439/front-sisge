// Node 22+ defines global `localStorage`/`sessionStorage` that are undefined unless
// the process runs with --localstorage-file. Vitest's jsdom environment does not
// override those own properties, so tests using Web Storage would fail. Provide a
// minimal in-memory implementation for the test suite.
function createStorage(): Storage {
  const store = new Map<string, string>()
  return {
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
}

for (const name of ['localStorage', 'sessionStorage'] as const) {
  if (!globalThis[name]) {
    Object.defineProperty(globalThis, name, { configurable: true, value: createStorage() })
  }
}
