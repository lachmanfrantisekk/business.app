// Sample data so the app can be explored before real data exists. Every sample record has demo:1 and can be removed in one click.
import * as S from "./store.js";
import { COLLECTIONS } from "./lib/merge.js";
import { today, addDays } from "./util.js";

const D = (n) => addDays(today(), n);

export function hasDemo() { return COLLECTIONS.some((n) => S.all(n).some((r) => r.demo)); }

export function removeDemo() {
  for (const n of COLLECTIONS) {
    const ids = S.all(n).filter((r) => r.demo).map((r) => r.id);
    if (ids.length) S.delMany(n, ids);
  }
}

export function loadDemo() {
  if (hasDemo()) return;
  const mk = (n, r) => S.put(n, { ...r, demo: 1 });
  const cl = [
    mk("clients", { name: "Pekárna U Lípy s.r.o.", contact: "Jana Nováková", email: "jana@pekarna-lipa.example", phone: "+420 777 111 222", ico: "12345678", street: "Lipová 12", city: "Pardubice", zip: "530 02", country: "CZ", status: "active", web: "pekarna-lipa.example" }),
    mk("clients", { name: "Autoservis Dvořák", contact: "Petr Dvořák", email: "petr@autoservis-dvorak.example", phone: "+420 602 333 444", ico: "87654321", street: "Průmyslová 4", city: "Hradec Králové", zip: "500 03", country: "CZ", status: "active" }),
    mk("clients", { name: "Nordlicht GmbH", contact: "Anna Keller", email: "anna.keller@nordlicht.example", ico: "", street: "Hafenstraße 8", city: "Dresden", zip: "01067", country: "DE", status: "active" }),
    mk("clients", { name: "Květinářství Růže", contact: "Marie Svobodová", email: "info@kvetiny-ruze.example", city: "Chrudim", country: "CZ", status: "prospect" }),
  ];
  const pr = [
    mk("projects", { name: "Web pekárny", clientId: cl[0].id, status: "active", pricing: "fixed", price: 38000, currency: "CZK", deadline: D(18), url: "pekarna-lipa.example", repo: "github.com/example/pekarna" }),
    mk("projects", { name: "Rezervační systém", clientId: cl[1].id, status: "active", pricing: "hourly", price: 1100, currency: "CZK", deadline: D(40) }),
    mk("projects", { name: "Redesign webu", clientId: cl[2].id, status: "planned", pricing: "fixed", price: 2400, currency: "EUR", deadline: D(60) }),
  ];

  // invoices (sequential numbers)
  const inv = (clientId, projectId, issuedAgo, dueIn, items, status, extra = {}) => {
    const issued = D(-issuedAgo);
    return mk("invoices", { number: S.nextNumber("invoices", ""), clientId, projectId, issued, taxable: issued, due: addDays(issued, dueIn), currency: "CZK", lang: "cs", status, items: items.map(([desc, qty, unit, price]) => ({ desc, qty, unit, price })), note: "", ...extra });
  };
  const paid = (ago, d = 10) => ({ paidAt: D(-ago + d) });
  inv(cl[0].id, pr[0].id, 150, 14, [["Návrh a webová prezentace", 1, "ks", 24000]], "paid", paid(150));
  inv(cl[1].id, pr[1].id, 122, 14, [["Analýza a návrh rezervací", 1, "ks", 18500]], "paid", paid(122));
  inv(cl[0].id, pr[0].id, 96, 14, [["Texty a fotografie", 1, "ks", 12000], ["Správa webu, 6 měsíců", 6, "měs.", 3333.33]], "paid", paid(96));
  inv(cl[1].id, pr[1].id, 66, 14, [["Programování, hodiny", 19, "h", 1100]], "paid", paid(66));
  inv(cl[2].id, pr[2].id, 50, 14, [["Website audit", 1, "ks", 1200]], "paid", { currency: "EUR", lang: "en", ...paid(50) });
  inv(cl[0].id, pr[0].id, 36, 14, [["Doplňující stránky", 5, "ks", 5500]], "paid", paid(36));
  inv(cl[0].id, pr[0].id, 12, 14, [["Úpravy webu a SEO", 1, "ks", 9500]], "paid", { paidAt: D(-2) });
  inv(cl[1].id, pr[1].id, 20, 14, [["Programování, hodiny", 22, "h", 1100]], "sent", { sentAt: D(-20) });
  inv(cl[0].id, pr[0].id, 5, 14, [["Doména a hosting na rok", 1, "ks", 1890]], "sent", { sentAt: D(-5) });
  inv(cl[1].id, pr[1].id, 0, 14, [["Programování, hodiny", 8, "h", 1100]], "draft");

  mk("quotes", { number: S.nextNumber("quotes", "N"), clientId: cl[3].id, issued: D(-8), validUntil: D(22), currency: "CZK", lang: "cs", status: "sent", items: [{ desc: "Web pro květinářství, 5 stránek", qty: 1, unit: "ks", price: 29000 }], note: "" });
  mk("quotes", { number: S.nextNumber("quotes", "N"), clientId: cl[2].id, issued: D(-60), validUntil: D(-30), currency: "EUR", lang: "en", status: "accepted", items: [{ desc: "Website redesign", qty: 1, unit: "pcs", price: 2400 }], note: "" });

  // money
  const tx = (type, ago, amount, category, description) => mk("transactions", { type, date: D(-ago), amount, currency: "CZK", category, description });
  for (const ago of [150, 120, 92, 62, 31, 4]) { tx("expense", ago, 480, "hosting", "Hosting a domény"); tx("expense", ago + 2, 1190, "software", "Předplatné nástrojů"); }
  tx("expense", 80, 14900, "equipment", "Monitor");
  tx("expense", 44, 2000, "marketing", "Vizitky a letáky");
  tx("income", 100, 3500, "maintenance", "Drobné úpravy, hotově");

  // leads
  const lead = (name, contact, city, status, follow, extra = {}) => mk("leads", { name, contact, city, status, followUp: follow, email: `info@${name.toLowerCase().replace(/[^a-z]/g, "")}.example`, ...extra });
  lead("Kavárna Zrno", "Tomáš Beneš", "Pardubice", "new", D(2));
  lead("Fitness Aréna", "Lenka Horká", "Pardubice", "contacted", D(-1));
  lead("Zubní ordinace Sladká", "MUDr. Klára Sladká", "Chrudim", "contacted", D(3));
  lead("Truhlářství Marek", "Jiří Marek", "Holice", "replied", D(1));
  lead("Penzion Na Výsluní", "Eva Králová", "Litomyšl", "meeting", D(5));
  lead("Květinářství Růže", "Marie Svobodová", "Chrudim", "proposal", D(7));

  // tasks
  const task = (title, list, due, extra = {}) => mk("tasks", { title, list, due, ...extra });
  task("Poslat podklady pekárně", "Weby", D(0), { projectId: pr[0].id, prio: "high" });
  task("Dokončit rezervační formulář", "Weby", D(3), { projectId: pr[1].id });
  task("Nasadit web pekárny na Cloudflare", "Weby", D(12), { projectId: pr[0].id });
  task("Připravit nabídku pro květinářství", "Weby", D(-2));
  task("Vyřídit IČO a živnostenský list", "Administrativa", D(10), { prio: "high" });
  task("Založit podnikatelský účet", "Administrativa", D(14));
  task("Napsat 10 oslovení místním firmám", "Marketing", D(4));
  task("Vytvořit ukázky prací na web", "Marketing", "");
  task("Zálohovat data aplikace", "Administrativa", D(-4), { done: true, doneAt: D(-3) });

  // events
  mk("events", { title: "Schůzka s pekárnou", date: D(0), time: "14:00", clientId: cl[0].id });
  mk("events", { title: "Prohlídka penzionu", date: D(5), time: "10:30" });
  mk("events", { title: "Odevzdání rezervačního systému", date: D(18), time: "" });

  // time
  const te = (ago, min, p, note) => mk("time", { date: D(-ago), minutes: min, projectId: p.id, clientId: p.clientId, note });
  te(0, 95, pr[1], "Rezervační formulář");
  te(1, 180, pr[0], "Úvodní stránka a menu");
  te(2, 240, pr[1], "Databáze rezervací");
  te(4, 130, pr[0], "Fotogalerie");
  te(6, 210, pr[1], "Přihlášení zákazníků");
  te(9, 60, pr[0], "Schůzka a podklady");

  mk("notes", { title: "Postup oslovení firem", body: "1. Najít firmy bez webu nebo se starým webem\n2. Zkontrolovat, zda můžu psát (souhlas, existující zákazník)\n3. Krátký email, první věta o nich\n4. Po 7 dnech jedno připomenutí", pinned: true });
  mk("notes", { title: "Nápady na ceník", body: "Web na míru od 20 000 Kč\nSpráva webu měsíčně\nHodinová sazba 1 100 Kč" });
}
