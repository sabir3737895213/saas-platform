# WhatsDash - WhatsApp Multi-Tenant Management Platform

## Overview
A full-stack SaaS dashboard for managing a WhatsApp-powered business: conversations, customers, products, campaigns, and AI bot settings. Simulates a logged-in single-tenant view (tenant-acme-001: "Acme Solutions", PRO plan).

## Architecture

- **Frontend**: React + Vite + Wouter routing + TanStack Query + shadcn/ui
- **Backend**: Express.js + Drizzle ORM + PostgreSQL
- **Styling**: Tailwind CSS + shadcn/ui + dark mode via `.dark` CSS class
- **Database**: PostgreSQL (Replit built-in)

## Stripe Integration (NOT YET CONNECTED)
The Stripe Replit integration was dismissed by the user. Two options to enable real payments:

**Option A — Replit integration (recommended):** User re-opens the integration panel and connects their Stripe account.

**Option B — Manual secrets:** User provides these values to store as environment secrets:
- `STRIPE_SECRET_KEY` — from https://dashboard.stripe.com/apikeys (sk_live_... or sk_test_...)
- `STRIPE_WEBHOOK_SECRET` — from https://dashboard.stripe.com/webhooks (whsec_...)

The webhook handler at `server/routes/webhooks.ts` is fully implemented. It handles:
- `checkout.session.completed` → activates tenant (requires `tenantId` + `planType` in Stripe session metadata)
- `customer.subscription.deleted` → suspends tenant
- `invoice.paid` → keeps tenant active on renewal
- `invoice.payment_failed` → logs a warning

The checkout page (`/checkout`) currently uses the simulated `POST /api/auth/activate` flow. To wire up real Stripe Checkout, the frontend needs to create a Stripe Checkout Session on the backend and redirect to Stripe's hosted page.

## Authentication
- JWT-based auth with 7-day expiration
- Token stored in localStorage under `whatsdash_token`
- All API routes protected by `tenantMiddleware` (reads Bearer token from `Authorization` header)
- Auto-redirect to `/login` on 401 (except in login/register forms themselves)
- Demo account: `acme@example.com` / `demo1234` (PRO plan, ACTIVE status, tenant ID: `tenant-acme-001`)
- New registrations: plan=PRO, status=PENDING_PAYMENT (must activate before sending messages)
- POST /api/auth/activate — simulates payment completion, sets status to ACTIVE (uses jwtOnly middleware)
- tenantMiddleware(): strict on ALL routes — 403 for PENDING_PAYMENT, 403 for SUSPENDED, 402 for exceeded limits
- jwtOnly(): lightweight JWT-only bypass for GET /api/tenant, GET /api/auth/me, POST /api/auth/activate
- ActivationWall: fullscreen fixed overlay (z-50) shown when status=PENDING_PAYMENT, no dismiss

## Frontend Structure
```
client/src/
├── components/layout/   # sidebar.tsx, admin-sidebar.tsx, activation-wall.tsx (re-export), theme-toggle.tsx (re-export)
├── components/whatsapp/ # qr-code-viewer.tsx, chat-bubble.tsx
├── components/ui/       # shadcn components (unchanged)
├── hooks/               # useAuth.ts, useTenant.ts (+ existing use-toast, use-mobile)
├── pages/auth/          # login.tsx, checkout.tsx
├── pages/tenant/        # dashboard, conversations, customers, catalog, campaigns, profile-edit, whatsapp-connect
├── pages/admin/         # login.tsx, admin-dashboard.tsx, tenants-list.tsx, global-campaigns.tsx
├── services/            # api-client.ts (apiClient + adminApiClient), whatsapp.ts
└── lib/                 # auth.ts (tenant + admin tokens), queryClient.ts, utils.ts
```

