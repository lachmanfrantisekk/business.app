import { plural, h, L, loc, money, sumBy, fmtSums, fmtDate, relDay, today, parse, ym, refresh, monthName, iso } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, empty, btn } from "../ui.js";
import { total, isOverdue, byIssued } from "./invoices.js";
import { incomeItems, expenseItems } from "./finance.js";
import { emailDialog } from "./templates.js";
import { editTask } from "./tasks.js";

const nf = (n) => new Intl.NumberFormat(loc(), { maximumFractionDigits: 1 }).format(n);
const compact = (n) => (n >= 1e6 ? nf(n / 1e6) + " M" : n >= 1e3 ? nf(n / 1e3) + " k" : nf(n));

function monthsBack(n) {
  const out = [];
  const d = new Date(); d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push({ key: iso(x).slice(0, 7), y: x.getFullYear(), m: x.getMonth() });
  }
  return out;
}

function chartSvg(months, w) {
  const H = 300, pl = 52, pr = 8, pt = 16, pb = 28;
  const plotW = Math.max(100, w - pl - pr);
  const maxI = Math.max(...months.map((m) => m.inc), 0);
  const maxE = Math.max(...months.map((m) => m.exp), 0);
  const sum = maxI + maxE;
  if (!sum) return "";
  const scale = (H - pt - pb) / sum;
  const axis = pt + maxI * scale;
  const step = plotW / months.length;
  const bw = Math.min(36, step * 0.56);
  let g = "";
  const half = maxI / 2;
  if (maxI) {
    g += `<line x1="${pl}" x2="${w - pr}" y1="${pt}" y2="${pt}" stroke="var(--line)"/><text x="${pl - 8}" y="${pt + 4}" text-anchor="end">${compact(maxI)}</text>`;
    g += `<line x1="${pl}" x2="${w - pr}" y1="${axis - half * scale}" y2="${axis - half * scale}" stroke="var(--line)"/><text x="${pl - 8}" y="${axis - half * scale + 4}" text-anchor="end">${compact(half)}</text>`;
  }
  g += `<line x1="${pl}" x2="${w - pr}" y1="${axis}" y2="${axis}" stroke="var(--line-2)"/><text x="${pl - 8}" y="${axis + 4}" text-anchor="end">0</text>`;
  if (maxE) g += `<text x="${pl - 8}" y="${axis + maxE * scale + 4}" text-anchor="end">−${compact(maxE)}</text>`;
  months.forEach((m, i) => {
    const x = pl + i * step + (step - bw) / 2;
    const hi = m.inc * scale, he = m.exp * scale;
    const label = `${monthName(m.y, m.m, "long")} ${m.y}: ${money(m.inc)} / −${money(m.exp)}`;
    g += `<g><title>${label}</title>`;
    if (hi > 0) g += `<rect x="${x}" y="${axis - hi}" width="${bw}" height="${hi}" rx="3" fill="${m.cur ? "var(--accent)" : "var(--text-3)"}" opacity="${m.cur ? 1 : 0.55}"/>`;
    if (he > 0) g += `<rect x="${x}" y="${axis + 1}" width="${bw}" height="${he}" rx="3" fill="var(--text-3)" opacity="0.28"/>`;
    g += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" ${m.cur ? 'style="fill:var(--text)"' : ""}>${monthName(m.y, m.m, "short").replace(".", "")}</text></g>`;
  });
  return `<svg class="chart" viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="img" aria-label="${L("Příjmy a výdaje za 12 měsíců", "Income and expenses over 12 months")}">${g}</svg>`;
}

function stat(label, value, delta, hot) {
  return h("div", { class: "card stat" }, h("div", { class: "l" }, hot ? h("span", { class: "dot" }) : null, label), h("div", { class: "v" }, value), delta ? h("div", { class: "d" }, delta) : null);
}

