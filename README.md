# FoodLoop – full project

```
backend/             Node + Express + MongoDB API (auth, donations, requests, pickups, matching, admin)
ml-service/          Python FastAPI (demand forecast on synthetic data, classifier placeholder)
frontend-prototype/  Static HTML UIs (index.html, foodloop-app.html, simulations.html) with demo data
```

## Run the API
1. `cd backend && npm install`
2. `cp .env.example .env` and fill in `MONGO_URI` (MongoDB Atlas) and a long `JWT_SECRET`.
3. `node seed-admin.js admin@example.com YourPassword123` then `npm run dev` (http://localhost:5000/api/v1).

## Run the ML service
`cd ml-service && pip install -r requirements.txt && uvicorn app.main:app --port 8000`

## Flow
register → admin verifies orgs (`PATCH /admin/organizations/:id/verify`) → restaurant `POST /donations` → NGO `POST /requests` →
restaurant `PATCH /requests/:id/approve` (transaction) → volunteer `POST /pickups/:id/accept` → restaurant `POST /pickups/:id/code`
→ volunteer `POST /pickups/:id/verify-pickup` → `verify-delivery`.

## Honest status
- Done: API logic above, geo search, atomic reservation, hashed one-time pickup codes, matching score (`src/matching.js`), demand forecast (synthetic).
- Not done: the React app (the HTML prototype shows the intended UI and still uses fake data), image classifier training, Socket.IO notifications, email, Cloudinary uploads, automated tests.
- Needs a replica-set MongoDB (Atlas is fine) for transactions.
