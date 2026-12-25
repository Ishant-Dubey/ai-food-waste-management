# Verdant — AI Food Waste Reduction & Donation Advisory

[![Live Web App](https://img.shields.io/badge/Web%20App-verdant--waste.vercel.app-0A0D08.svg?logo=vercel&logoColor=white)](https://verdant-waste.vercel.app)
[![Cloudflare Worker API](https://img.shields.io/badge/API-Cloudflare%20Workers-F38020.svg?logo=cloudflare&logoColor=white)](https://verdant-food-waste-api.verdant-ai.workers.dev/api/health)
[![Cloudflare D1](https://img.shields.io/badge/Database-Cloudflare%20D1-F38020.svg?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/d1/)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/Python%20API-FastAPI-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python Version](https://img.shields.io/badge/Python-3.13%2B-blue.svg?logo=python&logoColor=white)](https://www.python.org/)
[![Scikit-Learn](https://img.shields.io/badge/ML-Scikit--Learn-F7931E.svg?logo=scikit-learn&logoColor=white)](https://scikit-learn.org/)
[![Streamlit App](https://img.shields.io/badge/Legacy%20UI-Streamlit-FF4B4B.svg?logo=streamlit&logoColor=white)](https://aifoodwaste.streamlit.app)

> **Live Web App:** [verdant-waste.vercel.app](https://verdant-waste.vercel.app)  
> **Production API:** [verdant-food-waste-api.verdant-ai.workers.dev](https://verdant-food-waste-api.verdant-ai.workers.dev/api/health)  
> **Legacy Streamlit Demo:** [aifoodwaste.streamlit.app](https://aifoodwaste.streamlit.app)

---

## About the Project

**Verdant** is a full-stack AI-based food waste reduction, surplus redistribution, and food safety advisory platform for restaurants, cafeterias, cloud kitchens, and supermarkets, aligned with **UN SDG 12.3** (halving global per-capita food waste).

It combines:

1. **SVR Waste Prediction Engine:** Predicts expected food waste (in kg) from inventory, storage temperature, shelf life, promotional, weather, and cyclical date features. Trained in scikit-learn (`models/*.pkl`) and exported to JSON for exact RBF kernel parity inside the Cloudflare Worker (`worker/src/data/svr_model.json`, `< 1e-9` difference).
2. **Cloudflare Worker Production API (`worker/`):** Always-on edge backend powering authentication (email/password PBKDF2-SHA256 + Google OAuth 2.0 PKCE), multi-tenant business workspaces, team invites, persistent operational inventory/prediction/handover storage on **Cloudflare D1**, nearby NGO discovery, and **Workers AI + Vectorize** RAG chat.
3. **Preserved FastAPI Python Backend (`backend/`):** Local Python API providing SVR inference, dataset analytics, deterministic cold-chain donation advisory, NGO discovery parity, and **ChromaDB + SentenceTransformers** RAG Q&A.
4. **Dual-Stack RAG Knowledge Assistant (`worker/src/chat.js` & `backend/chatbot/`):** Indexes WHO, UNEP, FAO, and FSSAI PDF manuals and answers food safety and surplus handling questions via Groq-hosted `qwen/qwen3.8-27b` with page-level PDF source citations.
5. **Verdant React 19 + Vite Web App (`web/`):** Multi-page interface featuring a Three.js interactive particle hero, protected business workspaces, live inventory logging, exploratory segment analysis, SVR predictor, donation handover checklist, nearby NGO discovery & outreach logs, persistent floating AI assistant drawer, and automatic **Offline Snapshot Mode** fallback when the API is unreachable.
6. **Standalone Streamlit App (`frontend/app.py`):** Preserved lightweight Streamlit interface for direct local or Streamlit Cloud usage.

---

## Architecture

```mermaid
flowchart LR
    Web["React 19 + Vite SPA\n(web/ on Vercel)"] -->|"/api/*"| Worker["Cloudflare Worker\n(worker/src/index.js)"]
    Worker --> SVR["JS RBF SVR Engine\n(svr_model.json)"]
    Worker --> D1[("Cloudflare D1\n(verdant-waste-db)")]
    Worker --> Vec[("Vectorize + Workers AI\n(food-waste-kb)")]
    Worker --> Groq["Groq LLM\n(qwen/qwen3.8-27b)"]
    Worker --> NGOs["NGO Directories\n(Registry, OSM, GiveFood)"]
    Web -.->|"Optional local proxy"| FastAPI["FastAPI Backend\n(backend/main.py)"]
    FastAPI --> Chroma[("ChromaDB + MiniLM\n(data/vector_store)")]
    FastAPI --> Groq
```

| Layer | Production Stack | Local Python Alternative |
|---|---|---|
| Frontend | `web/` (React 19, Vite, Tailwind CSS v4) on **Vercel** (`web/wrangler.jsonc` also included for Cloudflare static assets) | `web/` proxied via `VITE_PROXY_TARGET=http://127.0.0.1:8000`, or `frontend/app.py` (Streamlit) |
| Backend API | `worker/` (`verdant-food-waste-api` on **Cloudflare Workers**) | `backend/main.py` (**FastAPI** + Uvicorn) |
| ML Inference | Exported RBF SVR weights evaluated in JS (`worker/src/predict.js`) | Serialized `models/SVR_Food_Waste.pkl` via scikit-learn |
| Database & Auth | **Cloudflare D1** (`verdant-waste-db`), PBKDF2-SHA256 + Google OAuth 2.0 PKCE, KV cache (`PREDICTIONS_KV` for NGO lookups) | Read-only CSV baseline + in-memory session predictions |
| RAG Embeddings & Store | **Workers AI** (`@cf/baai/bge-small-en-v1.5`, 384-dim) + **Cloudflare Vectorize** (`food-waste-kb`, 1,077 chunks) | **SentenceTransformers** (`all-MiniLM-L6-v2`) + **ChromaDB** (`data/vector_store/`) |
| LLM | **Groq** API (`qwen/qwen3.8-27b`) | **Groq** via `langchain-groq` (`qwen/qwen3.8-27b`) |

See [`MIGRATION_NOTES.md`](MIGRATION_NOTES.md) for the full FastAPI → Cloudflare Workers migration log, deployment steps, and rollback commands.

---

## Web Application Pages & Features

| Route | Access | View | Capabilities |
|---|---|---|---|
| `/` | Public | Overview (`LandingPage`) | Three.js particle scatter hero, UN SDG 12.3 context, live/offline telemetry, forecast preview, and category storage highlights |
| `/login` | Public | Sign In (`AuthPage`) | Email/password login and Google OAuth 2.0 sign-in (when configured) |
| `/signup` | Public | Create Account (`AuthPage`) | Multi-step onboarding to create a business profile or join one via invite code, plus Google sign-up |
| `/dashboard` | Protected | Food Waste Dashboard (`DashboardPage`) | Combined or live-only D1 KPIs, monthly/category/facility charts, operational priorities, saved SVR predictions, live inventory CRUD modal (`InventoryLogModal`), read-only baseline rows (`INV*`), and CSV export |
| `/business` | Protected | Business Profiles & Team (`BusinessPage`) | Switch active business workspace, create/edit facilities, copy invite codes, and manage team members (`owner` / `manager` / `member` roles) |
| `/predict` | Protected | SVR Food Waste Predictor (`PredictPage`) | Live regression form, cyclical date feature inspection, peer benchmark comparison, operational recommendations, and donation readiness preview (persisted to D1) |
| `/analysis` | Public | Waste Analysis (`AnalysisPage`) | Multi-filter slicing across 8,000 historical records (plus scoped live records when signed in), temporal trends, temperature/shelf-life sensitivity, and segment comparisons |
| `/donations` | Protected | Donation Advisory (`DonationPage`) | Deterministic surplus triage (`Source Reduction Priority`, `Temperature Review Required`, `Time-Critical Same-Day Advisory`, `Recommended for Redistribution Planning`), persisted cold-chain handover checklists, nearby NGO discovery (`NgoDiscoverySection`), and outreach logging (`NgoContactModal`) |
| `/chat` | Public | Food Safety Assistant (`ChatPage`) | Full-page PDF knowledge copilot with configurable `top_k` retrieval (1–10), starter prompts, and page-level PDF citations (also available anywhere via the floating `ChatDrawer`) |
| `/about` | Public | Methodology & SDG 12.3 (`AboutPage`) | Dataset schema, preprocessing pipeline, model benchmark comparisons, and held-out test residual distribution |

---

## Backend API Endpoints

Production routes are served by [`worker/src/index.js`](worker/src/index.js) (local dev on `http://127.0.0.1:8787`). [`backend/main.py`](backend/main.py) (local dev on `http://127.0.0.1:8000`, interactive docs at `/docs`) preserves a subset of non-auth endpoints for local Python development.

### Authentication & Business Workspaces (Cloudflare Worker)

| Method & Path | Auth | Description |
|---|---|---|
| `POST /api/auth/signup` | Public | Creates a user account, hashes password with PBKDF2-SHA256, and creates or joins a business |
| `POST /api/auth/login` | Public | Authenticates via email/password and issues an `HttpOnly` cookie + Bearer session token |
| `POST /api/auth/logout` | Public | Revokes the active session and clears the session cookie |
| `GET /api/auth/me` | Required | Returns the current user, linked businesses, active business, and session expiry |
| `GET /api/auth/providers` | Public | Reports enabled auth providers (`password` and `google`) |
| `GET /api/auth/google/start` | Public | Begins Google OAuth 2.0 PKCE + OIDC flow with CSRF state and nonce |
| `GET /api/auth/google/callback` | Public | Verifies Google ID token, links/creates user (and starter workspace if new), and redirects with a one-time exchange ticket |
| `POST /api/auth/google/exchange` | Public | Exchanges the short-lived OAuth ticket for a Verdant session |
| `GET /api/businesses` · `POST /api/businesses` | Required | Lists linked businesses or creates a new facility profile with a generated invite code |
| `POST /api/businesses/active` | Required | Switches the active business on the current session |
| `POST /api/businesses/join` | Required | Joins an existing business using its `VRD-XXXX-XXXX` invite code |
| `PATCH /api/businesses/{business_id}` | Required | Updates business metadata (name, type, location) |
| `GET/POST /api/businesses/{business_id}/members` | Required | Lists members or adds a member by email |
| `DELETE /api/businesses/{business_id}/members/{user_id}` | Required | Removes a member from the business |

### Core Analytics, ML, Operational CRUD, NGOs & RAG

| Method & Path | Worker Auth | FastAPI | Description |
|---|---|---|---|
| `GET /api/health` | Public | Yes | Service status, SVR metadata, dataset record count, D1/RAG/Google OAuth status |
| `GET /api/metadata` | Public | Yes | Categorical options, per-category median presets, waste reasons, donation options, and benchmarks |
| `GET /api/analytics` | Public* | Yes | Filtered aggregations (`business_type`, `food_category`, `weather`, `promotion`, `waste_level`; *`scope=live` or `business_id` requires auth on Worker) |
| `GET /api/dashboard` | Required | Yes | KPIs, chart breakdowns, recent inventory (`INV*` baseline + live D1 logs on Worker), saved predictions, handovers, and test residual buckets |
| `GET /api/inventory` · `POST /api/inventory` | Required | — | Lists or creates tenant-scoped live inventory logs in D1 |
| `PATCH/DELETE /api/inventory/{id}` | Required | — | Updates or deletes a user's business-scoped live inventory log (`INV*` baseline rows are read-only) |
| `POST /api/predict` | Required | Yes | Runs SVR inference, generates recommendations and donation advisory, and persists prediction (D1 on Worker, in-memory on FastAPI) |
| `GET /api/predictions` · `DELETE /api/predictions/{id}` | Required | `GET` only | Lists saved SVR predictions (or deletes one on Worker) |
| `POST /api/advisory` | Required | Yes | Evaluates standalone donation readiness tier, recoverable surplus estimate, and safety checklist |
| `GET/POST /api/advisory/handovers` | Required | — | Lists or creates persisted donation handover records with checklist verification state |
| `PATCH/DELETE /api/advisory/handovers/{id}` | Required | — | Updates verification/dispatch status or deletes a handover record |
| `GET /api/ngos/providers` | Required | Yes | Lists configured NGO directory adapters and status |
| `GET /api/ngos/discover` | Required | Yes | Discovers nearby food banks/NGOs by location or `lat`/`lon`, `radius_km`, `query`, and `food_category` |
| `GET/POST /api/ngos/contact-logs` | Required | — | Lists or records business-scoped NGO donation outreach logs |
| `GET /api/chat/status` | Public | Yes | Reports `GROQ_API_KEY`, LLM/embedding models, vector store chunk count, and indexed PDFs |
| `POST /api/chat` | Public | Yes | Retrieves top-$k$ chunks (1–10) and returns a Groq answer with PDF filename, page, and excerpt citations |

---

## Database & Multi-Tenant Auth (Cloudflare D1)

Migrations live in [`worker/migrations/`](worker/migrations/) and are also auto-verified via `ensureSchema(db)` inside [`worker/src/schema.js`](worker/src/schema.js):

- `0001_init.sql` — `inventory_logs`, `predictions`, `donation_handovers`
- `0002_auth_businesses.sql` — `users`, `businesses`, `business_users` (many-to-many with `owner` / `manager` / `member` roles), `sessions`, plus tenant ownership columns on operational tables
- `0003_ngo_contacts.sql` — `ngo_contact_logs`
- `0004_google_oauth.sql` — `google_sub` / `avatar_url` / `auth_provider` columns on `users`, `oauth_states`, and `oauth_tickets`

Operational records are strictly scoped to the user's authorized businesses. Historical 2025 baseline rows (`INV*`) remain read-only.

---

## Nearby NGO Discovery

Implemented in [`worker/src/ngos.js`](worker/src/ngos.js) and mirrored in [`backend/ngo_directory.py`](backend/ngo_directory.py). Aggregates real public directories without fabricating contacts, addresses, or pickup support:

- **Verified Food-Rescue Registry** (`worker/src/data/verified_ngos.json` — 9 regional food-rescue hubs & food banks)
- **OpenStreetMap** (Overpass API, Photon geocoder, and Nominatim search/reverse lookup)
- **GiveFood UK Directory** (verified UK food banks & current item needs, no key required)
- **Google Places API v1** (optional — enabled when `GOOGLE_PLACES_API_KEY` is set)
- **Custom Regional NGO Directory Adapter** (optional — enabled when `NGO_DIRECTORY_API_URL` and optional `NGO_DIRECTORY_API_KEY` are set)

---

## RAG Knowledge Base

Source PDFs live in [`data/knowledges_base/`](data/knowledges_base/):

- `five_keys_to_safer_food_manual.pdf` — WHO Five Keys to Safer Food Manual
- `food_waste_index_report_2024.pdf` — UNEP Food Waste Index Report 2024
- `fssai.pdf` — FSSAI Food Safety & Surplus Guidance
- `Reducing food loss and waste in the processing, distribution and retail operations of micro, small and medium-sized food processing enterprises.pdf` — FAO MSME Food Loss & Waste Reduction Guide

Indexing pipelines:

- **Cloudflare Worker:** 1,077 chunks extracted by `worker/scripts/extract_chunks.py`, embedded via Workers AI (`@cf/baai/bge-small-en-v1.5`, 384-dim cosine), stored in **Cloudflare Vectorize** (`food-waste-kb`).
- **FastAPI / CLI:** Chunked via `RecursiveCharacterTextSplitter`, embedded locally with SentenceTransformers (`all-MiniLM-L6-v2`), persisted in **ChromaDB** (`data/vector_store/`, built automatically on startup when empty).

---

## Dataset & Features

The regression model is trained on 8,000 inventory records (`6,400` train / `1,600` test) with the following features:

| Feature | Type | Description |
|---|---|---|
| `Business_Type` | Categorical | `Cafeteria`, `Cloud Kitchen`, `Restaurant`, `Supermarket` |
| `Food_Category` | Categorical | `Bakery`, `Dairy`, `Fruits`, `Meat`, `Prepared Food`, `Vegetables` |
| `Purchase_Quantity` | Numeric | Total quantity purchased (kg / units) |
| `Daily_Demand` | Numeric | Expected daily customer demand |
| `Shelf_Life_Days` | Numeric | Shelf life in days |
| `Storage_Temperature` | Numeric | Storage temperature in °C |
| `Promotion` | Binary | Whether an active promotion is running (`Yes` / `No`) |
| `Weather` | Categorical | `Sunny`, `Cloudy`, `Rainy`, `Hot` |
| `Date` | Datetime | Transformed into cyclical `weekday` & `month` sin/cos features |
| **`Waste_Quantity`** | **Target (Numeric)** | **Recorded food waste in kg** |

---

## Model & Evaluation

A Support Vector Regressor (SVR) was tuned using 5-fold cross-validation (`GridSearchCV`).

- **Algorithm:** Support Vector Regressor (`SVR`)
- **Best Parameters:** `kernel='rbf'`, `C=100`, `gamma=0.01`, `epsilon=1.0`
- **Edge Runtime Parity:** Weights, scaler stats, and peer averages are exported via [`worker/scripts/export_assets.py`](worker/scripts/export_assets.py) into `worker/src/data/svr_model.json` and verified to match scikit-learn within `< 1e-9`.

### Performance Metrics

| Metric | Training Set | Testing Set |
|---|---|---|
| **$R^2$ Score** | **0.9546** | **0.9531** |
| **Mean Absolute Error (MAE)** | **1.50 kg** | **1.61 kg** |
| **Mean Squared Error (MSE)** | **11.88** | **14.32** |
| **5-Fold Cross-Validation $R^2$** | — | **0.9388** |

### Baseline Comparison

| Model | Test MAE | Test MSE | Test $R^2$ |
|---|---|---|---|
| Linear Regression | 4.19 kg | 59.98 | 0.8037 |
| K-Nearest Neighbors ($k=5$) | 3.59 kg | 46.96 | 0.8463 |
| Decision Tree Regressor | 1.70 kg | 26.44 | 0.9135 |
| Support Vector Regressor (Baseline) | 1.54 kg | 34.40 | 0.8874 |
| **Fine-Tuned SVR** | **1.61 kg** | **14.32** | **0.9531** |

---

## Project Structure

```text
ai-food-waste-management/
├── worker/                          # Primary production backend (Cloudflare Workers)
│   ├── wrangler.jsonc               # Bindings: AI, VECTORIZE, PREDICTIONS_KV, DB (plus local env)
│   ├── package.json                 # Wrangler scripts (dev, dev:local, deploy, db:migrate:*)
│   ├── migrations/                  # D1 SQL migrations (0001_init .. 0004_google_oauth)
│   ├── scripts/                     # Asset export (export_assets.py) & Vectorize indexing helpers
│   └── src/
│       ├── index.js                 # Worker router, CORS, auth/business/CRUD/NGO/RAG endpoints
│       ├── auth.js                  # PBKDF2-SHA256 auth, sessions, business RBAC & invites
│       ├── googleOAuth.js           # Google OAuth 2.0 PKCE + OIDC ID-token verification
│       ├── db.js                    # D1 query & mutation helpers
│       ├── schema.js                # Runtime idempotent D1 schema verification
│       ├── predict.js               # JS RBF SVR inference, recommendations & donation advisory
│       ├── analytics.js             # Historical + live aggregation engine
│       ├── ngos.js                  # Multi-provider NGO discovery service
│       ├── chat.js                  # Workers AI + Vectorize + Groq RAG handler
│       └── data/                    # svr_model.json, snapshot.json, records.json, verified_ngos.json
├── backend/                         # Preserved local Python backend (FastAPI)
│   ├── main.py                      # FastAPI server (SVR inference, analytics, advisory, NGOs, RAG)
│   ├── ngo_directory.py             # Python NGO discovery parity module
│   └── chatbot/                     # CLI entrypoint, PyMuPDF loader, MiniLM embeddings, ChromaDB, Groq LLM
├── web/                             # React 19 + Vite + Tailwind CSS v4 frontend
│   ├── package.json                 # Dependencies (Recharts, Three.js, Motion, Lucide, Radix)
│   ├── vite.config.js               # Vite build chunking & /api dev proxy (default :8787)
│   ├── vercel.json                  # Vercel SPA rewrites & immutable asset cache headers
│   ├── wrangler.jsonc               # Optional Cloudflare static assets config
│   └── src/
│       ├── pages/                   # Landing, Auth, Dashboard, Business, Predict, Analysis, Donation, Chat, About
│       ├── components/              # Layout, Navbar, Footer, ProtectedRoute, auth/, chat/, dashboard/, donations/, motion/, shared/, ui/
│       ├── context/AppContext.jsx   # Shared auth, business scope, API, offline fallback & chat state
│       ├── data/                    # Offline snapshot & 8,000-record client fallback data
│       └── lib/                     # API client, offline analytics, route prefetch, Three.js hero & workflow utils
├── frontend/
│   └── app.py                       # Legacy standalone Streamlit application
├── data/
│   ├── knowledges_base/             # Source PDF documents for the RAG assistant
│   └── vector_store/                # Generated local ChromaDB persistence (gitignored)
├── dataset/
│   ├── food_waste_dataset.csv       # Raw 2025 dataset (8,000 records)
│   └── X_train / X_test / y_train / y_test.csv
├── models/
│   ├── SVR_Food_Waste.pkl           # Trained SVR model
│   ├── scaler.pkl                   # StandardScaler for numeric features
│   └── columns.pkl                  # Feature column ordering
├── notebooks/
│   ├── food_waste_analysis.ipynb    # Data analysis and preprocessing
│   └── model_training.ipynb         # Model training and evaluation
├── MIGRATION_NOTES.md               # FastAPI -> Cloudflare Workers migration & ops runbook
├── pyproject.toml
├── uv.lock
└── README.md
```

---

## Environment Variables

### Worker (`worker/.dev.vars` locally, `wrangler secret put` in production)

| Variable | Required | Purpose |
|---|---|---|
| `GROQ_API_KEY` | For `/api/chat` | Groq API key for `qwen/qwen3.8-27b` responses |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth 2.0 Web client ID |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth 2.0 Web client secret |
| `GOOGLE_PLACES_API_KEY` | Optional | Enables Google Places v1 enrichment in `/api/ngos/discover` |
| `NGO_DIRECTORY_API_URL` | Optional | Connects a custom verified regional NGO directory feed |
| `NGO_DIRECTORY_API_KEY` | Optional | API key for the custom NGO directory feed |
| `FRONTEND_URL` | Configured in `wrangler.jsonc` | Default SPA origin for OAuth redirects |
| `ALLOWED_FRONTEND_ORIGINS` | Optional | Comma-separated extra origins allowed for OAuth redirects |

### Frontend (`web/`) & Python (`./.env`)

| Variable | Default / Where | Purpose |
|---|---|---|
| `GROQ_API_KEY` | Root `.env` | Required for FastAPI `/api/chat` and CLI chatbot |
| `VITE_API_URL` | `web/` (empty = same-origin proxy) | Deployed API base URL (e.g. `https://verdant-food-waste-api.verdant-ai.workers.dev`) |
| `VITE_PROXY_TARGET` | `http://127.0.0.1:8787` | Local Vite dev `/api` proxy target (set to `http://127.0.0.1:8000` for FastAPI) |

---

## How to Run Locally

### 1. Clone the repository

```bash
git clone https://github.com/Ishant-Dubey/ai-food-waste-management.git
cd ai-food-waste-management
```

### Option A (Recommended): Cloudflare Worker + React Frontend

This matches production (auth, D1 persistence, teams, donation handovers, NGO discovery, and Vectorize RAG):

```bash
# 1. Install Worker dependencies and apply local D1 migrations
cd worker
npm install
npm run db:migrate:local

# 2. Add secrets to worker/.dev.vars (e.g. GROQ_API_KEY=...)
#    Then start the Worker on http://127.0.0.1:8787
npm run dev:local
```

*(Note: `dev:local` uses local D1 and remote Cloudflare `AI`/`VECTORIZE` bindings, so Wrangler must be logged in via `npx wrangler login` for `/api/chat`.)*

In a second terminal, start the React frontend (requires [Bun](https://bun.sh/) or Node.js):

```bash
cd web
bun install
bun run dev
```

Open `http://localhost:5173`. Requests to `/api/*` automatically proxy to `http://127.0.0.1:8787`.

### Option B: Local FastAPI Python Backend + React Frontend

Using [`uv`](https://docs.astral.sh/uv/) (recommended, Python 3.13+):

```bash
uv sync
```

*(Or create a `venv` and run `pip install -e .`.)*

Create a `.env` file in the repository root with `GROQ_API_KEY=your_groq_api_key_here` (optional; only `/api/chat` requires it), then start FastAPI:

```bash
uv run uvicorn backend.main:app --reload
```

FastAPI runs at `http://127.0.0.1:8000` (docs at `/docs`). On first startup, if `data/vector_store/` is empty, background warmup indexes the PDFs in `data/knowledges_base/`.

To point the React dev server at FastAPI instead of the Worker:

```powershell
# PowerShell:
cd web
$env:VITE_PROXY_TARGET="http://127.0.0.1:8000"; bun run dev
```

```bash
# macOS / Linux:
cd web
VITE_PROXY_TARGET=http://127.0.0.1:8000 bun run dev
```

### Optional: CLI RAG Chatbot & Legacy Streamlit App

- **CLI RAG Chatbot:**
  ```bash
  uv run python -m backend.chatbot
  ```
- **Streamlit App:**
  ```bash
  uv run streamlit run frontend/app.py
  ```
  Open `http://localhost:8501`.

---

## Deployment & Maintenance

Full step-by-step instructions (including Google Cloud OAuth setup, Vectorize re-indexing, and instant rollbacks) are tracked in [`MIGRATION_NOTES.md`](MIGRATION_NOTES.md). Common tasks:

- **Re-export SVR model & dataset assets after retraining:**
  ```bash
  uv run python worker/scripts/export_assets.py
  ```
- **Apply remote D1 migrations & deploy Worker:**
  ```bash
  cd worker
  npm run db:migrate:remote
  npm run deploy
  ```
- **Deploy frontend on Vercel:** Set `VITE_API_URL` to your Worker URL (no trailing slash) and redeploy. Without a reachable backend, the app gracefully switches to **Offline Snapshot Mode**.
