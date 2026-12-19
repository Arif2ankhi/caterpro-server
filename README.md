# 🍽️ CaterPro API

> **REST API for CaterPro — a full-stack catering service booking & management platform.**

[![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.x-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7.x-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Better Auth](https://img.shields.io/badge/Better_Auth-JWT%20%2F%20JWKS-FF6B6B?style=for-the-badge)](https://www.better-auth.com/)
[![Stripe](https://img.shields.io/badge/Stripe-Checkout%20%26%20Verify-635BFF?style=for-the-badge&logo=stripe&logoColor=white)](https://stripe.com/)
[![Gemini AI](https://img.shields.io/badge/Gemini_AI-Catering%20Assistant-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)

---

## 🔗 Live Links & Repositories

| Resource | Link |
| --- | --- |
| 🌐 Live Web App | https://caterpro-client-ruddy.vercel.app|
| ⚡ Live API Base URL | https://caterpro-server-gold.vercel.app|
| 💻 Web Repository | https://github.com/Arif2ankhi/caterpro-client |
| 🛠️ API Repository | https://github.com/Arif2ankhi/caterpro-server |

---

## ✨ Core Features

- **REST API Architecture** — Modular Express + TypeScript layout with dedicated route, controller, service, and model layers per domain (`auth`, `packages`, `categories`, `bookings`, `payments`, `dashboard`, `admin`, `profile`, `ai`).
- **Role-Based Access Control (RBAC)** — Three roles enforced by middleware: `CUSTOMER`, `MANAGER`, and `ADMIN`, with account status checks (`active` / `inactive`) and resource ownership scoping.
- **Better Auth + EdDSA JWT / JWKS Verification** — The API never issues sessions. Every protected request verifies the Better Auth JWT via remote JWKS (`jose`, EdDSA) and checks the live `session` + `user` collections in MongoDB.
- **Advanced Package Search, Filter, Sort & Pagination** — Public catalog endpoint supports `search`, `category`, `minPrice`, `maxPrice`, `featured`, `sort` (`price_asc`, `price_desc`, `newest`), `page`, and `limit` with Zod-validated query schemas.
- **MongoDB `$facet` Aggregation Analytics** — Monthly paid revenue, booking status distribution, bookings per manager (with `user` lookup), top 5 popular packages (with `packages` lookup), and completed bookings awaiting payment.
- **Stripe Checkout & Server-Side Payment Verification** — Full-payment-only checkout unlocked when a booking is `Completed`. `paymentStatus: "Paid"` is set solely after server-side Stripe session verification; transaction IDs are uniquely indexed.
- **Server-Authoritative Pricing & Soft Deletes** — `totalAmount = package.pricePerPerson × guestCount` is always computed from the database. Deleting a package soft-deletes it while bookings keep their `packageSnapshot`.
- **Gemini AI Catering Assistant** — `POST /api/v1/ai/chat` answers menu and package questions using live package data, respecting no-negotiation and no-advance-payment business rules.
- **Validation, Error Handling & CORS** — Zod schemas for every payload/query, centralized error middleware, and configurable CORS allow-list.

---

## 🧰 Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js (ESM) |
| Framework | Express 5 |
| Language | TypeScript |
| Database | MongoDB (native `mongodb` driver — no Mongoose) |
| Auth Verification | Better Auth JWT via `jose` JWKS (EdDSA) |
| Payments | Stripe Checkout & server-side session verification |
| AI | Google Gemini via `@google/genai` |
| Validation | Zod |
| Dev Tooling | tsx, dotenv, TypeScript CLI |

---

## 📡 Key API Endpoints

**Base URL:** `/api/v1` · Responses follow `{ success: boolean, data: ... }`.

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Service health and MongoDB connectivity |
| `POST` | `/packages` | Manager, Admin | Create a package |
| `GET` | `/packages` | Public | Search/filter/sort/paginate packages |
| `GET` | `/packages/:id` | Public | Package details |
| `PATCH` | `/packages/:id` | Manager, Admin | Update a package |
| `DELETE` | `/packages/:id` | Manager, Admin | Soft-delete a package |
| `GET` | `/packages/manager` | Manager | Manager's own packages |
| `POST` | `/packages/manage` | Manager | Create a managed package |
| `GET` | `/categories` | Public | List categories |
| `POST` `PATCH` `DELETE` | `/categories/:id?` | Admin | Manage categories |
| `POST` | `/bookings` | Customer | Create booking (server calculates total) |
| `GET` | `/bookings/mine` | Customer | Customer's bookings |
| `GET` | `/bookings/manager` | Manager | Bookings assigned to manager |
| `GET` | `/bookings/admin` | Admin | All bookings with filters |
| `PATCH` | `/bookings/:id/cancel` | Customer | Cancel a `Pending` booking |
| `PATCH` | `/bookings/:id/decision` | Manager | Accept or reject a pending request |
| `PATCH` | `/bookings/:id/status` | Manager, Admin | Advance event status forward-only |
| `PATCH` | `/bookings/:id/assign-manager` | Admin | Reassign a pending booking |
| `POST` | `/payments/create-checkout-session` | Customer | Start Stripe Checkout for a completed booking |
| `POST` | `/payments/verify-session` | Customer | Server-side Stripe verification and confirmation |
| `GET` | `/payments/history` | Customer | Customer payment history |
| `GET` | `/payments/manager` | Manager | Manager revenue summary |
| `GET` | `/payments/admin` | Admin | Admin payment overview |
| `GET` | `/dashboard/manager` | Manager | Manager stats + `$facet` analytics |
| `GET` | `/dashboard/admin` | Admin | Platform stats + `$facet` analytics |
| `GET` | `/admin/stats` | Admin | Admin summary counters |
| `GET` | `/admin/users` · `/admin/managers` | Admin | User/manager management |
| `PATCH` | `/admin/users/:id/role` · `/status` | Admin | Update role or account status |
| `GET` `PATCH` | `/profile` | Authenticated | Read/update own profile |
| `POST` | `/ai/chat` | Public | Gemini-powered Catering Assistant |

> Authentication endpoints (`/api/auth/*`) are hosted by the **web** app via Better Auth.

---

## 🔐 Environment Variables

Create `api/.env` (values shown are placeholders only):

```env
# Server
PORT=5000
CLIENT_URL=http://localhost:3000

# Database
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>/<db>
DB_NAME=CATERPRO

# Stripe (test mode)
STRIPE_SECRET_KEY=sk_test_xxxxxxxxxxxxxxxx
STRIPE_CURRENCY=bdt

# Gemini AI
GEMINI_API_KEY=your_gemini_api_key
GEMINI_AI_MODEL=gemini-2.0-flash
```

> `CLIENT_URL` accepts a comma-separated list of allowed origins for CORS and Stripe redirect URLs.

---

## 🚀 Local Setup & Scripts

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
# Copy the template above into api/.env and fill in your values

# 3. Run the development server (hot reload)
npm run dev

# 4. Build for production
npm run build

# 5. Start the compiled server
npm start

# 6. Type-check without emitting
npx tsc --noEmit
```

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run dev` | `tsx watch src/server.ts` | Development server with hot reload |
| `npm run build` | `tsc` | Compile TypeScript to `dist/` |
| `npm start` | `node dist/server.js` | Run compiled production build |
| `npm run typecheck` | `tsc --noEmit` | Type check |
| `npm run seed:packages` | `tsx src/scripts/seedPackages.ts` | Seed sample packages |
| `npm run backfill:manager` | `tsx src/scripts/assignManager.ts` | Backfill manager attribution |

---

## 🧪 Demo / Test Credentials

> Replace placeholders before submission. Roles are assigned by an Admin; new signups default to `CUSTOMER`.

| Role | Email | Password |
| --- | --- | --- |
| Admin | `[ADMIN_EMAIL]` | `[ADMIN_PASSWORD]` |
| Manager | `[MANAGER_EMAIL]` | `[MANAGER_PASSWORD]` |
| Customer | `[CUSTOMER_EMAIL]` | `[CUSTOMER_PASSWORD]` |

---

## 👨‍💻 Author

**Md Arif Hossin**

---

<p align="center">Built with ❤️ for CaterPro — bookings, catering, and payments made simple.</p>
