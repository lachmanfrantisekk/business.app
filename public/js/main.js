import * as S from "./store.js";
import { h, $, L, ui, setUi, applyTheme, today } from "./util.js";
import { icon } from "./icons.js";

import dashboard from "./modules/dashboard.js";
import tasks from "./modules/tasks.js";
import projects from "./modules/projects.js";
import calendar from "./modules/calendar.js";
import time from "./modules/time.js";
import leads from "./modules/leads.js";
import clients from "./modules/clients.js";
import quotes from "./modules/quotes.js";
import invoices from "./modules/invoices.js";
import finance from "./modules/finance.js";
import files from "./modules/files.js";
import templates, { seedTemplates } from "./modules/templates.js";
import notes from "./modules/notes.js";
import settings from "./modules/settings.js";

const MODS = Object.fromEntries([dashboard, tasks, projects, calendar, time, leads, clients, quotes, invoices, finance, files, templates, notes, settings].map((m) => [m.id, m]));
const GROUPS = [
  [null, ["dashboard"]],
  [() => L("Práce", "Work"), ["tasks", "projects", "calendar", "time"]],
  [() => L("Prodej", "Sales"), ["leads", "clients", "quotes", "invoices"]],
  [() => L("Peníze a dokumenty", "Money and documents"), ["finance", "files", "templates", "notes"]],
];
const NEW_ITEMS = ["tasks", "clients", "leads", "invoices", "quotes", "calendar", "notes"];

let current = "dashboard";
let sideEl, pageEl, scrim;

function route() {
  const [, id = "dashboard", ...rest] = location.hash.replace(/^#/, "").split("/");
  return { id: MODS[id] ? id : "dashboard", param: rest.join("/") || null };
}

function counts() {
  const t = today();
  const overdueInv = S.all("invoices").filter((i) => i.status === "sent" && i.due && i.due < t).length;
  const openTasks = S.all("tasks").filter((x) => !x.done && x.due && x.due <= t).length;
  return { tasks: [openTasks, openTasks > 0], invoices: [overdueInv, overdueInv > 0] };
}

function buildShell() {
  const app = $("#app");
  app.replaceChildren();
  scrim = h("div", { class: "scrim", onclick: closeNav });
  const newBtn = h("div", { class: "pop" });
  const newToggle = h("button", { class: "btn new-btn", type: "button", "aria-haspopup": "menu", onclick: (e) => { e.stopPropagation(); toggleNew(newBtn); } },
    icon("plus"), L("Nový záznam", "New"), h("span", { class: "keycap" }, "N"));
  newBtn.append(newToggle);

  const nav = h("div");
  for (const [label, ids] of GROUPS) {
    if (label) nav.append(h("div", { class: "nav-label" }, label()));
    else nav.append(h("div", { style: { height: "24px" } }));
    nav.append(h("nav", { class: "nav" }, ids.map((id) => {
      const m = MODS[id];
      return h("a", { href: "#/" + id, "data-id": id, onclick: closeNav }, icon(m.icon), h("span", null, m.label()), h("span", { class: "count", "data-count": id }));
    })));
  }

  const langSeg = h("div", { class: "seg", role: "group", "aria-label": L("Jazyk", "Language") },
    ["cs", "en"].map((l) => h("button", { type: "button", "aria-pressed": String(ui.lang === l), onclick: () => { setUi({ lang: l }); buildShell(); render(); } }, l.toUpperCase())));
  const themeSeg = h("div", { class: "seg", role: "group", "aria-label": L("Motiv", "Theme") },
    [["dark", "moon", L("Tmavý", "Dark")], ["light", "sun", L("Světlý", "Light")]].map(([t, ic, lab]) =>
      h("button", { type: "button", title: lab, "aria-label": lab, "aria-pressed": String(ui.theme === t || (ui.theme === "system" && document.documentElement.dataset.theme === t)), onclick: () => { setUi({ theme: t }); buildShell(); render(); } }, icon(ic))));

  sideEl = h("aside", { class: "side", id: "side" },
    h("a", { class: "brand", href: "#/dashboard", "aria-label": "business.app" }, "business", h("i", null, "."), "app"),
    newBtn,
    nav,
    h("div", { class: "side-foot" },
      h("nav", { class: "nav" }, h("a", { href: "#/settings", "data-id": "settings", onclick: closeNav }, icon("settings"), h("span", null, MODS.settings.label()))),
      h("div", { class: "side-tools" }, langSeg, themeSeg)));

  pageEl = h("div", { class: "page", id: "view" });
  const topbar = h("div", { class: "topbar" },
    h("button", { class: "btn ghost icon menu-btn", type: "button", "aria-label": L("Menu", "Menu"), onclick: openNav }, icon("menu")),
    h("a", { class: "brand", href: "#/dashboard" }, "business", h("i", null, "."), "app"));
  app.append(sideEl, scrim, h("div", { class: "main" }, topbar, h("main", null, pageEl)));
  paintNav();
}

function paintNav() {
  const c = counts();
  for (const a of sideEl.querySelectorAll("a[data-id]")) {
    if (a.dataset.id === current) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  for (const el of sideEl.querySelectorAll("[data-count]")) {
    const v = c[el.dataset.count];
    el.textContent = v && v[0] ? v[0] : "";
    el.classList.toggle("hot", !!(v && v[1]));
  }
}

const openNav = () => { sideEl.classList.add("open"); scrim.classList.add("open"); };
function closeNav() { sideEl.classList.remove("open"); scrim.classList.remove("open"); }

function toggleNew(host) {
  const existing = host.querySelector(".menu");
  if (existing) { existing.remove(); return; }
  const menu = h("div", { class: "menu", role: "menu" }, NEW_ITEMS.map((id) => {
    const m = MODS[id];
    return h("button", { type: "button", role: "menuitem", onclick: () => { menu.remove(); m.create(); } }, icon(m.icon), m.newLabel());
  }));
  host.append(menu);
  const off = (e) => { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener("click", off); } };
  setTimeout(() => document.addEventListener("click", off), 0);
}

function render() {
  const { id, param } = route();
  current = id;
  document.title = MODS[id].label() + " · business.app";
  pageEl.replaceChildren();
  MODS[id].render(pageEl, param);
  paintNav();
}

let raf;
function softRender(force) {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const a = document.activeElement;
    const typing = a && pageEl.contains(a) && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !["checkbox", "radio", "button"].includes(a.type)) || a.tagName === "SELECT");
    if (typing && force !== true) { paintNav(); return; }
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  });
}

window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__install = e; window.dispatchEvent(new Event("ba:refresh")); });
window.addEventListener("appinstalled", () => { window.__install = null; });

async function boot() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  applyTheme();
  await S.load();
  seedTemplates();
  buildShell();
  render();
  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  window.addEventListener("ba:refresh", () => softRender(true));
  S.subscribe((reason) => { if (reason === "sync") softRender(false); else paintNav(); });
  window.addEventListener("keydown", (e) => {
    const a = document.activeElement;
    if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !document.querySelector("dialog[open]")) {
      e.preventDefault();
      toggleNew(sideEl.querySelector(".pop"));
    }
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (ui.theme === "system") { applyTheme(); buildShell(); render(); } });
  window.addEventListener("pagehide", () => { S.flush().catch(() => {}); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && S.syncConfig().token) S.sync().catch(() => {});
  });
  if (S.syncConfig().token) S.sync().catch(() => {});
}
boot();
