// Cloudflare Pages Function: POST /api/sync
// Keeps one JSON document in a KV namespace (binding name: DATA) and merges what the app sends.
// Needs: KV binding "DATA" and a secret environment variable "SYNC_TOKEN" (Pages > Settings).
import { merge } from "../../js/lib/merge.js";

function same(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function onRequestPost({ request, env }) {
  const auth = request.headers.get("Authorization") || "";
  if (!env.SYNC_TOKEN || !same(auth, "Bearer " + env.SYNC_TOKEN)) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (!env.DATA) return new Response("KV binding DATA is missing", { status: 500 });
  let body;
  try { body = await request.json(); } catch { return new Response("Bad JSON", { status: 400 }); }
  const raw = await env.DATA.get("state");
  const current = raw ? JSON.parse(raw) : null;
  const merged = merge(current, body.state);
  delete merged.meta;
  const next = JSON.stringify(merged);
  if (next !== raw) await env.DATA.put("state", next);
  return new Response(next, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
