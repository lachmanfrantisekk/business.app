// Shared engine for invoices and quotes: list, editor, live A4 preview, QR payment code, print to PDF.
import { setKids, h, L, money, fmtDate, today, addDays, byName, debounce, refresh, ui, hours, relDay } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, empty, chips, toast, confirmBox } from "../ui.js";
import { toIban, spayd, qrSvg } from "../lib/czpay.js";
import { editClient } from "./clients.js";
import { emailDialog } from "./templates.js";

export const total = (d) => Math.round((d.items || []).reduce((a, x) => a + (Number(x.qty) || 0) * (Number(x.price) || 0), 0) * 100) / 100;
export const isOverdue = (i) => i.status === "sent" && !!i.due && i.due < today();
export const byIssued = (a, b) => String(b.issued || "").localeCompare(String(a.issued || "")) || String(b.number).localeCompare(String(a.number));

const PAPER = {
  cs: { invoice: "Faktura", quote: "Cenová nabídka", supplier: "Dodavatel", customer: "Odběratel", number: "Číslo", issued: "Vystaveno", taxable: "Datum plnění", due: "Splatnost", valid: "Platnost do",
    pay: "Způsob úhrady", transfer: "Převodem", vs: "Variabilní symbol", account: "Číslo účtu", item: "Položka", qty: "Množství", price: "Cena za jednotku", sum: "Celkem", pay2: "K úhradě", paid: "Zaplaceno", ico: "IČO", dic: "DIČ", scan: "QR platba", draft: "Koncept" },
  en: { invoice: "Invoice", quote: "Quote", supplier: "Supplier", customer: "Customer", number: "Number", issued: "Issued", taxable: "Date of supply", due: "Due", valid: "Valid until",
    pay: "Payment", transfer: "Bank transfer", vs: "Reference", account: "Account", item: "Item", qty: "Qty", price: "Unit price", sum: "Total", pay2: "Amount due", paid: "Paid", ico: "Company ID", dic: "VAT ID", scan: "Scan to pay", draft: "Draft" },
};

function supplierNow() {
  const c = S.settings();
  return { name: c.name || c.businessName, trade: c.name && c.businessName && c.name !== c.businessName ? c.businessName : "", street: c.street, city: c.city, zip: c.zip, country: c.country, ico: c.ico, dic: c.dic, email: c.email, phone: c.phone, web: c.web };
}
const clientNow = (id) => { const c = id && S.get("clients", id); return c ? { name: c.name, contact: c.contact, street: c.street, city: c.city, zip: c.zip, country: c.country, ico: c.ico, dic: c.dic, email: c.email } : null; };

function party(label, p) {
  if (!p) return h("div", null, h("div", { class: "plabel" }, label), h("div", { class: "small" }, "—"));
  const line = (t) => (t ? h("div", null, t) : null);
  return h("div", null, h("div", { class: "plabel" }, label), h("div", { class: "pname" }, p.name || "—"), line(p.trade), line(p.contact), line(p.street), line([p.zip, p.city].filter(Boolean).join(" ")),
    p.ico || p.dic ? h("div", { class: "small", style: { marginTop: "6px" } }, [p.ico && "IČO " + p.ico, p.dic && "DIČ " + p.dic].filter(Boolean).join("  ·  ")) : null,
    p.email || p.phone || p.web ? h("div", { class: "small" }, [p.email, p.phone, p.web].filter(Boolean).join("  ·  ")) : null);
}

