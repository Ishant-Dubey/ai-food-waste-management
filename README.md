# Verdant — AI Food Waste Reduction & Donation Advisory

[![Live Demo](https://img.shields.io/badge/Live%20Demo-aifoodwaste.streamlit.app-FF4B4B.svg?logo=streamlit&logoColor=white)](https://aifoodwaste.streamlit.app)
[![Python Version](https://img.shields.io/badge/Python-3.13%2B-blue.svg?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![Scikit-Learn](https://img.shields.io/badge/ML-Scikit--Learn-F7931E.svg?logo=scikit-learn&logoColor=white)](https://scikit-learn.org/)
[![Streamlit App](https://img.shields.io/badge/Legacy%20UI-Streamlit-FF4B4B.svg?logo=streamlit&logoColor=white)](https://streamlit.io/)

> **Streamlit Demo:** [https://aifoodwaste.streamlit.app](https://aifoodwaste.streamlit.app)

---

## About the Project

**Verdant** is a full-stack AI-based food waste reduction and donation advisory platform for restaurants, cafeterias, cloud kitchens, and supermarkets, aligned with **UN SDG 12.3** (halving global per-capita food waste).

It combines:
1. **SVR Waste Prediction Engine:** Estimates expected food waste (in kg) from inventory, storage, promotional, weather, and cyclical date features.
2. **FastAPI Analytics & Advisory Backend (`backend/`):** Serves live model inference, aggregations across 8,000 historical inventory records, deterministic cold-chain donation triage, and a RAG Q&A API.
3. **RAG Knowledge Assistant (`backend/chatbot/`):** Indexes WHO, UNEP, FAO, and FSSAI PDF manuals into ChromaDB (`all-MiniLM-L6-v2` embeddings) and answers food safety and surplus handling questions via Groq-hosted `qwen/qwen3.8-27b` with source page citations.
4. **Verdant React + Vite Web App (`web/`):** Interactive multi-page UI with live dashboard KPIs, exploratory segment analysis, SVR predictor, donation readiness checklist, persistent floating AI assistant drawer, and automatic **Offline Snapshot Mode** fallback when the API is unreachable.
5. **Standalone Streamlit App (`frontend/app.py`):** Preserved lightweight Streamlit interface for direct local or Streamlit Cloud usage.

---

## Web Application Pages & Features

| Route | View | Capabilities |
|---|---|---|
| `/` | Overview (`LandingPage`) | System overview, UN SDG 12.3 context, live/offline telemetry, and category storage highlights |
| `/dashboard` | Food Waste Dashboard (`DashboardPage`) | Aggregated KPIs, monthly/category/facility breakdowns, operational priorities, recent inventory records, and CSV export |
| `/analysis` | Waste Analysis (`AnalysisPage`) | Multi-filter slicing across 8,000 records, temporal trends, temperature/shelf-life sensitivity, and side-by-side segment comparison |
| `/predict` | SVR Food Waste Predictor (`PredictPage`) | Live regression form, cyclical date feature inspection, peer benchmark comparison, operational recommendations, and donation preview |
| `/donations` | Donation Advisory (`DonationPage`) | Deterministic surplus recovery triage (`Source Reduction Priority`, `Temperature Review Required`, `Time-Critical Same-Day Advisory`, `Recommended for Redistribution Planning`) and cold-chain handling checklist |
| `/chat` | RAG Knowledge Assistant (`ChatPage`) | Full-page PDF knowledge copilot with configurable `top_k` retrieval (1–10), starter prompts, and page-level PDF source citations (also accessible anywhere via the floating `ChatDrawer`) |
| `/about` | Methodology & Architecture (`AboutPage`) | Dataset schema, preprocessing pipeline, model benchmark comparisons, and held-out test residual distribution |

---

## Backend API Endpoints

Served by [`backend/main.py`](backend/main.py) on `http://127.0.0.1:8000` by default:

| Method & Path | Description |
|---|---|
| `GET /api/health` | API status, loaded SVR metadata, dataset record count, and RAG availability |
| `GET /api/metadata` | Categorical options, per-category dataset median presets, storage guidelines, and model benchmarks |
| `GET /api/dashboard` | Full KPI summary, chart breakdowns, 120 most recent inventory rows, session predictions, and test residual buckets |
| `GET /api/analytics` | Filtered aggregations (`business_type`, `food_category`, `weather`, `promotion`, `waste_level`) |
| `POST /api/predict` | Runs SVR inference, stores recent session predictions (up to 25), and returns recommendations + donation advisory |
| `POST /api/advisory` | Evaluates standalone donation readiness and food safety checklist for a given surplus scenario |
| `GET /api/chat/status` | Reports `GROQ_API_KEY` status, embedding/LLM model names, indexed chunk count, and knowledge base PDFs |
| `POST /api/chat` | Retrieves top-$k$ ChromaDB chunks and returns a Groq LLM answer with cited PDF excerpts and page numbers |

---

## RAG Knowledge Base

PDF documents indexed from [`data/knowledges_base/`](data/knowledges_base/) into ChromaDB (`data/vector_store/`, rebuilt automatically on startup when empty):

- `five_keys_to_safer_food_manual.pdf` — WHO Five Keys to Safer Food Manual
- `food_waste_index_report_2024.pdf` — UNEP Food Waste Index Report 2024
- `fssai.pdf` — FSSAI Food Safety & Surplus Guidance
- `Reducing food loss and waste in the processing, distribution and retail operations of micro, small and medium-sized food processing enterprises.pdf` — FAO MSME Food Loss & Waste Reduction Guide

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
├── backend/
│   ├── main.py                      # FastAPI server (SVR inference, analytics, advisory, RAG endpoints)
│   └── chatbot/
│       ├── __main__.py              # CLI entrypoint for the RAG chatbot
│       ├── dataloader.py            # Recursive PDF loader (PyMuPDF)
│       ├── embedding.py             # Text chunking & SentenceTransformer embeddings (all-MiniLM-L6-v2)
│       ├── vectorstore.py           # Persistent ChromaDB collection manager
│       ├── retriever.py             # Top-k cosine similarity retriever
│       └── llm.py                   # Groq Qwen LLM prompt & citation helper
├── data/
│   ├── knowledges_base/             # Source PDF documents for the RAG assistant
│   └── vector_store/                # Generated local ChromaDB persistence (gitignored)
├── dataset/
│   ├── food_waste_dataset.csv       # Raw dataset (8,000 records)
│   ├── X_train.csv                  # Training features (6,400 samples)
│   ├── X_test.csv                   # Testing features (1,600 samples)
│   ├── y_train.csv                  # Training target
│   └── y_test.csv                   # Testing target
├── frontend/
│   └── app.py                       # Standalone Streamlit web application
├── models/
│   ├── SVR_Food_Waste.pkl           # Trained SVR model
│   ├── scaler.pkl                   # StandardScaler for numeric features
│   └── columns.pkl                  # Feature column ordering
├── notebooks/
│   ├── food_waste_analysis.ipynb    # Data analysis and preprocessing
│   └── model_training.ipynb         # Model training and evaluation
├── web/
│   ├── package.json                 # React 19, Vite, Tailwind CSS v4, Recharts, Three.js, Motion
│   ├── bun.lock                     # Bun dependency lockfile
│   ├── vite.config.js               # Vite dev server & /api proxy to FastAPI
│   └── src/
│       ├── pages/                   # Landing, Dashboard, Analysis, Predict, Donation, Chat, About
│       ├── components/              # Layout, Navbar, Footer, ChatDrawer, charts & shared UI
│       ├── context/AppContext.jsx   # Shared API, prediction, offline fallback & chat state
│       ├── data/                    # Offline snapshot & 8,000-record client fallback data
│       └── lib/                     # API client, offline analytics, domain guidelines & motion presets
├── pyproject.toml
├── uv.lock
└── README.md
```

---

## How to Run Locally

### 1. Clone the repository
```bash
git clone https://github.com/Ishant-Dubey/ai-food-waste-management.git
cd ai-food-waste-management
```

### 2. Set up Python environment and install dependencies

Using [`uv`](https://docs.astral.sh/uv/) (recommended, Python 3.13+):
```bash
uv sync
```

Or using standard `venv` and `pip`:
```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux / macOS:
source .venv/bin/activate

pip install -e .
```

### 3. Configure environment variables (for the RAG Chatbot)

Create a `.env` file in the repository root with your Groq API key:
```env
GROQ_API_KEY=your_groq_api_key_here
```
*(Without `GROQ_API_KEY`, SVR prediction, analytics, and donation advisory still work normally; only `/api/chat` requires the key.)*

### 4. Start the FastAPI backend
```bash
uv run uvicorn backend.main:app --reload
```
The API runs at `http://127.0.0.1:8000` (interactive docs at `http://127.0.0.1:8000/docs`). On first startup, if `data/vector_store/` is empty, the background warmup indexes the PDFs in `data/knowledges_base/`.

### 5. Start the Verdant React frontend

Requires [Bun](https://bun.sh/) (or Node.js):
```bash
cd web
bun install
bun run dev
```
Open `http://localhost:5173` in your browser. Requests to `/api/*` are automatically proxied to `http://127.0.0.1:8000` (override via `VITE_API_URL` if hosting separately).

### Optional: Run the RAG chatbot CLI or Streamlit UI

- **CLI RAG Chatbot:**
  ```bash
  uv run python -m backend.chatbot
  ```
- **Streamlit App:**
  ```bash
  uv run streamlit run frontend/app.py
  ```
  Open `http://localhost:8501` in your browser.
