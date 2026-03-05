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
  status: string;
  tasks: number | null;
  completed: number | null;
}

export interface Admin {
  id: string;
  email: string;
  passwordHash: string;
  role: "SUPERADMIN" | null;
}

// Insert types
export type InsertTenant = Omit<Tenant, "id">;
export type InsertBusinessProfile = Omit<BusinessProfile, "id">;
export type InsertProduct = Omit<Product, "id">;
export type InsertCustomer = Omit<Customer, "id">;
export type InsertConversation = Omit<Conversation, "id" | "createdAt">;
export type InsertMessage = Omit<Message, "id" | "createdAt">;
export type InsertCampaign = Omit<Campaign, "id">;
export type InsertAdmin = Omit<Admin, "id">;
