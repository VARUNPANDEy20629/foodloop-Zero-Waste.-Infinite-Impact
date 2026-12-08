<div align="center">

<img src="assets/banner.svg" alt="FoodLoop banner" width="100%">

<img src="assets/typing.svg" alt="FoodLoop tagline" width="720">

<br>

![Node](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Replica_Set-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-ML_Service-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-Forecast-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white)
![Status](https://img.shields.io/badge/status-prototype-CDEB5A?style=for-the-badge&labelColor=0F3D2E)

**[Features](#-features) · [Workflow](#-how-it-works) · [Matching](#-smart-ngo-matching) · [Quick start](#-quick-start) · [API](#-api-reference) · [Roadmap](#-roadmap)**

</div>

---

## 🌍 What is FoodLoop?

Restaurants throw away perfectly good food every day while NGOs nearby struggle to feed people. **FoodLoop connects the two**, with volunteers handling the last mile. Every handover is verified, so nobody can claim the same meal twice and nobody collects food they weren't assigned.

<table>
<tr>
<td align="center" width="33%"><img src="assets/banana-sample.jpg" alt="Surplus food listing" width="100%"><br><b>1 · List</b><br>Restaurants post surplus food</td>
<td align="center" width="33%"><img src="assets/verified-pickup.jpg" alt="Verified pickup" width="100%"><br><b>2 · Verify</b><br>One-time code or QR at handover</td>
<td align="center" width="33%"><img src="assets/volunteer-rescue.jpg" alt="Volunteer delivering food" width="100%"><br><b>3 · Deliver</b><br>Volunteers carry it to the NGO</td>
</tr>
</table>

## ✨ Features

| | Feature | Details |
|---|---|---|
| 👥 | **Role-based accounts** | Restaurant, NGO, Volunteer, Admin. Organizations are verified by an admin before they can list or request. |
| 📍 | **Geospatial discovery** | MongoDB `2dsphere` queries find nearby available donations (max 50 km). |
| 🧠 | **Smart NGO matching** | Weighted score with hard exclusion rules. See [below](#-smart-ngo-matching). |
| 🔒 | **Atomic reservations** | MongoDB transactions guarantee two NGOs can never reserve the same servings. |
| 🔑 | **One-time pickup codes** | 6-digit code + QR, valid 10 minutes, hash-only storage, 5-attempt limit, consumed atomically (no replay). |
| 📈 | **Demand forecast** | FastAPI + RandomForest predicts servings per area (currently on synthetic data). |
| 🛡️ | **Hardened API** | Helmet, CORS allow-list, bcrypt (cost 12), JWT, request size limit. |
| 📊 | **Admin analytics** | Donations by status, monthly trends, user counts. |

## 🔄 How it works

<img src="assets/flow.svg" alt="Animated FoodLoop workflow" width="100%">

<details>
<summary><b>Step-by-step with endpoints</b></summary>

1. `POST /auth/register`: restaurants, NGOs and volunteers sign up (volunteers are auto-verified).
2. `PATCH /admin/organizations/:id/verify`: admin approves restaurants and NGOs.
3. `POST /donations`: a verified restaurant lists food with a pickup deadline and a safety confirmation.
4. `POST /requests`: a verified NGO requests a quantity.
5. `PATCH /requests/:id/approve`: restaurant approves inside a **transaction** that decrements remaining servings.
6. `POST /pickups/:id/accept`: first volunteer to claim the task gets it.
7. `POST /pickups/:id/code`: restaurant generates the one-time code (and QR).
8. `POST /pickups/:id/verify-pickup`: volunteer submits the code at collection.
9. `POST /pickups/:id/verify-delivery`: delivery is confirmed and the donation completes.

</details>

## 🎯 Smart NGO matching

Each verified NGO is scored from 0 to 100 for a donation.

```
Score = 0.35 · Distance  +  0.30 · Quantity  +  0.20 · Time  +  0.15 · Category
```

| Factor | Weight | Meaning |
|---|---|---|
| 📏 Distance | 35% | Falls to 0 at the NGO's own distance limit |
| 🍽️ Quantity | 30% | How closely the NGO's need matches the servings available |
| ⏱️ Time | 20% | How much slack remains between travel time (20 km/h) and the deadline |
| 🥗 Category | 15% | Whether the NGO accepts this food type |

**Hard exclusions** remove an NGO regardless of score: no quantity left · outside distance limit · category not accepted · cannot arrive before the deadline.

> Try it live in your browser with [`frontend-prototype/simulations.html`](frontend-prototype/simulations.html).

## 🏗️ Architecture

```mermaid
flowchart LR
  UI[Frontend prototype] -->|REST + JWT| API[Express API]
  API --> DB[(MongoDB replica set)]
  API -->|x-api-key| ML[FastAPI ML service]
  ML --> F[Demand forecast]
  ML --> C[Food classifier placeholder]
```

```
foodloop/
├── backend/
│   ├── seed-admin.js
│   └── src/            app.js · routes.js · models.js · matching.js
├── ml-service/
│   └── app/main.py
├── frontend-prototype/ index.html · foodloop-app.html · auth.html · simulations.html
└── assets/             banner, flow, images
```

## 🚀 Quick start

<details open>
<summary><b>1 · API</b></summary>

```bash
cd backend && npm install
cp .env.example .env
node seed-admin.js admin@example.com YourPassword123
npm run dev        # http://localhost:5000/api/v1
```

`.env` needs: `MONGO_URI`, `JWT_SECRET` (long and random), `CLIENT_URL`, `ML_URL`, `ML_API_KEY`, optional `PORT`.

> ⚠️ Transactions need a **replica-set** MongoDB. MongoDB Atlas works out of the box.

</details>

<details>
<summary><b>2 · ML service</b></summary>

```bash
cd ml-service
pip install -r requirements.txt
uvicorn app.main:app --port 8000
```

Set `ML_API_KEY` to the same value used by the API.

</details>

<details>
<summary><b>3 · Frontend prototype</b></summary>

Open `frontend-prototype/index.html` in a browser. It uses demo data and is not yet connected to the API.

</details>

## 📡 API reference

Base URL: `/api/v1`. Send `Authorization: Bearer <token>`.

<details>
<summary><b>Show all endpoints</b></summary>

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Create account |
| POST | `/auth/login` | Public | Get JWT |
| GET | `/auth/me` | Any | Current user |
| POST | `/donations` | Restaurant | Create listing |
| GET | `/donations/nearby` | Any | Geo search (`lng`, `lat`, `km`, `category`) |
| GET | `/donations/my-listings` | Restaurant | Own listings |
| GET | `/donations/:id` | Any | Listing details |
| DELETE | `/donations/:id` | Restaurant | Cancel listing |
| POST | `/requests` | NGO | Request servings |
| GET | `/requests/my-requests` | NGO, Restaurant | List requests |
| PATCH | `/requests/:id/approve` | Restaurant | Approve (transaction) |
| PATCH | `/requests/:id/reject` | Restaurant | Reject |
| PATCH | `/requests/:id/cancel` | NGO | Cancel |
| GET | `/volunteers/tasks` | Volunteer | Open pickups |
| GET | `/volunteers/my-pickups` | Volunteer | My pickups |
| POST | `/pickups/:id/accept` | Volunteer | Claim a task |
| POST | `/pickups/:id/code` | Restaurant | Generate one-time code and QR |
| POST | `/pickups/:id/verify-pickup` | Volunteer | Confirm collection |
| POST | `/pickups/:id/verify-delivery` | Volunteer | Confirm delivery |
| GET | `/ai/matches/:donationId` | Restaurant, Admin | Ranked NGO matches |
| GET | `/ai/predictions/demand` | Any | Demand forecast |
| POST | `/ai/classify-food` | Restaurant | Image classifier (not trained yet) |
| GET | `/admin/users` | Admin | List users |
| PATCH | `/admin/organizations/:id/verify` | Admin | Verify an organization |
| GET | `/analytics/admin` | Admin | Dashboard stats |
| POST | `/reports` | Any | Report a user or listing |

</details>

## 🗺️ Roadmap

- [x] Auth, roles and admin verification
- [x] Donations, geo search, requests
- [x] Atomic approval and reservation
- [x] Hashed, expiring, single-use pickup codes
- [x] NGO matching score
- [x] Demand forecast (synthetic data)
- [ ] React frontend connected to the API
- [ ] Food image classifier (MobileNetV2 on a public dataset)
- [ ] Real-time notifications (Socket.IO)
- [ ] Email notifications
- [ ] Image uploads (Cloudinary)
- [ ] Automated tests

## 🔍 Honest status

- The demand model is trained on **synthetic data**, so its metrics are not real-world performance.
- The image classifier returns `503` until a model is trained; category is chosen manually.
- The simulations page uses mock classification and mock codes, for demonstration only.
- Food safety is never judged by software: restaurants must confirm safe storage when listing.

## 🤝 Contributing

Issues and pull requests are welcome. Please open an issue first to discuss larger changes.

## 📄 License

MIT. Add a `LICENSE` file to the repo root.

<div align="center">

**Made to make sure good food ends up on plates, not in bins. 🌱**

</div>

<img src="assets/wave.svg" alt="" width="100%">
