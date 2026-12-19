import { h, L, money, fmtDate, hours, byName, refresh, relDay, today } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, empty, chips } from "../ui.js";
import { editTask } from "./tasks.js";

let filter = "active";
const STATUS = () => [["planned", L("Plánovaný", "Planned")], ["active", L("Běží", "Active")], ["paused", L("Pozastavený", "Paused")], ["done", L("Hotový", "Done")]];
const sLabel = (s) => (STATUS().find((x) => x[0] === s) || [0, s])[1];
const invTotal = (i) => (i.items || []).reduce((a, x) => a + (x.qty || 0) * (x.price || 0), 0);

export function editProject(p = {}) {
  formDialog({
    title: p.id ? L("Projekt", "Project") : L("Nový projekt", "New project"),
    values: { status: "active", pricing: "fixed", currency: S.settings().currency, ...p },
    fields: [
      { k: "name", label: L("Název", "Name"), required: true, full: true },
      { k: "clientId", label: L("Klient", "Client"), type: "client" },
      { k: "status", label: L("Stav", "Status"), type: "select", options: STATUS() },
      { k: "start", label: L("Začátek", "Start"), type: "date" },
      { k: "deadline", label: L("Termín", "Deadline"), type: "date" },
      { k: "pricing", label: L("Cena", "Pricing"), type: "select", options: [["fixed", L("Pevná cena", "Fixed price")], ["hourly", L("Hodinová sazba", "Hourly rate")]] },
      { k: "price", label: L("Částka (cena nebo sazba)", "Amount (price or rate)"), type: "number" },
      { k: "currency", label: L("Měna", "Currency"), type: "select", options: [["CZK", "CZK"], ["EUR", "EUR"], ["USD", "USD"]] },
      { k: "url", label: L("Web projektu", "Project website") },
      { k: "repo", label: "Repo (GitHub)" },
      { k: "notes", label: L("Poznámky", "Notes"), type: "textarea", full: true },
    ],
    onSave: (v) => { S.put("projects", { ...p, ...v }); refresh(); },
    onDelete: p.id ? () => { S.del("projects", p.id); location.hash = "#/projects"; refresh(); } : undefined,
  });
}

function projectNumbers(p) {
  const min = S.all("time").filter((t) => t.projectId === p.id).reduce((a, t) => a + (t.minutes || 0), 0);
  const inv = S.all("invoices").filter((i) => i.projectId === p.id && i.status !== "void" && i.status !== "draft");
  const billed = inv.reduce((a, i) => a + invTotal(i), 0);
  return { min, billed, inv };
}

