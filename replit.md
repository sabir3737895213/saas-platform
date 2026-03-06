# WhatsDash - WhatsApp Multi-Tenant Management Platform

## Overview
A full-stack SaaS dashboard for managing a WhatsApp-powered business: conversations, customers, products, campaigns, and AI bot settings. Multi-tenant with Tenant and Admin roles, JWT-separated.

## Architecture — Turborepo Monorepo

### Services
- **`apps/api`** — Express.js API, port 3000
- **`apps/frontend`** — Vite + React, port 5000 (proxies `/api` to port 3000)

### Shared Packages
- **`packages/database`** — Drizzle ORM storage layer over `shared/schema.ts`. Exports `storage`, `IStorage`, types, and Zod schemas. Import as `@whatsdash/database`.
- **`packages/whatsapp`** — Baileys WhatsApp socket manager with per-tenant socket registry. Falls back to simulator when Baileys is unavailable. Import as `@whatsdash/whatsapp`.
- **`packages/ai`** — OpenRouter chat handler + `generateReply()` for AI auto-replies. Import as `@whatsdash/ai`.
- **`packages/campaign`** — BullMQ campaign worker + `enqueueCampaign()`. Falls back to in-process execution when Redis is not configured. Import as `@whatsdash/campaign`.

### Dev Startup
- **Workflow**: `bash dev.sh` (configured in "Start application")
- `dev.sh` starts API (`tsx apps/api/src/index.ts`) in background on port 3000, then Vite frontend on port 5000 in foreground
- TypeScript path resolution: `tsconfig.json` maps `@whatsdash/*` → `packages/*/src/index.ts` (used by tsx at runtime)

## Environment Variables
| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string (Replit built-in) |
| `JWT_SECRET` | Yes | Already configured in `.replit` userenv |
| `OPENROUTER_API_KEY` | Optional | Enables AI auto-replies; falls back to placeholder |
| `OPENROUTER_MODEL` | Optional | Default: `openai/gpt-4o-mini` |
| `REDIS_URL` | Optional | Enables BullMQ campaigns/emails; falls back to in-process |
| `API_PORT` | Optional | Default: `3000` |
| `STRIPE_SECRET_KEY` | Optional | Real Stripe payments |
| `STRIPE_WEBHOOK_SECRET` | Optional | Stripe webhook signature verification |
| `ADMIN_EMAIL` | Optional | Default: `admin@whatsdash.com` |
| `ADMIN_PASSWORD` | Optional | Default: `admin1234` |
| `RESEND_API_KEY` | Required for emails | Resend.com API key — obtain at resend.com/api-keys |
| `RESEND_FROM_EMAIL` | Required for emails | Verified sender address (e.g. `noreply@yourdomain.com`) |
| `WORKER_SECRET` | Yes | 64-char hex shared secret between SaaS and WhatsApp worker |
| `WORKER_BASE_URL` | Optional | VPS URL of the WhatsApp worker (e.g. `http://1.2.3.4:4000`) |

## Authentication
- **Tenant JWT**: `{ tenantId }` — 7-day expiry, stored in `localStorage["whatsdash_token"]`
- **Admin JWT**: `{ role: "admin" }` — 8-hour expiry, stored in `localStorage["whatsdash_admin_token"]`
- `tenantMiddleware()` — validates JWT + checks status (PENDING_PAYMENT → 403, SUSPENDED → 403, limit exceeded → 402)
- `jwtOnly()` — validates JWT only (no status/limit check) for `/api/auth/me`, `GET /api/tenant`, `/api/auth/activate`
- `adminMiddleware()` — validates JWT with `role === "admin"` check
- Demo tenant: `acme@example.com` / `demo1234` (ACTIVE, PRO, tenant ID: `tenant-acme-001`)
- Admin: `admin@whatsdash.com` / `admin1234`