export default {
  id: "dashboard", icon: "layout-dashboard",
  label: () => L("Přehled", "Overview"),
  render(view) {
    const cfg = S.settings();
    const cur = cfg.currency;
    const t = today();
    const date = new Intl.DateTimeFormat(loc(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
    view.append(pageHead(L("Přehled", "Overview"), date));

    // banners
    const meta = S.meta();
    const hasData = ["clients", "invoices", "tasks", "notes", "leads"].some((n) => S.all(n).length);
    if (!cfg.name && !cfg.ico) {
      view.append(h("div", { class: "banner" }, h("span", { class: "dot" }), h("span", { class: "grow" }, L("Doplň své údaje (jméno, IČO, účet). Použijí se na fakturách.", "Add your business details (name, IČO, bank account). They are used on invoices.")),
        h("a", { class: "btn sm", href: "#/settings" }, L("Otevřít nastavení", "Open settings"))));
    }
    const age = meta.lastBackup ? (Date.now() - meta.lastBackup) / 864e5 : Infinity;
    if (hasData && age > 14 && !S.syncConfig().token) {
      view.append(h("div", { class: "banner" }, h("span", { class: "dot" }), h("span", { class: "grow" }, meta.lastBackup ? L("Poslední záloha je starší než 14 dní. Data jsou jen v tomto prohlížeči.", "Your last backup is over 14 days old. Data lives only in this browser.") : L("Zatím jsi nic nezálohoval. Data jsou jen v tomto prohlížeči.", "No backup yet. Data lives only in this browser.")),
        h("a", { class: "btn sm", href: "#/settings" }, L("Zálohovat", "Back up"))));
    }

    // numbers
    const invs = S.all("invoices");
    const waiting = invs.filter((i) => i.status === "sent");
    const overdue = waiting.filter(isOverdue);
    const inc = incomeItems(), exp = expenseItems();
    const thisM = t.slice(0, 7);
    const prev = new Date(); prev.setDate(1); prev.setMonth(prev.getMonth() - 1);
    const prevM = iso(prev).slice(0, 7);
    const incNow = sumBy(inc.filter((x) => ym(x.date || "") === thisM), (x) => x.amount, (x) => x.cur);
    const incPrev = (inc.filter((x) => ym(x.date || "") === prevM && x.cur === cur).reduce((a, x) => a + x.amount, 0));
    const nowPrimary = incNow[cur] || 0;
    const pct = incPrev ? Math.round(((nowPrimary - incPrev) / incPrev) * 100) : null;
    const tasksDue = S.all("tasks").filter((x) => !x.done && x.due && x.due <= t);
    const waitSums = sumBy(waiting, total, (i) => i.currency);
    const overSums = sumBy(overdue, total, (i) => i.currency);

    view.append(h("div", { class: "grid g4", style: { marginBottom: "16px" } },
      stat(L("Čeká na zaplacení", "Waiting for payment"), fmtSums(waitSums, cur), `${waiting.length} ` + plural(waiting.length, ["faktura", "faktury", "faktur"], ["invoice", "invoices"])),
      stat(L("Po splatnosti", "Overdue"), fmtSums(overSums, cur), overdue.length ? `${overdue.length} ` + plural(overdue.length, ["faktura", "faktury", "faktur"], ["invoice", "invoices"]) : L("nic nehoří", "nothing overdue"), overdue.length > 0),
      stat(L("Příjem tento měsíc", "Income this month"), fmtSums(incNow, cur), pct == null ? L("minulý měsíc bez příjmu", "no income last month") : `${pct > 0 ? "+" : ""}${pct} % ${L("oproti minulému měsíci", "vs last month")}`),
      stat(L("Úkoly k dnešku", "Tasks due today"), String(tasksDue.length), tasksDue.length ? L("včetně zpožděných", "including late ones") : L("nic nečeká", "nothing waiting"), tasksDue.some((x) => x.due < t))));

    // chart + today
    const months = monthsBack(12).map((m) => ({
      ...m, cur: m.key === thisM,
      inc: inc.filter((x) => ym(x.date || "") === m.key && x.cur === cur).reduce((a, x) => a + x.amount, 0),
      exp: exp.filter((x) => ym(x.date || "") === m.key && x.cur === cur).reduce((a, x) => a + x.amount, 0),
    }));
    const chartBox = h("div", { style: { minHeight: "300px" } });
    const yearInc = months.reduce((a, m) => a + m.inc, 0), yearExp = months.reduce((a, m) => a + m.exp, 0);
    const chartCard = h("div", { class: "card" },
      h("div", { class: "card-head" }, h("h2", null, L("Příjmy a výdaje, 12 měsíců", "Income and expenses, 12 months")),
        h("div", { class: "legend" }, h("span", null, h("i", { class: "sw", style: { background: "var(--accent)" } }), L("Tento měsíc", "This month")), h("span", null, h("i", { class: "sw", style: { background: "var(--text-3)", opacity: ".28" } }), L("Výdaje", "Expenses")))),
      chartBox,
      h("div", { class: "row-gap mono muted", style: { marginTop: "12px", gap: "24px" } }, h("span", null, L("Příjem ", "Income ") + money(yearInc, cur)), h("span", null, L("Výdaje ", "Expenses ") + money(yearExp, cur)), h("span", null, L("Zisk ", "Profit ") + money(yearInc - yearExp, cur))));
    const draw = () => {
      const w = Math.floor(chartBox.clientWidth || 640);
      const svg = chartSvg(months, w);
      chartBox.innerHTML = svg || "";
      if (!svg) chartBox.replaceChildren(empty(L("Graf se objeví, jakmile budou první zaplacené faktury nebo zapsané platby.", "The chart appears once there are paid invoices or recorded payments.")));
    };
    new ResizeObserver(() => draw()).observe(chartBox);

    // today list
    const events = S.all("events").filter((e) => e.date === t);
    const dueInv = waiting.filter((i) => i.due === t);
    const todayItems = [
      ...tasksDue.sort((a, b) => a.due.localeCompare(b.due)).map((x) => ({ k: "task", t: x.title, s: x.due < t ? L("zpožděno ", "late ") + relDay(x.due) : L("dnes", "today"), hot: x.due < t, go: () => editTask(x) })),
      ...events.map((e) => ({ k: "event", t: e.title, s: e.time || L("celý den", "all day"), href: "#/calendar" })),
      ...dueInv.map((i) => ({ k: "inv", t: L("Splatná faktura ", "Invoice due ") + i.number, s: money(total(i), i.currency), href: "#/invoices/" + i.id })),
    ];
    const todayCard = h("div", { class: "card flush" },
      h("div", { style: { padding: "20px 20px 0" } }, h("div", { class: "card-head" }, h("h2", null, L("Dnes", "Today")))),
      todayItems.length ? h("div", { class: "list" }, todayItems.map((x) => h(x.href ? "a" : "div", { class: "item" + (x.go ? " click" : ""), href: x.href, onclick: x.go },
        h("span", { class: "dot" + (x.hot || x.k !== "task" ? "" : " off") }),
        h("span", { class: "grow" }, h("div", { class: "t" }, x.t), h("div", { class: "s" }, x.s))))) : empty(L("Dnes nic nehoří.", "Nothing needs you today.")));
    view.append(h("div", { class: "grid g-main", style: { marginBottom: "16px" } }, chartCard, todayCard));
    requestAnimationFrame(draw);

    // invoices waiting + follow ups
    const sortedWait = [...waiting].sort((a, b) => String(a.due).localeCompare(String(b.due))).slice(0, 6);
    const invCard = h("div", { class: "card flush" },
      h("div", { style: { padding: "20px 20px 0" } }, h("div", { class: "card-head" }, h("h2", null, L("Faktury čekající na platbu", "Invoices waiting for payment")), h("a", { class: "btn ghost sm", href: "#/invoices" }, L("Všechny", "All")))),
      sortedWait.length ? h("div", { class: "list" }, sortedWait.map((i) => {
        const c = i.clientId && S.get("clients", i.clientId);
        const od = isOverdue(i);
        return h("div", { class: "item" },
          h("a", { class: "grow", href: "#/invoices/" + i.id, style: { textDecoration: "none", minWidth: 0 } }, h("div", { class: "t row-gap", style: { gap: "8px", flexWrap: "nowrap" } }, od ? h("span", { class: "dot" }) : null, h("span", { class: "mono" }, i.number), h("span", { class: "sec" }, c ? c.name : "")),
            h("div", { class: "s" }, (od ? L("po splatnosti od ", "overdue since ") : L("splatnost ", "due ")) + fmtDate(i.due))),
          h("span", { class: "amt num" }, money(total(i), i.currency)),
          od && c && c.email ? h("button", { class: "btn sm", type: "button", onclick: () => emailDialog({ client: c, invoice: i, kind: "reminder" }) }, icon("send"), h("span", { class: "hide-sm" }, L("Upomenout", "Remind"))) : null);
      })) : empty(L("Žádná faktura nečeká na platbu.", "No invoice is waiting for payment.")));

    const follow = S.all("leads").filter((l) => l.followUp && l.followUp <= t && !["won", "lost"].includes(l.status));
    const quotes = S.all("quotes").filter((q) => q.status === "sent");
    const fItems = [
      ...follow.map((l) => ({ t: l.name, s: L("ozvat se ", "follow up ") + relDay(l.followUp), href: "#/leads", hot: true })),
      ...quotes.map((q) => ({ t: L("Nabídka ", "Quote ") + q.number, s: L("čeká na odpověď", "waiting for an answer"), href: "#/quotes/" + q.id })),
    ];
    const fCard = h("div", { class: "card flush" },
      h("div", { style: { padding: "20px 20px 0" } }, h("div", { class: "card-head" }, h("h2", null, L("Ozvat se", "Follow up")))),
      fItems.length ? h("div", { class: "list" }, fItems.slice(0, 6).map((x) => h("a", { class: "item", href: x.href }, h("span", { class: "dot" + (x.hot ? "" : " off") }), h("span", { class: "grow" }, h("div", { class: "t" }, x.t), h("div", { class: "s" }, x.s))))) : empty(L("Nikdo nečeká na odpověď.", "Nobody is waiting on you.")));
    view.append(h("div", { class: "grid g2" }, invCard, fCard));
  },
};
