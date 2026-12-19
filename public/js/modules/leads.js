import { h, L, today, relDay, refresh } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, toast, iconBtn } from "../ui.js";
import { emailDialog } from "./templates.js";

export const STAGES = () => [
  ["new", L("Nový", "New")], ["contacted", L("Osloveno", "Contacted")], ["replied", L("Odpověděl", "Replied")],
  ["meeting", L("Schůzka", "Meeting")], ["proposal", L("Nabídka", "Proposal")], ["won", L("Získáno", "Won")], ["lost", L("Ztraceno", "Lost")],
];

function convert(l) {
  const c = S.put("clients", { name: l.name, contact: l.contact, email: l.email, phone: l.phone, web: l.web, city: l.city, status: "active", country: "CZ", note: l.note || "" });
  S.put("leads", { ...l, clientId: c.id, status: "won" });
  toast(L("Klient vytvořen", "Client created"));
  refresh();
}

export function editLead(l = {}) {
  formDialog({
    title: l.id ? L("Zájemce", "Lead") : L("Nový zájemce", "New lead"),
    values: { status: "new", ...l },
    fields: [
      { k: "name", label: L("Firma / projekt", "Business"), required: true },
      { k: "contact", label: L("Kontaktní osoba", "Contact person") },
      { k: "email", label: "Email", type: "email" },
      { k: "phone", label: L("Telefon", "Phone"), type: "tel" },
      { k: "web", label: L("Web", "Website") },
      { k: "city", label: L("Město", "City") },
      { k: "status", label: L("Fáze", "Stage"), type: "select", options: STAGES() },
      { k: "followUp", label: L("Další kontakt", "Follow up on"), type: "date" },
      { k: "source", label: L("Odkud", "Source"), placeholder: L("doporučení, Google Maps…", "referral, Google Maps…") },
      { k: "note", label: L("Poznámka", "Notes"), type: "textarea", full: true },
    ],
    extra: l.id && !l.clientId ? [h("button", { class: "btn", type: "button", onclick: () => { convert(l); document.querySelector("dialog[open]")?.close(); } }, icon("users"), L("Udělat z něj klienta", "Convert to client"))] : [],
    onSave: (v) => { S.put("leads", { ...l, ...v }); refresh(); },
    onDelete: l.id ? () => { S.del("leads", l.id); refresh(); } : undefined,
  });
}

function card(l) {
  const stages = STAGES().map((s) => s[0]);
  const i = stages.indexOf(l.status);
  const over = l.followUp && l.followUp <= today() && !["won", "lost"].includes(l.status);
  const el = h("div", { class: "lead", draggable: "true", "data-id": l.id, ondragstart: (e) => { e.dataTransfer.setData("text/plain", l.id); e.dataTransfer.effectAllowed = "move"; } },
    h("div", { class: "n" }, l.name),
    h("div", { class: "m" }, [l.contact, l.city].filter(Boolean).join(" · ") || "—"),
    l.followUp ? h("div", { class: "m row-gap", style: { gap: "6px", marginTop: "8px" } }, over ? h("span", { class: "dot" }) : null, L("Ozvat se ", "Follow up ") + relDay(l.followUp)) : null,
    h("div", { class: "f" },
      l.email ? iconBtn("mail", L("Napsat email", "Write email"), () => emailDialog({ lead: l })) : null,
      i < stages.length - 2 ? iconBtn("chevron-right", L("Posunout dál", "Move forward"), () => { S.put("leads", { ...l, status: stages[i + 1] }); refresh(); }) : null,
      l.status === "won" && !l.clientId ? iconBtn("users", L("Udělat z něj klienta", "Convert to client"), () => convert(l)) : null,
      h("span", { style: { flex: 1 } }),
      iconBtn("pencil", L("Upravit", "Edit"), () => editLead(l))));
  return el;
}

export default {
  id: "leads", icon: "columns-3",
  label: () => L("Zájemci", "Leads"),
  newLabel: () => L("Nový zájemce", "New lead"),
  create: () => editLead(),
  render(view) {
    const all = S.all("leads");
    const active = all.filter((l) => !["won", "lost"].includes(l.status)).length;
    view.append(pageHead(L("Zájemci", "Leads"), L(`${active} v běhu`, `${active} in progress`),
      h("button", { class: "btn primary", type: "button", onclick: () => editLead() }, icon("plus"), L("Nový zájemce", "New lead"))));
    const board = h("div", { class: "board" });
    for (const [key, label] of STAGES()) {
      const items = all.filter((l) => l.status === key).sort((a, b) => String(a.followUp || "9999").localeCompare(String(b.followUp || "9999")));
      const col = h("div", { class: "col",
        ondragover: (e) => { e.preventDefault(); col.classList.add("over"); },
        ondragleave: () => col.classList.remove("over"),
        ondrop: (e) => {
          e.preventDefault(); col.classList.remove("over");
          const l = S.get("leads", e.dataTransfer.getData("text/plain"));
          if (l && l.status !== key) { S.put("leads", { ...l, status: key }); refresh(); }
        } },
        h("h3", null, h("span", null, label), h("span", { class: "mono muted" }, items.length)),
        items.map(card));
      board.append(col);
    }
    view.append(board);
  },
};
