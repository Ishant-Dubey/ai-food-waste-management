# Backend Migration Notes — FastAPI to Cloudflare Workers

This document tracks every command, configuration change, repeat deployment step, and rollback procedure for migrating the Verdant backend (`backend/main.py`) to Cloudflare Workers while keeping the React frontend (`web/`) deployed on Vercel.

---

## Architecture Overview

- **Frontend (unchanged):** `web/` hosted on **Vercel** (`https://verdant-waste.vercel.app`, static React + Vite SPA).
- **Backend API (target):** New `worker/` project hosted on **Cloudflare Workers** (JavaScript/TypeScript edge runtime).
- **ML Inference (`/api/predict`):** Trained SVR weights (`models/*.pkl`) exported once to JSON and evaluated in JavaScript inside the Worker.
- **Operational Database (Cloudflare D1):** Bound as `DB` (`verdant-waste-db`, schemas in `worker/migrations/0001_init.sql`, `0002_auth_businesses.sql`, `0003_ngo_contacts.sql`, & `0004_google_oauth.sql`) storing `users`, `sessions`, `oauth_states`, `oauth_tickets`, `businesses`, `business_users`, and tenant-scoped `inventory_logs`, `predictions`, `donation_handovers`, and `ngo_contact_logs` alongside the read-only 8,000-record 2025 historical baseline.
- **Knowledge Base RAG (`/api/chat`):** PDFs (`data/knowledges_base/`) chunked once and stored in **Cloudflare Vectorize**, embedded via **Workers AI** (`@cf/baai/bge-small-en-v1.5`), and answered via **Groq** (`GROQ_API_KEY` stored as a Cloudflare Worker secret).
- **Original Python Backend (preserved):** `backend/` remains untouched in Git so local Python development and rollback remain possible at any time.

---

## Commands Log

*(Commands will be recorded here step-by-step as they are approved and executed.)*

