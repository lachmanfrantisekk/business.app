import { setKids, h, L, money, sumBy, fmtSums, fmtDate, hours, byName, today, refresh } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, empty, chips, aresButton, toast } from "../ui.js";
import { emailDialog } from "./templates.js";

let filter = "all";
const STATUS = () => [["active", L("Aktivní", "Active")], ["prospect", L("Zájemce", "Prospect")], ["past", L("Bývalý", "Past")]];
const statusLabel = (s) => (STATUS().find((x) => x[0] === s) || [0, "—"])[1];

export function editClient(c = {}, after) {
  let F;
  F = formDialog({
    title: c.id ? L("Klient", "Client") : L("Nový klient", "New client"),
    values: { country: "CZ", status: "active", ...c },
    fields: [
      { k: "ico", label: L("IČO", "Company ID (IČO)"), inputmode: "numeric" },
      { k: "name", label: L("Název / jméno", "Name"), required: true },
      { k: "contact", label: L("Kontaktní osoba", "Contact person") },
      { k: "status", label: L("Stav", "Status"), type: "select", options: STATUS() },
      { k: "email", label: "Email", type: "email" },
      { k: "phone", label: L("Telefon", "Phone"), type: "tel" },
      { k: "street", label: L("Ulice a č.p.", "Street") },
      { k: "city", label: L("Město", "City") },
      { k: "zip", label: L("PSČ", "ZIP") },
      { k: "country", label: L("Stát (kód)", "Country (code)") },
      { k: "dic", label: L("DIČ", "VAT ID") },
      { k: "web", label: L("Web", "Website") },
      { k: "note", label: L("Poznámka", "Notes"), type: "textarea", full: true },
    ],
    extra: [aresButton(() => F.inputs)],
    onSave: (v) => { const r = S.put("clients", { ...c, ...v }); refresh(); if (after) after(r); },
    onDelete: c.id ? () => { S.del("clients", c.id); location.hash = "#/clients"; refresh(); } : undefined,
  });
}

function clientStats(c) {
  const inv = S.all("invoices").filter((i) => i.clientId === c.id);
  const total = (i) => (i.items || []).reduce((a, x) => a + (x.qty || 0) * (x.price || 0), 0);
  const billed = sumBy(inv.filter((i) => i.status === "paid"), total, (i) => i.currency);
  const unpaid = sumBy(inv.filter((i) => i.status === "sent"), total, (i) => i.currency);
  const min = S.all("time").filter((t) => t.clientId === c.id || (t.projectId && (S.get("projects", t.projectId) || {}).clientId === c.id)).reduce((a, t) => a + (t.minutes || 0), 0);
  return { billed, unpaid, min, inv };
}

