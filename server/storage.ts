import { drizzle } from "drizzle-orm/node-postgres";
import { eq, desc, count, and, sql } from "drizzle-orm";
import pg from "pg";
import {
  tenants, businessProfiles, products, customers, conversations, messages,
  whatsappSessions, campaigns, users,
  type Tenant, type InsertTenant,
  type BusinessProfile, type InsertBusinessProfile,
  type Product, type InsertProduct,
  type Customer, type InsertCustomer,
  type Conversation, type InsertConversation,
  type Message, type InsertMessage,
  type WhatsAppSession,
  type Campaign, type InsertCampaign,
  type User, type InsertUser,
} from "@shared/schema";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool);

export interface IStorage {
  // Tenants
  getTenants(): Promise<Tenant[]>;
  getTenant(id: string): Promise<Tenant | undefined>;
  getTenantByEmail(email: string): Promise<Tenant | undefined>;
  createTenant(data: InsertTenant): Promise<Tenant>;
  updateTenant(id: string, data: Partial<InsertTenant>): Promise<Tenant>;
  deleteTenant(id: string): Promise<void>;

  // Business Profile
  getBusinessProfile(tenantId: string): Promise<BusinessProfile | undefined>;
  upsertBusinessProfile(data: InsertBusinessProfile): Promise<BusinessProfile>;

  // Products
  getProducts(tenantId: string): Promise<Product[]>;
  createProduct(data: InsertProduct): Promise<Product>;
  updateProduct(id: string, data: Partial<InsertProduct>): Promise<Product>;
  deleteProduct(id: string): Promise<void>;

  // Customers
  getCustomers(tenantId: string): Promise<Customer[]>;
  getCustomer(id: string): Promise<Customer | undefined>;
  createCustomer(data: InsertCustomer): Promise<Customer>;
  updateCustomer(id: string, data: Partial<InsertCustomer>): Promise<Customer>;
  deleteCustomer(id: string): Promise<void>;

  // Conversations
  getConversations(tenantId: string): Promise<(Conversation & { customer: Customer; lastMessage?: Message })[]>;
  getConversation(id: string): Promise<Conversation | undefined>;
  createConversation(data: InsertConversation): Promise<Conversation>;

  // Messages
  getMessages(conversationId: string): Promise<Message[]>;
  createMessage(data: InsertMessage): Promise<Message>;

  // WhatsApp Session
  getSession(tenantId: string): Promise<WhatsAppSession | undefined>;
  upsertSession(tenantId: string, data: Partial<WhatsAppSession>): Promise<WhatsAppSession>;

  // Campaigns
  getCampaigns(tenantId: string): Promise<Campaign[]>;
  getCampaign(id: string): Promise<Campaign | undefined>;
  createCampaign(data: InsertCampaign): Promise<Campaign>;
  updateCampaign(id: string, data: Partial<InsertCampaign>): Promise<Campaign>;
  deleteCampaign(id: string): Promise<void>;

  // Stats
  getStats(tenantId: string): Promise<{
    totalCustomers: number;
    activeConversations: number;
    totalCampaigns: number;
    messagesUsed: number;
    tokensUsed: number;
  }>;

  // Admin
  getAdminStats(): Promise<{
    totalTenants: number;
    activeTenants: number;
    pendingTenants: number;
    suspendedTenants: number;
    totalMessagesUsed: number;
    totalCampaigns: number;
    estimatedMRR: number;
  }>;
  getAllCampaigns(): Promise<(Campaign & { tenantName: string; tenantEmail: string })[]>;

  // Users (legacy)
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
}

export class DbStorage implements IStorage {
  async getTenants() {
    return db.select().from(tenants).orderBy(desc(tenants.createdAt));
  }
  async getTenant(id: string) {
    const [r] = await db.select().from(tenants).where(eq(tenants.id, id));
    return r;
  }
  async getTenantByEmail(email: string) {
    const [r] = await db.select().from(tenants).where(eq(tenants.email, email));
    return r;
  }
  async createTenant(data: InsertTenant) {
    const [r] = await db.insert(tenants).values(data).returning();
    return r;
  }
  async updateTenant(id: string, data: Partial<InsertTenant>) {
    const [r] = await db.update(tenants).set(data).where(eq(tenants.id, id)).returning();
    return r;
  }
  async deleteTenant(id: string) {
    await db.delete(tenants).where(eq(tenants.id, id));
  }

  async getBusinessProfile(tenantId: string) {
    const [r] = await db.select().from(businessProfiles).where(eq(businessProfiles.tenantId, tenantId));
    return r;
  }
  async upsertBusinessProfile(data: InsertBusinessProfile) {
    const existing = await this.getBusinessProfile(data.tenantId);
    if (existing) {
      const [r] = await db.update(businessProfiles).set(data).where(eq(businessProfiles.tenantId, data.tenantId)).returning();
      return r;
    }
    const [r] = await db.insert(businessProfiles).values(data).returning();
    return r;
  }

  async getProducts(tenantId: string) {
    return db.select().from(products).where(eq(products.tenantId, tenantId)).orderBy(desc(products.createdAt));
  }
  async createProduct(data: InsertProduct) {
    const [r] = await db.insert(products).values(data).returning();
    return r;
  }
  async updateProduct(id: string, data: Partial<InsertProduct>) {
    const [r] = await db.update(products).set(data).where(eq(products.id, id)).returning();
    return r;
  }
  async deleteProduct(id: string) {
    await db.delete(products).where(eq(products.id, id));
  }

