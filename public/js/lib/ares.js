// Look up a Czech company by IČO in ARES (the state register).
// Tries ARES directly from the browser first, then the /api/ares function on Cloudflare.
const BASE = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/";

function parse(d) {
  const s = d.sidlo || {};
  const num = [s.cisloDomovni, s.cisloOrientacni].filter(Boolean).join("/");
  const street = s.nazevUlice ? `${s.nazevUlice} ${num}`.trim() : `${s.nazevCastiObce || s.nazevObce || ""} ${s.cisloDomovni || ""}`.trim();
  const psc = String(s.psc || "").replace(/^(\d{3})(\d{2})$/, "$1 $2");
  return { name: d.obchodniJmeno || "", ico: d.ico || "", dic: d.dic || "", street, city: s.nazevObce || "", zip: psc, country: "CZ" };
}

// Resolves to {name, ico, dic, street, city, zip, country}, null when not found, throws when unreachable.
export async function ares(icoRaw) {
  const ico = String(icoRaw || "").replace(/\D/g, "").padStart(8, "0");
  if (ico.length !== 8) throw new Error("bad ico");
  let lastErr;
  for (const url of [BASE + ico, "/api/ares?ico=" + ico]) {
    try {
      const r = await fetch(url, { headers: { Accept: "application/json" } });
      const json = (r.headers.get("content-type") || "").includes("json");
      if ((r.status === 404 || r.status === 400) && json) return null;
      if (!r.ok) throw new Error("http " + r.status);
      return parse(await r.json());
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("unreachable");
}
