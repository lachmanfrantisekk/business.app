import { h, L, today, relDay, byName, refresh } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, empty, chips } from "../ui.js";

let filter = "open";
let listSel = "*";
let refocus = false;
const general = () => L("Obecné", "General");

export function editTask(t = {}) {
  const lists = [...new Set(S.all("tasks").map((x) => x.list).filter(Boolean))];
  formDialog({
    title: t.id ? L("Úkol", "Task") : L("Nový úkol", "New task"),
    values: t,
    fields: [
      { k: "title", label: L("Název", "Title"), required: true, full: true },
      { k: "list", label: L("Seznam", "List"), placeholder: lists[0] || general() },
      { k: "due", label: L("Termín", "Due"), type: "date" },
      { k: "prio", label: L("Priorita", "Priority"), type: "select", options: [["", L("Běžná", "Normal")], ["high", L("Vysoká", "High")]] },
      { k: "projectId", label: L("Projekt", "Project"), type: "project" },
      { k: "notes", label: L("Poznámka", "Notes"), type: "textarea", full: true },
    ],
    onSave: (v) => { S.put("tasks", { ...t, ...v }); refresh(); },
    onDelete: t.id ? () => { S.del("tasks", t.id); refresh(); } : undefined,
  });
}

function toggle(t) { S.put("tasks", { ...t, done: !t.done, doneAt: t.done ? null : today() }); refresh(); }

function row(t) {
  const over = !t.done && t.due && t.due < today();
  const proj = t.projectId && S.get("projects", t.projectId);
  return h("div", { class: "task" + (t.done ? " done" : "") },
    h("input", { type: "checkbox", checked: t.done, "aria-label": L("Hotovo", "Done"), onchange: () => toggle(t) }),
    h("div", { class: "title", onclick: () => editTask(t) }, t.title),
    proj ? h("span", { class: "tag hide-sm" }, proj.name) : null,
    t.prio === "high" && !t.done ? h("span", { class: "tag hot" }, L("Vysoká", "High")) : null,
    t.due ? h("span", { class: "when" + (over ? " over" : "") }, over ? h("span", { class: "dot" }) : null, relDay(t.due)) : null);
}

export default {
  id: "tasks", icon: "square-check-big",
  label: () => L("Úkoly", "Tasks"),
  newLabel: () => L("Nový úkol", "New task"),
  create: () => editTask(),
  render(view) {
    const all = S.all("tasks");
    const lists = [...new Set(all.map((t) => t.list || ""))].sort(byName);
    const open = all.filter((t) => !t.done).length;
    const view1 = h("div");
    view.append(pageHead(L("Úkoly", "Tasks"), L(`${open} otevřených`, `${open} open`),
      h("button", { class: "btn primary", type: "button", onclick: () => editTask() }, icon("plus"), L("Nový úkol", "New task"))));

    const title = h("input", { class: "in", placeholder: L("Přidat úkol a Enter", "Add a task and press Enter"), "aria-label": L("Nový úkol", "New task") });
    const due = h("input", { class: "in", type: "date", style: { width: "160px" }, "aria-label": L("Termín", "Due") });
    const quick = h("form", { class: "quick", onsubmit: (e) => {
      e.preventDefault();
      if (!title.value.trim()) return;
      S.put("tasks", { title: title.value.trim(), due: due.value || "", list: listSel !== "*" ? listSel : "" });
      title.value = ""; due.value = ""; refocus = true; refresh();
    } }, title, due, h("button", { class: "btn", type: "submit" }, icon("plus"), h("span", { class: "hide-sm" }, L("Přidat", "Add"))));
    view.append(quick);
    if (refocus) { refocus = false; requestAnimationFrame(() => title.focus()); }

    const bar = h("div", { class: "row-gap", style: { justifyContent: "space-between", marginBottom: "16px" } },
      chips([["open", L("Otevřené", "Open")], ["done", L("Hotové", "Done")], ["all", L("Vše", "All")]], filter, (v) => { filter = v; refresh(); }),
      lists.length > 1 || (lists.length === 1 && lists[0] !== "")
        ? chips([["*", L("Všechny seznamy", "All lists")], ...lists.map((l) => [l, l || general()])], listSel, (v) => { listSel = v; refresh(); })
        : null);
    view.append(bar);

    let shown = all.filter((t) => (filter === "all" ? true : filter === "done" ? t.done : !t.done));
    if (listSel !== "*") shown = shown.filter((t) => (t.list || "") === listSel);
    if (!shown.length) {
      view.append(h("div", { class: "card" }, empty(filter === "done" ? L("Zatím nic hotového.", "Nothing done yet.") : L("Žádné úkoly. Přidej první nahoře.", "No tasks. Add the first one above."))));
      return;
    }
    const groups = {};
    for (const t of shown) (groups[t.list || ""] ||= []).push(t);
    const card = h("div", { class: "card flush" });
    const names = Object.keys(groups).sort(byName);
    for (const n of names) {
      const items = groups[n].sort((a, b) => (a.done - b.done) || String(a.due || "9999").localeCompare(String(b.due || "9999")) || (b.u - a.u));
      if (names.length > 1 || n) card.append(h("div", { class: "group-title" }, `${n || general()} · ${items.length}`));
      items.forEach((t) => card.append(row(t)));
    }
    view.append(card);
  },
};
