"""FastAPI backend exposing SVR waste predictions and dataset analytics."""

from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import date, datetime
import os
from pathlib import Path
import threading
from typing import Literal
import uuid

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.chatbot.embedding import EmbeddingManager
from backend.chatbot.llm import CHAT_MODEL_NAME, ask_llm_with_sources
from backend.chatbot.retriever import RagRetriever
from backend.chatbot.vectorstore import VectorStore
from backend.ngo_directory import discover_ngos, get_ngo_provider_capabilities

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT_DIR / "models"
DATASET_PATH = ROOT_DIR / "dataset" / "food_waste_dataset.csv"
KNOWLEDGE_BASE_DIR = ROOT_DIR / "data" / "knowledges_base"

BUSINESS_TYPES = ["Cafeteria", "Cloud Kitchen", "Restaurant", "Supermarket"]
FOOD_CATEGORIES = ["Bakery", "Dairy", "Fruits", "Meat", "Prepared Food", "Vegetables"]
WEATHER_OPTIONS = ["Sunny", "Cloudy", "Rainy", "Hot"]
PROMOTION_OPTIONS = ["No", "Yes"]

MODEL_BENCHMARKS = [
    {"model": "Linear Regression", "test_mae": 4.19, "test_mse": 59.98, "test_r2": 0.8037, "active": False},
    {"model": "K-Nearest Neighbors (k=5)", "test_mae": 3.59, "test_mse": 46.96, "test_r2": 0.8463, "active": False},
    {"model": "Decision Tree Regressor", "test_mae": 1.70, "test_mse": 26.44, "test_r2": 0.9135, "active": False},
    {"model": "SVR (Baseline)", "test_mae": 1.54, "test_mse": 34.40, "test_r2": 0.8874, "active": False},
    {"model": "Fine-Tuned SVR (RBF)", "test_mae": 1.61, "test_mse": 14.32, "test_r2": 0.9531, "active": True},
]

CATEGORY_STORAGE_GUIDELINES: dict[str, dict[str, object]] = {
    "Bakery": {
        "ideal_temp_range": "18°C – 22°C",
        "temp_min": 15.0,
        "temp_max": 24.0,
        "handling_note": "Keep in sealed moisture-barrier packaging away from heat sources to prevent staling.",
        "donation_channel": "Local bakeries, community pantries, and morning shelter breakfast programs",
    },
    "Dairy": {
        "ideal_temp_range": "1°C – 4°C",
        "temp_min": 0.0,
        "temp_max": 4.5,
        "handling_note": "Strict continuous cold-chain below 4°C required; verify seal integrity and use-by dates.",
        "donation_channel": "Refrigerated food banks and cold-chain equipped community kitchens",
    },
    "Fruits": {
        "ideal_temp_range": "4°C – 8°C",
        "temp_min": 1.0,
        "temp_max": 10.0,
        "handling_note": "Separate ethylene-producing fruits and inspect for bruising before packing.",
        "donation_channel": "Neighborhood produce hubs, school nutrition programs, and food rescue collectives",
    },
    "Meat": {
        "ideal_temp_range": "0°C – 3°C",
        "temp_min": -2.0,
        "temp_max": 4.0,
        "handling_note": "Highest cold-chain sensitivity; transfer only with insulated transport and verified temperature logs.",
        "donation_channel": "Licensed community kitchens and inspected cold-storage food banks",
    },
    "Prepared Food": {
        "ideal_temp_range": "≤ 4°C chilled or ≥ 60°C hot-held",
        "temp_min": 0.0,
        "temp_max": 5.0,
        "handling_note": "Rapid-chill unserved trays within 2 hours or distribute same-day to avoid danger-zone spoilage (5°C–60°C).",
        "donation_channel": "Same-day shelter meal services and rapid-pickup surplus redistribution partners",
    },
    "Vegetables": {
        "ideal_temp_range": "2°C – 7°C",
        "temp_min": 1.0,
        "temp_max": 9.0,
        "handling_note": "Keep high-humidity greens crisp and rotate stock strictly via FEFO (First Expired, First Out).",
        "donation_channel": "Community kitchens, soup kitchens, and regional produce redistribution hubs",
    },
}


class AppState:
    model = None
    scaler = None
    expected_columns: list[str] = []
    df: pd.DataFrame = pd.DataFrame()
    recent_predictions: list[dict] = []
    test_error_distribution: dict = {}
    dataset_meta: dict = {}
    vector_store: VectorStore | None = None
    embedding_manager: EmbeddingManager | None = None
    rag_retriever: RagRetriever | None = None
    chat_ready: bool = False
    chat_warming: bool = False
    chat_error: str | None = None
    chat_doc_count: int = 0


state = AppState()


class PredictionRequest(BaseModel):
    business_type: Literal["Cafeteria", "Cloud Kitchen", "Restaurant", "Supermarket"]
    food_category: Literal["Bakery", "Dairy", "Fruits", "Meat", "Prepared Food", "Vegetables"]
    purchase_quantity: float = Field(..., gt=0, le=5000)
    daily_demand: float = Field(..., ge=0, le=5000)
    shelf_life_days: int = Field(..., ge=1, le=60)
    storage_temperature: float = Field(..., ge=-25.0, le=50.0)
    promotion: Literal["Yes", "No"]
    weather: Literal["Sunny", "Cloudy", "Rainy", "Hot"]
    prediction_date: date