export function paperEl(kind, d) {
  const isInv = kind === "invoices";
  const T = PAPER[d.lang || "cs"];
  const cfg = S.settings();
  const cur = d.currency || "CZK";
  const snap = d.snap || {};
  const sup = snap.supplier || supplierNow();
  const cli = snap.client || clientNow(d.clientId);
  const sum = total(d);
  const iban = toIban(cfg.iban || cfg.bank);
  const showQr = isInv && iban && sum > 0 && d.status !== "paid" && d.status !== "void";
  const vs = String(d.number || "").replace(/\D/g, "");
  const fm = (n) => money(n, cur);
  const note = [d.note, isInv ? ((d.lang === "en" ? cfg.vatNoteEn : cfg.vatNote)) : "", cfg.legalNote, cfg.invoiceFooter].filter(Boolean);

  const qrBox = h("div", { class: "qr" });
  if (showQr) { try { qrBox.innerHTML = qrSvg(spayd({ iban, amount: sum, cur, vs, msg: d.number ? `${T.invoice} ${d.number}` : "", due: d.due })); } catch { /* ignore */ } }

  const meta = isInv
    ? [[T.issued, fmtDate(d.issued)], [T.taxable, fmtDate(d.taxable || d.issued)], [T.due, fmtDate(d.due)], [T.pay, T.transfer]]
    : [[T.issued, fmtDate(d.issued)], [T.valid, fmtDate(d.validUntil)], [T.customer, cli ? cli.name : "—"], [T.sum, fm(sum)]];

  return h("div", { class: "paper" },
    h("div", { class: "ph" },
      h("div", null, h("h1", null, isInv ? T.invoice : T.quote), h("div", { class: "pno" }, d.number || "—"),
        d.status === "paid" ? h("span", { class: "stamp" }, T.paid + (d.paidAt ? " " + fmtDate(d.paidAt) : "")) : d.status === "draft" ? h("span", { class: "stamp", style: { borderColor: "#8a7c7d", color: "#8a7c7d" } }, T.draft) : null),
      h("div", { class: "small", style: { textAlign: "right" } }, sup.trade || sup.name)),
    h("div", { class: "parties" }, party(T.supplier, sup), party(T.customer, cli)),
    h("div", { class: "meta" }, meta.map(([k, v]) => h("div", null, h("div", { class: "plabel", style: { marginBottom: "2px" } }, k), h("b", null, v || "—")))),
    h("table", null,
      h("thead", null, h("tr", null, h("th", null, T.item), h("th", { class: "r", style: { width: "70px" } }, T.qty), h("th", { class: "r", style: { width: "120px" } }, T.price), h("th", { class: "r", style: { width: "120px" } }, T.sum))),
      h("tbody", null, (d.items || []).filter((x) => x.desc || x.price).map((x) =>
        h("tr", null, h("td", { style: { whiteSpace: "pre-wrap" } }, x.desc), h("td", { class: "r" }, `${x.qty || 0}${x.unit ? " " + x.unit : ""}`), h("td", { class: "r" }, fm(x.price || 0)), h("td", { class: "r" }, fm((x.qty || 0) * (x.price || 0))))))),
    h("div", { class: "total" }, h("span", { class: "small" }, isInv ? T.pay2 : T.sum), h("b", null, fm(sum))),
    h("div", { class: "pfoot" },
      h("div", null,
        isInv ? h("div", { class: "small", style: { marginBottom: "10px" } },
          cfg.bank || cfg.iban ? h("div", null, T.account + ": ", h("b", { style: { fontWeight: 500, color: "#16100f" } }, cfg.bank || cfg.iban)) : null,
          iban && cfg.bank ? h("div", null, "IBAN: " + iban + (cfg.swift ? " · " + cfg.swift : "")) : null,
          vs ? h("div", null, T.vs + ": " + vs) : null) : null,
        note.map((n) => h("div", { class: "small", style: { whiteSpace: "pre-wrap" } }, n))),
      showQr ? h("div", { style: { textAlign: "center" } }, qrBox, h("div", { class: "small", style: { marginTop: "4px" } }, T.scan)) : null));
}

