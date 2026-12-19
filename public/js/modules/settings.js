import { h, L, ui, setUi, fmtDate, download, refresh } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { toast, confirmBox, aresButton } from "../ui.js";
import { toIban } from "../lib/czpay.js";
import { loadDemo, removeDemo, hasDemo } from "../demo.js";

function card(title, hint, ...body) {
  return h("div", { class: "card", style: { marginBottom: "16px" } }, h("div", { class: "card-head", style: { marginBottom: hint ? "4px" : "16px" } }, h("h2", null, title)),
    hint ? h("p", { class: "muted", style: { marginBottom: "16px", maxWidth: "640px" } }, hint) : null, ...body);
}

export default {
  id: "settings", icon: "settings",
  label: () => L("Nastavení", "Settings"),
  render(view) {
    const cfg = S.settings();
    const inputs = {};
    const saved = () => toast(L("Uloženo", "Saved"));
    const f = (k, label, props = {}, full) => {
      const el = props.rows ? h("textarea", { class: "in", ...props }) : h(props.options ? "select" : "input", { class: "in", ...props, options: null }, props.options ? props.options.map(([v, l]) => h("option", { value: v }, l)) : null);
      el.value = cfg[k] ?? "";
      el.addEventListener("change", () => { S.setSettings({ [k]: props.type === "number" ? Number(el.value) || 0 : el.value.trim() }); saved(); if (k === "bank" || k === "iban") refresh(); });
      inputs[k] = el;
      return h("div", { class: "field" + (full ? " full" : "") }, h("label", null, label), el);
    };

    view.append(h("div", { class: "page-head" }, h("div", null, h("h1", null, L("Nastavení", "Settings")), h("p", { class: "sub" }, L("Změny se ukládají samy", "Changes save automatically")))));

    view.append(card(L("Tvoje údaje", "Your business"), L("Použijí se jako dodavatel na fakturách a nabídkách.", "Used as the supplier on invoices and quotes."),
      h("div", { class: "set-grid" },
        f("name", L("Jméno a příjmení (podnikatel)", "Your full name (the entrepreneur)")), f("businessName", L("Obchodní název / značka", "Trade name / brand")),
        f("ico", L("IČO", "Company ID (IČO)"), { inputmode: "numeric", placeholder: L("zatím nemám", "don't have it yet") }), f("dic", L("DIČ", "VAT ID")),
        f("street", L("Ulice a č.p.", "Street")), f("city", L("Město", "City")), f("zip", L("PSČ", "ZIP")), f("country", L("Stát (kód)", "Country (code)")),
        f("email", "Email", { type: "email" }), f("phone", L("Telefon", "Phone")), f("web", L("Web", "Website")),
        h("div", { class: "field", style: { justifyContent: "flex-end" } }, aresButton(() => inputs)))));

    const ibanNow = toIban(cfg.iban || cfg.bank);
    view.append(card(L("Bankovní účet", "Bank account"), L("Z čísla účtu se na faktuře udělá QR platba (Česká QR Platba). Stačí číslo účtu, IBAN dopočítám.", "The invoice QR payment code is built from this. A Czech account number is enough, the IBAN is calculated."),
      h("div", { class: "set-grid" },
        f("bank", L("Číslo účtu (např. 123456789/0800)", "Account number (e.g. 123456789/0800)")), f("iban", L("IBAN (jen pokud nemáš české číslo)", "IBAN (only if no Czech number)")),
        f("swift", "SWIFT / BIC"), f("bankName", L("Název banky", "Bank name")),
        h("p", { class: "mono full", style: { color: ibanNow ? "var(--pos)" : "var(--text-3)" } }, ibanNow ? "IBAN: " + ibanNow : L("IBAN zatím nelze určit", "No valid IBAN yet")))));

    view.append(card(L("Fakturace", "Invoicing"), L("Jsi identifikovaná osoba k DPH, takže faktury neobsahují DPH. Texty níže se tisknou na každou fakturu. Správné znění si ověř u účetní.", "You are an identified person for VAT, so invoices carry no VAT. The texts below print on every invoice. Check the exact wording with your accountant."),
      h("div", { class: "set-grid" },
        f("currency", L("Výchozí měna", "Default currency"), { options: [["CZK", "CZK"], ["EUR", "EUR"], ["USD", "USD"]] }), f("dueDays", L("Splatnost ve dnech", "Payment term in days"), { type: "number" }),
        f("hourlyRate", L("Hodinová sazba", "Hourly rate"), { type: "number" }), h("div"),
        f("vatNote", L("Věta o DPH (česky)", "VAT sentence (Czech)"), {}, true), f("vatNoteEn", L("Věta o DPH (anglicky)", "VAT sentence (English)"), {}, true),
        f("legalNote", L("Zápis v rejstříku, např. živnostenský rejstřík", "Registration line, e.g. trade register"), { rows: 2 }, true), f("invoiceFooter", L("Text v patičce faktury", "Invoice footer text"), { rows: 2 }, true))));

    view.append(card(L("Vzhled a jazyk", "Appearance and language"), L("Platí jen pro toto zařízení.", "Applies to this device only."),
      h("div", { class: "row-gap", style: { gap: "24px" } },
        h("div", { class: "seg" }, [["dark", L("Tmavý", "Dark")], ["light", L("Světlý", "Light")], ["system", L("Podle systému", "System")]].map(([v, lab]) => h("button", { type: "button", "aria-pressed": String(ui.theme === v), onclick: () => { setUi({ theme: v }); location.reload(); } }, lab))),
        h("div", { class: "seg" }, [["cs", "Čeština"], ["en", "English"]].map(([v, lab]) => h("button", { type: "button", "aria-pressed": String(ui.lang === v), onclick: () => { setUi({ lang: v }); location.reload(); } }, lab))),
        h("div", { class: "seg" }, [["gmail", "Gmail"], ["mailto", L("Poštovní aplikace", "Mail app")]].map(([v, lab]) => h("button", { type: "button", "aria-pressed": String(ui.mail === v), onclick: () => { setUi({ mail: v }); refresh(); } }, lab))))));

    // install
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (!standalone) {
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      view.append(card(L("Instalace do zařízení", "Install on your device"), L("Aplikace se otevře jako samostatné okno s vlastní ikonou a funguje i offline.", "The app opens in its own window with its own icon and also works offline."),
        window.__install ? h("button", { class: "btn primary", type: "button", onclick: async () => { window.__install.prompt(); await window.__install.userChoice; window.__install = null; refresh(); } }, icon("download"), L("Nainstalovat aplikaci", "Install the app")) : null,
        h("ul", { class: "sec", style: { margin: "12px 0 0", paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "6px" } },
          h("li", null, h("b", { style: { fontWeight: 500 } }, "iPhone / iPad (Safari): "), L("Sdílet → Přidat na plochu → Přidat.", "Share → Add to Home Screen → Add.")),
          h("li", null, h("b", { style: { fontWeight: 500 } }, "Android (Chrome): "), L("Menu ⋮ → Nainstalovat aplikaci.", "Menu ⋮ → Install app.")),
          h("li", null, h("b", { style: { fontWeight: 500 } }, L("Počítač (Chrome, Edge): ", "Computer (Chrome, Edge): ")), L("ikona instalace v adresním řádku, nebo menu → Nainstalovat.", "install icon in the address bar, or menu → Install.")),
          ios ? h("li", { class: "muted" }, L("Na iPhonu to musí být Safari, ne Chrome.", "On iPhone it has to be Safari, not Chrome.")) : null)));
    }

    // sync
    const sc = S.syncConfig();
    const tok = h("input", { class: "in", type: "password", placeholder: L("Synchronizační klíč", "Sync key"), value: sc.token || "", autocomplete: "off" });
    const status = h("p", { class: "mono muted" }, sc.token ? (S.meta().lastSync ? L("Poslední synchronizace ", "Last synced ") + new Date(S.meta().lastSync).toLocaleString() : L("Zatím nesynchronizováno", "Not synced yet")) : L("Synchronizace je vypnutá, data jsou jen v tomto prohlížeči.", "Sync is off, data lives only in this browser."));
    view.append(card(L("Synchronizace telefon ↔ počítač", "Phone ↔ computer sync"), L("Funguje po nasazení na Cloudflare s úložištěm KV. Do obou zařízení zadej stejný klíč.", "Works once deployed on Cloudflare with a KV store. Enter the same key on both devices."),
      h("div", { class: "row-gap" }, h("div", { style: { flex: "1 1 260px", maxWidth: "360px" } }, tok),
        h("button", { class: "btn", type: "button", onclick: async (e) => {
          S.setSyncConfig({ token: tok.value.trim() });
          if (!tok.value.trim()) { toast(L("Synchronizace vypnuta", "Sync turned off")); refresh(); return; }
          const b = e.currentTarget; b.disabled = true;
          try { await S.sync(); toast(L("Synchronizováno", "Synced")); refresh(); }
          catch (err) { toast(err.message === "token" ? L("Špatný klíč", "Wrong key") : L("Server nedostupný. Funguje jen na Cloudflare, ne na GitHub Pages.", "Server unreachable. It only works on Cloudflare, not on GitHub Pages.")); }
          finally { b.disabled = false; }
        } }, icon("refresh-cw"), L("Uložit a synchronizovat", "Save and sync"))),
      h("div", { style: { marginTop: "12px" } }, status)));

    // backup
    const meta = S.meta();
    const imp = h("input", { type: "file", accept: "application/json,.json", class: "sr", onchange: async (e) => {
      const file = e.target.files[0]; if (!file) return;
      if (!(await confirmBox(L("Import nahradí všechna data v tomto zařízení daty ze zálohy. Pokračovat?", "Import replaces all data on this device with the backup. Continue?"), L("Nahradit", "Replace")))) return;
      try { await S.importBackup(await file.text()); toast(L("Obnoveno ze zálohy", "Restored from backup")); location.hash = "#/dashboard"; refresh(); } catch { toast(L("Tohle není záloha business.app", "This is not a business.app backup")); }
    } });
    view.append(card(L("Záloha a data", "Backup and data"), L("Data jsou uložená v tomto prohlížeči. Záloha je jeden soubor, který obsahuje i nahrané soubory.", "Your data is stored in this browser. A backup is a single file that includes uploaded files."),
      h("div", { class: "row-gap" },
        h("button", { class: "btn primary", type: "button", onclick: async () => { download(`business-app-${new Date().toLocaleDateString("sv-SE")}.json`, await S.exportBackup()); refresh(); } }, icon("download"), L("Stáhnout zálohu", "Download backup")),
        h("button", { class: "btn", type: "button", onclick: () => imp.click() }, icon("upload"), L("Obnovit ze zálohy", "Restore from backup")), imp,
        h("span", { class: "mono muted" }, meta.lastBackup ? L("Poslední záloha ", "Last backup ") + fmtDate(new Date(meta.lastBackup).toLocaleDateString("sv-SE")) : L("Zatím bez zálohy", "No backup yet"))),
      h("div", { class: "hr" }),
      h("div", { class: "row-gap" },
        hasDemo() ? h("button", { class: "btn", type: "button", onclick: () => { removeDemo(); toast(L("Ukázková data odstraněna", "Sample data removed")); refresh(); } }, L("Odstranit ukázková data", "Remove sample data"))
          : h("button", { class: "btn", type: "button", onclick: () => { loadDemo(); toast(L("Ukázková data načtena", "Sample data loaded")); refresh(); } }, L("Načíst ukázková data", "Load sample data")),
        h("button", { class: "btn danger", type: "button", onclick: async () => { if (await confirmBox(L("Smazat úplně všechna data? Nejde to vrátit.", "Erase all data? This cannot be undone."), L("Smazat vše", "Erase all"))) { await S.wipeAll(); toast(L("Vše smazáno", "Everything erased")); location.hash = "#/dashboard"; refresh(); } } }, icon("trash-2"), L("Smazat všechna data", "Erase all data")))));

    view.append(h("p", { class: "mono muted" }, "business.app · Geist (OFL) · Lucide (ISC) · qrcode-generator (MIT) · unslop by @heydamir (CC BY 4.0)"));
  },
};