class AdvisoryRequest(BaseModel):
    business_type: Literal["Cafeteria", "Cloud Kitchen", "Restaurant", "Supermarket"] = "Supermarket"
    food_category: Literal["Bakery", "Dairy", "Fruits", "Meat", "Prepared Food", "Vegetables"] = "Prepared Food"
    predicted_waste_kg: float = Field(..., ge=0, le=2000)
    purchase_quantity: float = Field(120.0, gt=0, le=5000)
    daily_demand: float = Field(95.0, ge=0, le=5000)
    shelf_life_days: int = Field(2, ge=1, le=60)
    storage_temperature: float = Field(4.0, ge=-25.0, le=50.0)


class ChatRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    top_k: int = Field(5, ge=1, le=10)


def compute_test_error_distribution() -> dict:
    """Compute held-out test residual distribution from X_test.csv and y_test.csv."""
    x_test_path = ROOT_DIR / "dataset" / "X_test.csv"
    y_test_path = ROOT_DIR / "dataset" / "y_test.csv"
    if not x_test_path.exists() or not y_test_path.exists() or state.model is None or state.scaler is None:
        return {}

    x_test = pd.read_csv(x_test_path)[state.expected_columns].copy()
    y_test = pd.read_csv(y_test_path).iloc[:, 0].to_numpy(dtype=float)

    numeric_cols = list(state.scaler.feature_names_in_)
    x_test[numeric_cols] = state.scaler.transform(x_test[numeric_cols])
    preds = state.model.predict(x_test)
    errors = preds - y_test
    abs_errors = np.abs(errors)

    bucket_defs = [
        ("< -5 kg", -float("inf"), -5.0),
        ("-5 to -3", -5.0, -3.0),
        ("-3 to -2", -3.0, -2.0),
        ("-2 to -1", -2.0, -1.0),
        ("-1 to 0", -1.0, 0.0),
        ("0 to +1", 0.0, 1.0),
        ("+1 to +2", 1.0, 2.0),
        ("+2 to +3", 2.0, 3.0),
        ("+3 to +5", 3.0, 5.0),
        ("> +5 kg", 5.0, float("inf")),
    ]
    total = int(len(errors))
    buckets = []
    for label, low, high in bucket_defs:
        if low == -float("inf"):
            mask = errors < high
        elif high == float("inf"):
            mask = errors >= low
        else:
            mask = (errors >= low) & (errors < high)
        count = int(np.sum(mask))
        buckets.append({
            "bucket": label,
            "count": count,
            "pct": round((count / total * 100) if total else 0.0, 1),
        })

    within_2kg = int(np.sum(abs_errors <= 2.0))
    return {
        "sample_count": total,
        "mae_kg": round(float(np.mean(abs_errors)), 2),
        "median_abs_error_kg": round(float(np.median(abs_errors)), 2),
        "p90_abs_error_kg": round(float(np.percentile(abs_errors, 90)), 2),
        "p95_abs_error_kg": round(float(np.percentile(abs_errors, 95)), 2),
        "within_2kg_pct": round((within_2kg / total * 100) if total else 0.0, 1),
        "buckets": buckets,
    }


def _warmup_chatbot() -> None:
    """Warm up the SentenceTransformer embedder (and vector store if empty) in the background."""
    try:
        if state.embedding_manager is None or state.vector_store is None:
            return
        state.embedding_manager.ensure_model()
        if state.vector_store.collection.count() == 0:
            state.vector_store.add_documents(state.embedding_manager)
        state.chat_doc_count = int(state.vector_store.collection.count())
        state.chat_ready = True
        state.chat_error = None
    except Exception as exc:
        state.chat_error = str(exc)
    finally:
        state.chat_warming = False


def init_chatbot_resources(start_warmup: bool = True) -> None:
    """Initialize Chroma vector store and RAG retriever without blocking server startup."""
    try:
        state.vector_store = VectorStore()
        state.embedding_manager = EmbeddingManager()
        state.rag_retriever = RagRetriever(state.vector_store, state.embedding_manager)
        state.chat_doc_count = int(state.vector_store.collection.count())
        state.chat_ready = state.embedding_manager.model is not None and state.chat_doc_count > 0
        state.chat_error = None
        if start_warmup and not state.chat_warming:
            state.chat_warming = True
            threading.Thread(target=_warmup_chatbot, daemon=True).start()
    except Exception as exc:
        state.chat_error = str(exc)
        state.chat_warming = False


