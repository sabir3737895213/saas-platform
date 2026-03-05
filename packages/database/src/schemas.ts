import { z } from "zod";

// Tenant
export const insertTenantSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  passwordHash: z.string(),
  plan: z.enum(["PRO", "BUSINESS"]).optional().default("PRO"),
  status: z.enum(["PENDING_PAYMENT", "ACTIVE", "SUSPENDED"]).optional().default("PENDING_PAYMENT"),
  tokensUsed: z.number().optional().default(0),
  messagesUsed: z.number().optional().default(0),
});

// Business Profile
export const insertBusinessProfileSchema = z.object({
  tenantId: z.string(),
  profession: z.string(),
  description: z.string(),
  offers: z.string().optional().nullable(),
  faq: z.string().optional().nullable(),
  guidelines: z.string().optional().nullable(),
});

// Product
export const insertProductSchema = z.object({
  tenantId: z.string(),
  name: z.string().min(1),
  price: z.number().min(0),
  description: z.string().optional().nullable(),
});

// Customer
export const insertCustomerSchema = z.object({
  tenantId: z.string(),
  phone: z.string().min(1),
  name: z.string().optional().nullable(),
});

// Conversation
export const insertConversationSchema = z.object({
  tenantId: z.string(),
  customerId: z.string(),
});

// Message
export const insertMessageSchema = z.object({
  conversationId: z.string(),
  sender: z.string(),
  content: z.string().min(1),
});

// Campaign
export const insertCampaignSchema = z.object({
  tenantId: z.string(),
  name: z.string().min(1),
  message: z.string().optional().nullable(),
  status: z.string().optional().default("PENDING"),
  tasks: z.number().optional().default(0),
  completed: z.number().optional().default(0),
});
