// Shared by the browser (js/store.js) and the Cloudflare function (functions/api/sync.js).
// State shape: { settings: {u, v}, c: { collection: { id: { id, u, d?, ... } } } }
// Per record, the newest `u` (updated-at, ms) wins. Deleted records stay as tombstones (d: 1).

export const COLLECTIONS = [
  "clients", "leads", "quotes", "invoices", "projects", "tasks",
  "transactions", "events", "time", "templates", "notes", "files",
];

export function emptyState() {
  const c = {};
  for (const n of COLLECTIONS) c[n] = {};
  return { settings: { u: 0, v: {} }, c, meta: {} };
}

export function merge(a, b) {
  const out = emptyState();
  a = a || emptyState();
  b = b || emptyState();
  out.settings = ((b.settings && b.settings.u) || 0) > ((a.settings && a.settings.u) || 0) ? b.settings : (a.settings || out.settings);
  for (const n of COLLECTIONS) {
    const ra = (a.c && a.c[n]) || {};
    const rb = (b.c && b.c[n]) || {};
    const ids = new Set([...Object.keys(ra), ...Object.keys(rb)]);
    for (const id of ids) {
      const x = ra[id], y = rb[id];
      out.c[n][id] = !x ? y : !y ? x : (y.u || 0) > (x.u || 0) ? y : x;
    }
  }
  return out;
}
