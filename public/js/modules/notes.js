import { setKids, h, L, byName, debounce, refresh, fmtDate } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, empty, confirmBox } from "../ui.js";

let selected = null;
let query = "";

function create() {
  const n = S.put("notes", { title: "", body: "", pinned: false });
  selected = n.id;
  location.hash = "#/notes";
  refresh();
}

export default {
  id: "notes", icon: "notebook-pen",
  label: () => L("Poznámky", "Notes"),
  newLabel: () => L("Nová poznámka", "New note"),
  create,
  render(view) {
    const all = S.all("notes");
    view.append(pageHead(L("Poznámky", "Notes"), L(`${all.length} celkem`, `${all.length} total`),
      h("button", { class: "btn primary", type: "button", onclick: create }, icon("plus"), L("Nová poznámka", "New note"))));
    if (!all.length) { view.append(h("div", { class: "card" }, empty(L("Zatím žádné poznámky.", "No notes yet."), h("button", { class: "btn primary", type: "button", onclick: create }, L("Napsat první", "Write the first one"))))); return; }
    if (!selected || !S.get("notes", selected)) selected = null;

    const q = h("input", { class: "in", type: "search", placeholder: L("Hledat", "Search"), "aria-label": L("Hledat", "Search"), value: query });
    const listEl = h("div", { class: "card flush" });
    const editor = h("div", { class: "card note-ed" });
    const titleOf = (n) => n.title || (n.body || "").split("\n")[0].slice(0, 60) || L("Bez názvu", "Untitled");

    const paintList = () => {
      const s = query.toLowerCase();
      const rows = all.filter((n) => !s || (n.title + " " + n.body).toLowerCase().includes(s)).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.u - a.u);
      if (!selected && rows[0]) selected = rows[0].id;
      setKids(listEl, rows.length ? rows.map((n) => h("div", { class: "item click", "data-id": n.id, style: n.id === selected ? { background: "var(--raised)" } : null, onclick: () => { selected = n.id; paintList(); paintEditor(); } },
        h("span", { class: "grow" }, h("div", { class: "t" }, titleOf(n)), h("div", { class: "s" }, fmtDate(new Date(n.u).toLocaleDateString("sv-SE")))), n.pinned ? icon("archive", 14) : null)) : empty(L("Nic nenalezeno.", "Nothing found.")));
    };
    const paintEditor = () => {
      const n = S.get("notes", selected);
      if (!n) { editor.replaceChildren(empty(L("Vyber poznámku vlevo.", "Pick a note on the left."))); return; }
      const draft = { ...n };
      const save = debounce(() => S.put("notes", { ...draft }), 400);
      const title = h("input", { class: "in title", placeholder: L("Název", "Title"), value: n.title || "" });
      const body = h("textarea", { class: "in", placeholder: L("Piš sem…", "Write here…") }); body.value = n.body || "";
      const live = () => { const li = listEl.querySelector(`[data-id="${n.id}"] .t`); if (li) li.textContent = titleOf(draft); };
      title.addEventListener("input", () => { draft.title = title.value; live(); save(); });
      body.addEventListener("input", () => { draft.body = body.value; live(); save(); });
      const clientSel = h("select", { class: "in", style: { maxWidth: "240px" }, "aria-label": L("Klient", "Client") }, h("option", { value: "" }, L("Bez klienta", "No client")), S.all("clients").sort((a, b) => byName(a.name, b.name)).map((c) => h("option", { value: c.id }, c.name)));
      clientSel.value = n.clientId || "";
      clientSel.addEventListener("input", () => { draft.clientId = clientSel.value; save(); });
      setKids(editor, title, body,
        h("div", { class: "row-gap", style: { justifyContent: "space-between" } }, clientSel,
          h("div", { class: "row-gap" },
            h("button", { class: "btn", type: "button", onclick: () => { S.put("notes", { ...draft, pinned: !n.pinned }); refresh(); } }, icon("archive"), n.pinned ? L("Odepnout", "Unpin") : L("Připnout", "Pin")),
            h("button", { class: "btn danger", type: "button", onclick: async () => { if (await confirmBox(L("Poznámku smazat?", "Delete this note?"))) { S.del("notes", n.id); selected = null; refresh(); } } }, icon("trash-2"), L("Smazat", "Delete")))));
    };
    q.addEventListener("input", () => { query = q.value; paintList(); });
    view.append(h("div", { class: "notes" }, h("div", { class: "stack", style: { gap: "12px" } }, q, listEl), editor));
    paintList(); paintEditor();
  },
};
