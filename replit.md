# WhatsDash - WhatsApp Multi-Tenant Management Platform

## Overview
A full-stack SaaS dashboard for managing multiple WhatsApp instances, contacts, message templates, and bulk messaging campaigns.

## Architecture

- **Frontend**: React + Vite + Wouter routing + TanStack Query
- **Backend**: Express.js + Drizzle ORM + PostgreSQL
- **Styling**: Tailwind CSS + shadcn/ui components
- **Database**: PostgreSQL (Replit built-in)

## Features
1. **Dashboard** - Overview stats (instances, contacts, campaigns, messages)
2. **Instances** - Create and manage multiple WhatsApp connections with QR code simulation
3. **Contacts** - CRUD contact management with tags and instance assignment
4. **Templates** - Reusable message templates with `{{variable}}` support
5. **Campaigns** - Bulk message campaigns with launch, tracking, and results
6. **Messages** - Message history view and send panel with filtering

## Project Structure
```
client/src/
  pages/
    dashboard.tsx     - Stats overview
    instances.tsx     - WhatsApp instance management
    contacts.tsx      - Contact management
    templates.tsx     - Message template editor
    campaigns.tsx     - Campaign creation and launch
    messages.tsx      - Message viewer and sender
  components/
    app-sidebar.tsx   - Navigation sidebar
    theme-toggle.tsx  - Dark/light mode toggle

server/
  routes.ts          - All API endpoints
  storage.ts         - Database abstraction layer

shared/
  schema.ts          - Drizzle schema + Zod validation types
```

## Database Tables
- `instances` - WhatsApp connections (name, phone, status, qrCode, webhookUrl)
- `contacts` - Contacts with phone, email, tags, notes, instance association
- `templates` - Message templates with category and {{variable}} extraction
- `campaigns` - Bulk campaigns with status tracking (draft/running/completed)
- `campaign_contacts` - Many-to-many campaign recipients
- `messages` - Individual messages with direction (inbound/outbound)

## API Endpoints
- `GET/POST /api/instances` - Instance CRUD
- `POST /api/instances/:id/connect` - Simulate WhatsApp QR connection
- `POST /api/instances/:id/disconnect` - Disconnect instance
- `GET/POST /api/contacts` - Contact CRUD
- `GET/POST /api/templates` - Template CRUD
- `GET/POST /api/campaigns` - Campaign CRUD
- `POST /api/campaigns/:id/launch` - Launch campaign
- `GET/POST /api/messages` - Message history and send
- `GET /api/stats` - Aggregate stats

## Design Notes
- Dark mode supported via `.dark` CSS class
- Sidebar uses Shadcn `SidebarProvider` with `--sidebar-width: 17rem`
- Select components use `"__all__"` as sentinel for "all items" to avoid Radix empty string issue
- `apiRequest` returns `Response` — mutations call `.json()` to parse data
