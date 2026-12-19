# business.app

Personal business console for frantiseklachman.com™: tasks, projects, calendar, time, leads, clients, quotes, invoices (QR payment, print to PDF), income and expenses, files, email templates, notes. Czech/English, dark/light.

No build step. Plain HTML, CSS and JavaScript modules.

## Run locally
    python3 -m http.server 8123
    open http://localhost:8123

## Deploy (GitHub -> Cloudflare Pages)
1. Push this folder to a GitHub repository.
2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git > pick the repo.
   Framework preset: None. Build command: empty. Build output directory: `/`.
3. Custom domain: Pages project > Custom domains > `businessapp.frantiseklachman.com` (Cloudflare adds the DNS record when the domain is on Cloudflare).
4. Optional, phone <-> computer sync:
   - Workers & Pages > KV > Create namespace `business-app-data`.
   - Pages project > Settings > Bindings > add KV namespace, variable name `DATA`.
   - Settings > Variables and secrets > add secret `SYNC_TOKEN` (a long random string).
   - Redeploy, then in the app: Settings > Sync, enter the same key on each device.
5. Recommended: Cloudflare Zero Trust > Access > protect `businessapp.frantiseklachman.com` so only your email can open it.

Sync and the ARES fallback live in `functions/` and only work on Cloudflare Pages, not on GitHub Pages.

## Data
Everything is stored in the browser (IndexedDB). Use Settings > Download backup regularly.
Uploaded files stay on the device they were uploaded to (included in the backup); links sync.

## Credits
Geist (SIL OFL), Lucide icons (ISC), qrcode-generator (MIT). Design approach: unslop by Damir Sokolovsky (@heydamir), CC BY 4.0.
