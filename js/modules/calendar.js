import { h, L, today, iso, monthName, loc, fmtDate, refresh } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, iconBtn } from "../ui.js";
import { editTask } from "./tasks.js";

let cursor = (() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; })();

export function editEvent(e = {}) {
  const gcal = (v) => {
    const d = (v.date || today()).replace(/-/g, "");
    const dates = v.time ? `${d}T${v.time.replace(":", "")}00/${d}T${String(Math.min(23, +v.time.slice(0, 2) + 1)).padStart(2, "0")}${v.time.slice(3)}00` : `${d}/${d}`;
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(v.title || "")}&dates=${dates}&details=${encodeURIComponent(v.note || "")}`;
  };
  let F;
  F = formDialog({
    title: e.id ? L("Událost", "Event") : L("Nová událost", "New event"),
    values: { date: today(), ...e },
    fields: [
      { k: "title", label: L("Název", "Title"), required: true, full: true },
      { k: "date", label: L("Datum", "Date"), type: "date", required: true },
      { k: "time", label: L("Čas", "Time"), type: "time" },
      { k: "clientId", label: L("Klient", "Client"), type: "client", full: true },
      { k: "note", label: L("Poznámka", "Notes"), type: "textarea", full: true },
    ],
    extra: [h("button", { class: "btn", type: "button", onclick: () => window.open(gcal({ title: F.inputs.title.value, date: F.inputs.date.value, time: F.inputs.time.value, note: F.inputs.note.value }), "_blank", "noopener") }, icon("external-link"), L("Do Google Kalendáře", "To Google Calendar"))],
    onSave: (v) => { S.put("events", { ...e, ...v }); refresh(); },
    onDelete: e.id ? () => { S.del("events", e.id); refresh(); } : undefined,
  });
}

export default {
  id: "calendar", icon: "calendar",
  label: () => L("Kalendář", "Calendar"),
  newLabel: () => L("Nová událost", "New event"),
  create: () => editEvent(),
  render(view) {
    const { y, m } = cursor;
    const go = (d) => { const n = new Date(y, m + d, 1); cursor = { y: n.getFullYear(), m: n.getMonth() }; refresh(); };
    view.append(pageHead(`${monthName(y, m)} ${y}`.replace(/^./, (c) => c.toUpperCase()), L("Události, termíny úkolů a splatnosti faktur", "Events, task deadlines and invoice due dates"),
      iconBtn("chevron-left", L("Předchozí měsíc", "Previous month"), () => go(-1)),
      h("button", { class: "btn", type: "button", onclick: () => { const d = new Date(); cursor = { y: d.getFullYear(), m: d.getMonth() }; refresh(); } }, L("Dnes", "Today")),
      iconBtn("chevron-right", L("Další měsíc", "Next month"), () => go(1)),
      h("button", { class: "btn primary", type: "button", onclick: () => editEvent() }, icon("plus"), L("Nová událost", "New event"))));

    const first = new Date(y, m, 1);
    const offset = (first.getDay() + 6) % 7; // week starts on Monday
    const start = new Date(y, m, 1 - offset);
    const events = S.all("events"), tasks = S.all("tasks").filter((t) => !t.done && t.due), invs = S.all("invoices").filter((i) => i.status === "sent" && i.due);
    const dows = [...Array(7)].map((_, i) => new Intl.DateTimeFormat(loc(), { weekday: "short" }).format(new Date(2024, 0, 1 + i)));
    const grid = h("div", { class: "cal" }, dows.map((d) => h("div", { class: "dow" }, d)));
    const t = today();
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const s = iso(d);
      if (i >= 35 && d.getMonth() !== m) break;
      const evs = events.filter((e) => e.date === s).sort((a, b) => String(a.time).localeCompare(String(b.time)));
      const ts = tasks.filter((x) => x.due === s), is = invs.filter((x) => x.due === s);
      grid.append(h("div", { class: "day" + (d.getMonth() !== m ? " out" : "") + (s === t ? " today" : ""), onclick: () => editEvent({ date: s }) },
        h("div", { class: "dn" }, d.getDate()),
        evs.map((e) => h("div", { class: "ev ev-event", title: e.title, onclick: (ev) => { ev.stopPropagation(); editEvent(e); } }, (e.time ? e.time + " " : "") + e.title)),
        ts.slice(0, 2).map((x) => h("div", { class: "ev ev-sys", title: x.title, onclick: (ev) => { ev.stopPropagation(); editTask(x); } }, "○ " + x.title)),
        is.map((x) => h("div", { class: "ev ev-sys", onclick: (ev) => { ev.stopPropagation(); location.hash = "#/invoices/" + x.id; } }, "▪ " + x.number)),
        (evs.length || ts.length || is.length) ? h("span", { class: "has dot" }) : null));
    }
    view.append(h("div", { class: "card flush" }, grid));
    view.append(h("div", { class: "legend", style: { marginTop: "12px", gap: "24px" } }, h("span", null, h("i", { class: "sw", style: { background: "var(--accent-soft)", border: "1px solid var(--line-2)" } }), L("Událost", "Event")), h("span", null, "○ " + L("termín úkolu", "task deadline")), h("span", null, "▪ " + L("splatnost faktury", "invoice due"))));
  },
};
