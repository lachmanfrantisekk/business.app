// Local-first store. Everything lives in this browser (IndexedDB); optional sync to /api/sync.
import { COLLECTIONS, emptyState, merge } from "./lib/merge.js";
import { uid } from "./util.js";

export const DEFAULTS = {
  businessName: "frantiseklachman.com™", name: "", ico: "", dic: "",
  street: "", city: "", zip: "", country: "CZ",
  email: "", phone: "", web: "",
  bank: "", iban: "", swift: "", bankName: "",
  currency: "CZK", dueDays: 14, hourlyRate: 0,
  vatNote: "Identifikovaná osoba, nejsem plátce DPH.",
  vatNoteEn: "Identified person, not a VAT payer.",
  legalNote: "", invoiceFooter: "",
};

let state = emptyState();
const listeners = new Set();
let saveT, syncT, dbp;

// ---- IndexedDB -----------------------------------------------------------------------------
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open("business-app", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("blobs"); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function idb(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && req.result);
    t.onerror = () => rej(t.error);
  });
}

export async function load() {
  try {
    const s = await idb("kv", "readonly", (o) => o.get("state"));
    if (s) state = s;
  } catch (e) {
    try { const raw = localStorage.getItem("ba.state"); if (raw) state = JSON.parse(raw); } catch {}
  }
  for (const n of COLLECTIONS) state.c[n] = state.c[n] || {};
  state.meta = state.meta || {};
  state.settings = state.settings || { u: 0, v: {} };
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
}
function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    try { await idb("kv", "readwrite", (o) => o.put(state, "state")); }
    catch { try { localStorage.setItem("ba.state", JSON.stringify(state)); } catch {} }
  }, 120);
}
export const flush = () => idb("kv", "readwrite", (o) => o.put(state, "state"));

// ---- change notifications ------------------------------------------------------------------
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
function touch(reason = "local") {
  state.meta.dirty = true;
  state.meta.rev = (state.meta.rev || 0) + 1;
  persist();
  listeners.forEach((f) => f(reason));
  scheduleSync();
}

// ---- records -------------------------------------------------------------------------------
export const get = (n, id) => { const r = state.c[n] && state.c[n][id]; return r && !r.d ? r : null; };
export const all = (n) => Object.values(state.c[n] || {}).filter((r) => !r.d);
export function put(n, rec) {
  rec.id = rec.id || uid();
  rec.u = Date.now();
  state.c[n][rec.id] = rec;
  touch();
  return rec;
}
export function del(n, id) {
  if (!state.c[n][id]) return;
  state.c[n][id] = { id, u: Date.now(), d: 1 };
  if (n === "files") idb("blobs", "readwrite", (o) => o.delete(id)).catch(() => {});
  touch();
}
export function delMany(n, ids) { ids.forEach((id) => { if (state.c[n][id]) state.c[n][id] = { id, u: Date.now(), d: 1 }; }); touch(); }

// ---- settings ------------------------------------------------------------------------------
export const settings = () => ({ ...DEFAULTS, ...(state.settings.v || {}) });
export function setSettings(patch) {
  state.settings = { u: Date.now(), v: { ...(state.settings.v || {}), ...patch } };
  touch();
}

// ---- meta (device-local, not synced) ------------------------------------------------------
export const meta = () => state.meta;
export function setMeta(patch) { Object.assign(state.meta, patch); persist(); listeners.forEach((f) => f("meta")); }

// ---- file blobs ----------------------------------------------------------------------------
export const putBlob = (id, blob) => idb("blobs", "readwrite", (o) => o.put(blob, id));
export const getBlob = (id) => idb("blobs", "readonly", (o) => o.get(id));

// ---- numbering -----------------------------------------------------------------------------
export function nextNumber(coll, prefix = "", date = new Date()) {
  const base = prefix + date.getFullYear();
  let max = 0;
  for (const r of Object.values(state.c[coll])) {
    const n = String(r.number || "");
    if (n.startsWith(base)) max = Math.max(max, parseInt(n.slice(base.length), 10) || 0);
  }
  return base + String(max + 1).padStart(3, "0");
}

// ---- sync ----------------------------------------------------------------------------------
export function syncConfig() { try { return JSON.parse(localStorage.getItem("ba.sync") || "{}"); } catch { return {}; } }
export function setSyncConfig(c) { localStorage.setItem("ba.sync", JSON.stringify(c)); scheduleSync(); }
function scheduleSync() {
  clearTimeout(syncT);
  if (!syncConfig().token) return;
  syncT = setTimeout(() => sync().catch(() => {}), 3000);
}
export async function sync() {
  const cfg = syncConfig();
  if (!cfg.token) throw new Error("off");
  const rev = state.meta.rev || 0;
  const r = await fetch("/api/sync", {
    method: "POST",
    headers: { Authorization: "Bearer " + cfg.token, "Content-Type": "application/json" },
    body: JSON.stringify({ state: { settings: state.settings, c: state.c } }),
  });
  if (!r.ok) throw new Error(r.status === 401 ? "token" : "http " + r.status);
  const remote = await r.json();
  const m = state.meta;
  state = merge(state, remote);
  state.meta = m;
  m.lastSync = Date.now();
  if ((m.rev || 0) === rev) m.dirty = false;
  persist();
  listeners.forEach((f) => f("sync"));
}

// ---- backup --------------------------------------------------------------------------------
const toB64 = (blob) => new Promise((res) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(",")[1] || ""); f.readAsDataURL(blob); });
const fromB64 = (b64, type) => { const bin = atob(b64); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type }); };

export async function exportBackup() {
  const blobs = {};
  for (const f of all("files")) {
    const b = await getBlob(f.id).catch(() => null);
    if (b) blobs[f.id] = { type: f.type || b.type, data: await toB64(b) };
  }
  const out = { app: "business.app", version: 1, exported: new Date().toISOString(), settings: state.settings, c: state.c, blobs };
  setMeta({ lastBackup: Date.now() });
  return new Blob([JSON.stringify(out)], { type: "application/json" });
}
export async function importBackup(text) {
  const d = JSON.parse(text);
  if (d.app !== "business.app" || !d.c) throw new Error("not a business.app backup");
  const now = Date.now();
  const next = emptyState();
  next.settings = { u: now, v: (d.settings && d.settings.v) || {} };
  for (const n of COLLECTIONS) {
    for (const [id, r] of Object.entries((d.c && d.c[n]) || {})) next.c[n][id] = { ...r, u: now };
  }
  next.meta = { ...state.meta, rev: (state.meta.rev || 0) + 1, dirty: true };
  state = next;
  for (const [id, b] of Object.entries(d.blobs || {})) await putBlob(id, fromB64(b.data, b.type));
  persist();
  listeners.forEach((f) => f("local"));
  scheduleSync();
}
export async function wipeAll() {
  const m = { ...state.meta, rev: (state.meta.rev || 0) + 1, dirty: true };
  const now = Date.now();
  for (const n of COLLECTIONS) for (const id of Object.keys(state.c[n])) state.c[n][id] = { id, u: now, d: 1 };
  state.settings = { u: now, v: {} };
  state.meta = m;
  try { await idb("blobs", "readwrite", (o) => o.clear()); } catch {}
  persist();
  listeners.forEach((f) => f("local"));
  scheduleSync();
}
