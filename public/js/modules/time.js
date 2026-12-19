import { h, L, today, fmtDate, hours, money, byName, refresh, relDay, parse, iso } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, empty, toast, confirmBox } from "../ui.js";

export function editEntry(t = {}) {
  formDialog({
    title: t.id ? L("Záznam času", "Time entry") : L("Přidat čas", "Add time"),
    values: { date: today(), ...t, hours: t.minutes ? Math.round((t.minutes / 60) * 100) / 100 : "" },
    fields: [
      { k: "date", label: L("Datum", "Date"), type: "date", required: true },
      { k: "hours", label: L("Hodiny (např. 1,5)", "Hours (e.g. 1.5)"), type: "number", required: true },
      { k: "projectId", label: L("Projekt", "Project"), type: "project" },
      { k: "clientId", label: L("Klient (bez projektu)", "Client (without a project)"), type: "client" },
      { k: "note", label: L("Co jsi dělal", "What you did"), full: true },
    ],
    onSave: (v) => {
      const { hours: hh, ...rest } = v;
      const p = rest.projectId && S.get("projects", rest.projectId);
      S.put("time", { ...t, ...rest, clientId: p ? p.clientId : rest.clientId, minutes: Math.max(1, Math.round((hh || 0) * 60)) });
      refresh();
    },
    onDelete: t.id ? () => { S.del("time", t.id); refresh(); } : undefined,
  });
}

function stopTimer() {
  const tm = S.meta().timer;
  if (!tm) return;
  const minutes = Math.max(1, Math.round((Date.now() - tm.start) / 60000));
  const p = tm.projectId && S.get("projects", tm.projectId);
  S.put("time", { date: iso(new Date(tm.start)), minutes, projectId: tm.projectId || "", clientId: p ? p.clientId : "", note: tm.note || "" });
  S.setMeta({ timer: null });
  toast(L(`Zapsáno ${hours(minutes)} h`, `Logged ${hours(minutes)} h`));
  refresh();
}

