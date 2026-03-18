import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, serial, timestamp, boolean, jsonb, real, pgEnum, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const planEnum = pgEnum("plan", ["FREE", "PRO", "BUSINESS"]);
export const statusEnum = pgEnum("status", ["ACTIVE", "SUSPENDED"]);
export const roleEnum = pgEnum("role", ["SUPERADMIN"]);

export const admins = pgTable("admins", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").default("SUPERADMIN"),
});

export const tenants = pgTable("tenants", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  plan: planEnum("plan").default("PRO"),
  status: statusEnum("status").default("ACTIVE"),
  paymentVerified: boolean("payment_verified").notNull().default(false),
  tokensUsed: integer("tokens_used").default(0),
  tokenTopupTotal: integer("token_topup_total").default(0),
  messagesUsed: integer("messages_used").default(0),
  preferredLocale: text("preferred_locale"),
  preferredLanguage: text("preferred_language"),
  phone: text("phone"),
});

export const passwordResetCodes = pgTable("password_reset_codes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  used: boolean("used").notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`NOW()`),
});

export const businessProfiles = pgTable("business_profiles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().unique().references(() => tenants.id, { onDelete: "cascade" }),
  profession: text("profession").notNull(),
  description: text("description").notNull(),
  offers: text("offers"),
  faq: text("faq"),
  guidelines: text("guidelines"),
  profileSource: text("profile_source").default("manual"),
  generatedByAdminAt: timestamp("generated_by_admin_at"),
  generatedByAdminModel: text("generated_by_admin_model"),
  responseLanguage: text("response_language").notNull().default("auto"),
});

