// Email templates and the "write email" dialog: pick a template, see the filled text, open a draft in Gmail / mail app.
import { h, L, ui, setUi, money, fmtDate, refresh, byName } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, empty, toast } from "../ui.js";
import { openMail, fill } from "../lib/mail.js";
import { total } from "./docs.js";

const KINDS = () => [["cold", L("První oslovení", "First contact")], ["followup", L("Připomenutí", "Follow-up")], ["quote", L("Nabídka", "Quote")], ["invoice", L("Faktura", "Invoice")], ["reminder", L("Upomínka platby", "Payment reminder")], ["thanks", L("Poděkování", "Thank you")], ["other", L("Jiné", "Other")]];
const kindLabel = (k) => (KINDS().find((x) => x[0] === k) || [0, k])[1];

const SEED = {
  cs: [
    ["tpl-cold", "cold", "První oslovení", "Web pro {{business}}", "Dobrý den{{contactGreeting}},\n\nnarazil jsem na {{business}} a všiml jsem si, že byste mohli těžit z modernějšího webu. Dělám weby a webové aplikace na míru a rád bych vám ukázal, jak by mohl vypadat ten váš.\n\nMáte chvilku na krátký hovor tento týden?\n\nPokud si další zprávy nepřejete, stačí odpovědět slovem STOP a už se neozvu.\n\n{{me}}\n{{myWeb}}"],
    ["tpl-followup", "followup", "Připomenutí po prvním emailu", "Re: Web pro {{business}}", "Dobrý den{{contactGreeting}},\n\njen se krátce připomínám k mému minulému emailu. Pokud vás to zajímá, rád se spojím, kdy vám to vyhovuje. Pokud ne, nic se neděje.\n\n{{me}}\n{{myWeb}}"],
    ["tpl-quote", "quote", "Odeslání nabídky", "Cenová nabídka {{number}}", "Dobrý den{{contactGreeting}},\n\nv příloze posílám cenovou nabídku {{number}} na částku {{amount}}. Platí do {{due}}.\n\nKdyby cokoliv nebylo jasné, napište nebo zavolejte.\n\n{{me}}\n{{myWeb}}"],
    ["tpl-invoice", "invoice", "Odeslání faktury", "Faktura {{number}}", "Dobrý den{{contactGreeting}},\n\nv příloze posílám fakturu {{number}} na částku {{amount}}. Splatnost je {{due}}, platbu můžete provést i přes QR kód na faktuře.\n\nDěkuji a přeji hezký den.\n\n{{me}}\n{{myWeb}}"],
    ["tpl-reminder", "reminder", "Upomínka platby", "Připomenutí splatnosti faktury {{number}}", "Dobrý den{{contactGreeting}},\n\nvšiml jsem si, že faktura {{number}} na {{amount}} se splatností {{due}} zatím není uhrazena. Pokud už platba odešla, tento email prosím ignorujte.\n\nDěkuji,\n{{me}}"],
    ["tpl-thanks", "thanks", "Poděkování po dokončení", "Děkuji za spolupráci", "Dobrý den{{contactGreeting}},\n\nděkuji za spolupráci na projektu. Kdybyste cokoliv potřebovali upravit nebo rozšířit, ozvěte se.\n\n{{me}}\n{{myWeb}}"],
  ],
  en: [
    ["tpl-cold", "cold", "First contact", "A website for {{business}}", "Hello{{contactGreeting}},\n\nI came across {{business}} and noticed you could benefit from a more modern website. I build custom websites and web apps, and I would be glad to show you what yours could look like.\n\nDo you have a few minutes for a short call this week?\n\nIf you would rather not hear from me, just reply STOP and I will not write again.\n\n{{me}}\n{{myWeb}}"],
    ["tpl-followup", "followup", "Follow-up after first email", "Re: A website for {{business}}", "Hello{{contactGreeting}},\n\nJust a quick follow-up on my last email. If you are interested I am happy to talk whenever suits you. If not, no worries.\n\n{{me}}\n{{myWeb}}"],
    ["tpl-quote", "quote", "Sending a quote", "Quote {{number}}", "Hello{{contactGreeting}},\n\nattached is quote {{number}} for {{amount}}, valid until {{due}}.\n\nIf anything is unclear, write or call me.\n\n{{me}}\n{{myWeb}}"],
    ["tpl-invoice", "invoice", "Sending an invoice", "Invoice {{number}}", "Hello{{contactGreeting}},\n\nattached is invoice {{number}} for {{amount}}. It is due on {{due}}, and you can pay with the QR code on the invoice.\n\nThank you.\n\n{{me}}\n{{myWeb}}"],
    ["tpl-reminder", "reminder", "Payment reminder", "Reminder: invoice {{number}}", "Hello{{contactGreeting}},\n\nI noticed that invoice {{number}} for {{amount}}, due on {{due}}, is not paid yet. If the payment is already on its way, please ignore this email.\n\nThank you,\n{{me}}"],
    ["tpl-thanks", "thanks", "Thank you after a project", "Thank you", "Hello{{contactGreeting}},\n\nthank you for working with me on the project. If you ever need changes or additions, get in touch.\n\n{{me}}\n{{myWeb}}"],
  ],
};

