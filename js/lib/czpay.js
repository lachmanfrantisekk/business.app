// Czech payment helpers: account number -> IBAN, and the QR Platba string (SPAYD 1.0).
import qrcode from "./qrcode.mjs";

// "19-2000145399/0800" or "2000145399/0800" -> "CZ6508000000192000145399"
export function czToIban(acc) {
  const m = /^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/.exec(String(acc || "").replace(/\s/g, ""));
  if (!m) return null;
  const bban = m[3] + (m[1] || "").padStart(6, "0") + m[2].padStart(10, "0");
  const rem = BigInt(bban + "123500") % 97n; // C=12, Z=35, then 00
  return "CZ" + String(98n - rem).padStart(2, "0") + bban;
}

// Accepts an IBAN (any country) or a Czech account number. Returns an IBAN or null.
export function toIban(input) {
  const s = String(input || "").replace(/\s/g, "").toUpperCase();
  if (/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return s;
  return czToIban(s);
}

const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, " ").replace(/\*/g, " ").toUpperCase().slice(0, 60);

export function spayd({ iban, amount, cur, vs, msg, due }) {
  const p = ["SPD", "1.0", "ACC:" + iban, "AM:" + Number(amount).toFixed(2), "CC:" + cur];
  const v = String(vs || "").replace(/\D/g, "").slice(0, 10);
  if (v) p.push("X-VS:" + v);
  if (msg) p.push("MSG:" + plain(msg));
  if (due) p.push("DT:" + String(due).replace(/-/g, ""));
  return p.join("*");
}

export function qrSvg(text) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}