export const products = pgTable("products", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  price: real("price").notNull(),
  description: text("description"),
  sku: text("sku"),
  category: text("category"),
  status: text("status").notNull().default("active"),
  imageUrl: text("image_url"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const customers = pgTable("customers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  phone: text("phone").notNull(),
  name: text("name"),
  createdAt: timestamp("created_at").defaultNow(),
  // Identity
  customerType: text("customer_type"),
  companyName: text("company_name"),
  contactPerson: text("contact_person"),
  salutation: text("salutation"),
  // Contact
  email: text("email"),
  emailSecondary: text("email_secondary"),
  mobile: text("mobile"),
  website: text("website"),
  // Address
  street: text("street"),
  building: text("building"),
  addressLine2: text("address_line_2"),
  postalCode: text("postal_code"),
  city: text("city"),
  country: text("country"),
  // Business
  language: text("language"),
  category: text("category"),
  sector: text("sector"),
  vatNumber: text("vat_number"),
  registrationNumber: text("registration_number"),
  // CRM
  notes: text("notes"),
  source: text("source"),
}, (t) => [unique().on(t.tenantId, t.phone)]);

export const orders = pgTable("orders", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  customerId: varchar("customer_id").references(() => customers.id, { onDelete: "set null" }),
  productId: varchar("product_id").references(() => products.id, { onDelete: "set null" }),
  amount: real("amount").notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  status: text("status").notNull().default("pending"),
  note: text("note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const conversations = pgTable("conversations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  customerId: varchar("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const messages = pgTable("messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conversationId: varchar("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  sender: text("sender").notNull(), // "BOT" or "USER"
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Multiple sessions per tenant — stores Baileys AuthState JSON per connection
export const whatsappSessions = pgTable("whatsapp_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  stateData: jsonb("state_data").notNull().default(sql`'{}'::jsonb`),
});

export const campaigns = pgTable("campaigns", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  message: text("message"),
  status: text("status").notNull().default("PENDING"), // PENDING, RUNNING, COMPLETED, FAILED
  tasks: integer("tasks").default(0),
  completed: integer("completed").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const adminSettings = pgTable("admin_settings", {
  id: integer("id").primaryKey(),
  adminEmail: text("admin_email").notNull().unique(),
  defaultModel: text("default_model").notNull().default("openai/gpt-4o-mini"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  providerTokenCostPer1M: text("provider_token_cost_per_1m").default("0.5"),
  markupPct: text("markup_pct").default("50"),
  sellTokenPricePer1M: text("sell_token_price_per_1m").default("0.75"),
  currency: text("currency").default("EUR"),
  resendFromEmail: text("resend_from_email"),
  openrouterSiteUrl: text("openrouter_site_url"),
  tenantAiGlobalPrompt: text("tenant_ai_global_prompt"),
});

export const tenantEmailConfig = pgTable("tenant_email_config", {
  tenantId: varchar("tenant_id").primaryKey().references(() => tenants.id, { onDelete: "cascade" }),
  resendApiKeyEnc: text("resend_api_key_enc"),
  resendFromEmail: text("resend_from_email"),
  configuredAt: timestamp("configured_at").defaultNow(),
});

export const providerSecrets = pgTable("provider_secrets", {
  id: serial("id").primaryKey(),
  provider: text("provider").notNull(),
  key: text("key").notNull(),
  encryptedValue: text("encrypted_value").notNull(),
  hint: text("hint").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [unique().on(t.provider, t.key)]);

export type ProviderSecret = typeof providerSecrets.$inferSelect;

export const actionTypeEnum = pgEnum("action_type", [
  "TOP_UP", "SET_PAID", "SUSPEND", "ACTIVATE", "UPDATE_SETTINGS", "APPLY_AI_PROFILE",
]);

export const adminAuditLogs = pgTable("admin_audit_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  adminEmail: text("admin_email").notNull(),
  actionType: actionTypeEnum("action_type").notNull(),
  tenantId: varchar("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
  deltaTokens: integer("delta_tokens").default(0),
  note: text("note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const usageLogs = pgTable("usage_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
  model: text("model").notNull(),
  promptTokens: integer("prompt_tokens").default(0).notNull(),
  completionTokens: integer("completion_tokens").default(0).notNull(),
  totalTokens: integer("total_tokens").default(0).notNull(),
  requestId: text("request_id"),
  purpose: text("purpose"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ── Zod insert schemas ─────────────────────────────────────────────────────────
export const insertTenantSchema = createInsertSchema(tenants).omit({ id: true });
export const insertBusinessProfileSchema = createInsertSchema(businessProfiles).omit({ id: true });
export const insertProductSchema = createInsertSchema(products).omit({ id: true, createdAt: true });
export const insertCustomerSchema = createInsertSchema(customers).omit({ id: true });
export const insertOrderSchema = createInsertSchema(orders).omit({ id: true, createdAt: true });
export const insertConversationSchema = createInsertSchema(conversations).omit({ id: true, createdAt: true });
export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true });
export const insertCampaignSchema = createInsertSchema(campaigns).omit({ id: true, createdAt: true });

// ── Inferred types ─────────────────────────────────────────────────────────────
export type Admin = typeof admins.$inferSelect;
export type Tenant = typeof tenants.$inferSelect;
export type InsertTenant = z.infer<typeof insertTenantSchema>;
export type BusinessProfile = typeof businessProfiles.$inferSelect;
export type InsertBusinessProfile = z.infer<typeof insertBusinessProfileSchema>;
export type Product = typeof products.$inferSelect;
export type InsertProduct = z.infer<typeof insertProductSchema>;
export type Customer = typeof customers.$inferSelect;
export type InsertCustomer = z.infer<typeof insertCustomerSchema>;
export type Order = typeof orders.$inferSelect;
export type InsertOrder = z.infer<typeof insertOrderSchema>;
export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type WhatsAppSession = typeof whatsappSessions.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type InsertCampaign = z.infer<typeof insertCampaignSchema>;

// ── Email Marketing ────────────────────────────────────────────────────────────
export const contacts = pgTable("contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  firstName: text("first_name"),
  lastName: text("last_name"),
  unsubscribedAt: timestamp("unsubscribed_at"),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [unique().on(t.tenantId, t.email)]);

export const emailCampaigns = pgTable("email_campaigns", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  content: text("content").notNull(),
  status: text("status").notNull().default("DRAFT"), // DRAFT | QUEUED | SENT | SCHEDULED | FAILED
  scheduledAt: timestamp("scheduled_at"),
  sentCount: integer("sent_count").default(0),
  failedCount: integer("failed_count").default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

export const emailLogs = pgTable("email_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  campaignId: varchar("campaign_id").notNull().references(() => emailCampaigns.id, { onDelete: "cascade" }),
  contactId: varchar("contact_id").references(() => contacts.id, { onDelete: "set null" }),
  email: text("email").notNull(),
  status: text("status").notNull(), // SENT | FAILED
  resendId: text("resend_id"),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertContactSchema = createInsertSchema(contacts).omit({ id: true, createdAt: true });
export const insertEmailCampaignSchema = createInsertSchema(emailCampaigns).omit({ id: true, createdAt: true, sentCount: true, failedCount: true });
export const insertEmailLogSchema = createInsertSchema(emailLogs).omit({ id: true, createdAt: true });

export type Contact = typeof contacts.$inferSelect;
export type InsertContact = z.infer<typeof insertContactSchema>;
export type EmailCampaign = typeof emailCampaigns.$inferSelect;
export type InsertEmailCampaign = z.infer<typeof insertEmailCampaignSchema>;
export type EmailLog = typeof emailLogs.$inferSelect;
export type InsertEmailLog = z.infer<typeof insertEmailLogSchema>;

// ── Devis AI (Construction Estimates) ─────────────────────────────────────────
export const devisSettings = pgTable("devis_settings", {
  tenantId: varchar("tenant_id").primaryKey().references(() => tenants.id, { onDelete: "cascade" }),
  country: varchar("country", { length: 4 }).notNull().default("FR"),
  currency: varchar("currency", { length: 3 }).notNull().default("EUR"),
  locale: varchar("locale", { length: 10 }).notNull().default("fr-FR"),
  vatRateDefault: real("vat_rate_default").notNull().default(20),
  defaultMarginPct: real("default_margin_pct").notNull().default(10),
  laborIndexOverride: real("labor_index_override"),
  materialIndexOverride: real("material_index_override"),
  region: text("region"),
  city: text("city"),
  paymentTermsText: text("payment_terms_text"),
  companyName: text("company_name"),
  companyAddress: text("company_address"),
  companyPhone: text("company_phone"),
  companyEmail: text("company_email"),
  companyTaxId: text("company_tax_id"),
  companyLogoUrl: text("company_logo_url"),
  paymentQrUrl: text("payment_qr_url"),
  enabledTrades: jsonb("enabled_trades"),
  priceBook: jsonb("price_book"),
  customTrades: jsonb("custom_trades"),
  catalogServices: jsonb("catalog_services"),
  niche: text("niche").default("construction"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const devis = pgTable("devis", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  countryCode: varchar("country_code", { length: 4 }).notNull().default("FR"),
  currency: varchar("currency", { length: 3 }).notNull().default("EUR"),
  language: varchar("language", { length: 5 }).notNull().default("FR"),
  vatRate: real("vat_rate").notNull().default(20),
  items: jsonb("items").notNull().default([]),
  globalAssumptions: jsonb("global_assumptions").notNull().default([]),
  clientQuestions: jsonb("client_questions").notNull().default([]),
  exclusions: jsonb("exclusions").notNull().default([]),
  pricingNotes: text("pricing_notes"),
  subtotal: real("subtotal"),
  vatAmount: real("vat_amount"),
  total: real("total"),
  userRequest: jsonb("user_request"),
  status: text("status").notNull().default("DRAFT"),
  city: text("city"),
  marginPct: real("margin_pct").default(0),
  tradeTypes: jsonb("trade_types").default([]),
  estimateNumber: text("estimate_number"),
  description: text("description"),
  customerId: varchar("customer_id").references(() => customers.id, { onDelete: "set null" }),
  workflowStage: text("workflow_stage").notNull().default("estimate"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertDevisSettingsSchema = createInsertSchema(devisSettings).omit({ updatedAt: true });
export const insertDevisSchema = createInsertSchema(devis).omit({ id: true, createdAt: true, updatedAt: true });
export type DevisSettings = typeof devisSettings.$inferSelect;
export type InsertDevisSettings = z.infer<typeof insertDevisSettingsSchema>;
export type Devis = typeof devis.$inferSelect;
export type InsertDevis = z.infer<typeof insertDevisSchema>;

export const factures = pgTable("factures", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  devisId: varchar("devis_id").notNull().references(() => devis.id, { onDelete: "cascade" }),
  factureNumber: text("facture_number"),
  status: text("status").notNull().default("DRAFT"),
  issuedAt: timestamp("issued_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertFactureSchema = createInsertSchema(factures).omit({ id: true, createdAt: true });
export type Facture = typeof factures.$inferSelect;
export type InsertFacture = z.infer<typeof insertFactureSchema>;

// Legacy compat
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});
export type User = typeof users.$inferSelect;
export type InsertUser = { username: string; password: string };
export const insertUserSchema = createInsertSchema(users).pick({ username: true, password: true });

export const quotes = pgTable("quotes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  createdAt: timestamp("created_at").defaultNow(),
  clientName: text("client_name").notNull(),
  projectName: text("project_name").notNull(),
  countryId: text("country_id").notNull(),
  totalInclVat: real("total_incl_vat").notNull(),
  currency: text("currency").notNull(),
  data: jsonb("data").notNull(),
  publicId: text("public_id").unique(),
  isPublic: integer("is_public").default(0),
});

export const insertQuoteSchema = createInsertSchema(quotes).omit({ id: true, createdAt: true });
export type Quote = typeof quotes.$inferSelect;

export const PLAN_LIMITS: Record<string, number> = { FREE: 100, PRO: 10_000, BUSINESS: 100_000 };

// ── Media Library ─────────────────────────────────────────────────────────────
export const mediaItems = pgTable("media_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  filename:     text("filename").notNull(),
  originalName: text("original_name").notNull(),
  mimeType:     text("mime_type").notNull(),
  size:         integer("size").notNull(),
  url:          text("url").notNull(),
  alt:          text("alt"),
  title:        text("title"),
  description:  text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertMediaItemSchema = createInsertSchema(mediaItems).omit({ createdAt: true });
export type MediaItem    = typeof mediaItems.$inferSelect;
export type InsertMediaItem = z.infer<typeof insertMediaItemSchema>;

// ── Tenant Integrations ───────────────────────────────────────────────────────
export const tenantIntegrations = pgTable("tenant_integrations", {
  id:              varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId:        varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  integrationName: text("integration_name").notNull(),
  connected:       boolean("connected").notNull().default(false),
  connectedAt:     timestamp("connected_at"),
  updatedAt:       timestamp("updated_at").default(sql`now()`),
  config:          jsonb("config"),
  lastSyncAt:      timestamp("last_sync_at"),
  lastError:       text("last_error"),
  errorCount:      integer("error_count").notNull().default(0),
}, (t) => [
  unique("tenant_integration_unique").on(t.tenantId, t.integrationName),
]);

export type TenantIntegration = typeof tenantIntegrations.$inferSelect;

// ── Integration Logs ──────────────────────────────────────────────────────────
// ── Billable Action Rules ─────────────────────────────────────────────────────
export const billableActionRules = pgTable("billable_action_rules", {
  actionKey:  text("action_key").primaryKey(),
  label:      text("label").notNull(),
  description: text("description"),
  tokenCost:  integer("token_cost"),
  updatedAt:  timestamp("updated_at").defaultNow().notNull(),
});

export type BillableActionRule = typeof billableActionRules.$inferSelect;

export const integrationLogs = pgTable("integration_logs", {
  id:              varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId:        varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  integrationName: text("integration_name").notNull(),
  eventType:       text("event_type").notNull(),
  status:          text("status").notNull().default("ok"),
  message:         text("message"),
  durationMs:      integer("duration_ms"),
  createdAt:       timestamp("created_at").defaultNow().notNull(),
});

export type IntegrationLog = typeof integrationLogs.$inferSelect;

// ── Email Templates ───────────────────────────────────────────────────────────
export const emailTemplates = pgTable("email_templates", {
  id:        varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId:  varchar("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name:      text("name").notNull(),
  heading:   text("heading"),
  subtext:   text("subtext"),
  imageUrl:  text("image_url"),
  ctaText:   text("cta_text"),
  ctaUrl:    text("cta_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertEmailTemplateSchema = createInsertSchema(emailTemplates).omit({ id: true, createdAt: true, updatedAt: true });
export type EmailTemplate       = typeof emailTemplates.$inferSelect;
export type InsertEmailTemplate = z.infer<typeof insertEmailTemplateSchema>;