| # | Command | What It Does | Why We Used It | Scope (Local / Cloud) |
|---|---|---|---|---|
| 1 | `node -v; npm -v; bun -v` | Prints installed versions of Node.js (`v22.22.2`), npm (`12.0.2`), and Bun (`1.3.4`). | Verify JS tooling availability before initializing `worker/`. | Local (read-only) |
| 2 | `cd worker; npm install --save-dev wrangler` | Installs Wrangler locally into `worker/node_modules/` and records it in `worker/package.json`. | Pin the Cloudflare CLI version per-project (`esbuild` and `workerd` postinstall scripts were blocked by npm 12 `allowScripts`). | Local project only |
| 3 | `cd worker; npm install-scripts approve esbuild workerd` | Approves `esbuild@0.28.2` and `workerd@1.20261207.1` in `allowScripts` inside `worker/package.json`. | Allow Wrangler's JS bundler and local runtime engine install scripts to execute. | Local project only |
| 4 | `cd worker; npm rebuild esbuild workerd` | Runs the newly approved `postinstall` scripts (`rebuilt dependencies successfully`). | Finish setting up `esbuild` and `workerd` native Windows binaries so Wrangler runs cleanly. | Local project only |
| 5 | `cd worker; npx wrangler whoami` | Confirmed Wrangler `4.172.0` is authenticated via OAuth (`Account ID: 2d3281882a993ca0c36f74a5a370160d`). | Verify Cloudflare login and inspect token permissions before creating cloud resources. | Local + Cloudflare read-only |
| 6 | `cd worker; npx wrangler vectorize create food-waste-kb --dimensions=384 --metric=cosine` | Returned `vectorize.index.duplicate_name` (code `3002`) — `food-waste-kb` already exists in the account. | Provision Vectorize index for 384-dim cosine similarity RAG chunks. | Cloudflare account (no change made) |
| 7 | `cd worker; npx wrangler vectorize info food-waste-kb` | Confirmed `food-waste-kb` has `dimensions: 384` and `vectorCount: 0` (empty). | Verify dimensions and whether any vectors already exist before reusing `food-waste-kb`. | Cloudflare read-only |
| 8 | `cd worker; npx wrangler vectorize list --json` | Confirmed `food-waste-kb` uses `config.dimensions: 384` and `config.metric: "cosine"`. | Verify the distance metric matches `@cf/baai/bge-small-en-v1.5`. | Cloudflare read-only |
| 9 | `cd worker; npx wrangler kv namespace create PREDICTIONS_KV` | Created KV namespace `PREDICTIONS_KV` (`id: 35915dd5596247328b5b1070c41c6c96`). | Persist recent SVR predictions across stateless Worker invocations. | Cloudflare account |
| 10 | `.\.venv\Scripts\python.exe -u worker\scripts\export_assets.py` | Exported `svr_model.json` (`662.6 KB`), `snapshot.json` (`61.3 KB`), and `records.json` (`284.7 KB`) and verified `< 1e-9` parity with scikit-learn. | Convert Python `.pkl` / CSV assets into JSON for fast JS Worker inference and analytics. | Local project (`worker/src/data/`) |
| 11 | `.\.venv\Scripts\python.exe -u worker\scripts\extract_chunks.py` | Extracted 1,077 PDF text chunks + page metadata from `data/knowledges_base/` into `worker/scripts/chunks.json`. | Prepare chunks for `@cf/baai/bge-small-en-v1.5` embedding and Vectorize upload. | Local project only |
| 12 | `cd worker; npx wrangler dev --config scripts/wrangler.embed.jsonc --port 8799` | Launched temporary local Workers AI proxy (`http://127.0.0.1:8799`) bound to remote `env.AI` (stopped after batch embedding). | Generate `@cf/baai/bge-small-en-v1.5` embeddings using your authenticated Wrangler session. | Local + Workers AI remote |
| 13 | `node worker/scripts/build_ndjson.mjs` | Embedded all 1,077 chunks in batches of 20 and wrote `worker/embeddings.ndjson`. | Format 384-dim vectors and metadata (< 10 KiB/vector) for Vectorize bulk insert. | Local + Workers AI remote |
| 14 | `cd worker; npx wrangler vectorize insert food-waste-kb --file=embeddings.ndjson` | Enqueued all 1,077 vectors into `food-waste-kb` (in 1000 + 77 vector batches). | Populate Cloudflare Vectorize with the embedded PDF knowledge base. | Cloudflare Vectorize |
| 15 | `worker/.dev.vars` populated from `.env` + `npx wrangler vectorize info food-waste-kb` | Copied `GROQ_API_KEY` locally for Wrangler dev/secret upload; verified index status. | Keep secrets out of Git while enabling local Worker testing and atomic secret deployment. | Local (`.gitignore`d) + Cloudflare read-only |
| 16 | `cd worker; npx wrangler dev --remote --port 8787` + endpoint test suite | Tested all 9 endpoints + `OPTIONS` CORS locally against remote AI, Vectorize, and KV (`1085.35 KiB` bundle). Fixed `vectorCount` property check in `worker/src/chat.js`. | Verify exact FastAPI schema parity before publishing to production. | Local dev server + remote bindings |
| 17 | `cd worker; npx wrangler vectorize upsert food-waste-kb --file=tail77.ndjson` + `npx wrangler vectorize info food-waste-kb` | Confirmed all `1077` vectors (`doc_0..doc_1076`, 384 dims) are indexed and queryable. | Ensure the final 77-vector batch finished processing cleanly. | Cloudflare Vectorize |
| 18 | `cd worker; npx wrangler deploy --secrets-file .dev.vars` | Deployed `verdant-food-waste-api` (`https://verdant-food-waste-api.verdant-ai.workers.dev`, Version `77dc523b-eb31-44b8-bfec-111e2ec2a528`, 18 ms startup, `1080.45 KiB` / `175.87 KiB` gzip) and uploaded `GROQ_API_KEY` as an encrypted Worker secret. | Publish the live, always-on Cloudflare Worker backend. | Cloudflare production |
| 19 | Live smoke tests against `https://verdant-food-waste-api.verdant-ai.workers.dev` + KV cleanup | Verified `OPTIONS`, `/api/health` (`1077` chunks), `/api/metadata`, `/api/dashboard`, `/api/analytics`, `/api/predict`, `/api/advisory`, `/api/chat/status`, and `/api/chat` (`200`, `fssai.pdf p. 6`), then removed the synthetic test KV key. | Confirm every live production route and CORS works for `https://verdant-waste.vercel.app`. | Cloudflare production |

