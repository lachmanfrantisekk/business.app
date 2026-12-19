// Cloudflare Worker: serves the app from ./public and handles two small API routes.
//   POST /api/sync        optional phone <-> computer sync (needs KV binding DATA and secret SYNC_TOKEN)
//   GET  /api/ares?ico=   fallback proxy for the ARES company register
import { merge } from "../public/js/lib/merge.js";

function same(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function sync(request, env) {
  const auth = request.headers.get("Authorization") || "";
  if (!env.SYNC_TOKEN || !same(auth, "Bearer " + env.SYNC_TOKEN)) return new Response("Unauthorized", { status: 401 });
  if (!env.DATA) return new Response("KV binding DATA is missing", { status: 500 });
  let body;
  try { body = await request.json(); } catch { return new Response("Bad JSON", { status: 400 }); }
  const raw = await env.DATA.get("state");
  const merged = merge(raw ? JSON.parse(raw) : null, body.state);
  delete merged.meta;
  const next = JSON.stringify(merged);
  if (next !== raw) await env.DATA.put("state", next);
  return new Response(next, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

async function ares(request) {
  const ico = (new URL(request.url).searchParams.get("ico") || "").replace(/\D/g, "").padStart(8, "0");
  if (ico.length !== 8) return new Response("Bad ICO", { status: 400 });
  const r = await fetch("https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/" + ico, { headers: { Accept: "application/json" } });
  return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/sync" && request.method === "POST") return sync(request, env);
    if (pathname === "/api/ares" && request.method === "GET") return ares(request);
    return new Response("Not found", { status: 404 });
  },
};
