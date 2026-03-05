// Re-export types from shared/schema for use inside the packages.
// These mirror what Drizzle infers from the table definitions.

export type Plan = "PRO" | "BUSINESS";
export type TenantStatus = "PENDING_PAYMENT" | "ACTIVE" | "SUSPENDED";

export interface Tenant {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  plan: Plan | null;
  status: TenantStatus | null;
  tokensUsed: number | null;
  messagesUsed: number | null;
  createdAt: Date | null;
  updatedAt: Date | null;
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
  createdAt: Date | null;
}

export interface Customer {
  id: string;
  tenantId: string;
  phone: string;
  name: string | null;
  createdAt: Date | null;
}

export interface Conversation {
  id: string;
  tenantId: string;
  customerId: string;
  updatedAt: Date | null;
  createdAt: Date | null;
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
  connected: boolean | null;
  phone: string | null;
  updatedAt: Date | null;
}

export interface Campaign {
  id: string;
  tenantId: string;
  name: string;
  message: string | null;
  status: string;
  tasks: number | null;
  completed: number | null;
  createdAt: Date | null;
}

// Insert types (omit auto-generated fields)
export type InsertTenant = Omit<Tenant, "id" | "createdAt" | "updatedAt">;
export type InsertBusinessProfile = Omit<BusinessProfile, "id">;
export type InsertProduct = Omit<Product, "id" | "createdAt">;
export type InsertCustomer = Omit<Customer, "id" | "createdAt">;
export type InsertConversation = Omit<Conversation, "id" | "createdAt" | "updatedAt">;
export type InsertMessage = Omit<Message, "id" | "createdAt">;
export type InsertCampaign = Omit<Campaign, "id" | "createdAt">;
