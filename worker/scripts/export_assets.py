"""Export SVR model weights, dataset peer stats, and dashboard assets for the Cloudflare Worker."""

from __future__ import annotations

import json
import math
from pathlib import Path
import shutil

import joblib
import numpy as np
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
MODELS_DIR = ROOT_DIR / "models"
DATASET_PATH = ROOT_DIR / "dataset" / "food_waste_dataset.csv"
WEB_DATA_DIR = ROOT_DIR / "web" / "src" / "data"
OUT_DIR = Path(__file__).resolve().parent.parent / "src" / "data"


def export_svr_and_peer_stats() -> dict:
    model = joblib.load(MODELS_DIR / "SVR_Food_Waste.pkl")
    scaler = joblib.load(MODELS_DIR / "scaler.pkl")
    expected_columns = list(joblib.load(MODELS_DIR / "columns.pkl"))

    df = pd.read_csv(DATASET_PATH)
    peer_stats: dict[str, dict[str, float | int]] = {}
    for (biz, cat), group in df.groupby(["Business_Type", "Food_Category"]):
        peer_stats[f"{biz}|{cat}"] = {
            "avg_waste": round(float(group["Waste_Quantity"].mean()), 2),
            "count": int(len(group)),
        }

    payload = {
        "columns": expected_columns,
        "scaler_columns": list(scaler.feature_names_in_),
        "scaler_mean": [float(v) for v in scaler.mean_],
        "scaler_scale": [float(v) for v in scaler.scale_],
        "support_vectors": [[float(x) for x in row] for row in model.support_vectors_],
        "dual_coef": [float(v) for v in model.dual_coef_[0]],
        "gamma": float(model._gamma),
        "intercept": float(model.intercept_[0]),
        "peer_stats": peer_stats,
    }

    # Verify JS-equivalent RBF math matches scikit-learn exactly
    samples = [
        {
            "Purchase_Quantity": 120.0,
            "Shelf_Life_Days": 3,
            "Storage_Temperature": 4.0,
            "Daily_Demand": 95.0,
            "Promotion": 0,
            "weekday_sin": 0.0,
            "weekday_cos": 1.0,
            "month_sin": 0.5,
            "month_cos": 0.866,
            "Business_Type_Supermarket": 1,
            "Food_Category_Prepared Food": 1,
            "Weather_Rainy": 1,
        },
        {
            "Purchase_Quantity": 65.0,
            "Shelf_Life_Days": 7,
            "Storage_Temperature": 2.0,
            "Daily_Demand": 60.0,
            "Promotion": 1,
            "weekday_sin": -0.7818,
            "weekday_cos": 0.6235,
            "month_sin": -0.5,
            "month_cos": -0.866,
            "Business_Type_Cafeteria": 1,
            "Food_Category_Dairy": 1,
            "Weather_Sunny": 1,
        },
    ]

    scaler_idx = {col: idx for idx, col in enumerate(payload["scaler_columns"])}
    for sample in samples:
        row_df = pd.DataFrame([sample])
        for col in expected_columns:
            if col not in row_df.columns:
                row_df[col] = 0
        row_df = row_df[expected_columns]
        row_df[payload["scaler_columns"]] = scaler.transform(row_df[payload["scaler_columns"]])
        sk_pred = float(model.predict(row_df)[0])

        vec = []
        for col in expected_columns:
            raw_val = float(sample.get(col, 0))
            if col in scaler_idx:
                k = scaler_idx[col]
                raw_val = (raw_val - payload["scaler_mean"][k]) / payload["scaler_scale"][k]
            vec.append(raw_val)

        js_pred = payload["intercept"]
        gamma = payload["gamma"]
        for sv, dc in zip(payload["support_vectors"], payload["dual_coef"]):
            sq_dist = sum((v - s) * (v - s) for v, s in zip(vec, sv))
            js_pred += dc * math.exp(-gamma * sq_dist)

        diff = abs(sk_pred - js_pred)
        assert diff < 1e-9, f"SVR verification mismatch: {sk_pred} vs {js_pred}"

    return payload


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    svr_payload = export_svr_and_peer_stats()
    svr_out = OUT_DIR / "svr_model.json"
    svr_out.write_text(json.dumps(svr_payload, separators=(",", ":")), encoding="utf-8")

    shutil.copyfile(WEB_DATA_DIR / "fallbackSnapshot.json", OUT_DIR / "snapshot.json")
    shutil.copyfile(WEB_DATA_DIR / "offlineRecords.json", OUT_DIR / "records.json")

    for path in (svr_out, OUT_DIR / "snapshot.json", OUT_DIR / "records.json"):
        size_kb = path.stat().st_size / 1024
        print(f"Wrote {path.name}: {size_kb:.1f} KB")
    print("SVR parity check passed (< 1e-9 diff against scikit-learn).")


if __name__ == "__main__":
    main()
