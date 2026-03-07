# WhatsDash - WhatsApp Multi-Tenant Management Platform

## Overview
WhatsDash is a comprehensive, full-stack SaaS platform designed for businesses to manage their WhatsApp-powered operations. It offers a centralized dashboard for handling customer conversations, managing products, orchestrating marketing campaigns, and configuring AI bot interactions. The platform supports a multi-tenant architecture with distinct Tenant and Admin roles, secured by JWT. Its core purpose is to streamline WhatsApp business communications, automate tasks with AI, and provide tools for growth, ultimately enhancing customer engagement and operational efficiency for its users.

## User Preferences
- I want iterative development.
- Ask before making major changes.
- I prefer detailed explanations.
- Do not make changes to the folder `apps/frontend/src/locales/`.

## System Architecture

### Monorepo Structure
The project is organized as a Turborepo monorepo, separating core functionalities into distinct services and shared packages.

### Services
- **`apps/api`**: An Express.js backend serving as the primary API, running on port 3000.
- **`apps/frontend`**: A Vite and React-based single-page application, running on port 5000, which proxies API requests to the backend.

### Shared Packages
- **`@whatsdash/database`**: Provides the Drizzle ORM for database interactions, based on `shared/schema.ts`.
- **`@whatsdash/whatsapp`**: Manages WhatsApp sockets for each tenant using Baileys, with a fallback to a simulator.
- **`@whatsdash/ai`**: Handles AI chat interactions via OpenRouter, including `generateReply()` for automated responses.
- **`@whatsdash/campaign`**: Implements campaign management using BullMQ, with in-process execution as a fallback when Redis is unavailable.

### Authentication
The system uses JWTs for both Tenant and Admin authentication, with different expiry times and storage mechanisms. Middleware (`tenantMiddleware()`, `jwtOnly()`, `adminMiddleware()`) enforces access control based on roles, tenant status, and plan limits.

### UI/UX and Design System
- **Forced Dark Mode**: The application enforces a dark mode aesthetic using `slate-900` for backgrounds and `teal-500` as the primary accent color.
- **Components**: Utilizes `shadcn` components for UI elements.
- **Internationalization (i18n)**: Supports 5 regional locales: fr-FR, fr-CH, de-CH (→en), es-ES, ar-MA (RTL). Uses `react-i18next` with browser auto-detection on first visit; full locale stored in `whatsdash-locale` localStorage key and synced to the server via `PATCH /api/tenant/settings/locale`.
- **Navigation**: Sidebar with 4 groups — Core (Dashboard, WhatsApp), Automation (Devis Builder[New], Estimates, AI Test, AI Agent), Growth (Email Marketing[Beta], Campaigns), Settings (Billing, Settings). Includes live search filter and AI Credits footer with BigInt token progress.
- **Header Globe Switcher**: Displays 5 regional locales with flag emoji; current locale highlighted with a check. Locale change persists to server.
- **Charts**: Data visualization is handled using Recharts, maintaining a consistent dark theme.
- **Onboarding**: A 5-step wizard guides new users through initial setup, including profile and product information.

### Key Features and Pages
- **Dashboard**: 3 KPI cards (WhatsApp Status, Tokens Remaining, Estimated Revenue), Quick Actions grid (5 buttons), Recent Conversations and Recent Campaigns with actionable empty-state CTAs.
- **AI Agent**: Configuration for AI bot settings (profession, description, FAQ) with a testing interface.
- **Devis AI (Construction Estimator)**: A multi-step form for generating construction estimates, incorporating location-based pricing matrices, trade selections, and project details. It allows for PDF generation of estimates and tenant-level default settings.
- **Billing**: Displays plan comparisons, invoice history, and AI token usage summaries.

### Technical Implementations
- **Router**: `react-router-dom` for client-side navigation.
- **State Management**: Zustand for global state, with `localStorage` persistence.
- **API Client**: Centralized `api-client.ts` for frontend-backend communication.
- **Environment Variables**: Essential configuration variables like `DATABASE_URL`, `JWT_SECRET`, and optional keys for AI, Redis, and Stripe.
- **Database Schema**: Key tables include `tenants`, `business_profiles`, `products`, `customers`, `conversations`, `messages`, `whatsapp_sessions`, `campaigns`, `devis`, `devis_settings`, `usage_logs`, and admin-related tables.
- **Pricing Formula**: The Devis AI feature calculates estimates based on quantity, adjusted unit prices, margin, and VAT.
- **AI Usage Tracking**: All AI interactions are logged in `usage_logs` with a `purpose` column for detailed tracking.
- **Token Pricing/Reselling**: Admin settings allow configuration of AI token costs, markups, and resale prices, which are then used to calculate tenant billing summaries.

## External Dependencies
- **PostgreSQL**: Primary database (via `DATABASE_URL`).
- **OpenRouter**: Used for AI chat and auto-reply functionalities.
- **Redis**: Optional, for BullMQ-powered campaigns and email queues.
- **Stripe**: For payment processing and subscription management (webhook handler implemented but requires API keys to be enabled).
- **Resend.com**: For sending emails (requires `RESEND_API_KEY` and `RESEND_FROM_EMAIL`).
- **Baileys**: For WhatsApp Web socket management.
- **Recharts**: For data visualization and charting.
- **react-router-dom**: For client-side routing in the frontend.
- **Zustand**: For state management in the frontend.
- **react-i18next**: For internationalization in the frontend.