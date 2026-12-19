import { h, L, fmtDate, byName, refresh, today } from "../util.js";
import { icon } from "../icons.js";
import * as S from "../store.js";
import { pageHead, formDialog, empty, chips, toast, iconBtn } from "../ui.js";

let filter = "all";
const KINDS = () => [["contract", L("Smlouva", "Contract")], ["brief", L("Zadání", "Brief")], ["asset", L("Podklady", "Assets")], ["other", L("Jiné", "Other")]];
const kLabel = (k) => (KINDS().find((x) => x[0] === k) || [0, k])[1];
const size = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " kB");

function editMeta(f) {
  formDialog({
    title: L("Soubor", "File"), values: f,
    fields: [
      { k: "name", label: L("Název", "Name"), required: true, full: true },
      { k: "kind", label: L("Druh", "Kind"), type: "select", options: KINDS() },
      { k: "clientId", label: L("Klient", "Client"), type: "client" },
      { k: "projectId", label: L("Projekt", "Project"), type: "project" },
      f.url !== undefined ? { k: "url", label: L("Odkaz", "Link"), full: true } : { k: "note", label: L("Poznámka", "Notes"), full: true },
    ],
    onSave: (v) => { S.put("files", { ...f, ...v }); refresh(); },
    onDelete: () => { S.del("files", f.id); refresh(); },
  });
}
function addLink() {
  formDialog({
    title: L("Přidat odkaz", "Add a link"), values: { kind: "other" },
    fields: [
      { k: "name", label: L("Název", "Name"), required: true, full: true },
      { k: "url", label: L("Odkaz (např. Google Drive)", "Link (e.g. Google Drive)"), required: true, full: true },
      { k: "kind", label: L("Druh", "Kind"), type: "select", options: KINDS() },
      { k: "clientId", label: L("Klient", "Client"), type: "client" },
    ],
    onSave: (v) => { S.put("files", { ...v, url: /^https?:/.test(v.url) ? v.url : "https://" + v.url, added: today() }); refresh(); },
  });
}
async function upload(fileList) {
  for (const f of fileList) {
    if (f.size > 25 * 1048576) { toast(L(`${f.name} je větší než 25 MB, použij odkaz`, `${f.name} is over 25 MB, use a link instead`)); continue; }
    const rec = S.put("files", { name: f.name, type: f.type, size: f.size, kind: "other", added: today() });
    await S.putBlob(rec.id, f);
  }
  toast(L("Nahráno", "Uploaded")); refresh();
}
async function open(f) {
  if (f.url) { window.open(f.url, "_blank", "noopener"); return; }
  const b = await S.getBlob(f.id);
  if (!b) { toast(L("Soubor na tomto zařízení není (nahrávají se jen lokálně)", "This file is not on this device (uploads stay local)")); return; }
  const a = h("a", { href: URL.createObjectURL(b), download: f.name, target: "_blank" });
  document.body.append(a); a.click(); a.remove();
}

export default {
  id: "files", icon: "paperclip",
  label: () => L("Smlouvy a soubory", "Contracts and files"),
  render(view) {
    const all = S.all("files");
    const input = h("input", { type: "file", multiple: true, class: "sr", onchange: (e) => upload([...e.target.files]) });
    view.append(pageHead(L("Smlouvy a soubory", "Contracts and files"), L("Nahrané soubory zůstávají v tomto zařízení a jsou v záloze. Odkazy se synchronizují.", "Uploaded files stay on this device and are in the backup. Links sync."),
      h("button", { class: "btn", type: "button", onclick: addLink }, icon("link"), L("Přidat odkaz", "Add link")),
      h("button", { class: "btn primary", type: "button", onclick: () => input.click() }, icon("upload"), L("Nahrát soubor", "Upload file")), input));
    if (!all.length) { view.append(h("div", { class: "card" }, empty(L("Zatím žádné soubory.", "No files yet.")))); return; }
    view.append(h("div", { style: { marginBottom: "16px" } }, chips([["all", L("Vše", "All")], ...KINDS()], filter, (v) => { filter = v; refresh(); })));
    const rows = all.filter((f) => filter === "all" || f.kind === filter).sort((a, b) => String(b.added).localeCompare(String(a.added)) || byName(a.name, b.name));
    view.append(h("div", { class: "card flush" }, rows.length ? rows.map((f) => {
      const c = f.clientId && S.get("clients", f.clientId);
      return h("div", { class: "item" },
        icon(f.url ? "link" : "file-text"),
        h("span", { class: "grow click", style: { cursor: "pointer" }, onclick: () => open(f) }, h("div", { class: "t" }, f.name), h("div", { class: "s" }, [c && c.name, f.size ? size(f.size) : "", f.added ? fmtDate(f.added) : ""].filter(Boolean).join(" · "))),
        h("span", { class: "tag hide-sm" }, kLabel(f.kind)),
        iconBtn(f.url ? "external-link" : "download", L("Otevřít", "Open"), () => open(f)),
        iconBtn("pencil", L("Upravit", "Edit"), () => editMeta(f)));
    }) : empty(L("V tomto filtru nic není.", "Nothing in this filter."))));
  },
};
