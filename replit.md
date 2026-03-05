# WhatsDash - WhatsApp Multi-Tenant Management Platform

## Overview
A full-stack SaaS dashboard for managing a WhatsApp-powered business: conversations, customers, products, campaigns, and AI bot settings. Simulates a logged-in single-tenant view (tenant-acme-001: "Acme Solutions", PRO plan).

## Architecture

- **Frontend**: React + Vite + Wouter routing + TanStack Query + shadcn/ui
- **Backend**: Express.js + Drizzle ORM + PostgreSQL
- **Styling**: Tailwind CSS + shadcn/ui + dark mode via `.dark` CSS class
- **Database**: PostgreSQL (Replit built-in)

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

## Pages / Features
1. **Dashboard** (`/`) - Stats overview, recent conversations, campaign activity, usage meters
2. **Conversations** (`/conversations`) - WhatsApp-Web-style split panel: list + message thread with send
3. **Customers** (`/customers`) - Customer directory with CRUD, search, and phone/name
4. **Products** (`/products`) - Product/service catalog for AI reference (CRUD)
5. **Campaigns** (`/campaigns`) - Broadcast campaigns with run simulation and progress tracking
6. **Business Profile** (`/profile`) - Account settings + AI bot profile (profession, description, FAQ, guidelines)
7. **WhatsApp** (`/whatsapp`) - Session connect/disconnect simulation with status indicator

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
  routes.ts          - All API endpoints (thin, delegates to storage)
  storage.ts         - Database abstraction layer (DbStorage class)
  middleware/
    tenant.ts        - JWT tenant middleware with plan limit check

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
