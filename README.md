# business.app

Personal business console for frantiseklachman.com™: tasks, projects, calendar, time, leads, clients, quotes, invoices (QR payment, print to PDF), income and expenses, files, email templates, notes. Czech/English, dark/light.

No build step. Plain HTML, CSS and JavaScript modules.

## Run locally
    cd public && python3 -m http.server 8123
    open http://localhost:8123
(The /api routes only work when deployed on Cloudflare.)

## Deploy (GitHub -> Cloudflare Workers with static assets)
1. Cloudflare dashboard > Workers & Pages > Create > Import a repository > pick this repo.
2. Build command: empty. Deploy command: `npx wrangler deploy`. The project name must match `name` in `wrangler.jsonc` (`business-app`).
3. Custom domain: Worker > Settings > Domains & Routes > Add > Custom domain > `businessapp.frantiseklachman.com`.
4. Optional, phone <-> computer sync:
   - Storage & databases > KV > Create a namespace `business-app-data`, copy its ID.
   - Add to `wrangler.jsonc`: `"kv_namespaces": [{ "binding": "DATA", "id": "<the id>" }]`, commit, push.
   - Worker > Settings > Variables and Secrets > add secret `SYNC_TOKEN` (a long random string).
   - In the app: Settings > Sync, enter the same key on each device.
5. Recommended: Cloudflare Zero Trust > Access > protect `businessapp.frantiseklachman.com` so only your email can open it.

Layout: `public/` is the app (static files), `src/worker.js` handles `/api/sync` and `/api/ares`.

## Data
Everything is stored in the browser (IndexedDB). Use Settings > Download backup regularly.
Uploaded files stay on the device they were uploaded to (included in the backup); links sync.

## Credits
Geist (SIL OFL), Lucide icons (ISC), qrcode-generator (MIT). Design approach: unslop by Damir Sokolovsky (@heydamir), CC BY 4.0.
