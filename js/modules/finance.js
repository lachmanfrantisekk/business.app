import { plural, h, L, money, sumBy, fmtSums, fmtDate, today, byName, refresh, download } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, empty, chips } from "../ui.js";
import { total } from "./docs.js";

let year = new Date().getFullYear();
let kindFilter = "all";

const EXP_CATS = () => [["hosting", L("Hosting a domény", "Hosting and domains")], ["software", L("Software a služby", "Software and services")], ["equipment", L("Vybavení", "Equipment")], ["tax", L("Daně a pojištění", "Taxes and insurance")], ["marketing", L("Marketing", "Marketing")], ["other", L("Ostatní", "Other")]];
const INC_CATS = () => [["web", L("Web", "Website")], ["app", L("Aplikace", "Web app")], ["maintenance", L("Správa a údržba", "Maintenance")], ["other", L("Ostatní", "Other")]];
const catLabel = (type, k) => ((type === "income" ? INC_CATS() : EXP_CATS()).find((x) => x[0] === k) || [0, k || "—"])[1];

export function incomeItems() {
  const inv = S.all("invoices").filter((i) => i.status === "paid").map((i) => ({ date: i.paidAt || i.issued, amount: total(i), cur: i.currency || "CZK", label: i.number, src: "invoice", id: i.id, clientId: i.clientId, type: "income", category: "" }));
  const man = S.all("transactions").filter((t) => t.type === "income").map((t) => ({ date: t.date, amount: t.amount || 0, cur: t.currency || "CZK", label: t.description, src: "manual", id: t.id, clientId: t.clientId, type: "income", category: t.category, raw: t }));
  return [...inv, ...man];
}
export function expenseItems() {
  return S.all("transactions").filter((t) => t.type === "expense").map((t) => ({ date: t.date, amount: t.amount || 0, cur: t.currency || "CZK", label: t.description, src: "manual", id: t.id, clientId: t.clientId, type: "expense", category: t.category, raw: t }));
}

export function editTx(t = {}) {
  let F;
  F = formDialog({
    title: t.id ? L("Platba", "Payment") : L("Nová platba", "New payment"),
    values: { type: "expense", date: today(), currency: S.settings().currency, ...t },
    fields: [
      { k: "type", label: L("Typ", "Type"), type: "select", options: [["expense", L("Výdaj", "Expense")], ["income", L("Příjem", "Income")]] },
      { k: "date", label: L("Datum", "Date"), type: "date", required: true },
      { k: "amount", label: L("Částka", "Amount"), type: "number", required: true },
      { k: "currency", label: L("Měna", "Currency"), type: "select", options: [["CZK", "CZK"], ["EUR", "EUR"], ["USD", "USD"]] },
      { k: "category", label: L("Kategorie", "Category"), type: "select", options: [...EXP_CATS(), ...INC_CATS().filter((c) => c[0] !== "other")] },
      { k: "clientId", label: L("Klient", "Client"), type: "client" },
      { k: "description", label: L("Popis", "Description"), full: true },
    ],
    onSave: (v) => { S.put("transactions", { ...t, ...v }); refresh(); },
    onDelete: t.id ? () => { S.del("transactions", t.id); refresh(); } : undefined,
  });
}

function csv(items) {
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const rows = [["date", "type", "category", "description", "client", "amount", "currency", "source"].join(",")];
  for (const x of items) rows.push([x.date, x.type, x.category, x.label, (S.get("clients", x.clientId) || {}).name, x.amount, x.cur, x.src].map(q).join(","));
  download(`business-app-${year}.csv`, new Blob(["\ufeff" + rows.join("\n")], { type: "text/csv" }));
}

