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
| `REDIS_URL` | Optional | Enables BullMQ campaigns; falls back to in-process |
| `API_PORT` | Optional | Default: `3000` |
| `STRIPE_SECRET_KEY` | Optional | Real Stripe payments |
| `STRIPE_WEBHOOK_SECRET` | Optional | Stripe webhook signature verification |
| `ADMIN_EMAIL` | Optional | Default: `admin@whatsdash.com` |
| `ADMIN_PASSWORD` | Optional | Default: `admin1234` |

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
- `campaigns` — Broadcast campaigns (name, status: PENDING/RUNNING/COMPLETED, tasks, completed — no message/timestamp columns)
- `admins` — Admin accounts

## Auth/Access Gate
- Dashboard access gated by `paymentVerified = true` (replaces former `PENDING_PAYMENT` status)
- Status enum: `ACTIVE | SUSPENDED` only — no PENDING_PAYMENT
- Plan enum: `FREE | PRO | BUSINESS`
- Plan limits: FREE=500, PRO=10,000, BUSINESS=100,000 messages
- Campaign message is now provided at run-time (`POST /api/tenant/campaigns/:id/run` accepts `{ message }` in body)

## Frontend Structure
```
apps/frontend/src/
├── components/layout/   # sidebar.tsx, admin-sidebar.tsx, activation-wall.tsx, theme-toggle.tsx
├── components/whatsapp/ # qr-code-viewer.tsx, chat-bubble.tsx
├── components/ui/       # shadcn components
├── hooks/               # useAuth.ts, useTenant.ts, use-toast, use-mobile
├── pages/auth/          # login.tsx, checkout.tsx
├── pages/tenant/        # dashboard, conversations, customers, catalog, campaigns, profile-edit, whatsapp-connect
├── pages/admin/         # login.tsx, admin-dashboard.tsx, tenants-list.tsx, global-campaigns.tsx
├── services/            # api-client.ts, whatsapp.ts
└── lib/                 # auth.ts, queryClient.ts, utils.ts
```

## Design Notes
- Sidebar: Shadcn `SidebarProvider` with `--sidebar-width: 17rem`
- Dark mode: `.dark` class toggle on `document.documentElement`
- `apiRequest` returns `Response` — mutations must call `.json()` to parse
- Never use `<SelectItem value="">` — use sentinel like `"__all__"` (Radix bug)
- `hover-elevate` utility class defined in `index.css`
- All interactive elements have `data-testid` attributes