## API Endpoints (port 3000 or via Vite proxy on 5000)
```
POST /api/auth/register        - Register → {token, tenant}
POST /api/auth/login           - Login → {token, tenant}
GET  /api/auth/me              - Current tenant (jwtOnly)
POST /api/auth/activate        - Simulate payment activation (jwtOnly)

GET  /api/tenant               - Tenant info (jwtOnly)
PATCH /api/tenant              - Update tenant (tenantMiddleware)
GET  /api/tenant/stats         - Dashboard stats
GET/PUT /api/tenant/profile    - Business profile (AI config)
GET/POST/PATCH/DELETE /api/tenant/products
GET/POST/PATCH/DELETE /api/tenant/customers
GET/POST /api/tenant/conversations
GET/POST /api/tenant/conversations/:id/messages
GET  /api/tenant/session       - WhatsApp session status
POST /api/tenant/session/connect
POST /api/tenant/session/disconnect
GET/POST/PATCH/DELETE /api/tenant/campaigns
POST /api/tenant/campaigns/:id/run

POST /api/admin/login          - Admin JWT (public)
GET  /api/admin/me
GET  /api/admin/stats
GET  /api/admin/tenants
PATCH /api/admin/tenants/:id   - Update status/plan
DELETE /api/admin/tenants/:id
GET  /api/admin/campaigns      - All campaigns with tenant info

POST /api/webhooks/stripe      - Stripe webhook (raw body, sig verification)
GET  /api/health
```

## Stripe Integration (NOT YET CONNECTED)
Webhook handler at `apps/api/src/routes/webhooks.ts` is fully implemented. Handles:
- `checkout.session.completed` → activates tenant (requires `tenantId` + `planType` in Stripe session metadata)
- `customer.subscription.deleted` → suspends tenant
- `invoice.paid` → keeps tenant active on renewal
- `invoice.payment_failed` → warning log

To enable: provide `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` as environment secrets.

## Database Tables
- `tenants` — Business accounts (name, email, passwordHash, plan: FREE/PRO/BUSINESS, status: ACTIVE/SUSPENDED, **paymentVerified** Boolean, tokensUsed, messagesUsed)
- `business_profiles` — AI bot config per tenant (profession, description, offers, faq, guidelines)
- `products` — Product/service catalog (no timestamps)
- `customers` — Phone-identified contacts; unique([tenantId, phone])
- `conversations` — WhatsApp threads (tenant + customer, createdAt)
- `messages` — Individual messages (sender: BOT/USER, createdAt)
- `whatsapp_sessions` — Baileys auth state per tenant; multiple sessions allowed (stateData JSON only — no connected/phone columns)
- `campaigns` — WhatsApp broadcast campaigns (name, status: PENDING/RUNNING/COMPLETED, tasks, completed)
- `admins` — Admin accounts
- `contacts` — Email marketing contacts (tenantId, email unique per tenant, firstName, lastName, unsubscribedAt)
- `email_campaigns` — Email campaigns (tenantId, name, subject, content HTML, status: DRAFT/QUEUED/SENT/SCHEDULED/FAILED, scheduledAt, sentCount, failedCount)
- `email_logs` — Per-recipient delivery logs (tenantId, campaignId, contactId, email, status: SENT/FAILED, resendId, error)
- `usage_logs` — AI token usage per tenant
- `admin_audit_logs` — Admin action log
- `admin_settings` — Global defaults (defaultModel, adminEmail)

## Auth/Access Gate
- Dashboard access gated by `paymentVerified = true` (replaces former `PENDING_PAYMENT` status)
- Status enum: `ACTIVE | SUSPENDED` only — no PENDING_PAYMENT
- Plan enum: `FREE | PRO | BUSINESS`
- Plan limits: FREE=500, PRO=10,000, BUSINESS=100,000 messages
- Campaign message is now provided at run-time (`POST /api/tenant/campaigns/:id/run` accepts `{ message }` in body)

