"""FoodLoop ML service. Demand model trains on SYNTHETIC data until real platform data exists."""
import os
import numpy as np, pandas as pd
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

KEY = os.getenv("ML_API_KEY", "dev-key")
AREAS = {"Whitefield": 120, "Indiranagar": 95, "Koramangala": 145, "HSR Layout": 80, "Jayanagar": 60}
app = FastAPI(title="FoodLoop ML")

def synthetic():
    rng = np.random.default_rng(42); rows = []
    for ai, (area, base) in enumerate(AREAS.items()):
        prev = base
        for d in pd.date_range("2025-01-01", periods=365):
            v = max(0, base + 15 * (d.dayofweek in (4, 5, 6)) + 10 * np.sin(d.month / 12 * 6.28) + rng.normal(0, 8))
            rows.append((area, ai, d, d.dayofweek, d.month, prev, v)); prev = v
    return pd.DataFrame(rows, columns=["area", "area_id", "date", "dow", "month", "prev", "demand"])

FEATS = ["area_id", "dow", "month", "prev"]
df = synthetic().sort_values("date")
cut = df["date"].quantile(0.8)                      # time-based split, never random
train, test = df[df.date <= cut], df[df.date > cut]
model = RandomForestRegressor(200, random_state=0).fit(train[FEATS], train.demand)
pred = model.predict(test[FEATS])
METRICS = {"mae": round(float(mean_absolute_error(test.demand, pred)), 2),
           "rmse": round(float(mean_squared_error(test.demand, pred) ** .5), 2),
           "trainedOn": "synthetic data", "note": "Not real-world performance"}

def auth(k):
    if k != KEY: raise HTTPException(401, "Invalid service key")

@app.get("/ml/health")
def health(): return {"ok": True}

@app.get("/ml/metrics")
def metrics(x_api_key: str = Header(None)): auth(x_api_key); return METRICS

@app.get("/ml/predict-demand")
def predict(area: str = "Whitefield", days: int = 7, x_api_key: str = Header(None)):
    auth(x_api_key)
    if area not in AREAS: raise HTTPException(404, "Unknown area")
    prev = float(df[df.area == area].demand.iloc[-1]); out = []
    for i in range(1, min(days, 14) + 1):
        d = pd.Timestamp.today().normalize() + pd.Timedelta(days=i)
        prev = float(model.predict(pd.DataFrame([[list(AREAS).index(area), d.dayofweek, d.month, prev]], columns=FEATS))[0])
        out.append({"date": d.date().isoformat(), "predictedServings": round(prev)})
    return {"area": area, "forecast": out, "synthetic": True}

class Img(BaseModel): imageUrl: str

@app.post("/ml/classify-food")
def classify(body: Img, x_api_key: str = Header(None)):
    auth(x_api_key)
    # Train a MobileNetV2 on a public food dataset, save it to saved_models/, then load it here.
    raise HTTPException(503, "Classifier model not trained yet. Category must be chosen manually.")