---

## Configuration Changes Log

*(New files and configuration edits will be recorded here.)*

- Created `MIGRATION_NOTES.md` to document commands, configs, redeployments, and rollbacks.
- Created `worker/package.json` (`verdant-food-waste-api`) with `dev`, `dev:local`, and `deploy` scripts for Wrangler (updated with `devDependencies` for `wrangler` and `allowScripts` for `esbuild@0.28.2` & `workerd@1.20261207.1`).
- Created `worker/.gitignore` to keep local Wrangler caches (`.wrangler/`), local secrets (`.dev.vars`), `node_modules/`, and temporary Vectorize files (`embeddings.ndjson`, `scripts/chunks.json`) out of Git.
- Created `worker/scripts/export_assets.py` and generated `worker/src/data/svr_model.json`, `snapshot.json`, and `records.json`.
- Created `worker/wrangler.jsonc` binding `AI` (Workers AI), `VECTORIZE` (`food-waste-kb`), and `PREDICTIONS_KV` (`35915dd5596247328b5b1070c41c6c96`).
- Created Worker API modules: `worker/src/index.js`, `worker/src/analytics.js`, `worker/src/predict.js`, `worker/src/chat.js`, `worker/src/db.js`, `worker/src/auth.js`, and `worker/src/schema.js`.
- Created Cloudflare D1 migrations `worker/migrations/0001_init.sql` (`inventory_logs`, `predictions`, `donation_handovers`) and `worker/migrations/0002_auth_businesses.sql` (`users`, `businesses`, `business_users`, `sessions`, and tenant ownership columns) and added `DB` binding + `"local"` dev environment to `worker/wrangler.jsonc`.
- Added PBKDF2-SHA256 authentication (`/api/auth/signup`, `/login`, `/logout`, `/me`), business profile/team association APIs (`/api/businesses*`), strict `business_users` database access control, read-only enforcement on `INV*` baseline records, and live D1 SQL metrics on `/api/dashboard`.
- Protected frontend operational routes (`/dashboard`, `/predict`, `/donations`, `/business`) via `ProtectedRoute`, added `/login`, `/signup`, and `/business` workspaces, and connected Dashboard/Advisory/Predictor to business-scoped live D1 persistence.
- Created temporary indexing helpers (`worker/scripts/extract_chunks.py`, `worker/scripts/embed_helper.js`, `worker/scripts/wrangler.embed.jsonc`, `worker/scripts/build_ndjson.mjs`) and removed temporary intermediate files (`chunks.json`, `embeddings.ndjson`, `tail77.ndjson`) after upload.
- Created `worker/.dev.vars` (gitignored) with `GROQ_API_KEY` from `.env` and uploaded it to Cloudflare as an encrypted Worker secret (`verdant-food-waste-api`).
- Added Google OAuth 2.0 PKCE + OIDC verification (`worker/src/googleOAuth.js`, `worker/migrations/0004_google_oauth.sql`, `/api/auth/providers`, `/api/auth/google/start`, `/api/auth/google/callback`, `/api/auth/google/exchange`) with automatic starter workspace creation for first-time Google users and account linking on verified matching emails, plus `GoogleAuthButton` on `/login` and `/signup`.

---

## How to Repeat the Deployment

1. **If `models/*.pkl` or `dataset/food_waste_dataset.csv` changed:**
   ```powershell
   .\.venv\Scripts\python.exe -u worker\scripts\export_assets.py
   ```
   (Also sync updated `web/src/data/fallbackSnapshot.json` / `offlineRecords.json` first if the dataset changed.)

