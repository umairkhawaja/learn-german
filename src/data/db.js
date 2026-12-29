import { CATEGORY_KEYS } from "../config/categories";

// A failed fetch (offline before the service worker has cached the file, or a
// 404 page) rejects with the file name, not with a JSON error about "<!DOCTYPE".
export async function loadJson(name) {
  const r = await fetch(`${import.meta.env.BASE_URL}data/${name}.json`);
  if (!r.ok) throw new Error(`Could not load ${name}.json (HTTP ${r.status})`);
  return r.json();
}

// Data keys come from the category registry: adding a category there (with its
// public/data/<key>.json) is enough.
export async function loadDB() {
  const results = await Promise.all(CATEGORY_KEYS.map(loadJson));
  return Object.fromEntries(CATEGORY_KEYS.map((k, i) => [k, results[i]]));
}