export function seedTemplates() {
  if (S.all("templates").length || S.meta().tplSeeded) return;
  for (const [id, kind, name, subject, body] of SEED[ui.lang]) S.put("templates", { id, kind, name, subject, body });
  S.setMeta({ tplSeeded: true });
}

function context({ client, lead, invoice, quote }) {
  const cfg = S.settings();
  const doc = invoice || quote;
  const person = (client && client.contact) || (lead && lead.contact) || "";
  return {
    client: (client && client.name) || (lead && lead.name) || "",
    business: (client && client.name) || (lead && lead.name) || "",
    contact: person,
    contactGreeting: person ? " " + person.split(" ")[0] : "",
    number: doc ? doc.number : "",
    amount: doc ? money(total(doc), doc.currency) : "",
    due: doc ? fmtDate(invoice ? invoice.due : quote.validUntil) : "",
    me: cfg.name || cfg.businessName,
    myWeb: cfg.web || "",
    business_me: cfg.businessName,
  };
}

// opts: {client, lead, invoice, quote, kind, pdfHint}
export function emailDialog(opts) {
  const tpls = S.all("templates").sort((a, b) => byName(a.name, b.name));
  const to = (opts.client && opts.client.email) || (opts.lead && opts.lead.email) || "";
  const pref = opts.kind || (opts.lead ? (opts.lead.status === "new" ? "cold" : "followup") : "other");
  const dlg = h("dialog");
  const sel = h("select", { class: "in" }, tpls.map((t) => h("option", { value: t.id }, `${kindLabel(t.kind)}: ${t.name}`)), h("option", { value: "" }, L("Prázdný email", "Blank email")));
  const first = tpls.find((t) => t.kind === pref) || tpls[0];
  sel.value = first ? first.id : "";
  const toEl = h("input", { class: "in", type: "email", value: to });
  const subj = h("input", { class: "in" });
  const body = h("textarea", { class: "in", rows: 12 });
  const apply = () => {
    const t = tpls.find((x) => x.id === sel.value);
    const ctx = context(opts);
    subj.value = t ? fill(t.subject, ctx) : "";
    body.value = t ? fill(t.body, ctx) : "";
  };
  sel.addEventListener("input", apply);
  apply();
  dlg.append(
    h("div", { class: "dlg-head" }, h("h2", null, L("Napsat email", "Write email")), h("button", { class: "btn ghost icon sm", type: "button", "aria-label": L("Zavřít", "Close"), onclick: () => dlg.close() }, icon("x"))),
    h("div", { class: "dlg-body" },
      h("div", { class: "field full" }, h("label", null, L("Šablona", "Template")), sel),
      h("div", { class: "field full" }, h("label", null, L("Komu", "To")), toEl),
      h("div", { class: "field full" }, h("label", null, L("Předmět", "Subject")), subj),
      h("div", { class: "field full" }, h("label", null, L("Text", "Message")), body),
      opts.pdfHint ? h("p", { class: "full muted" }, L("Přílohu (PDF) přidej ručně: v náhledu dokladu dej Tisk / PDF a ulož jako PDF.", "Add the attachment (PDF) yourself: use Print / PDF on the document and save as PDF.")) : null),
    h("div", { class: "dlg-foot" },
      h("span", { class: "muted" }, ui.mail === "gmail" ? L("Otevře se v Gmailu", "Opens in Gmail") : L("Otevře se v mailové aplikaci", "Opens in your mail app")),
      h("div", { class: "row-gap" },
        h("button", { class: "btn", type: "button", onclick: () => dlg.close() }, L("Zrušit", "Cancel")),
        h("button", { class: "btn primary", type: "button", onclick: () => { openMail({ to: toEl.value.trim(), subject: subj.value, body: body.value }); dlg.close(); } }, icon("send"), L("Otevřít koncept", "Open draft")))));
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.showModal();
}

