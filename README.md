# Makkal Kural — Civic Governance, GIS & AI Voicebot Platform

**By M/s. Sengotics** — A multi-municipality civic governance, Web-GIS infrastructure, e-tendering, and Exotel AI Voicebot platform built for Municipal Corporations, Municipalities, Town Panchayats, and Gram Panchayats across Tamil Nadu (including Coimbatore Municipal Corporation, Mettupalayam, Pollachi, and district-wide local bodies).

---

## Architecture

- **Backend:** NestJS 11 (Node.js / TypeScript), deployed on Vercel Serverless (`api/index.ts`) or standalone Node
- **Database:** PostgreSQL with PostGIS (Supabase), managed via Prisma 7 (`@prisma/adapter-pg`)
- **Frontend:** Flutter Web & Mobile (`frontend/`, app package `makkal_kural`)
- **Telephony & Messaging:** Exotel AI Voicebot (`/api/bot/*`), Exotel REST Sync APIs, Meta WhatsApp Cloud API (`src/whatsapp/`)
- **AI & OCR:** Google Gemini (`@google/generative-ai`), Groq / Google Speech & Vision, Tesseract.js field-verification OCR
- **Document & Storage:** Gotenberg (HTML → PDF), Supabase Storage (`tender-documents`), Fabric.js Document Template Designer

---

## Core Modules & Capabilities

### 1. Exotel AI Voicebot & Multi-Municipality Routing (`src/voice-bot/`)
- **Webhook Lifecycle (`POST / GET /api/bot/webhook`, `/api/bot/session-end`):**
  - Handles all Exotel Intelligent Voice Agent events: `session_start`, `transcript_events`, `insights_events`, `pre_agent_transfer`, and `session_end`.
  - Dynamically resolves `OrgUnit` (via `landing_number` / Exophone, `bot_id` in `ExotelBotAssignment`, or `branch_code`) and returns `session_constants` (`org_unit_id`, `branch_code`, `org_name`) plus proactive caller context (`open_complaint_id`, `open_complaint_service`, `open_complaint_status`) on `session_start`.
  - Enriches `pre_agent_transfer` responses with `transfer_context` (office phone, caller phone, open ticket ID, intent, transcript preview).
  - Links call recordings and transcripts to `VoiceCall`, `ExotelInteraction`, and `Complaint`.
- **Bot Tools:**
  - `POST / GET /api/bot/lookup-infra` — Verifies wards, landmarks, and electric poles scoped by `branch_code` / `org_unit_id`.
  - `POST / GET /api/bot/fetch-complaints` — Fetches existing citizen complaints and statuses scoped by `branch_code` / `org_unit_id`.
  - `POST / GET /api/bot/create-complaint` — Creates civic complaints (`street_light`, `water`, `garbage`, `drainage`), auto-assigns the least-loaded electrician/plumber, sends a bilingual Tamil + English WhatsApp confirmation receipt, and triggers an in-app `Notification` escalation for critical safety issues (live wires, sparking, burst pipes).
- **Role-Scoped Analytics (`GET /api/bot/interactions`):**
  - Protected by `JwtAuthGuard`. Super Admins see all municipalities; municipality logins see only their assigned `org_unit_id` interactions, KPIs, query resolution outcomes, and top intents in the **AI Voice Agent → Exotel webhooks** tab (`frontend/lib/features/modules/voice_agent/presentation/exotel_webhook_tab.dart`).

### 2. Multi-Tenant Governance & RBAC (`src/super-admin/`, `src/core/`, `src/auth/`)
- Hierarchical `OrgUnit` model supporting District Panchayats, Municipal Corporations (e.g., `MC-CMC-001` Coimbatore Municipal Corporation), Municipalities, Town Panchayats, and Gram Panchayats.
- Super Admin Exotel Management (`src/super-admin/`, `frontend/lib/features/modules/exotel_management/`): sync Exotel phone numbers & bots, assign Exophones and bots to specific local bodies, and audit call history.
- JWT authentication (`JwtAuthGuard`) with database-backed RBAC (`AuthorizationGuard`).

