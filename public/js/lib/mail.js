// "Clicks to emails": one click opens a ready draft in Gmail (web) or the device mail app.
import { ui } from "../util.js";

const enc = encodeURIComponent;

export function openMail({ to = "", subject = "", body = "" }) {
  if (ui.mail === "gmail") {
    window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${enc(to)}&su=${enc(subject)}&body=${enc(body)}`, "_blank", "noopener");
  } else {
    location.href = `mailto:${to}?subject=${enc(subject)}&body=${enc(body).replace(/%0A/g, "%0D%0A")}`;
  }
}

// Replace {{placeholders}}; unknown ones become empty.
export const fill = (s, ctx) => String(s || "").replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (ctx[k] == null ? "" : ctx[k]));