  async getCustomers(tenantId: string) {
    return db.select().from(customers).where(eq(customers.tenantId, tenantId)).orderBy(desc(customers.createdAt));
  }
  async getCustomer(id: string) {
    const [r] = await db.select().from(customers).where(eq(customers.id, id));
    return r;
  }
  async createCustomer(data: InsertCustomer) {
    const [r] = await db.insert(customers).values(data).returning();
    return r;
  }
  async updateCustomer(id: string, data: Partial<InsertCustomer>) {
    const [r] = await db.update(customers).set(data).where(eq(customers.id, id)).returning();
    return r;
  }
  async deleteCustomer(id: string) {
    await db.delete(customers).where(eq(customers.id, id));
  }

  async getConversations(tenantId: string) {
    const rows = await db
      .select({ conv: conversations, customer: customers })
      .from(conversations)
      .innerJoin(customers, eq(conversations.customerId, customers.id))
      .where(eq(conversations.tenantId, tenantId))
      .orderBy(desc(conversations.updatedAt));

    const result = [];
    for (const row of rows) {
      const [lastMsg] = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, row.conv.id))
        .orderBy(desc(messages.createdAt))
        .limit(1);
      result.push({ ...row.conv, customer: row.customer, lastMessage: lastMsg });
    }
    return result;
  }
  async getConversation(id: string) {
    const [r] = await db.select().from(conversations).where(eq(conversations.id, id));
    return r;
  }
  async createConversation(data: InsertConversation) {
    const [r] = await db.insert(conversations).values(data).returning();
    return r;
  }

  async getMessages(conversationId: string) {
    return db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);
  }
  async createMessage(data: InsertMessage) {
    const [r] = await db.insert(messages).values(data).returning();
    // Update conversation updatedAt
    await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, data.conversationId));
    return r;
  }

  async getSession(tenantId: string) {
    const [r] = await db.select().from(whatsappSessions).where(eq(whatsappSessions.tenantId, tenantId));
    return r;
  }
  async upsertSession(tenantId: string, data: Partial<WhatsAppSession>) {
    const existing = await this.getSession(tenantId);
    if (existing) {
      const [r] = await db.update(whatsappSessions).set({ ...data, updatedAt: new Date() }).where(eq(whatsappSessions.tenantId, tenantId)).returning();
      return r;
    }
    const [r] = await db.insert(whatsappSessions).values({ tenantId, stateData: {}, ...data }).returning();
    return r;
  }

  async getCampaigns(tenantId: string) {
    return db.select().from(campaigns).where(eq(campaigns.tenantId, tenantId)).orderBy(desc(campaigns.createdAt));
  }
  async getCampaign(id: string) {
    const [r] = await db.select().from(campaigns).where(eq(campaigns.id, id));
    return r;
  }
  async createCampaign(data: InsertCampaign) {
    const [r] = await db.insert(campaigns).values(data).returning();
    return r;
  }
  async updateCampaign(id: string, data: Partial<InsertCampaign>) {
    const [r] = await db.update(campaigns).set(data).where(eq(campaigns.id, id)).returning();
    return r;
  }
  async deleteCampaign(id: string) {
    await db.delete(campaigns).where(eq(campaigns.id, id));
  }

  async getStats(tenantId: string) {
    const [custCount] = await db.select({ count: count() }).from(customers).where(eq(customers.tenantId, tenantId));
    const [convCount] = await db.select({ count: count() }).from(conversations).where(eq(conversations.tenantId, tenantId));
    const [campCount] = await db.select({ count: count() }).from(campaigns).where(eq(campaigns.tenantId, tenantId));
    const [tenant] = await db.select({ tokensUsed: tenants.tokensUsed, messagesUsed: tenants.messagesUsed }).from(tenants).where(eq(tenants.id, tenantId));
    return {
      totalCustomers: custCount.count,
      activeConversations: convCount.count,
      totalCampaigns: campCount.count,
      messagesUsed: tenant?.messagesUsed ?? 0,
      tokensUsed: tenant?.tokensUsed ?? 0,
    };
  }

  async getAdminStats() {
    const PLAN_MRR: Record<string, number> = { PRO: 29, BUSINESS: 99 };
    const allTenants = await db.select().from(tenants);
    const [campCount] = await db.select({ count: count() }).from(campaigns);
    const totalMessagesUsed = allTenants.reduce((s, t) => s + (t.messagesUsed ?? 0), 0);
    const estimatedMRR = allTenants
      .filter(t => t.status === "ACTIVE")
      .reduce((s, t) => s + (PLAN_MRR[t.plan ?? "PRO"] ?? 29), 0);
    return {
      totalTenants: allTenants.length,
      activeTenants: allTenants.filter(t => t.status === "ACTIVE").length,
      pendingTenants: allTenants.filter(t => t.status === "PENDING_PAYMENT").length,
      suspendedTenants: allTenants.filter(t => t.status === "SUSPENDED").length,
      totalMessagesUsed,
      totalCampaigns: Number(campCount.count),
      estimatedMRR,
    };
  }

  async getAllCampaigns() {
    const rows = await db
      .select({ campaign: campaigns, tenant: { name: tenants.name, email: tenants.email } })
      .from(campaigns)
      .leftJoin(tenants, eq(campaigns.tenantId, tenants.id))
      .orderBy(desc(campaigns.createdAt));
    return rows.map(r => ({
      ...r.campaign,
      tenantName: r.tenant?.name ?? "Unknown",
      tenantEmail: r.tenant?.email ?? "",
    }));
  }

  async getUser(id: string) {
    const [r] = await db.select().from(users).where(eq(users.id, id));
    return r;
  }
  async getUserByUsername(username: string) {
    const [r] = await db.select().from(users).where(eq(users.username, username));
    return r;
  }
  async createUser(data: InsertUser) {
    const [r] = await db.insert(users).values(data).returning();
    return r;
  }
}

export const storage = new DbStorage();