## Frontend Structure
```
apps/frontend/src/
├── components/layout/   # sidebar.tsx, admin-sidebar.tsx, header.tsx (lang switcher + user menu), activation-wall.tsx
├── components/whatsapp/ # qr-code-viewer.tsx, chat-bubble.tsx
├── components/ui/       # shadcn components
├── hooks/               # useAuth.ts (Zustand-based), useTenant.ts, useLanguage.ts, use-toast, use-mobile
├── locales/             # en.json, ar.json, fr.json, es.json
├── pages/auth/          # login.tsx, checkout.tsx
├── pages/tenant/        # dashboard, conversations, customers, catalog, campaigns, profile-edit, whatsapp-connect, onboarding.tsx
├── pages/admin/         # login.tsx, admin-dashboard.tsx, tenants-list.tsx, global-campaigns.tsx
├── services/            # api-client.ts, whatsapp.ts
├── store/               # auth.ts (Zustand store: token, adminToken, user, setToken, logout…)
└── lib/                 # auth.ts (bridges to Zustand), i18n.ts, queryClient.ts, utils.ts
```

## Frontend Architecture
- **Router**: `react-router-dom` (BrowserRouter) — replaced wouter
- **State**: Zustand (`useAuthStore`) with localStorage persistence — replaces isAuthenticated() pattern
- **i18n**: `react-i18next` with EN/AR/FR/ES locales; `useLanguage` hook applies RTL for Arabic
- **Header**: `AppHeader` — Upgrade button (teal), notification bell with dot, AI tokens badge, language switcher, user dropdown (org/billing/settings/logout)
- **Onboarding**: 5-step wizard at `/onboarding` — runs after registration/payment, saves profile + products
- **ProtectedRoute**: checks `useAuthStore.isAuthenticated()` (JWT expiry check)

## Design System (Forced Dark Mode)
- **Background**: slate-900 `#0f172a` → `222 47% 11%` in CSS
- **Cards**: slate-800 `#1e293b` → `217 33% 17%`
- **Primary**: teal-500 `#14b8a6` → `173 58% 39%`
- **Border**: slate-700 → `215 25% 22%`
- **Dark class forced** on `<html>` in main.tsx; CSS `:root` = `.dark` (identical)
- Charts use Recharts (LineChart) with `hsl(173 58% 50%)` teal lines on dark backgrounds
- `chartTooltipStyle` constant for consistent dark Recharts tooltips

## Sidebar Nav Groups
- **Main**: Dashboard (`/`), Orders (`/orders`), WhatsApp Profiles (`/whatsapp`)
- **Automation**: Flow Builder (`/flow-builder`), Campaigns (`/campaigns`), AI Agents (`/ai-agent`)
- **Data**: Products (`/products`), Customers (`/customers`)
- **Platform**: Integrations (`/integrations`), Media (`/media`), Apps (`/apps`)
- **Account**: Billing (`/billing`), Settings (`/settings`)

## Key Pages
- **Dashboard**: 4 stat cards (WA Profiles, Orders, AI Tokens, Revenue) + 2 Recharts line charts (daily events Mon-Sun, weekly orders Week 1-4)
- **AI Agent** (`/ai-agent`): 2-column — left: config form (profession, description, offers, FAQ, guidelines); right: sticky test chat with local simulation + typing indicator
- **Orders**: full table with status icons, stat cards
- **Flow Builder**: visual node preview + flow cards list
- **Integrations**: card grid (Shopify, Stripe, Slack, HubSpot, Google Sheets, Zapier) via react-icons/si
- **Media**: grid/list view toggle with search
- **Apps**: marketplace card grid with ratings and installs
- **Billing**: plan comparison (PRO $29/BUSINESS $99) + invoice history
- **Settings**: org name/email form + danger zone

## Design Notes
- `apiRequest` returns `Response` — mutations must call `.json()` to parse
- Never use `<SelectItem value="">` — use sentinel like `"__all__"` (Radix bug)
- All interactive elements have `data-testid` attributes
- Chat messages: `message-bot-{i}` / `message-user-{i}` for testability

## Devis AI (Construction Estimator)

