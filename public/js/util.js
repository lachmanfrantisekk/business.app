// Small helpers: DOM builder, language, formatting, dates.

// ---- per-device UI preferences (theme, language, mail mode) --------------------------------
const UI_KEY = "ba.ui";
const coarse = typeof matchMedia === "function" && matchMedia("(pointer:coarse)").matches;
export const ui = (() => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(UI_KEY) || "{}"); } catch {}
  return { lang: "cs", theme: "dark", mail: coarse ? "mailto" : "gmail", ...saved };
})();
export function setUi(patch) {
  Object.assign(ui, patch);
  try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch {}
  applyTheme();
}
export function applyTheme() {
  const dark = ui.theme === "dark" || (ui.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.lang = ui.lang;
}

// ---- language: L("česky", "english") -------------------------------------------------------
export const L = (cs, en) => (ui.lang === "cs" ? cs : en);
export const loc = () => (ui.lang === "cs" ? "cs-CZ" : "en-GB");

// ---- DOM -----------------------------------------------------------------------------------
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  const add = (c) => {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else el.append(c.nodeType ? c : document.createTextNode(String(c)));
  };
  kids.forEach(add);
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---- ids -----------------------------------------------------------------------------------
export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : "id" + Math.random().toString(36).slice(2) + Date.now().toString(36));

// ---- money & numbers -----------------------------------------------------------------------
export const SYM = { CZK: "Kč", EUR: "€", USD: "$", GBP: "£" };
export function money(n, cur = "CZK") {
  const v = Number(n) || 0;
  const whole = Math.abs(v - Math.round(v)) < 0.005;
  const s = new Intl.NumberFormat(loc(), { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(v);
  return s + "\u00a0" + (SYM[cur] || cur);
}
export function sumBy(items, amountOf, curOf) {
  const m = {};
  for (const it of items) { const c = curOf(it) || "CZK"; m[c] = (m[c] || 0) + (amountOf(it) || 0); }
  return m;
}
export function fmtSums(m, primary = "CZK") {
  const keys = Object.keys(m).filter((k) => Math.abs(m[k]) > 0.004);
  if (!keys.length) return money(0, primary);
  keys.sort((a, b) => (a === primary ? -1 : b === primary ? 1 : a.localeCompare(b)));
  return keys.map((k) => money(m[k], k)).join(" · ");
}
export const hours = (min) => {
  const m = Math.round(min || 0);
  return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0");
};

// ---- dates (ISO strings, local time) -------------------------------------------------------
export const iso = (d) => d.toLocaleDateString("sv-SE");
export const today = () => iso(new Date());
export const parse = (s) => new Date(s + "T00:00:00");
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
export function fmtDate(s) {
  if (!s) return "";
  return new Intl.DateTimeFormat(loc(), { day: "numeric", month: "numeric", year: "numeric" }).format(parse(s));
}
export function fmtDateShort(s) {
  if (!s) return "";
  return new Intl.DateTimeFormat(loc(), { day: "numeric", month: "short" }).format(parse(s));
}
export function monthName(y, m, style = "long") {
  return new Intl.DateTimeFormat(loc(), { month: style }).format(new Date(y, m, 1));
}
export const ym = (s) => s.slice(0, 7);
export function relDay(s) {
  if (!s) return "";
  const d = diffDays(s, today());
  if (d === 0) return L("dnes", "today");
  if (d === 1) return L("zítra", "tomorrow");
  if (d === -1) return L("včera", "yesterday");
  return fmtDateShort(s);
}

// ---- misc ----------------------------------------------------------------------------------
export const byName = (a, b) => String(a || "").localeCompare(String(b || ""), loc());
export function download(name, blob) {
  const a = h("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// ask the app to redraw the current page after a change
export const refresh = () => window.dispatchEvent(new Event("ba:refresh"));

// replaceChildren that accepts arrays (and skips null/false)
export const setKids = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((c) => c != null && c !== false));
// plural: cs forms [1, 2-4, 5+], en forms [1, other]
export const plural = (n, cs, en) => (ui.lang === "cs" ? (n === 1 ? cs[0] : n >= 2 && n <= 4 ? cs[1] : cs[2]) : n === 1 ? en[0] : en[1]);