def load_resources() -> None:
    """Load serialized SVR model artifacts and historical inventory dataset."""
    state.model = joblib.load(MODELS_DIR / "SVR_Food_Waste.pkl")
    state.scaler = joblib.load(MODELS_DIR / "scaler.pkl")
    state.expected_columns = list(joblib.load(MODELS_DIR / "columns.pkl"))

    df = pd.read_csv(DATASET_PATH)
    df["Date_dt"] = pd.to_datetime(df["Date"])
    df["Month"] = df["Date_dt"].dt.strftime("%Y-%m")
    df["Month_Label"] = df["Date_dt"].dt.strftime("%b")
    df["Weekday"] = df["Date_dt"].dt.day_name()
    df["Weekday_Idx"] = df["Date_dt"].dt.weekday
    df["Weather_Clean"] = df["Weather"].fillna("Unknown")
    df["Donation_Flag"] = (df["Donation_Made"] == "Yes").astype(int)
    state.df = df
    state.dataset_meta = {
        "total_records": int(len(df)),
        "min_date": str(df["Date"].min()),
        "max_date": str(df["Date"].max()),
        "dataset_updated_at": datetime.fromtimestamp(DATASET_PATH.stat().st_mtime).isoformat(timespec="seconds"),
    }
    state.test_error_distribution = compute_test_error_distribution()
    init_chatbot_resources(start_warmup=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    load_resources()
    yield


app = FastAPI(
    title="AI Food Waste Reduction & Donation Advisory API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def classify_waste_level(waste_kg: float, purchase_qty: float) -> str:
    ratio = (waste_kg / purchase_qty * 100) if purchase_qty > 0 else 0.0
    if waste_kg >= 12.0 or ratio >= 10.0:
        return "High"
    if waste_kg >= 3.0 or ratio >= 3.5:
        return "Medium"
    return "Low"


def build_recommendations(
    business_type: str,
    food_category: str,
    purchase_quantity: float,
    daily_demand: float,
    shelf_life_days: int,
    storage_temperature: float,
    promotion: str,
    weather: str,
    predicted_waste_kg: float,
) -> list[dict]:
    """Generate practical operational recommendations grounded in inputs and food safety rules."""
    recs: list[dict] = []
    surplus_gap = purchase_quantity - daily_demand
    guide = CATEGORY_STORAGE_GUIDELINES[food_category]

    if surplus_gap > 0:
        suggested_order = round(daily_demand * 1.05, 1)
        recs.append({
            "priority": "High" if surplus_gap > 20 else "Medium",
            "category": "Procurement Alignment",
            "title": "Trim purchase buffer closer to expected demand",
            "detail": (
                f"Purchase quantity exceeds daily demand by {surplus_gap:.1f} kg. "
                f"Calibrating future {business_type.lower()} orders closer to {suggested_order:.1f} kg "
                f"can reduce overproduction risk."
            ),
        })

    temp_min = float(guide["temp_min"])
    temp_max = float(guide["temp_max"])
    if storage_temperature < temp_min or storage_temperature > temp_max:
        if food_category == "Prepared Food" and storage_temperature > 5.0 and storage_temperature < 60.0:
            temp_detail = (
                f"Current storage ({storage_temperature:.1f}°C) falls in the bacterial danger zone (5°C–60°C). "
                f"Rapid-chill unserved {food_category.lower()} below 4°C or maintain hot-holding ≥ 60°C."
            )
        else:
            temp_detail = (
                f"Current storage ({storage_temperature:.1f}°C) sits outside the typical {guide['ideal_temp_range']} "
                f"range for {food_category}. Adjusting storage reduces premature spoilage."
            )
        recs.append({
            "priority": "High",
            "category": "Temperature Control",
            "title": f"Normalize {food_category.lower()} storage temperature",
            "detail": temp_detail,
        })

    if shelf_life_days <= 2 and predicted_waste_kg >= 2.0:
        recs.append({
            "priority": "High",
            "category": "Shelf-Life Rotation",
            "title": "Activate same-day markdown or portion reallocation",
            "detail": (
                f"With only {shelf_life_days} day(s) of shelf life remaining, apply First-Expired-First-Out (FEFO) "
                "prioritization and shift excess stock to end-of-day markdowns before quality degrades."
            ),
        })

    if promotion == "No" and predicted_waste_kg >= 5.0:
        recs.append({
            "priority": "Medium",
            "category": "Demand Stimulation",
            "title": "Consider a late-day bundle or discount promotion",
            "detail": (
                "No promotion is active. In historical records, active promotions correlate with lower average waste "
                "(5.29 kg vs 5.89 kg) by accelerating same-day sell-through."
            ),
        })

    if weather == "Rainy":
        recs.append({
            "priority": "Medium",
            "category": "Weather Demand Buffer",
            "title": "Account for rainy-day footfall slowdown",
            "detail": (
                "Rainy conditions show the highest average waste across historical records (12.08 kg vs 4.13 kg on sunny days). "
                "Shift prep schedules toward smaller, on-demand batches."
            ),
        })

    if not recs:
        recs.append({
            "priority": "Low",
            "category": "Inventory Balance",
            "title": "Maintain current order cadence and FEFO monitoring",
            "detail": (
                f"Predicted waste ({predicted_waste_kg:.2f} kg) is low relative to {purchase_quantity:.1f} kg ordered. "
                "Continue logging daily sell-through to preserve forecast accuracy."
            ),
        })

    return recs


def build_donation_advisory(
    business_type: str,
    food_category: str,
    predicted_waste_kg: float,
    purchase_quantity: float,
    daily_demand: float,
    shelf_life_days: int,
    storage_temperature: float,
) -> dict:
    """Create cautious, actionable donation advisory without unsupported claims."""
    guide = CATEGORY_STORAGE_GUIDELINES[food_category]
    temp_min = float(guide["temp_min"])
    temp_max = float(guide["temp_max"])

    in_safe_band = temp_min <= storage_temperature <= temp_max
    if food_category == "Prepared Food" and storage_temperature >= 60.0:
        in_safe_band = True

    # Conservative recoverable surplus estimate (not an actual guaranteed donation volume)
    recoverable_ratio = 0.72 if in_safe_band and shelf_life_days >= 2 else (0.55 if in_safe_band else 0.0)
    estimated_recoverable_kg = round(predicted_waste_kg * recoverable_ratio, 2)
    est_meal_low = int(round(estimated_recoverable_kg / 0.55))
    est_meal_high = int(round(estimated_recoverable_kg / 0.40))

    if predicted_waste_kg < 2.5:
        readiness_tier = "Source Reduction Priority"
        readiness_summary = (
            "Predicted surplus is minimal (< 2.5 kg). Focus on internal portion reuse or next-day order adjustment "
            "rather than external redistribution logistics."
        )
        eligible_for_review = False
    elif not in_safe_band:
        readiness_tier = "Temperature Review Required"
        readiness_summary = (
            f"Storage temperature ({storage_temperature:.1f}°C) falls outside the recommended {guide['ideal_temp_range']} "
            f"band for {food_category}. Verify food safety compliance before considering donation."
        )
        eligible_for_review = False
    elif shelf_life_days <= 1:
        readiness_tier = "Time-Critical Same-Day Advisory"
        readiness_summary = (
            f"High urgency: ~{predicted_waste_kg:.1f} kg projected surplus with 1-day shelf life. "
            "Only safe for donation if local food-rescue coordination and temperature verification happen immediately."
        )
        eligible_for_review = True
    else:
        readiness_tier = "Recommended for Redistribution Planning"
        readiness_summary = (
            f"Projected surplus ({predicted_waste_kg:.2f} kg) with {shelf_life_days} day(s) of shelf life under "
            f"appropriate temperature ({storage_temperature:.1f}°C) makes this batch a strong candidate for donation review."
        )
        eligible_for_review = True

    checklist = [
        {
            "step": "Inspect & Segregate Unserved Stock",
            "detail": (
                f"Separate intact, unserved {food_category.lower()} items from spoiled or plate-returned food "
                "before packaging."
            ),
        },
        {
            "step": "Verify Storage & Cold-Chain Integrity",
            "detail": str(guide["handling_note"]),
        },
        {
            "step": "Label Preparation Date, Category & Allergens",
            "detail": (
                f"Document {business_type} batch timestamp, storage temperature ({storage_temperature:.1f}°C), "
                "and allergen notes prior to handover."
            ),
        },
        {
            "step": "Coordinate With Local Recipient Organization",
            "detail": (
                f"Suggested pathway: {guide['donation_channel']}. Confirm active intake capacity and local "
                "food-donation regulations before dispatch."
            ),
        },
    ]

    return {
        "readiness_tier": readiness_tier,
        "eligible_for_review": eligible_for_review,
        "readiness_summary": readiness_summary,
        "estimated_recoverable_kg": estimated_recoverable_kg,
        "estimated_meal_range": f"{est_meal_low}–{est_meal_high}" if estimated_recoverable_kg > 0 else "0",
        "ideal_temp_range": guide["ideal_temp_range"],
        "in_safe_temp_band": in_safe_band,
        "suggested_channel": guide["donation_channel"],
        "checklist": checklist,
        "disclaimer": (
            "Advisory guidance only: actual donation eligibility, pickup availability, and food safety compliance "
            "must be verified on-site with recipient organizations and local health guidelines."
        ),
        "input_context": {
            "business_type": business_type,
            "food_category": food_category,
            "predicted_waste_kg": round(predicted_waste_kg, 2),
            "purchase_quantity": purchase_quantity,
            "daily_demand": daily_demand,
            "shelf_life_days": shelf_life_days,
            "storage_temperature": storage_temperature,
        },
    }


def compute_aggregations(df: pd.DataFrame) -> dict:
    """Compute structured KPIs and chart breakdowns from a DataFrame slice."""
    total_records = int(len(df))
    if total_records == 0:
        return {
            "kpis": {
                "total_records": 0,
                "total_waste_kg": 0.0,
                "avg_waste_kg": 0.0,
                "total_purchase_kg": 0.0,
                "waste_rate_pct": 0.0,
                "donations_recorded": 0,
                "donation_rate_pct": 0.0,
                "avg_shelf_life_days": 0.0,
            },
            "monthly_trend": [],
            "by_category": [],
            "by_business": [],
            "by_reason": [],
            "by_weather": [],
            "by_promotion": [],
            "by_weekday": [],
            "by_temp_band": [],
            "by_shelf_life": [],
            "category_reasons": {},
            "tier_donation_stats": [],
        }

    total_waste = float(df["Waste_Quantity"].sum())
    total_purchase = float(df["Purchase_Quantity"].sum())
    donations_count = int(df["Donation_Flag"].sum())

    kpis = {
        "total_records": total_records,
        "total_waste_kg": round(total_waste, 1),
        "avg_waste_kg": round(float(df["Waste_Quantity"].mean()), 2),
        "total_purchase_kg": round(total_purchase, 1),
        "waste_rate_pct": round((total_waste / total_purchase * 100) if total_purchase > 0 else 0.0, 2),
        "donations_recorded": donations_count,
        "donation_rate_pct": round((donations_count / total_records * 100), 2),
        "avg_shelf_life_days": round(float(df["Shelf_Life_Days"].dropna().mean()), 2)
        if df["Shelf_Life_Days"].notna().any()
        else 0.0,
    }

    monthly_df = (
        df.groupby(["Month", "Month_Label"], as_index=False)
        .agg(
            records=("Inventory_ID", "count"),
            total_waste=("Waste_Quantity", "sum"),
            avg_waste=("Waste_Quantity", "mean"),
            total_purchase=("Purchase_Quantity", "sum"),
            donations=("Donation_Flag", "sum"),
        )
        .sort_values("Month")
    )
    monthly_trend = [
        {
            "month": r["Month"],
            "label": r["Month_Label"],
            "records": int(r["records"]),
            "total_waste": round(float(r["total_waste"]), 1),
            "avg_waste": round(float(r["avg_waste"]), 2),
            "total_purchase": round(float(r["total_purchase"]), 1),
            "donations": int(r["donations"]),
            "waste_rate_pct": round(float(r["total_waste"]) / float(r["total_purchase"]) * 100, 2)
            if r["total_purchase"] > 0
            else 0.0,
        }
        for _, r in monthly_df.iterrows()
    ]

    cat_df = (
        df.groupby("Food_Category", as_index=False)
        .agg(
            records=("Inventory_ID", "count"),
            total_waste=("Waste_Quantity", "sum"),
            avg_waste=("Waste_Quantity", "mean"),
            total_purchase=("Purchase_Quantity", "sum"),
            avg_shelf_life=("Shelf_Life_Days", "mean"),
            avg_temp=("Storage_Temperature", "mean"),
            donations=("Donation_Flag", "sum"),
        )
        .sort_values("total_waste", ascending=False)
    )
    by_category = [
        {
            "category": r["Food_Category"],
            "records": int(r["records"]),
            "total_waste": round(float(r["total_waste"]), 1),
            "avg_waste": round(float(r["avg_waste"]), 2),
            "total_purchase": round(float(r["total_purchase"]), 1),
            "waste_rate_pct": round(float(r["total_waste"]) / float(r["total_purchase"]) * 100, 2)
            if r["total_purchase"] > 0
            else 0.0,
            "avg_shelf_life": round(float(r["avg_shelf_life"]), 2) if pd.notna(r["avg_shelf_life"]) else 0.0,
            "avg_temp": round(float(r["avg_temp"]), 1) if pd.notna(r["avg_temp"]) else 0.0,
            "donations": int(r["donations"]),
            "donation_rate_pct": round(int(r["donations"]) / int(r["records"]) * 100, 1) if r["records"] > 0 else 0.0,
        }
        for _, r in cat_df.iterrows()
    ]

    biz_df = (
        df.groupby("Business_Type", as_index=False)
        .agg(
            records=("Inventory_ID", "count"),
            total_waste=("Waste_Quantity", "sum"),
            avg_waste=("Waste_Quantity", "mean"),
            total_purchase=("Purchase_Quantity", "sum"),
            donations=("Donation_Flag", "sum"),
        )
        .sort_values("total_waste", ascending=False)
    )
    by_business = [
        {
            "business_type": r["Business_Type"],
            "records": int(r["records"]),
            "total_waste": round(float(r["total_waste"]), 1),
            "avg_waste": round(float(r["avg_waste"]), 2),
            "total_purchase": round(float(r["total_purchase"]), 1),
            "waste_rate_pct": round(float(r["total_waste"]) / float(r["total_purchase"]) * 100, 2)
            if r["total_purchase"] > 0
            else 0.0,
            "donations": int(r["donations"]),
            "donation_rate_pct": round(int(r["donations"]) / int(r["records"]) * 100, 1) if r["records"] > 0 else 0.0,
        }
        for _, r in biz_df.iterrows()
    ]

    reason_df = (
        df.groupby("Waste_Reason", as_index=False)
        .agg(count=("Inventory_ID", "count"), total_waste=("Waste_Quantity", "sum"), avg_waste=("Waste_Quantity", "mean"))
        .sort_values("total_waste", ascending=False)
    )
    by_reason = [
        {
            "reason": r["Waste_Reason"],
            "count": int(r["count"]),
            "total_waste": round(float(r["total_waste"]), 1),
            "avg_waste": round(float(r["avg_waste"]), 2),
            "share_of_waste_pct": round(float(r["total_waste"]) / total_waste * 100, 1) if total_waste > 0 else 0.0,
        }
        for _, r in reason_df.iterrows()
    ]

    weather_df = (
        df[df["Weather_Clean"] != "Unknown"]
        .groupby("Weather_Clean", as_index=False)
        .agg(records=("Inventory_ID", "count"), total_waste=("Waste_Quantity", "sum"), avg_waste=("Waste_Quantity", "mean"))
        .sort_values("avg_waste", ascending=False)
    )
    by_weather = [
        {
            "weather": r["Weather_Clean"],
            "records": int(r["records"]),
            "total_waste": round(float(r["total_waste"]), 1),
            "avg_waste": round(float(r["avg_waste"]), 2),
        }
        for _, r in weather_df.iterrows()
    ]

    promo_df = df.groupby("Promotion", as_index=False).agg(
        records=("Inventory_ID", "count"),
        total_waste=("Waste_Quantity", "sum"),
        avg_waste=("Waste_Quantity", "mean"),
    )
    by_promotion = [
        {
            "promotion": r["Promotion"],
            "records": int(r["records"]),
            "total_waste": round(float(r["total_waste"]), 1),
            "avg_waste": round(float(r["avg_waste"]), 2),
        }
        for _, r in promo_df.iterrows()
    ]

    weekday_df = (
        df.groupby(["Weekday_Idx", "Weekday"], as_index=False)
        .agg(records=("Inventory_ID", "count"), total_waste=("Waste_Quantity", "sum"), avg_waste=("Waste_Quantity", "mean"))
        .sort_values("Weekday_Idx")
    )
    by_weekday = [
        {
            "weekday": r["Weekday"][:3],
            "full_day": r["Weekday"],
            "records": int(r["records"]),
            "total_waste": round(float(r["total_waste"]), 1),
            "avg_waste": round(float(r["avg_waste"]), 2),
        }
        for _, r in weekday_df.iterrows()
    ]

    temp_slice = df.dropna(subset=["Storage_Temperature"]).copy()
    temp_bins = [-30, 0, 4, 10, 20, 60]
    temp_labels = ["< 0°C", "0–4°C", "4–10°C", "10–20°C", "> 20°C"]
    temp_slice["Temp_Band"] = pd.cut(temp_slice["Storage_Temperature"], bins=temp_bins, labels=temp_labels)
    temp_df = temp_slice.groupby("Temp_Band", observed=False, as_index=False).agg(
        records=("Inventory_ID", "count"),
        avg_waste=("Waste_Quantity", "mean"),
        total_waste=("Waste_Quantity", "sum"),
    )
    by_temp_band = [
        {
            "band": str(r["Temp_Band"]),
            "records": int(r["records"]),
            "avg_waste": round(float(r["avg_waste"]), 2) if pd.notna(r["avg_waste"]) else 0.0,
            "total_waste": round(float(r["total_waste"]), 1) if pd.notna(r["total_waste"]) else 0.0,
        }
        for _, r in temp_df.iterrows()
    ]

    shelf_slice = df.dropna(subset=["Shelf_Life_Days"]).copy()
    shelf_bins = [0, 2, 4, 7, 100]
    shelf_labels = ["1–2 days", "3–4 days", "5–7 days", "8+ days"]
    shelf_slice["Shelf_Band"] = pd.cut(shelf_slice["Shelf_Life_Days"], bins=shelf_bins, labels=shelf_labels)
    shelf_df = shelf_slice.groupby("Shelf_Band", observed=False, as_index=False).agg(
        records=("Inventory_ID", "count"),
        avg_waste=("Waste_Quantity", "mean"),
        total_waste=("Waste_Quantity", "sum"),
    )
    by_shelf_life = [
        {
            "band": str(r["Shelf_Band"]),
            "records": int(r["records"]),
            "avg_waste": round(float(r["avg_waste"]), 2) if pd.notna(r["avg_waste"]) else 0.0,
            "total_waste": round(float(r["total_waste"]), 1) if pd.notna(r["total_waste"]) else 0.0,
        }
        for _, r in shelf_df.iterrows()
    ]

    category_reasons: dict[str, list[dict]] = {}
    for cat_name, cat_group in df.groupby("Food_Category"):
        cat_waste = float(cat_group["Waste_Quantity"].sum())
        cat_reason_df = (
            cat_group.groupby("Waste_Reason", as_index=False)
            .agg(count=("Inventory_ID", "count"), total_waste=("Waste_Quantity", "sum"))
            .sort_values("total_waste", ascending=False)
        )
        category_reasons[str(cat_name)] = [
            {
                "reason": str(rr["Waste_Reason"]),
                "count": int(rr["count"]),
                "total_waste": round(float(rr["total_waste"]), 1),
                "share_of_waste_pct": round(float(rr["total_waste"]) / cat_waste * 100, 1) if cat_waste > 0 else 0.0,
            }
            for _, rr in cat_reason_df.iterrows()
        ]

    tier_donation_stats = []
    for tier_name in ["High", "Medium", "Low"]:
        tier_sub = df[df["Waste_Level"] == tier_name]
        known_sub = tier_sub[tier_sub["Donation_Made"].isin(["Yes", "No"])]
        donated = int((known_sub["Donation_Made"] == "Yes").sum())
        total_tier = int(len(tier_sub))
        known_count = int(len(known_sub))
        tier_donation_stats.append({
            "tier": tier_name,
            "total_records": total_tier,
            "known_status_records": known_count,
            "donated_records": donated,
            "pct_of_known": round((donated / known_count * 100), 1) if known_count > 0 else 0.0,
            "pct_of_all": round((donated / total_tier * 100), 1) if total_tier > 0 else 0.0,
        })

    return {
        "kpis": kpis,
        "monthly_trend": monthly_trend,
        "by_category": by_category,
        "by_business": by_business,
        "by_reason": by_reason,
        "by_weather": by_weather,
        "by_promotion": by_promotion,
        "by_weekday": by_weekday,
        "by_temp_band": by_temp_band,
        "by_shelf_life": by_shelf_life,
        "category_reasons": category_reasons,
        "tier_donation_stats": tier_donation_stats,
    }


@app.get("/api/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "model_loaded": state.model is not None,
        "model_name": "SVR (RBF Kernel)",
        "dataset_records": int(len(state.df)),
        "test_r2": 0.9531,
        "test_mae_kg": 1.61,
        "dataset_meta": state.dataset_meta,
        "chat_available": bool(os.getenv("GROQ_API_KEY")) and state.rag_retriever is not None,
        "chat_chunks": state.chat_doc_count,
    }


@app.get("/api/metadata")
def get_metadata() -> dict:
    category_presets = {}
    for cat in FOOD_CATEGORIES:
        sub = state.df[state.df["Food_Category"] == cat]
        category_presets[cat] = {
            "median_purchase": round(float(sub["Purchase_Quantity"].median()), 0),
            "median_demand": round(float(sub["Daily_Demand"].dropna().median()), 0),
            "median_shelf_life": int(round(float(sub["Shelf_Life_Days"].dropna().median()))),
            "median_temp": round(float(sub["Storage_Temperature"].dropna().median()), 1),
            "ideal_temp_range": CATEGORY_STORAGE_GUIDELINES[cat]["ideal_temp_range"],
        }
    return {
        "business_types": BUSINESS_TYPES,
        "food_categories": FOOD_CATEGORIES,
        "weather_options": WEATHER_OPTIONS,
        "promotion_options": PROMOTION_OPTIONS,
        "category_presets": category_presets,
        "model_benchmarks": MODEL_BENCHMARKS,
    }


@app.get("/api/dashboard")
def get_dashboard() -> dict:
    aggs = compute_aggregations(state.df)
    recent_inventory_df = state.df.sort_values(["Date_dt", "Inventory_ID"], ascending=[False, False]).head(120)
    recent_records = [
        {
            "id": str(r["Inventory_ID"]),
            "date": str(r["Date"]),
            "business_type": str(r["Business_Type"]),
            "food_category": str(r["Food_Category"]),
            "purchase_quantity": float(r["Purchase_Quantity"]),
            "daily_demand": float(r["Daily_Demand"]) if pd.notna(r["Daily_Demand"]) else None,
            "waste_quantity": float(r["Waste_Quantity"]),
            "waste_level": str(r["Waste_Level"]),
            "waste_reason": str(r["Waste_Reason"]),
            "donation_made": str(r["Donation_Made"]) if pd.notna(r["Donation_Made"]) else "Unknown",
        }
        for _, r in recent_inventory_df.iterrows()
    ]
    return {
        **aggs,
        "recent_inventory": recent_records,
        "recent_predictions": state.recent_predictions[:10],
        "dataset_meta": state.dataset_meta,
        "test_error_distribution": state.test_error_distribution,
        "model_benchmarks": MODEL_BENCHMARKS,
        "model_summary": {
            "algorithm": "Support Vector Regressor (SVR)",
            "kernel": "rbf",
            "params": {"C": 100, "gamma": 0.01, "epsilon": 1.0},
            "train_r2": 0.9546,
            "test_r2": 0.9531,
            "test_mae_kg": 1.61,
            "cv_r2": 0.9388,
            "training_samples": 6400,
            "testing_samples": 1600,
        },
    }


@app.get("/api/analytics")
def get_analytics(
    business_type: str | None = None,
    food_category: str | None = None,
    weather: str | None = None,
    promotion: str | None = None,
    waste_level: str | None = None,
) -> dict:
    filtered = state.df
    if business_type and business_type != "All":
        filtered = filtered[filtered["Business_Type"] == business_type]
    if food_category and food_category != "All":
        filtered = filtered[filtered["Food_Category"] == food_category]
    if weather and weather != "All":
        filtered = filtered[filtered["Weather"] == weather]
    if promotion and promotion != "All":
        filtered = filtered[filtered["Promotion"] == promotion]
    if waste_level and waste_level != "All":
        filtered = filtered[filtered["Waste_Level"] == waste_level]

    return {
        "filters": {
            "business_type": business_type or "All",
            "food_category": food_category or "All",
            "weather": weather or "All",
            "promotion": promotion or "All",
            "waste_level": waste_level or "All",
        },
        **compute_aggregations(filtered),
    }


@app.post("/api/predict")
def predict_waste(payload: PredictionRequest) -> dict:
    if state.model is None or state.scaler is None:
        raise HTTPException(status_code=503, detail="SVR model artifacts are not loaded.")

    weekday = payload.prediction_date.weekday()
    weekday_sin = round(float(np.sin(2 * np.pi * weekday / 7)), 4)
    weekday_cos = round(float(np.cos(2 * np.pi * weekday / 7)), 4)

    month = payload.prediction_date.month
    month_sin = round(float(np.sin(2 * np.pi * (month - 1) / 12)), 4)
    month_cos = round(float(np.cos(2 * np.pi * (month - 1) / 12)), 4)

    input_features: dict[str, float | int] = {
        "Purchase_Quantity": payload.purchase_quantity,
        "Shelf_Life_Days": payload.shelf_life_days,
        "Storage_Temperature": payload.storage_temperature,
        "Daily_Demand": payload.daily_demand,
        "Promotion": 1 if payload.promotion == "Yes" else 0,
        "weekday_sin": weekday_sin,
        "weekday_cos": weekday_cos,
        "month_sin": month_sin,
        "month_cos": month_cos,
        f"Business_Type_{payload.business_type}": 1,
        f"Food_Category_{payload.food_category}": 1,
        f"Weather_{payload.weather}": 1,
    }

    input_df = pd.DataFrame([input_features])
    for col in state.expected_columns:
        if col not in input_df.columns:
            input_df[col] = 0
    input_df = input_df[state.expected_columns]

    numeric_cols = list(state.scaler.feature_names_in_)
    input_df[numeric_cols] = state.scaler.transform(input_df[numeric_cols])

    raw_prediction = float(state.model.predict(input_df)[0])
    predicted_waste_kg = round(max(0.0, raw_prediction), 2)
    waste_percentage = round((predicted_waste_kg / payload.purchase_quantity) * 100, 1)
    waste_level = classify_waste_level(predicted_waste_kg, payload.purchase_quantity)

    peer_slice = state.df[
        (state.df["Business_Type"] == payload.business_type)
        & (state.df["Food_Category"] == payload.food_category)
    ]
    peer_avg = round(float(peer_slice["Waste_Quantity"].mean()), 2) if len(peer_slice) else 5.77

    recommendations = build_recommendations(
        business_type=payload.business_type,
        food_category=payload.food_category,
        purchase_quantity=payload.purchase_quantity,
        daily_demand=payload.daily_demand,
        shelf_life_days=payload.shelf_life_days,
        storage_temperature=payload.storage_temperature,
        promotion=payload.promotion,
        weather=payload.weather,
        predicted_waste_kg=predicted_waste_kg,
    )

    donation_advisory = build_donation_advisory(
        business_type=payload.business_type,
        food_category=payload.food_category,
        predicted_waste_kg=predicted_waste_kg,
        purchase_quantity=payload.purchase_quantity,
        daily_demand=payload.daily_demand,
        shelf_life_days=payload.shelf_life_days,
        storage_temperature=payload.storage_temperature,
    )

    record = {
        "prediction_id": f"PRD-{uuid.uuid4().hex[:6].upper()}",
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "prediction_date": payload.prediction_date.isoformat(),
        "weekday_name": payload.prediction_date.strftime("%A"),
        "business_type": payload.business_type,
        "food_category": payload.food_category,
        "purchase_quantity": payload.purchase_quantity,
        "daily_demand": payload.daily_demand,
        "shelf_life_days": payload.shelf_life_days,
        "storage_temperature": payload.storage_temperature,
        "promotion": payload.promotion,
        "weather": payload.weather,
        "predicted_waste_kg": predicted_waste_kg,
        "raw_prediction_kg": round(raw_prediction, 3),
        "waste_percentage": waste_percentage,
        "waste_level": waste_level,
        "peer_avg_waste_kg": peer_avg,
        "peer_sample_count": int(len(peer_slice)),
        "cyclical_features": {
            "weekday_sin": weekday_sin,
            "weekday_cos": weekday_cos,
            "month_sin": month_sin,
            "month_cos": month_cos,
        },
        "recommendations": recommendations,
        "donation_advisory": donation_advisory,
    }

    state.recent_predictions.insert(0, record)
    state.recent_predictions = state.recent_predictions[:25]
    return record


@app.get("/api/predictions")
def get_recent_predictions() -> dict:
    return {"predictions": state.recent_predictions}


@app.post("/api/advisory")
def evaluate_advisory(payload: AdvisoryRequest) -> dict:
    return build_donation_advisory(
        business_type=payload.business_type,
        food_category=payload.food_category,
        predicted_waste_kg=payload.predicted_waste_kg,
        purchase_quantity=payload.purchase_quantity,
        daily_demand=payload.daily_demand,
        shelf_life_days=payload.shelf_life_days,
        storage_temperature=payload.storage_temperature,
    )


@app.get("/api/ngos/providers")
def get_ngo_providers() -> dict:
    return get_ngo_provider_capabilities()


@app.get("/api/ngos/discover")
def discover_nearby_ngos(
    location: str = "",
    lat: float | None = None,
    lon: float | None = None,
    radius_km: float = 25.0,
    query: str = "",
    food_category: str = "All",
) -> dict:
    res = discover_ngos(
        location=location,
        lat=lat,
        lon=lon,
        radius_km=radius_km,
        query=query,
        food_category=food_category,
    )
    if "error" in res:
        raise HTTPException(status_code=int(res.get("status", 422)), detail=res["error"])
    return res["data"]


@app.get("/api/chat/status")
def get_chat_status() -> dict:
    if state.rag_retriever is None and state.chat_error is None:
        init_chatbot_resources(start_warmup=False)
    kb_files = sorted([p.name for p in KNOWLEDGE_BASE_DIR.glob("*.pdf")]) if KNOWLEDGE_BASE_DIR.exists() else []
    embedding_loaded = state.embedding_manager is not None and state.embedding_manager.model is not None
    return {
        "available": bool(os.getenv("GROQ_API_KEY")) and state.rag_retriever is not None,
        "api_key_configured": bool(os.getenv("GROQ_API_KEY")),
        "model": CHAT_MODEL_NAME,
        "embedding_model": "all-MiniLM-L6-v2",
        "vector_store_chunks": state.chat_doc_count,
        "knowledge_base_files": kb_files,
        "embedding_loaded": embedding_loaded,
        "warming_up": state.chat_warming,
        "error": state.chat_error,
    }


@app.post("/api/chat")
def chat_with_rag(payload: ChatRequest) -> dict:
    query = payload.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    if state.rag_retriever is None:
        init_chatbot_resources(start_warmup=False)

    if state.rag_retriever is None or state.vector_store is None or state.embedding_manager is None:
        raise HTTPException(
            status_code=503,
            detail=state.chat_error or "RAG chatbot retriever failed to initialize.",
        )

    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(
            status_code=503,
            detail="GROQ_API_KEY is not configured. Add it to the project .env file.",
        )

    try:
        if state.vector_store.collection.count() == 0:
            state.vector_store.add_documents(state.embedding_manager)
            state.chat_doc_count = int(state.vector_store.collection.count())

        answer, results = ask_llm_with_sources(query, payload.top_k, state.rag_retriever)
        state.chat_ready = True
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Chatbot generation failed: {exc}") from exc

    sources = []
    for doc in results:
        meta = doc.get("metadata") or {}
        raw_source = meta.get("source") or meta.get("file_path") or ""
        filename = Path(raw_source).name if raw_source else "Knowledge Base PDF"
        page_num = meta.get("page")
        total_pages = meta.get("total_pages")
        excerpt = " ".join((doc.get("document") or "").split())
        if len(excerpt) > 260:
            excerpt = excerpt[:257].rstrip() + "..."
        sources.append({
            "id": doc.get("id"),
            "filename": filename,
            "page": int(page_num) + 1 if isinstance(page_num, (int, float)) else None,
            "total_pages": int(total_pages) if isinstance(total_pages, (int, float)) else None,
            "distance": round(float(doc.get("distance", 0.0)), 4),
            "excerpt": excerpt,
        })

    return {
        "query": query,
        "answer": answer,
        "model": CHAT_MODEL_NAME,
        "top_k": payload.top_k,
        "sources": sources,
        "created_at": datetime.now().isoformat(timespec="seconds"),
    }