## Pages / Features
1. **Dashboard** (`/`) - Stats overview, recent conversations, campaign activity, usage meters
2. **Conversations** (`/conversations`) - WhatsApp-Web-style split panel: list + message thread with send
3. **Customers** (`/customers`) - Customer directory with CRUD, search, and phone/name
4. **Products** (`/products`) - Product/service catalog for AI reference (CRUD)
5. **Campaigns** (`/campaigns`) - Broadcast campaigns with run simulation and progress tracking
6. **Business Profile** (`/profile`) - Account settings + AI bot profile (profession, description, FAQ, guidelines)
7. **WhatsApp** (`/whatsapp`) - Session manager, connect/disconnect, QR code display
8. **Checkout** (`/checkout`) - PRO/BUSINESS plan selection and simulated payment flow
9. **Admin Login** (`/admin/login`) - Admin credentials (admin@whatsdash.com / admin1234); clears tenant session
10. **Admin Overview** (`/admin`) - Global KPIs: tenants, MRR, messages, campaigns; status breakdown
11. **Admin Tenants** (`/admin/tenants`) - All tenants with suspend/activate/upgrade/downgrade/delete actions
12. **Admin Campaigns** (`/admin/campaigns`) - All campaigns across all tenants with tenant attribution

## Project Structure
```
client/src/
  pages/
    login.tsx          - Login + Register page (public route)
    dashboard.tsx      - Stats + recent conversations + campaign activity
    conversations.tsx  - Split-panel WhatsApp inbox
    customers.tsx      - Customer management cards
    products.tsx       - Product catalog cards
    campaigns.tsx      - Broadcast campaign management
    profile.tsx        - Business profile + account settings
    whatsapp.tsx       - WhatsApp session management
  components/
    app-sidebar.tsx    - Navigation sidebar with logout button
    theme-toggle.tsx   - Dark/light mode toggle
  lib/
    auth.ts            - JWT token helpers (get/set/clear/isAuthenticated)
    queryClient.ts     - TanStack Query client + apiRequest with auth headers

server/
  index.ts           - Entry point: cors(), raw webhook body, express.json(), error handler, Vite
  routes.ts          - Orchestrator: mounts auth/tenant/admin routers, jwtOnly GET /api/tenant
  routes/
    auth.ts          - POST /register, /login; GET /me; POST /activate (jwtOnly)
    tenant.ts        - All /api/tenant/* routes (mounted with tenantMiddleware)
    admin.ts         - All /api/admin/* routes (per-route adminMiddleware)
    webhooks.ts      - POST /api/webhooks/stripe (raw body, Stripe sig verification stub)
  storage.ts         - Database abstraction layer (DbStorage class)
  middleware/
    tenant.ts        - tenantMiddleware() + jwtOnly() helpers
    admin.ts         - adminMiddleware() helper

shared/
  schema.ts          - Drizzle schema + Zod validation types
```

## Database Tables
- `tenants` - Business accounts (name, email, plan, status, token/message usage)
- `business_profiles` - AI bot configuration per tenant (profession, description, offers, faq, guidelines)
- `products` - Product/service catalog (name, price, description)
- `customers` - Phone-identified contacts (phone, name)
- `conversations` - WhatsApp threads (tenant + customer)
- `messages` - Individual messages (sender: BOT/USER, content)
- `whatsapp_sessions` - Baileys session state (connected, phone, stateData)
- `campaigns` - Broadcast campaigns (name, message, status, tasks, completed)

## API Endpoints
- `POST /api/auth/login` - Login with email+password → returns {token, tenant}
- `POST /api/auth/register` - Register → returns {token, tenant}
- `GET /api/auth/me` - Validate token and return tenant info
- `GET /api/stats` - Aggregate dashboard stats
- `GET/PATCH /api/tenant` - Tenant info
- `GET/PUT /api/profile` - Business profile (upsert)
- `GET/POST/PATCH/DELETE /api/products` - Product CRUD
- `GET/POST/PATCH/DELETE /api/customers` - Customer CRUD
- `GET/POST /api/conversations` - Conversation list + create
- `GET/POST /api/conversations/:id/messages` - Message thread
- `GET /api/session` - WhatsApp session status
- `POST /api/session/connect` - Simulate connect (auto-resolves in 6s)
- `POST /api/session/disconnect` - Disconnect session
- `GET/POST/PATCH/DELETE /api/campaigns` - Campaign CRUD
- `POST /api/campaigns/:id/run` - Run campaign (auto-completes in 5s)

## Design Notes
- Sidebar: Shadcn `SidebarProvider` with `--sidebar-width: 17rem`
- Dark mode: `.dark` class toggle
- `apiRequest` returns `Response` — mutations must call `.json()` to parse
- Never use `<SelectItem value="">` — use sentinel like `"__all__"` (Radix bug)
- `hover-elevate` utility class is defined in index.css for card hover effects