export default {
  id: "time", icon: "timer",
  label: () => L("Čas", "Time"),
  render(view) {
    const all = S.all("time");
    const t0 = today();
    const d = parse(t0); const dow = (d.getDay() + 6) % 7;
    const weekStart = (() => { const x = new Date(d); x.setDate(d.getDate() - dow); return iso(x); })();
    const sum = (f) => all.filter(f).reduce((a, t) => a + (t.minutes || 0), 0);
    const unb = all.filter((t) => !t.invoiceId);
    const rate = S.settings().hourlyRate || 0;

    view.append(pageHead(L("Čas", "Time"), L("Měření a zápis odpracovaného času", "Track and log the time you work"),
      h("button", { class: "btn primary", type: "button", onclick: () => editEntry() }, icon("plus"), L("Přidat čas ručně", "Add time by hand"))));

    // timer
    const tm = S.meta().timer;
    const clock = h("div", { class: "timer-big" }, "0:00:00");
    const tick = () => {
      if (!document.body.contains(clock)) { clearInterval(iv); return; }
      const s = Math.floor((Date.now() - tm.start) / 1000);
      clock.textContent = `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    };
    let iv;
    const projSel = h("select", { class: "in", "aria-label": L("Projekt", "Project") }, h("option", { value: "" }, L("Bez projektu", "No project")), S.all("projects").filter((p) => p.status !== "done").sort((a, b) => byName(a.name, b.name)).map((p) => h("option", { value: p.id }, p.name)));
    const note = h("input", { class: "in", placeholder: L("Na čem pracuješ", "What are you working on"), "aria-label": L("Popis", "Description") });
    if (tm) { projSel.value = tm.projectId || ""; note.value = tm.note || ""; projSel.disabled = true; note.addEventListener("input", () => S.setMeta({ timer: { ...S.meta().timer, note: note.value } })); }
    const toggle = tm
      ? h("button", { class: "btn primary", type: "button", onclick: stopTimer }, icon("square"), L("Zastavit a zapsat", "Stop and log"))
      : h("button", { class: "btn primary", type: "button", onclick: () => { S.setMeta({ timer: { start: Date.now(), projectId: projSel.value, note: note.value.trim() } }); refresh(); } }, icon("play"), L("Spustit", "Start"));
    view.append(h("div", { class: "card", style: { marginBottom: "16px" } },
      h("div", { class: "row-gap", style: { justifyContent: "space-between", alignItems: "center" } },
        h("div", { class: "row-gap", style: { gap: "16px", flexWrap: "wrap" } }, tm ? h("span", { class: "dot" }) : null, clock),
        h("div", { class: "row-gap", style: { flex: 1, minWidth: "260px", justifyContent: "flex-end" } }, h("div", { style: { flex: "1 1 180px", maxWidth: "240px" } }, projSel), h("div", { style: { flex: "2 1 220px", maxWidth: "360px" } }, note), toggle))));
    if (tm) { tick(); iv = setInterval(tick, 1000); }

    view.append(h("div", { class: "grid g3", style: { marginBottom: "16px" } },
      h("div", { class: "card stat" }, h("div", { class: "l" }, L("Tento týden", "This week")), h("div", { class: "v" }, hours(sum((t) => t.date >= weekStart)) + " h")),
      h("div", { class: "card stat" }, h("div", { class: "l" }, L("Tento měsíc", "This month")), h("div", { class: "v" }, hours(sum((t) => t.date.slice(0, 7) === t0.slice(0, 7))) + " h")),
      h("div", { class: "card stat" }, h("div", { class: "l" }, L("Nevyfakturováno", "Unbilled")), h("div", { class: "v" }, hours(unb.reduce((a, t) => a + (t.minutes || 0), 0)) + " h"),
        rate ? h("div", { class: "d" }, "≈ " + money((unb.reduce((a, t) => a + (t.minutes || 0), 0) / 60) * rate, S.settings().currency)) : h("div", { class: "d" }, L("Nastav hodinovou sazbu v Nastavení", "Set an hourly rate in Settings")))));

    if (!all.length) { view.append(h("div", { class: "card" }, empty(L("Zatím žádný zapsaný čas.", "No time logged yet.")))); return; }

    // unbilled -> invoice
    const clientsWith = [...new Set(unb.map((t) => t.clientId).filter(Boolean))].map((id) => S.get("clients", id)).filter(Boolean);
    if (clientsWith.length) {
      view.append(h("div", { class: "row-gap", style: { marginBottom: "16px" } }, h("span", { class: "sec" }, L("Vyfakturovat čas pro:", "Invoice time for:")),
        clientsWith.map((c) => h("a", { class: "btn sm", href: `#/invoices/new?client=${c.id}&unbilled=1` }, icon("receipt"), c.name))));
    }

    const days = {};
    for (const t of all) (days[t.date] ||= []).push(t);
    const card = h("div", { class: "card flush" });
    Object.keys(days).sort().reverse().slice(0, 60).forEach((day) => {
      const tot = days[day].reduce((a, t) => a + (t.minutes || 0), 0);
      card.append(h("div", { class: "group-title row-gap", style: { justifyContent: "space-between" } }, h("span", null, `${relDay(day)} · ${fmtDate(day)}`), h("span", { class: "mono" }, hours(tot) + " h")));
      days[day].forEach((t) => {
        const p = t.projectId && S.get("projects", t.projectId);
        const c = t.clientId && S.get("clients", t.clientId);
        const inv = t.invoiceId && S.get("invoices", t.invoiceId);
        card.append(h("div", { class: "item click", onclick: () => editEntry(t) },
          h("span", { class: "grow" }, h("div", { class: "t" }, t.note || (p ? p.name : L("Bez popisu", "No description"))), h("div", { class: "s" }, [p && p.name, c && c.name].filter(Boolean).join(" · "))),
          inv ? h("span", { class: "tag hide-sm" }, inv.number) : null,
          h("span", { class: "mono", style: { width: "56px", textAlign: "right" } }, hours(t.minutes))));
      });
    });
    view.append(card);
  },
};