function edit(t = {}) {
  formDialog({
    title: t.id ? L("Šablona emailu", "Email template") : L("Nová šablona", "New template"),
    values: { kind: "other", ...t },
    fields: [
      { k: "name", label: L("Název", "Name"), required: true },
      { k: "kind", label: L("Druh", "Kind"), type: "select", options: KINDS() },
      { k: "subject", label: L("Předmět", "Subject"), full: true },
      { k: "body", label: L("Text", "Message"), type: "textarea", rows: 12, full: true },
      { k: "_help", label: "", type: "text" },
    ].filter((f) => f.k !== "_help"),
    onSave: (v) => { S.put("templates", { ...t, ...v }); refresh(); },
    onDelete: t.id ? () => { S.del("templates", t.id); refresh(); } : undefined,
  });
}

export default {
  id: "templates", icon: "mail",
  label: () => L("Šablony emailů", "Email templates"),
  render(view) {
    const all = S.all("templates").sort((a, b) => byName(a.name, b.name));
    view.append(pageHead(L("Šablony emailů", "Email templates"), L("Jedno kliknutí otevře hotový koncept v Gmailu nebo v poštovní aplikaci", "One click opens a ready draft in Gmail or your mail app"),
      h("button", { class: "btn primary", type: "button", onclick: () => edit() }, icon("plus"), L("Nová šablona", "New template"))));
    view.append(h("div", { class: "card", style: { marginBottom: "16px" } },
      h("div", { class: "card-head" }, h("h2", null, L("Kde otevírat koncepty", "Where drafts open"))),
      h("div", { class: "row-gap", style: { justifyContent: "space-between" } },
        h("div", { class: "seg" }, [["gmail", "Gmail"], ["mailto", L("Poštovní aplikace", "Mail app")]].map(([v, lab]) => h("button", { type: "button", "aria-pressed": String(ui.mail === v), onclick: () => { setUi({ mail: v }); refresh(); } }, lab))),
        h("p", { class: "muted", style: { maxWidth: "560px" } }, L("Nastavení platí jen pro toto zařízení. Na telefonu bývá lepší poštovní aplikace.", "This setting applies to this device only. On a phone the mail app is usually better."))),
      h("p", { class: "muted", style: { marginTop: "12px" } }, L("Zástupné znaky: ", "Placeholders: ") + "{{client}} {{contact}} {{number}} {{amount}} {{due}} {{me}} {{myWeb}}")));
    view.append(h("div", { class: "card flush" }, all.length ? all.map((t) =>
      h("div", { class: "item click", onclick: () => edit(t) }, h("span", { class: "grow" }, h("div", { class: "t" }, t.name), h("div", { class: "s" }, t.subject)), h("span", { class: "tag" }, kindLabel(t.kind)))) : empty(L("Žádné šablony.", "No templates."))));
  },
};