2. **If PDFs in `data/knowledges_base/` changed:**
   ```powershell
   .\.venv\Scripts\python.exe -u worker\scripts\extract_chunks.py
   # Terminal 1:
   cd worker; npx wrangler dev --config scripts/wrangler.embed.jsonc --port 8799
   # Terminal 2:
   node worker/scripts/build_ndjson.mjs
   cd worker; npx wrangler vectorize upsert food-waste-kb --file=embeddings.ndjson
   ```
   Then remove `worker/scripts/chunks.json` and `worker/embeddings.ndjson`.

3. **Provision / migrate Cloudflare D1 (`DB`) and redeploy Worker:**
   - First-time remote D1 setup (if `database_id` in `worker/wrangler.jsonc` is still placeholder `00000000-0000-0000-0000-000000000000`):
     ```powershell
     cd worker
     npx wrangler login
     npx wrangler d1 create verdant-waste-db
     # Paste the returned database_id into worker/wrangler.jsonc under d1_databases[0].database_id
     npx wrangler d1 migrations apply DB --remote
     ```
   - Local D1 migration & offline dev server:
     ```powershell
     cd worker
     npm run db:migrate:local
     npm run dev:local
     ```
   - Redeploy the Cloudflare Worker (`worker/src/*` or `worker/wrangler.jsonc` changed):
     ```powershell
     cd worker; npx wrangler deploy
     ```
   - To rotate `GROQ_API_KEY`:
     ```powershell
     cd worker; npx wrangler secret put GROQ_API_KEY
     ```
   - **Enable Google Sign-In (OAuth 2.0):**
     1. In **Google Cloud Console → APIs & Services → Credentials**, create an **OAuth client ID** (**Web application**) and add these **Authorized redirect URIs**:
        - Local dev: `http://127.0.0.1:8787/api/auth/google/callback`
        - Production: `https://verdant-food-waste-api.verdant-ai.workers.dev/api/auth/google/callback`
     2. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to `worker/.dev.vars` for local dev (`npm run dev:local`) and upload them to Cloudflare production:
        ```powershell
        cd worker
        npx wrangler secret put GOOGLE_CLIENT_ID
        npx wrangler secret put GOOGLE_CLIENT_SECRET
        ```
     3. Apply migration `0004_google_oauth.sql` (`npm run db:migrate:local` locally, `npm run db:migrate:remote` in production) **before** deploying (`npx wrangler deploy`), since `ensureSchema(db)` also auto-patches missing columns on first request.
     4. Optional: if deploying the frontend to an additional domain or preview origin, set `ALLOWED_FRONTEND_ORIGINS` (comma-separated origins) in `worker/wrangler.jsonc`.

4. **Connect / update the Vercel frontend (`https://verdant-waste.vercel.app`):**
   - In **Vercel Dashboard → Project Settings → Environment Variables**, set `VITE_API_URL` = `https://verdant-food-waste-api.verdant-ai.workers.dev` (no trailing slash).
   - Trigger **Deployments → Redeploy** so Vite bakes `VITE_API_URL` into the build.

---

## How to Roll Back if Something Breaks

1. **Backend Worker rollback (instant, Cloudflare):**
   - List recent versions and roll back inside `worker/`:
     ```powershell
     cd worker; npx wrangler deployments list
     cd worker; npx wrangler rollback
     ```
   - Or revert to an earlier deployment in **Cloudflare Dashboard → Workers & Pages → `verdant-food-waste-api` → Deployments**.
2. **Frontend rollback (instant, Vercel):**
   - In **Vercel Dashboard → Deployments**, promote the previous working deployment, or remove `VITE_API_URL` and redeploy (the React app automatically falls back to **Offline Snapshot Mode** via `web/src/data/fallbackSnapshot.json`).
3. **Full Python fallback:**
   - The original FastAPI app in `backend/main.py` is completely untouched and can still be launched anywhere with `uvicorn backend.main:app --host 0.0.0.0 --port 8000`.
