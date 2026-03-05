import { z } from "zod";

export const insertTenantSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  passwordHash: z.string(),
  plan: z.enum(["FREE", "PRO", "BUSINESS"]).optional().default("FREE"),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional().default("ACTIVE"),
  paymentVerified: z.boolean().optional().default(false),
  tokensUsed: z.number().optional().default(0),
  messagesUsed: z.number().optional().default(0),
});

export const insertBusinessProfileSchema = z.object({
  tenantId: z.string(),
  profession: z.string(),
  description: z.string(),
  offers: z.string().optional().nullable(),
  faq: z.string().optional().nullable(),
  guidelines: z.string().optional().nullable(),
});

export const insertProductSchema = z.object({
  tenantId: z.string(),
  name: z.string().min(1),
  price: z.number().min(0),
  description: z.string().optional().nullable(),
});

export const insertCustomerSchema = z.object({
  tenantId: z.string(),
  phone: z.string().min(1),
  name: z.string().optional().nullable(),
});

export const insertConversationSchema = z.object({
  tenantId: z.string(),
  customerId: z.string(),
});

export const insertMessageSchema = z.object({
  conversationId: z.string(),
  sender: z.string(),
  content: z.string().min(1),
});

export const insertCampaignSchema = z.object({
  tenantId: z.string(),
  name: z.string().min(1),
  status: z.string().optional().default("PENDING"),
  tasks: z.number().optional().default(0),
  completed: z.number().optional().default(0),
});