export default {
  id: "finance", icon: "chart-no-axes-combined",
  label: () => L("Příjmy a výdaje", "Income and expenses"),
  newLabel: () => L("Nová platba", "New payment"),
  create: () => editTx(),
  render(view) {
    const cur = S.settings().currency;
    const inc = incomeItems(), exp = expenseItems();
    const years = [...new Set([new Date().getFullYear(), ...[...inc, ...exp].map((x) => +String(x.date || "").slice(0, 4)).filter(Boolean)])].sort((a, b) => b - a);
    if (!years.includes(year)) year = years[0];
    const inY = (x) => String(x.date || "").startsWith(String(year));
    const yi = inc.filter(inY), ye = exp.filter(inY);
    const si = sumBy(yi, (x) => x.amount, (x) => x.cur), se = sumBy(ye, (x) => x.amount, (x) => x.cur);
    const profit = {};
    for (const k of new Set([...Object.keys(si), ...Object.keys(se)])) profit[k] = (si[k] || 0) - (se[k] || 0);

    view.append(pageHead(L("Příjmy a výdaje", "Income and expenses"), L("Zaplacené faktury se počítají jako příjem automaticky", "Paid invoices count as income automatically"),
      h("button", { class: "btn", type: "button", onclick: () => csv([...yi, ...ye].sort((a, b) => String(a.date).localeCompare(String(b.date)))) }, icon("download"), "CSV"),
      h("button", { class: "btn primary", type: "button", onclick: () => editTx() }, icon("plus"), L("Nová platba", "New payment"))));
    view.append(h("div", { class: "row-gap", style: { justifyContent: "space-between", marginBottom: "16px" } },
      chips(years.map((y) => [y, String(y)]), year, (v) => { year = v; refresh(); }),
      chips([["all", L("Vše", "All")], ["income", L("Příjmy", "Income")], ["expense", L("Výdaje", "Expenses")]], kindFilter, (v) => { kindFilter = v; refresh(); })));
    view.append(h("div", { class: "grid g3", style: { marginBottom: "16px" } },
      h("div", { class: "card stat" }, h("div", { class: "l" }, L("Příjem", "Income")), h("div", { class: "v" }, fmtSums(si, cur)), h("div", { class: "d" }, `${yi.length} ` + plural(yi.length, ["platba", "platby", "plateb"], ["payment", "payments"]) + L(` v roce ${year}`, ` in ${year}`))),
      h("div", { class: "card stat" }, h("div", { class: "l" }, L("Výdaje", "Expenses")), h("div", { class: "v" }, fmtSums(se, cur)), h("div", { class: "d" }, `${ye.length} ` + plural(ye.length, ["platba", "platby", "plateb"], ["payment", "payments"]))),
      h("div", { class: "card stat" }, h("div", { class: "l" }, L("Zisk před daní", "Profit before tax")), h("div", { class: "v" }, fmtSums(profit, cur)))));

    const items = [...(kindFilter !== "expense" ? yi : []), ...(kindFilter !== "income" ? ye : [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const listCard = h("div", { class: "card flush" }, items.length ? items.map((x) => {
      const c = x.clientId && S.get("clients", x.clientId);
      const body = [
        h("span", { class: "mono muted", style: { width: "72px" } }, fmtDate(x.date).replace(/\s?\d{4}$/, "")),
        h("span", { class: "grow" }, h("div", { class: "t" }, x.src === "invoice" ? L("Faktura ", "Invoice ") + x.label : (x.label || catLabel(x.type, x.category))), h("div", { class: "s" }, [c && c.name, x.src === "manual" ? catLabel(x.type, x.category) : ""].filter(Boolean).join(" · "))),
        h("span", { class: "amt num", style: { color: x.type === "income" ? "var(--text)" : "var(--text-2)" } }, (x.type === "income" ? "+" : "−") + money(x.amount, x.cur))];
      return x.src === "invoice" ? h("a", { class: "item", href: "#/invoices/" + x.id }, body) : h("div", { class: "item click", onclick: () => editTx(x.raw) }, body);
    }) : empty(L("V roce " + year + " zatím nic není.", "Nothing in " + year + " yet."), h("button", { class: "btn primary", type: "button", onclick: () => editTx() }, L("Přidat platbu", "Add a payment"))));

    const byCat = {};
    for (const x of ye.filter((x) => x.cur === cur)) byCat[x.category || "other"] = (byCat[x.category || "other"] || 0) + x.amount;
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const max = cats.length ? cats[0][1] : 1;
    const catCard = h("div", { class: "card" }, h("div", { class: "card-head" }, h("h2", null, L("Výdaje podle kategorie", "Expenses by category"))),
      cats.length ? cats.map(([k, v], i) => h("div", { class: "bar-row" }, h("span", { class: "t" }, catLabel("expense", k)), h("div", { class: "bar" }, h("i", { class: i === 0 ? "acc" : "", style: { width: Math.max(3, (v / max) * 100) + "%" } })), h("span", { class: "mono right" }, money(v, cur)))) : h("p", { class: "muted" }, L("Zatím žádné výdaje.", "No expenses yet.")));
    view.append(h("div", { class: "grid g-main" }, listCard, catCard));
  },
};