export function docModule(kind) {
  const isInv = kind === "invoices";
  const prefix = isInv ? "" : "N";
  const STATUS = () => isInv
    ? [["draft", L("Koncept", "Draft")], ["sent", L("Odeslaná", "Sent")], ["paid", L("Zaplacená", "Paid")], ["void", L("Stornovaná", "Void")]]
    : [["draft", L("Koncept", "Draft")], ["sent", L("Odeslaná", "Sent")], ["accepted", L("Přijatá", "Accepted")], ["declined", L("Odmítnutá", "Declined")]];
  const sLabel = (s) => (STATUS().find((x) => x[0] === s) || [0, s])[1];
  const word = () => (isInv ? L("faktura", "invoice") : L("nabídka", "quote"));
  let filter = "all";

  function blank(clientId = "") {
    const cfg = S.settings();
    const c = clientId && S.get("clients", clientId);
    const issued = today();
    return { number: S.nextNumber(kind, prefix), clientId, issued, taxable: issued, due: addDays(issued, cfg.dueDays || 14), validUntil: addDays(issued, 30), currency: cfg.currency, lang: c && c.country && c.country !== "CZ" ? "en" : "cs", status: "draft", items: [{ desc: "", qty: 1, unit: "", price: 0 }], note: "" };
  }

  function unbilled(clientId) {
    const projIds = new Set(S.all("projects").filter((p) => p.clientId === clientId).map((p) => p.id));
    return S.all("time").filter((t) => !t.invoiceId && (t.clientId === clientId || projIds.has(t.projectId)));
  }

  function editor(view, param) {
    const [idPart, qs] = param.split("?");
    const params = new URLSearchParams(qs || "");
    let doc;
    if (idPart === "new") doc = blank(params.get("client") || "");
    else { const r = S.get(kind, idPart); if (!r) { location.hash = "#/" + kind; return; } doc = JSON.parse(JSON.stringify(r)); }
    let dueTouched = !!doc.id;
    const frozen = isInv && (doc.status === "paid" || doc.status === "void");

    const paperHost = h("div", { class: "paper-wrap" });
    const fit = () => { const p = paperHost.firstElementChild; if (p) p.style.setProperty("--z", String(Math.min(1, (paperHost.clientWidth - 32) / 794))); };
    const paint = () => { paperHost.replaceChildren(paperEl(kind, doc)); fit(); };
    new ResizeObserver(fit).observe(paperHost);

    const persist = () => { if (!doc.id) return; S.put(kind, doc); };
    const autosave = debounce(persist, 500);
    const change = () => { paint(); autosave(); };
    const commit = () => { const wasNew = !doc.id; const r = S.put(kind, doc); doc.id = r.id; return wasNew; };

    const bind = (el, key, fn) => { el.addEventListener("input", () => { doc[key] = fn ? fn(el.value) : el.value; if (key === "due") dueTouched = true; if (key === "issued" && isInv && !dueTouched) { doc.due = addDays(doc.issued, S.settings().dueDays || 14); dueEl.value = doc.due; } change(); }); return el; };
    const field = (label, el, full) => h("div", { class: "field" + (full ? " full" : "") }, h("label", null, label), el);

    const clientSel = h("select", { class: "in" }, h("option", { value: "" }, "—"), S.all("clients").sort((a, b) => byName(a.name, b.name)).map((c) => h("option", { value: c.id }, c.name)));
    clientSel.value = doc.clientId || "";
    clientSel.addEventListener("input", () => { doc.clientId = clientSel.value; const c = S.get("clients", doc.clientId); if (c && !doc.id) doc.lang = c.country && c.country !== "CZ" ? "en" : "cs"; langSel.value = doc.lang; change(); });
    const projectSel = h("select", { class: "in" }, h("option", { value: "" }, "—"), S.all("projects").sort((a, b) => byName(a.name, b.name)).map((p) => h("option", { value: p.id }, p.name)));
    projectSel.value = doc.projectId || "";
    bind(projectSel, "projectId");
    const numEl = bind(h("input", { class: "in", value: doc.number }), "number");
    const langSel = bind(h("select", { class: "in" }, h("option", { value: "cs" }, "Čeština"), h("option", { value: "en" }, "English")), "lang"); langSel.value = doc.lang;
    const curSel = bind(h("select", { class: "in" }, ["CZK", "EUR", "USD"].map((c) => h("option", { value: c }, c))), "currency"); curSel.value = doc.currency;
    const issuedEl = bind(h("input", { class: "in", type: "date", value: doc.issued }), "issued");
    const taxEl = bind(h("input", { class: "in", type: "date", value: doc.taxable || doc.issued }), "taxable");
    var dueEl = bind(h("input", { class: "in", type: "date", value: isInv ? doc.due : doc.validUntil }), isInv ? "due" : "validUntil");
    const noteEl = bind(h("textarea", { class: "in", rows: 3, placeholder: L("Text na dokladu navíc", "Extra text on the document") }), "note"); noteEl.value = doc.note || "";

    const linesBox = h("div", { class: "lines" });
    const drawLines = () => {
      setKids(linesBox, 
        h("div", { class: "line h" }, h("span", null, L("Popis", "Description")), h("span", null, L("Mn.", "Qty")), h("span", null, L("Jedn.", "Unit")), h("span", null, L("Cena", "Price")), h("span")),
        doc.items.map((it, i) => {
          const mk = (key, props, num) => { const el = h("input", { class: "in", ...props }); el.value = it[key] ?? ""; el.addEventListener("input", () => { it[key] = num ? (el.value === "" ? 0 : Number(el.value)) : el.value; change(); }); return el; };
          return h("div", { class: "line" }, mk("desc", { placeholder: L("Např. Tvorba webu", "e.g. Website build"), "aria-label": L("Popis", "Description") }), mk("qty", { type: "number", step: "any", "aria-label": L("Množství", "Quantity") }, true), mk("unit", { placeholder: "ks", "aria-label": L("Jednotka", "Unit") }), mk("price", { type: "number", step: "any", "aria-label": L("Cena", "Price") }, true),
            h("button", { class: "btn ghost icon sm", type: "button", "aria-label": L("Odebrat řádek", "Remove line"), onclick: () => { doc.items.splice(i, 1); if (!doc.items.length) doc.items.push({ desc: "", qty: 1, unit: "", price: 0 }); drawLines(); change(); } }, icon("x")));
        }));
    };
    drawLines();
    const addLine = h("button", { class: "btn sm", type: "button", onclick: () => { doc.items.push({ desc: "", qty: 1, unit: "", price: 0 }); drawLines(); change(); } }, icon("plus"), L("Přidat řádek", "Add line"));
    const timeBtn = isInv ? h("button", { class: "btn sm", type: "button", onclick: () => {
      if (!doc.clientId) { toast(L("Nejdřív vyber klienta", "Pick a client first")); return; }
      const t = unbilled(doc.clientId).filter((x) => !(doc.timeIds || []).includes(x.id));
      if (!t.length) { toast(L("Žádný nevyfakturovaný čas", "No unbilled time")); return; }
      const by = {};
      for (const x of t) (by[x.projectId || ""] ||= []).push(x);
      doc.timeIds = [...(doc.timeIds || []), ...t.map((x) => x.id)];
      doc.items = doc.items.filter((x) => x.desc || x.price);
      for (const [pid, arr] of Object.entries(by)) {
        const p = pid && S.get("projects", pid);
        const min = arr.reduce((a, x) => a + (x.minutes || 0), 0);
        const rate = (p && p.pricing === "hourly" && p.price) || S.settings().hourlyRate || 0;
        doc.items.push({ desc: L("Práce", "Work") + (p ? ": " + p.name : "") + ` (${hours(min)} h)`, qty: Math.round((min / 60) * 100) / 100, unit: "h", price: rate });
      }
      drawLines(); change(); toast(L("Čas přidán na fakturu", "Time added to the invoice"));
    } }, icon("clock"), L("Přidat nevyfakturovaný čas", "Add unbilled time")) : null;

    // ----- actions
    const back = h("a", { class: "btn ghost", href: "#/" + kind }, icon("chevron-left"), isInv ? L("Faktury", "Invoices") : L("Nabídky", "Quotes"));
    const setStatus = (status, extra = {}) => {
      if (isInv && status === "sent" && !doc.snap) doc.snap = { supplier: supplierNow(), client: clientNow(doc.clientId) };
      Object.assign(doc, { status }, extra);
      commit();
      if (isInv && status === "sent") for (const id of doc.timeIds || []) { const t = S.get("time", id); if (t) S.put("time", { ...t, invoiceId: doc.id }); }
      if (isInv && status === "void") for (const id of doc.timeIds || []) { const t = S.get("time", id); if (t && t.invoiceId === doc.id) S.put("time", { ...t, invoiceId: "" }); }
      if (!location.hash.includes(doc.id)) location.hash = "#/" + kind + "/" + doc.id; else refresh();
    };
    const acts = [back];
    const printBtn = h("button", { class: "btn", type: "button", onclick: () => { const t = document.title; document.title = (isInv ? "Faktura-" : "Nabidka-") + (doc.number || ""); window.print(); setTimeout(() => (document.title = t), 500); } }, icon("printer"), L("Tisk / PDF", "Print / PDF"));
    const mailBtn = h("button", { class: "btn", type: "button", onclick: () => {
      const c = S.get("clients", doc.clientId);
      if (!c || !c.email) { toast(L("Klient nemá email", "This client has no email")); return; }
      emailDialog({ client: c, [isInv ? "invoice" : "quote"]: doc, kind: isInv ? "invoice" : "quote", pdfHint: true });
    } }, icon("mail"), L("Email", "Email"));
    const saveBtn = h("button", { class: "btn" + (doc.id ? "" : " primary"), type: "button", onclick: () => { const wasNew = commit(); toast(L("Uloženo", "Saved")); if (wasNew) location.hash = "#/" + kind + "/" + doc.id; } }, icon("check"), L("Uložit", "Save"));
    acts.push(saveBtn, printBtn);
    if (doc.id) acts.push(mailBtn);
    if (doc.status === "draft") acts.push(h("button", { class: "btn primary", type: "button", onclick: () => setStatus("sent", { sentAt: today() }) }, icon("send"), isInv ? L("Označit jako odeslanou", "Mark as sent") : L("Označit jako odeslanou", "Mark as sent")));
    if (isInv && doc.status === "sent") acts.push(h("button", { class: "btn primary", type: "button", onclick: () => setStatus("paid", { paidAt: today() }) }, icon("circle-check"), L("Zaplaceno", "Mark as paid")));
    if (isInv && doc.status === "paid") acts.push(h("button", { class: "btn", type: "button", onclick: () => setStatus("sent", { paidAt: "" }) }, L("Vrátit na odeslanou", "Back to sent")));
    if (!isInv && doc.status === "sent") acts.push(h("button", { class: "btn primary", type: "button", onclick: () => setStatus("accepted") }, icon("circle-check"), L("Přijata", "Accepted")), h("button", { class: "btn", type: "button", onclick: () => setStatus("declined") }, L("Odmítnuta", "Declined")));
    if (!isInv && doc.id && doc.status !== "declined") acts.push(h("button", { class: "btn", type: "button", onclick: () => {
      commit();
      const cfg = S.settings();
      const inv = S.put("invoices", { number: S.nextNumber("invoices", ""), clientId: doc.clientId, projectId: doc.projectId, issued: today(), taxable: today(), due: addDays(today(), cfg.dueDays || 14), currency: doc.currency, lang: doc.lang, status: "draft", items: JSON.parse(JSON.stringify(doc.items)), note: doc.note || "", fromQuote: doc.id });
      S.put("quotes", { ...doc, status: "accepted", invoiceId: inv.id });
      toast(L("Vytvořena faktura", "Invoice created")); location.hash = "#/invoices/" + inv.id;
    } }, icon("receipt"), L("Udělat z toho fakturu", "Convert to invoice")));
    if (doc.id) acts.push(h("button", { class: "btn", type: "button", onclick: () => {
      const copy = { ...JSON.parse(JSON.stringify(doc)), id: undefined, u: undefined, number: S.nextNumber(kind, prefix), status: "draft", issued: today(), taxable: today(), due: addDays(today(), S.settings().dueDays || 14), validUntil: addDays(today(), 30), paidAt: "", sentAt: "", snap: undefined, timeIds: [], invoiceId: undefined, fromQuote: undefined };
      const r = S.put(kind, copy); toast(L("Zkopírováno jako koncept", "Copied as a draft")); location.hash = "#/" + kind + "/" + r.id;
    } }, icon("copy"), L("Duplikovat", "Duplicate")));
    if (isInv && doc.id && doc.status === "sent") acts.push(h("button", { class: "btn danger", type: "button", onclick: async () => { if (await confirmBox(L("Fakturu stornovat?", "Void this invoice?"), L("Stornovat", "Void"))) setStatus("void"); } }, L("Stornovat", "Void")));
    if (doc.id) acts.push(h("button", { class: "btn danger icon", type: "button", "aria-label": L("Smazat", "Delete"), onclick: async () => { if (await confirmBox(L("Smazat tento doklad?", "Delete this document?"))) { S.del(kind, doc.id); location.hash = "#/" + kind; } }, html: "" }, icon("trash-2")));

    const statusTag = doc.id ? h("span", { class: "tag " + (isInv && isOverdue(doc) ? "hot" : doc.status === "paid" || doc.status === "accepted" ? "pos" : "") }, isInv && isOverdue(doc) ? L("Po splatnosti", "Overdue") : sLabel(doc.status)) : h("span", { class: "tag" }, L("Nový", "New"));
    view.append(pageHead((isInv ? L("Faktura ", "Invoice ") : L("Nabídka ", "Quote ")) + (doc.number || ""), null, statusTag));
    view.append(h("div", { class: "actions", style: { marginBottom: "16px" } }, acts));

    const cfg = S.settings();
    const hints = [];
    if (isInv && !cfg.iban && !cfg.bank) hints.push(L("Doplň číslo účtu v Nastavení, jinak na faktuře nebude QR kód.", "Add your bank account in Settings, otherwise the invoice has no QR code."));
    if (isInv && !cfg.ico) hints.push(L("V Nastavení zatím není tvoje IČO.", "Your IČO is not in Settings yet."));
    if (hints.length) view.append(h("div", { class: "banner no-print" }, h("span", { class: "dot" }), h("span", { class: "grow" }, hints.join(" ")), h("a", { class: "btn sm", href: "#/settings" }, L("Nastavení", "Settings"))));

    const left = h("div", { class: "card doc-edit" },
      h("div", { class: "set-grid", style: { marginBottom: "20px" } },
        h("div", { class: "field full" }, h("label", null, L("Klient", "Client")), h("div", { class: "row-gap", style: { flexWrap: "nowrap" } }, clientSel, h("button", { class: "btn icon", type: "button", "aria-label": L("Nový klient", "New client"), title: L("Nový klient", "New client"), onclick: () => editClient({}, (c) => { doc.clientId = c.id; commit(); refresh(); }) }, icon("plus")))),
        field(L("Číslo", "Number"), numEl), field(L("Projekt", "Project"), projectSel),
        field(L("Vystaveno", "Issued"), issuedEl),
        isInv ? field(L("Datum plnění", "Date of supply"), taxEl) : null,
        field(isInv ? L("Splatnost", "Due") : L("Platnost do", "Valid until"), dueEl),
        field(L("Jazyk dokladu", "Document language"), langSel), field(L("Měna", "Currency"), curSel),
        isInv && doc.status === "paid" ? field(L("Zaplaceno dne", "Paid on"), bind(h("input", { class: "in", type: "date", value: doc.paidAt || today() }), "paidAt")) : null),
      h("div", { class: "lbl", style: { marginBottom: "8px" } }, L("Položky", "Items")), linesBox,
      h("div", { class: "row-gap", style: { margin: "12px 0 20px" } }, addLine, timeBtn),
      field(L("Poznámka", "Note"), noteEl, true));
    view.append(h("div", { class: "doc-grid" }, left, paperHost));
    paint();
    if (isInv && params.get("unbilled") && timeBtn && !doc.id) timeBtn.click();
    if (frozen) toast(L("Zaplacená / stornovaná faktura – upravuj jen když musíš", "Paid or voided invoice, edit only if you have to"));
  }

  function list(view) {
    const all = S.all(kind).sort(byIssued);
    const open = all.filter((d) => d.status === "sent");
    view.append(pageHead(isInv ? L("Faktury", "Invoices") : L("Nabídky", "Quotes"), isInv ? L(`${open.length} čeká na platbu`, `${open.length} waiting for payment`) : L(`${open.length} čeká na odpověď`, `${open.length} waiting for an answer`),
      h("a", { class: "btn primary", href: "#/" + kind + "/new" }, icon("plus"), isInv ? L("Nová faktura", "New invoice") : L("Nová nabídka", "New quote"))));
    if (!all.length) { view.append(h("div", { class: "card" }, empty(isInv ? L("Zatím žádné faktury.", "No invoices yet.") : L("Zatím žádné nabídky.", "No quotes yet."), h("a", { class: "btn primary", href: "#/" + kind + "/new" }, isInv ? L("Vystavit fakturu", "Create an invoice") : L("Vytvořit nabídku", "Create a quote"))))); return; }
    const od = all.filter(isOverdue).length;
    const fl = isInv ? [["all", L("Vše", "All")], ["draft", L("Koncepty", "Drafts")], ["sent", L("Odeslané", "Sent")], ["overdue", L("Po splatnosti", "Overdue"), od], ["paid", L("Zaplacené", "Paid")]]
      : [["all", L("Vše", "All")], ["draft", L("Koncepty", "Drafts")], ["sent", L("Odeslané", "Sent")], ["accepted", L("Přijaté", "Accepted")], ["declined", L("Odmítnuté", "Declined")]];
    view.append(h("div", { style: { marginBottom: "16px" } }, chips(fl, filter, (v) => { filter = v; refresh(); })));
    const rows = all.filter((d) => filter === "all" || (filter === "overdue" ? isOverdue(d) : d.status === filter));
    view.append(h("div", { class: "card flush" },
      h("div", { class: "item thead" }, h("span", { style: { width: "96px" } }, L("Číslo", "Number")), h("span", { class: "grow" }, L("Klient", "Client")), h("span", { class: "hide-sm", style: { width: "96px" } }, L("Vystaveno", "Issued")), h("span", { class: "hide-sm", style: { width: "96px" } }, isInv ? L("Splatnost", "Due") : L("Platí do", "Valid until")), h("span", { class: "amt" }, L("Částka", "Amount")), h("span", { style: { width: "104px" } }, L("Stav", "Status"))),
      rows.length ? rows.map((d) => {
        const c = d.clientId && S.get("clients", d.clientId);
        const o = isInv && isOverdue(d);
        return h("a", { class: "item", href: `#/${kind}/${d.id}` },
          h("span", { class: "mono", style: { width: "96px" } }, d.number),
          h("span", { class: "grow t" }, c ? c.name : "—"),
          h("span", { class: "hide-sm mono muted", style: { width: "96px" } }, fmtDate(d.issued)),
          h("span", { class: "hide-sm mono " + (o ? "" : "muted"), style: { width: "96px", display: "flex", gap: "6px", alignItems: "center" } }, o ? h("span", { class: "dot" }) : null, fmtDate(isInv ? d.due : d.validUntil)),
          h("span", { class: "amt num" }, money(total(d), d.currency)),
          h("span", { style: { width: "104px" } }, h("span", { class: "tag " + (o ? "hot" : d.status === "paid" || d.status === "accepted" ? "pos" : "") }, o ? L("Po splatnosti", "Overdue") : sLabel(d.status))));
      }) : empty(L("V tomto filtru nic není.", "Nothing in this filter."))));
  }

  return {
    id: kind, icon: isInv ? "receipt" : "file-text",
    label: () => (isInv ? L("Faktury", "Invoices") : L("Nabídky", "Quotes")),
    newLabel: () => (isInv ? L("Nová faktura", "New invoice") : L("Nová nabídka", "New quote")),
    create: () => { location.hash = "#/" + kind + "/new"; },
    render(view, param) { return param ? editor(view, param) : list(view); },
  };
}
