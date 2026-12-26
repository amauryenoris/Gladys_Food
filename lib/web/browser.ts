import { createClient, type Store } from './client'

// The storage is only touched in the browser, never while the server renders the page.
const storage: Store = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
}

export const client = createClient(storage, (...args) => fetch(...args))