function detail(view, id) {
  const c = S.get("clients", id);
  if (!c) { location.hash = "#/clients"; return; }
  const st = clientStats(c);
  view.append(pageHead(c.name, [c.contact, statusLabel(c.status)].filter(Boolean).join(" · "),
    h("a", { class: "btn ghost", href: "#/clients" }, icon("chevron-left"), L("Klienti", "Clients")),
    c.email ? h("button", { class: "btn", type: "button", onclick: () => emailDialog({ client: c }) }, icon("mail"), L("Napsat email", "Write email")) : null,
    h("a", { class: "btn", href: "#/invoices/new?client=" + c.id }, icon("receipt"), L("Nová faktura", "New invoice")),
    h("button", { class: "btn primary", type: "button", onclick: () => editClient(c) }, icon("pencil"), L("Upravit", "Edit"))));

  view.append(h("div", { class: "grid g3", style: { marginBottom: "16px" } },
    h("div", { class: "card stat" }, h("div", { class: "l" }, L("Zaplaceno celkem", "Paid in total")), h("div", { class: "v" }, fmtSums(st.billed))),
    h("div", { class: "card stat" }, h("div", { class: "l" }, st.unpaid && Object.values(st.unpaid).some((v) => v > 0) ? h("span", { class: "dot" }) : null, L("Čeká na zaplacení", "Waiting for payment")), h("div", { class: "v" }, fmtSums(st.unpaid))),
    h("div", { class: "card stat" }, h("div", { class: "l" }, L("Odpracováno", "Time logged")), h("div", { class: "v" }, hours(st.min) + " h"))));

  const rows = [[L("IČO", "IČO"), c.ico], [L("DIČ", "VAT ID"), c.dic], [L("Adresa", "Address"), [c.street, [c.zip, c.city].filter(Boolean).join(" "), c.country].filter(Boolean).join(", ")],
    ["Email", c.email && h("a", { href: "mailto:" + c.email }, c.email)], [L("Telefon", "Phone"), c.phone && h("a", { href: "tel:" + c.phone }, c.phone)],
    [L("Web", "Website"), c.web && h("a", { href: /^https?:/.test(c.web) ? c.web : "https://" + c.web, target: "_blank", rel: "noopener" }, c.web)], [L("Poznámka", "Notes"), c.note]].filter(([, v]) => v);
  const info = h("div", { class: "card" }, h("div", { class: "card-head" }, h("h2", null, L("Údaje", "Details"))),
    rows.length ? h("dl", { class: "kv", style: { margin: 0 } }, rows.map(([k, v]) => [h("dt", null, k), h("dd", null, v)])) : h("p", { class: "muted" }, L("Zatím žádné údaje.", "No details yet.")));

  const invList = h("div", { class: "card flush" }, h("div", { style: { padding: "20px 20px 0" } }, h("div", { class: "card-head" }, h("h2", null, L("Faktury", "Invoices")))),
    st.inv.length ? h("div", { class: "list" }, st.inv.sort((a, b) => String(b.issued).localeCompare(String(a.issued))).map((i) =>
      h("a", { class: "item", href: "#/invoices/" + i.id }, h("span", { class: "mono" }, i.number), h("span", { class: "grow s" }, fmtDate(i.issued)),
        h("span", { class: "amt num" }, money((i.items || []).reduce((a, x) => a + x.qty * x.price, 0), i.currency))))) : empty(L("Žádné faktury.", "No invoices.")));

  const projs = S.all("projects").filter((p) => p.clientId === c.id);
  const projList = h("div", { class: "card flush" }, h("div", { style: { padding: "20px 20px 0" } }, h("div", { class: "card-head" }, h("h2", null, L("Projekty", "Projects")))),
    projs.length ? h("div", { class: "list" }, projs.map((p) => h("a", { class: "item", href: "#/projects/" + p.id }, h("span", { class: "grow t" }, p.name), p.deadline ? h("span", { class: "mono muted" }, fmtDate(p.deadline)) : null))) : empty(L("Žádné projekty.", "No projects.")));

  view.append(h("div", { class: "grid g2" }, info, h("div", { class: "stack" }, invList, projList)));
}

export default {
  id: "clients", icon: "users",
  label: () => L("Klienti", "Clients"),
  newLabel: () => L("Nový klient", "New client"),
  create: () => editClient(),
  render(view, param) {
    if (param) return detail(view, param);
    const all = S.all("clients");
    view.append(pageHead(L("Klienti", "Clients"), L(`${all.length} celkem`, `${all.length} total`),
      h("button", { class: "btn primary", type: "button", onclick: () => editClient() }, icon("plus"), L("Nový klient", "New client"))));
    if (!all.length) { view.append(h("div", { class: "card" }, empty(L("Zatím žádní klienti.", "No clients yet."), h("button", { class: "btn primary", type: "button", onclick: () => editClient() }, L("Přidat klienta", "Add a client"))))); return; }
    const q = h("input", { class: "in", type: "search", placeholder: L("Hledat", "Search"), "aria-label": L("Hledat", "Search"), style: { maxWidth: "280px" } });
    const listEl = h("div", { class: "card flush" });
    const paint = () => {
      const s = q.value.toLowerCase();
      const rows = all.filter((c) => (filter === "all" || c.status === filter) && (!s || [c.name, c.contact, c.email, c.ico, c.city].join(" ").toLowerCase().includes(s))).sort((a, b) => byName(a.name, b.name));
      setKids(listEl, h("div", { class: "item thead" }, h("span", { class: "grow" }, L("Název", "Name")), h("span", { class: "hide-sm", style: { width: "120px" } }, L("IČO", "IČO")), h("span", { class: "hide-sm", style: { width: "200px" } }, "Email"), h("span", { style: { width: "80px" } }, L("Stav", "Status"))),
        rows.length ? rows.map((c) => h("a", { class: "item", href: "#/clients/" + c.id },
          h("span", { class: "grow" }, h("div", { class: "t" }, c.name), h("div", { class: "s" }, [c.contact, c.city].filter(Boolean).join(" · "))),
          h("span", { class: "hide-sm mono muted", style: { width: "120px" } }, c.ico || "—"),
          h("span", { class: "hide-sm s", style: { width: "200px" } }, c.email || "—"),
          h("span", { style: { width: "80px" } }, h("span", { class: "tag" }, statusLabel(c.status))))) : empty(L("Nic nenalezeno.", "Nothing found.")));
    };
    q.addEventListener("input", paint);
    view.append(h("div", { class: "row-gap", style: { justifyContent: "space-between", marginBottom: "16px" } },
      chips([["all", L("Všichni", "All")], ...STATUS()], filter, (v) => { filter = v; refresh(); }), q), listEl);
    paint();
  },
};
