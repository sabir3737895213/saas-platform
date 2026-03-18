export type Plan = "FREE" | "PRO" | "BUSINESS";
export type TenantStatus = "ACTIVE" | "SUSPENDED";

export interface Tenant {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  plan: Plan | null;
  status: TenantStatus | null;
  paymentVerified: boolean;
  tokensUsed: number | null;
  messagesUsed: number | null;
}

export interface BusinessProfile {
  id: string;
  tenantId: string;
  profession: string;
  description: string;
  offers: string | null;
  faq: string | null;
  guidelines: string | null;
}

export interface Product {
  id: string;
  tenantId: string;
  name: string;
  price: number;
  description: string | null;
}

export interface Customer {
  id: string;
  tenantId: string;
  phone: string;
  name: string | null;
}

export interface Conversation {
  id: string;
  tenantId: string;
  customerId: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface Message {
  id: string;
  conversationId: string;
  sender: string;
  content: string;
  createdAt: Date | null;
}

export interface WhatsAppSession {
  id: string;
  tenantId: string;
  stateData: Record<string, unknown>;
}

export interface Campaign {
  id: string;
  tenantId: string;
  name: string;
  message: string | null;
  status: string;
  tasks: number | null;
  completed: number | null;
  createdAt: Date;
}

export interface Admin {
  id: string;
  email: string;
  passwordHash: string;
  role: "SUPERADMIN" | null;
}

export interface Contact {
  id: string;
  tenantId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  unsubscribedAt: Date | null;
  createdAt: Date | null;
}

export interface EmailCampaign {
  id: string;
  tenantId: string;
  name: string;
  subject: string;
  content: string;
  status: string;
  scheduledAt: Date | null;
  sentCount: number | null;
  failedCount: number | null;
  createdAt: Date | null;
}

export interface EmailLog {
  id: string;
  tenantId: string;
  campaignId: string;
  contactId: string | null;
  email: string;
  status: string;
  resendId: string | null;
  error: string | null;
  createdAt: Date | null;
}

export type InsertContact = Omit<Contact, "id" | "createdAt">;
export type InsertEmailCampaign = Omit<EmailCampaign, "id" | "createdAt" | "sentCount" | "failedCount">;
export type InsertEmailLog = Omit<EmailLog, "id" | "createdAt">;

// ── Devis AI ──────────────────────────────────────────────────────────────────
export interface DevisItem {
  title: string;
  description: string;
  category: "materials" | "labor" | "other";
  unit: string;
  quantity: number;
  unitPrice: number | null;
  assumption: string | null;
}

export interface PriceBookEntry {
  cheap: number;
  standard: number;
  pro: number;
  unit: string;
}

export interface DevisSettings {
  tenantId: string;
  country: string;
  currency: string;
  locale: string;
  vatRateDefault: number;
  defaultMarginPct: number;
  laborIndexOverride: number | null;
  materialIndexOverride: number | null;
  region: string | null;
  city: string | null;
  paymentTermsText: string | null;
  companyName?: string | null;
  companyAddress?: string | null;
  companyPhone?: string | null;
  companyEmail?: string | null;
  companyTaxId?: string | null;
  companyLogoUrl?: string | null;
  paymentQrUrl?: string | null;
  enabledTrades?: string[] | null;
  priceBook?: Record<string, PriceBookEntry> | null;
  niche?: string | null;
  updatedAt: Date;
}

export type InsertDevisSettings = Omit<DevisSettings, "updatedAt">;

export interface TenantEmailConfig {
  tenantId: string;
  resendApiKeyEnc: string | null;
  resendFromEmail: string | null;
  configuredAt: Date | null;
}

export interface Devis {
  id: string;
  tenantId: string;
  title: string;
  countryCode: string;
  currency: string;
  language: string;
  vatRate: number;
  items: DevisItem[];
  globalAssumptions: string[];
  clientQuestions: string[];
  exclusions: string[];
  pricingNotes: string | null;
  subtotal: number | null;
  vatAmount: number | null;
  total: number | null;
  userRequest: Record<string, any> | null;
  status: string;
  city: string | null;
  marginPct: number | null;
  tradeTypes: string[] | null;
  estimateNumber: string | null;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type InsertDevis = Omit<Devis, "id" | "createdAt" | "updatedAt">;

export interface Order {
  id: string;
  tenantId: string;
  customerId: string | null;
  productId: string | null;
  amount: number;
  currency: string;
  status: string;
  note: string | null;
  createdAt: Date;
}

export type InsertOrder = Omit<Order, "id" | "createdAt">;

// ── Media Library ──────────────────────────────────────────────────────────────
export interface MediaItem {
  id: string;
  tenantId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  alt: string | null;
  title: string | null;
  description: string | null;
  createdAt: Date;
}
export type InsertMediaItem = Omit<MediaItem, "id" | "createdAt">;

// Insert types
export type InsertTenant = Omit<Tenant, "id">;
export type InsertBusinessProfile = Omit<BusinessProfile, "id">;
export type InsertProduct = Omit<Product, "id">;
export type InsertCustomer = Omit<Customer, "id">;
export type InsertConversation = Omit<Conversation, "id" | "createdAt">;
export type InsertMessage = Omit<Message, "id" | "createdAt">;
export type InsertCampaign = Omit<Campaign, "id">;
export type InsertAdmin = Omit<Admin, "id">;

// ── Factures ───────────────────────────────────────────────────────────────
export interface Facture {
  id: string;
  tenantId: string;
  devisId: string;
  factureNumber: string | null;
  status: string;
  issuedAt: Date;
  createdAt: Date;
}
export type InsertFacture = Omit<Facture, "id" | "createdAt">;

// ── Email Templates ────────────────────────────────────────────────────────────
export interface EmailTemplate {
  id: string;
  tenantId: string;
  name: string;
  heading: string | null;
  subtext: string | null;
  imageUrl: string | null;
  ctaText: string | null;
  ctaUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}
export type InsertEmailTemplate = Omit<EmailTemplate, "id" | "createdAt" | "updatedAt">;
