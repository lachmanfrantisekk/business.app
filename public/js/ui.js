// Shared UI pieces: dialogs, forms, toast, page header.
import { h, L, byName } from "./util.js";
import { icon, iconHtml } from "./icons.js";
import * as S from "./store.js";
import { ares } from "./lib/ares.js";

export function toast(msg) {
  const t = h("div", { class: "toast", role: "status" }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

function open(dlg) {
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.showModal();
  return dlg;
}

export function confirmBox(message, okLabel) {
  return new Promise((resolve) => {
    let result = false;
    const dlg = h("dialog", { style: { width: "min(420px, calc(100vw - 24px))" } },
      h("div", { class: "dlg-head" }, h("h2", null, L("Opravdu?", "Are you sure?"))),
      h("div", { style: { padding: "20px" } }, message),
      h("div", { class: "dlg-foot" },
        h("span"),
        h("div", { class: "row-gap" },
          h("button", { class: "btn", type: "button", onclick: () => dlg.close() }, L("Zrušit", "Cancel")),
          h("button", { class: "btn primary", type: "button", onclick: () => { result = true; dlg.close(); } }, okLabel || L("Smazat", "Delete")))));
    dlg.addEventListener("close", () => resolve(result));
    open(dlg);
  });
}

const clientOpts = () => [["", "—"], ...S.all("clients").sort((a, b) => byName(a.name, b.name)).map((c) => [c.id, c.name])];
const projectOpts = () => [["", "—"], ...S.all("projects").sort((a, b) => byName(a.name, b.name)).map((p) => [p.id, p.name])];

// fields: [{k, label, type, options, full, required, def, step, rows, placeholder}]
export function formDialog({ title, fields, values = {}, onSave, onDelete, extra = [], width }) {
  const inputs = {};
  const body = h("div", { class: "dlg-body" });
  for (const f of fields) {
    const v = values[f.k] ?? f.def ?? "";
    let input;
    if (f.type === "select" || f.type === "client" || f.type === "project") {
      const opts = f.type === "client" ? clientOpts() : f.type === "project" ? projectOpts() : f.options;
      input = h("select", { class: "in" }, opts.map(([val, lab]) => h("option", { value: val }, lab)));
      input.value = v;
    } else if (f.type === "textarea") {
      input = h("textarea", { class: "in", rows: f.rows || 4, placeholder: f.placeholder }); input.value = v;
    } else if (f.type === "checkbox") {
      input = h("input", { type: "checkbox" }); input.checked = !!values[f.k];
    } else {
      input = h("input", { class: "in", type: f.type || "text", step: f.type === "number" ? (f.step || "any") : null, placeholder: f.placeholder, inputmode: f.inputmode });
      input.value = v;
    }
    if (f.required) input.required = true;
    inputs[f.k] = input;
    body.append(f.type === "checkbox"
      ? h("label", { class: "check" + (f.full ? " full" : "") }, input, f.label)
      : h("div", { class: "field" + (f.full ? " full" : "") }, h("label", null, f.label), input));
  }
  const read = () => {
    const out = {};
    for (const f of fields) {
      const i = inputs[f.k];
      out[f.k] = f.type === "checkbox" ? i.checked : f.type === "number" ? (i.value === "" ? null : Number(i.value)) : i.value.trim ? i.value.trim() : i.value;
    }
    return out;
  };
  let dlg;
  const form = h("form", { method: "dialog", onsubmit: (e) => {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    if (onSave(read()) !== false) dlg.close();
  } },
    h("div", { class: "dlg-head" }, h("h2", null, title), h("button", { class: "btn ghost icon sm", type: "button", "aria-label": L("Zavřít", "Close"), onclick: () => dlg.close(), html: iconHtml("x") })),
    body,
    h("div", { class: "dlg-foot" },
      h("div", { class: "row-gap" },
        onDelete && h("button", { class: "btn danger", type: "button", onclick: async () => { if (await confirmBox(L("Tuto položku smazat?", "Delete this item?"))) { onDelete(); dlg.close(); } } }, icon("trash-2"), L("Smazat", "Delete")),
        extra),
      h("div", { class: "row-gap" },
        h("button", { class: "btn", type: "button", onclick: () => dlg.close() }, L("Zrušit", "Cancel")),
        h("button", { class: "btn primary", type: "submit" }, L("Uložit", "Save")))));
  dlg = h("dialog", width ? { style: { width } } : null, form);
  open(dlg);
  const first = body.querySelector("input:not([type=checkbox]),select,textarea");
  if (first && !values.id) first.focus();
  return { dlg, inputs };
}

export function pageHead(title, sub, ...actions) {
  return h("div", { class: "page-head" },
    h("div", null, h("h1", null, title), sub ? h("p", { class: "sub" }, sub) : null),
    h("div", { class: "actions" }, actions));
}

export function empty(text, btn) {
  return h("div", { class: "empty" }, h("p", null, text), btn || null);
}

export function chips(items, current, onPick) {
  return h("div", { class: "tabs" }, items.map(([val, label, n]) =>
    h("button", { class: "chip", type: "button", "aria-pressed": String(val === current), onclick: () => onPick(val) },
      label, n != null ? h("span", { class: "n" }, n) : null)));
}

export const btn = (label, ic, opts = {}) =>
  h("button", { type: "button", ...opts, class: "btn " + (opts.class || "") }, ic ? icon(ic) : null, label);

export const iconBtn = (ic, label, onclick, cls = "") =>
  h("button", { type: "button", class: "btn ghost icon sm " + cls, "aria-label": label, title: label, onclick, html: iconHtml(ic) });

// "Fill from ARES" button for forms that have ico/name/dic/street/city/zip/country inputs.
export function aresButton(getInputs) {
  return h("button", { class: "btn", type: "button", onclick: async (e) => {
    const b = e.currentTarget, i = getInputs();
    b.disabled = true;
    try {
      const d = await ares(i.ico.value);
      if (!d) { toast(L("IČO nenalezeno", "IČO not found")); return; }
      for (const k of ["name", "dic", "street", "city", "zip", "country"]) if (i[k] && d[k]) { i[k].value = d[k]; i[k].dispatchEvent(new Event("change", { bubbles: true })); }
      i.ico.value = d.ico; i.ico.dispatchEvent(new Event("change", { bubbles: true }));
      toast(L("Doplněno z ARES", "Filled in from ARES"));
    } catch { toast(L("ARES teď není dostupný, vyplň ručně", "ARES is not reachable right now, fill in by hand")); }
    finally { b.disabled = false; }
  } }, icon("search"), L("Doplnit z ARES", "Fill from ARES"));
}