### Pages
- **`/devis-builder`** — 4-step multi-step form: 1) Location (country, city, language, quality, VAT override), 2) Trades selection (12 trades, live rate preview table), 3) Project details (description, measurements, timeline, margin %), 4) Generation loading → success
- **`/devis`** — Estimates list with stats cards, per-estimate detail dialog, PDF download
- **`/devis-settings`** — Tenant-level defaults: country, city, VAT rate, default margin, labor/material index overrides, payment terms text

### Backend Files
- `apps/api/src/config/pricingMatrix.ts` — 12 trade base rates (EUR/France baseline) + CITY_MULTIPLIERS for 30+ cities (Paris 1.35, Zurich 1.30, etc.) + `buildAdjustedMatrix()` + `getCityMultiplier()`
- `apps/api/src/lib/countryProfiles.ts` — 12 country profiles: CH, FR, ES, BE, DE, PT, IT, NL, MA, AT, PL, LU
- `apps/api/src/routes/devis.ts` — CRUD + `POST /generate` (enhanced with pricing matrix + city + margin) + `GET /trades` + `GET /countries` + `GET /:id/pdf` (pdfkit streaming)
- `apps/api/src/routes/devisSettings.ts` — `GET /` + `PUT /` + `GET /preview-rates?country&city&quality&trades`

### Database Tables
- `devis` — estimates: id, tenantId, title, countryCode, city, currency, language, vatRate, items (JSONB), subtotal, vatAmount, total, marginPct, tradeTypes, estimateNumber, description, status, globalAssumptions/clientQuestions/exclusions
- `devis_settings` — tenant settings: tenantId (PK), country, city, vatRateDefault, defaultMarginPct, laborIndexOverride, materialIndexOverride, paymentTermsText

### Pricing Formula
```
LineTotal = Quantity × UnitPrice (adjusted from matrix)
Subtotal  = Σ(LineTotals) × (1 + marginPct/100)
VAT       = Subtotal × (vatRate/100)
Total     = Subtotal + VAT
```

### AI Usage Tracking
`usage_logs.purpose` column tracks which feature consumed tokens (`devis_generate`, `whatsapp_reply`, etc.)
All AI calls route exclusively through `apps/api/src/services/aiGateway.ts` (verified by grep).

## Global i18n

### Languages
- en (English), fr (Français), es (Español), ar (العربية — RTL)
- Any locale is accepted via the server; non-listed locales fall back to `en`

### Architecture
- `apps/frontend/src/lib/i18n.ts` — i18next + react-i18next + LanguageDetector; order: localStorage → navigator
- `apps/frontend/src/hooks/useLanguage.ts` — RTL handling, `changeLanguage()` wrapper (lightweight, no API calls)
- `apps/frontend/src/components/layout/header.tsx` — language dropdown calls `PATCH /api/tenant/settings/locale` on change; `useEffect` syncs DB preference on tenant load
- `tenants.preferredLocale` / `tenants.preferredLanguage` — additive columns storing user's persisted choice
- Backend: `PATCH /api/tenant/settings/locale { locale: "fr-FR" }` → derives `preferredLanguage = "fr"`, saves both

### RTL
Setting Arabic (`ar`) triggers `document.documentElement.setAttribute("dir", "rtl")` — affects the whole layout via Tailwind `rtl:` variants and `ms-/me-/ps-/pe-` logical properties.

## Token Pricing / Reselling

### Admin Settings
- `admin_settings` table extended: `providerTokenCostPer1M`, `markupPct`, `sellTokenPricePer1M`, `currency`
- `GET /api/admin/settings` — returns platform settings (no adminEmail)
- `PATCH /api/admin/settings` — updates model, costs, markup, currency; auto-derives sell price; writes `UPDATE_SETTINGS` audit log
- Admin UI: `/admin/settings` page with live derived sell-price preview

### Tenant Billing Summary
- `GET /api/tenant/billing/usage-summary` — read-only endpoint computing `estimatedCost = tokensUsed × (sellTokenPricePer1M / 1_000_000)`; does NOT modify ledger
- Tenant UI: `/billing` page shows AI Token Usage card with progress bar, remaining tokens, estimated cost