### 3. Civic Infrastructure, Utilities & Field Operations
- **Street Lights & Electric Poles (`src/electrician/`, `src/field-ops/`):** GIS pole registry, keypad IDs, complaints, and field repairs.
- **Water Supply (`src/water-supply/`, `src/plumber/`):** Overhead tanks, pipelines, tap connections, telemetry, and plumbing tickets.
- **Solid Waste & Drainage (`src/solid-waste/`):** Collection routes, vehicles, waste & drainage complaints.
- **Field Inspection (`src/inspection/`):** Geotagged photo verification with Tesseract.js OCR.

### 4. Revenue, Permits, Procurement & Citizen Services
- **E-Tendering & Procurement (`src/tender/`, `src/contractor/`):** Tender lifecycle, contractor quotations, work orders, and Gotenberg PDF generation with Fabric.js template overlays.
- **Revenue & Licences (`src/property-tax/`, `src/trade-licence/`, `src/building-permit/`, `src/market/`, `src/penalty/`).**
- **Vital Events & Certificates (`src/vital-events/`, `src/certificate/`).**
- **Assets & Ad Campaigns (`src/asset/`, `src/asset-booking/`, `src/ad-campaign/`).**
- **Citizen Portal & Dashboards (`src/citizen/`, `src/citizen-portal/`, `src/public-report/`, `src/dashboard/`, `src/role-dashboard/`, `src/reports/`).**

---

## Local Development Setup

### Prerequisites
- Node.js v18+
- PostgreSQL with PostGIS (local or Supabase)
- Flutter SDK (for `frontend/`)

### 1. Environment Configuration
```bash
cp .env.example .env
```
Fill in `.env` (see `.env.example` for every variable):
- `DATABASE_URL` and `DIRECT_URL` (PostgreSQL / Supabase)
- `JWT_SECRET`
- `EXOTEL_ACCOUNT_SID`, `EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`
- `GROQ_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_SPEECH_API_KEY`, `GOOGLE_VISION_API_KEY`
- `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`
- `GOTENBERG_URL`, `GOTENBERG_TIMEOUT_MS`

### 2. Install, Migrate & Seed
```bash
npm install
npx prisma generate
npx prisma migrate deploy

# Optional: seed Coimbatore district & municipal data
npm run seed:coimbatore
```

### 3. Run Backend & Frontend
```bash
# Backend (NestJS watch mode on http://localhost:3000)
npm run start:dev

# Frontend (Flutter Web)
cd frontend
flutter pub get
flutter run -d chrome
```

---

## Testing & Verification

```bash
# TypeScript type-check
npx tsc --noEmit

# Backend unit & E2E tests
npm run test
npm run test:e2e

# Frontend static analysis
flutter analyze frontend/lib
```

---

## Deployment (Vercel)

Configured via `vercel.json` (`npm run vercel-build` → `npx prisma generate && npx prisma migrate deploy && npm run seed:deploy && nest build`).
Set all required secrets in **Vercel → Project Settings → Environment Variables** (`DATABASE_URL`, `JWT_SECRET`, `EXOTEL_ACCOUNT_SID`, `EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `GOTENBERG_URL`, etc.). Never commit `.env` to git.

---

## Project Structure

```text
├── api/                  # Vercel serverless entrypoint (api/index.ts)
├── frontend/             # Flutter application (makkal_kural)
├── prisma/               # Prisma schema, migrations, and seed scripts
├── scripts/              # Utility and environment sync scripts
├── src/
│   ├── auth/             # JWT strategy & auth guards
│   ├── core/             # RBAC, guards, decorators, shared analytics
│   ├── super-admin/      # Platform admin & Exotel bot/phone assignments
│   ├── voice-bot/        # Exotel AI Voicebot webhooks, tools & sync
│   ├── whatsapp/         # Meta WhatsApp Cloud API integration
│   ├── field-ops/        # Field operations & pole/pipeline capture
│   ├── tender/           # E-tendering, PDF generation & storage
│   └── ...               # Civic governance domain modules
└── test/                 # Unit & E2E test suites
```

---

## License

**Proprietary — © 2026 Sengotics. All rights reserved.**  
See [LICENSE](LICENSE) and [EULA.md](EULA.md) for full licensing terms.