function detail(view, id) {
  const p = S.get("projects", id);
  if (!p) { location.hash = "#/projects"; return; }
  const c = p.clientId && S.get("clients", p.clientId);
  const n = projectNumbers(p);
  view.append(pageHead(p.name, [c && c.name, sLabel(p.status)].filter(Boolean).join(" · "),
    h("a", { class: "btn ghost", href: "#/projects" }, icon("chevron-left"), L("Projekty", "Projects")),
    p.url ? h("a", { class: "btn", href: /^https?:/.test(p.url) ? p.url : "https://" + p.url, target: "_blank", rel: "noopener" }, icon("external-link"), L("Otevřít web", "Open site")) : null,
    h("button", { class: "btn primary", type: "button", onclick: () => editProject(p) }, icon("pencil"), L("Upravit", "Edit"))));
  const remaining = p.pricing === "fixed" && p.price ? p.price - n.billed : null;
  view.append(h("div", { class: "grid g3", style: { marginBottom: "16px" } },
    h("div", { class: "card stat" }, h("div", { class: "l" }, L("Odpracováno", "Time logged")), h("div", { class: "v" }, hours(n.min) + " h"),
      p.pricing === "hourly" && p.price ? h("div", { class: "d" }, money(p.price, p.currency) + " / h") : null),
    h("div", { class: "card stat" }, h("div", { class: "l" }, L("Vyfakturováno", "Invoiced")), h("div", { class: "v" }, money(n.billed, p.currency)),
      p.pricing === "fixed" && p.price ? h("div", { class: "d" }, L("z ", "of ") + money(p.price, p.currency)) : null),
    h("div", { class: "card stat" }, h("div", { class: "l" }, p.deadline && p.deadline < today() && p.status !== "done" ? h("span", { class: "dot" }) : null, L("Termín", "Deadline")), h("div", { class: "v" }, p.deadline ? fmtDate(p.deadline) : "—"),
      remaining != null ? h("div", { class: "d" }, L("zbývá vyfakturovat ", "left to invoice ") + money(Math.max(0, remaining), p.currency)) : null)));

  const tasks = S.all("tasks").filter((t) => t.projectId === p.id).sort((a, b) => a.done - b.done || String(a.due || "9").localeCompare(String(b.due || "9")));
  const tcard = h("div", { class: "card flush" },
    h("div", { style: { padding: "20px 20px 0" } }, h("div", { class: "card-head" }, h("h2", null, L("Úkoly", "Tasks")),
      h("button", { class: "btn sm", type: "button", onclick: () => editTask({ projectId: p.id }) }, icon("plus"), L("Přidat", "Add")))),
    tasks.length ? h("div", { class: "list" }, tasks.map((t) => h("div", { class: "item click", onclick: () => editTask(t) },
      h("span", { class: "grow t", style: t.done ? { textDecoration: "line-through", color: "var(--text-3)" } : null }, t.title), t.due ? h("span", { class: "mono muted" }, relDay(t.due)) : null))) : empty(L("Žádné úkoly.", "No tasks.")));
  const entries = S.all("time").filter((t) => t.projectId === p.id).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 8);
  const ecard = h("div", { class: "card flush" }, h("div", { style: { padding: "20px 20px 0" } }, h("div", { class: "card-head" }, h("h2", null, L("Poslední čas", "Recent time")))),
    entries.length ? h("div", { class: "list" }, entries.map((t) => h("div", { class: "item" }, h("span", { class: "mono muted", style: { width: "64px" } }, fmtDate(t.date)), h("span", { class: "grow t" }, t.note || "—"), h("span", { class: "mono" }, hours(t.minutes))))) : empty(L("Zatím nic zapsáno.", "Nothing logged yet.")));
  const notes = p.notes || p.repo ? h("div", { class: "card" }, h("div", { class: "card-head" }, h("h2", null, L("Poznámky", "Notes"))),
    p.repo ? h("p", { class: "mono muted", style: { marginBottom: "8px" } }, p.repo) : null, p.notes ? h("p", { style: { whiteSpace: "pre-wrap" } }, p.notes) : null) : null;
  view.append(h("div", { class: "grid g2" }, tcard, h("div", { class: "stack" }, ecard, notes)));
}

export default {
  id: "projects", icon: "folder-kanban",
  label: () => L("Projekty", "Projects"),
  newLabel: () => L("Nový projekt", "New project"),
  create: () => editProject(),
  render(view, param) {
    if (param) return detail(view, param);
    const all = S.all("projects");
    view.append(pageHead(L("Projekty", "Projects"), L(`${all.filter((p) => p.status === "active").length} běží`, `${all.filter((p) => p.status === "active").length} active`),
      h("button", { class: "btn primary", type: "button", onclick: () => editProject() }, icon("plus"), L("Nový projekt", "New project"))));
    if (!all.length) { view.append(h("div", { class: "card" }, empty(L("Zatím žádné projekty.", "No projects yet."), h("button", { class: "btn primary", type: "button", onclick: () => editProject() }, L("Přidat projekt", "Add a project"))))); return; }
    const rows = all.filter((p) => filter === "all" || p.status === filter).sort((a, b) => byName(a.name, b.name));
    view.append(h("div", { style: { marginBottom: "16px" } }, chips([["active", L("Běží", "Active")], ["planned", L("Plánované", "Planned")], ["done", L("Hotové", "Done")], ["all", L("Vše", "All")]], filter, (v) => { filter = v; refresh(); })));
    view.append(h("div", { class: "card flush" }, rows.length ? rows.map((p) => {
      const c = p.clientId && S.get("clients", p.clientId);
      const n = projectNumbers(p);
      const late = p.deadline && p.deadline < today() && p.status !== "done";
      return h("a", { class: "item", href: "#/projects/" + p.id },
        h("span", { class: "grow" }, h("div", { class: "t" }, p.name), h("div", { class: "s" }, c ? c.name : L("bez klienta", "no client"))),
        h("span", { class: "hide-sm mono muted", style: { width: "72px", textAlign: "right" } }, hours(n.min) + " h"),
        h("span", { class: "mono", style: { width: "120px", display: "flex", gap: "6px", alignItems: "center", justifyContent: "flex-end" } }, late ? h("span", { class: "dot" }) : null, p.deadline ? fmtDate(p.deadline) : "—"),
        h("span", { class: "hide-sm", style: { width: "96px" } }, h("span", { class: "tag" }, sLabel(p.status))));
    }) : empty(L("V tomto filtru nic není.", "Nothing in this filter."))));
  },
};
