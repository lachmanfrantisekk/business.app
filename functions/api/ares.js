// Cloudflare Pages Function: GET /api/ares?ico=12345678
// Fallback for looking up a company by IČO in ARES when the browser is not allowed to call ARES directly.
export async function onRequestGet({ request }) {
  const ico = (new URL(request.url).searchParams.get("ico") || "").replace(/\D/g, "").padStart(8, "0");
  if (ico.length !== 8) return new Response("Bad ICO", { status: 400 });
  const r = await fetch("https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/" + ico, {
    headers: { Accept: "application/json" },
  });
  return new Response(await r.text(), {
    status: r.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" },
  });
}
