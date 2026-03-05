import { db, eq, desc, sql } from "./client.js";
import {
  admins, tenants, businessProfiles, products, customers,
  conversations, messages, whatsappSessions, campaigns,
  usageLogs, adminAuditLogs, adminSettings,
} from "@shared/schema";
import type {
  Admin, InsertAdmin,
  Tenant, InsertTenant,
  BusinessProfile, InsertBusinessProfile,
  Product, InsertProduct,
  Customer, InsertCustomer,
  Conversation, InsertConversation,
  Message, InsertMessage,
  WhatsAppSession, Campaign, InsertCampaign,
} from "./types.js";

export interface IStorage {
  getAdminByEmail(email: string): Promise<Admin | undefined>;
  getAdminById(id: string): Promise<Admin | undefined>;
  createAdmin(data: InsertAdmin): Promise<Admin>;

  getTenants(): Promise<Tenant[]>;
  getTenant(id: string): Promise<Tenant | undefined>;
  getTenantByEmail(email: string): Promise<Tenant | undefined>;
  createTenant(data: InsertTenant): Promise<Tenant>;
  updateTenant(id: string, data: Partial<Tenant>): Promise<Tenant>;
  deleteTenant(id: string): Promise<void>;

  getBusinessProfile(tenantId: string): Promise<BusinessProfile | undefined>;
  upsertBusinessProfile(data: InsertBusinessProfile): Promise<BusinessProfile>;

  getProducts(tenantId: string): Promise<Product[]>;
  createProduct(data: InsertProduct): Promise<Product>;
  updateProduct(id: string, data: Partial<InsertProduct>): Promise<Product>;
  deleteProduct(id: string): Promise<void>;

  getCustomers(tenantId: string): Promise<Customer[]>;
  getCustomer(id: string): Promise<Customer | undefined>;
  createCustomer(data: InsertCustomer): Promise<Customer>;
  updateCustomer(id: string, data: Partial<InsertCustomer>): Promise<Customer>;
  deleteCustomer(id: string): Promise<void>;

  getConversations(tenantId: string): Promise<(Conversation & { customer: Customer; lastMessage?: Message })[]>;
  getConversation(id: string): Promise<Conversation | undefined>;
  createConversation(data: InsertConversation): Promise<Conversation>;

  getMessages(conversationId: string): Promise<Message[]>;
  createMessage(data: InsertMessage): Promise<Message>;

  getSession(tenantId: string): Promise<WhatsAppSession | undefined>;
  upsertSession(tenantId: string, data: Partial<WhatsAppSession>): Promise<WhatsAppSession>;

  getCampaigns(tenantId: string): Promise<Campaign[]>;
  getCampaign(id: string): Promise<Campaign | undefined>;
  createCampaign(data: InsertCampaign): Promise<Campaign>;
  updateCampaign(id: string, data: Partial<Campaign>): Promise<Campaign>;
  deleteCampaign(id: string): Promise<void>;

  getStats(tenantId: string): Promise<{
    totalCustomers: number;
    activeConversations: number;
    totalCampaigns: number;
    messagesUsed: number;
    tokensUsed: number;
  }>;

  getAdminStats(): Promise<{
    totalTenants: number;
    activeTenants: number;
    suspendedTenants: number;
    unverifiedTenants: number;
    totalMessagesUsed: number;
    totalCampaigns: number;
    estimatedMRR: number;
  }>;

  getAllCampaigns(): Promise<(Campaign & { tenantName: string; tenantEmail: string })[]>;

  deductTokensAndLog(tenantId: string, usage: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    requestId?: string;
  }): Promise<void>;

  createAuditLog(entry: {
    adminEmail: string;
    actionType: "TOP_UP" | "SET_PAID" | "SUSPEND" | "ACTIVATE" | "UPDATE_SETTINGS";
    tenantId?: string;
    deltaTokens?: number;
    note?: string;
  }): Promise<void>;

  getAuditLogs(limit?: number): Promise<any[]>;
  getAdminSettings(): Promise<{ id: number; defaultModel: string; adminEmail: string } | undefined>;
}

function firstOrUndef<T>(rows: T[]): T | undefined {
  return rows[0];
}

export class DrizzleStorage implements IStorage {
  // ── Admins ─────────────────────────────────────────────────────────────────
  async getAdminByEmail(email: string) {
    const rows = await db.select().from(admins).where(eq(admins.email, email));
    return firstOrUndef(rows) as Admin | undefined;
  }

  async getAdminById(id: string) {
    const rows = await db.select().from(admins).where(eq(admins.id, id));
    return firstOrUndef(rows) as Admin | undefined;
  }

  async createAdmin(data: InsertAdmin) {
    const rows = await db.insert(admins).values(data as any).returning();
    return rows[0] as Admin;
  }

  // ── Tenants ────────────────────────────────────────────────────────────────
  async getTenants() {
    return db.select().from(tenants) as Promise<Tenant[]>;
  }

  async getTenant(id: string) {
    const rows = await db.select().from(tenants).where(eq(tenants.id, id));
    return firstOrUndef(rows) as Tenant | undefined;
  }

  async getTenantByEmail(email: string) {
    const rows = await db.select().from(tenants).where(eq(tenants.email, email));
    return firstOrUndef(rows) as Tenant | undefined;
  }

  async createTenant(data: InsertTenant) {
    const rows = await db.insert(tenants).values(data as any).returning();
    return rows[0] as Tenant;
  }

  async updateTenant(id: string, data: Partial<Tenant>) {
    const { id: _id, ...rest } = data as any;
    const rows = await db.update(tenants).set(rest).where(eq(tenants.id, id)).returning();
    return rows[0] as Tenant;
  }

  async deleteTenant(id: string) {
    await db.delete(tenants).where(eq(tenants.id, id));
  }

  // ── Business Profile ───────────────────────────────────────────────────────
  async getBusinessProfile(tenantId: string) {
    const rows = await db.select().from(businessProfiles).where(eq(businessProfiles.tenantId, tenantId));
    return firstOrUndef(rows) as BusinessProfile | undefined;
  }

  async upsertBusinessProfile(data: InsertBusinessProfile) {
    const rows = await db
      .insert(businessProfiles)
      .values(data as any)
      .onConflictDoUpdate({ target: businessProfiles.tenantId, set: data as any })
      .returning();
    return rows[0] as BusinessProfile;
  }

  // ── Products ───────────────────────────────────────────────────────────────
  async getProducts(tenantId: string) {
    return db.select().from(products).where(eq(products.tenantId, tenantId)) as Promise<Product[]>;
  }

  async createProduct(data: InsertProduct) {
    const rows = await db.insert(products).values(data as any).returning();
    return rows[0] as Product;
  }

  async updateProduct(id: string, data: Partial<InsertProduct>) {
    const rows = await db.update(products).set(data as any).where(eq(products.id, id)).returning();
    return rows[0] as Product;
  }

  async deleteProduct(id: string) {
    await db.delete(products).where(eq(products.id, id));
  }

  // ── Customers ──────────────────────────────────────────────────────────────
  async getCustomers(tenantId: string) {
    return db.select().from(customers).where(eq(customers.tenantId, tenantId)) as Promise<Customer[]>;
  }

  async getCustomer(id: string) {
    const rows = await db.select().from(customers).where(eq(customers.id, id));
    return firstOrUndef(rows) as Customer | undefined;
  }

  async createCustomer(data: InsertCustomer) {
    const rows = await db.insert(customers).values(data as any).returning();
    return rows[0] as Customer;
  }

  async updateCustomer(id: string, data: Partial<InsertCustomer>) {
    const rows = await db.update(customers).set(data as any).where(eq(customers.id, id)).returning();
    return rows[0] as Customer;
  }

  async deleteCustomer(id: string) {
    await db.delete(customers).where(eq(customers.id, id));
  }

  // ── Conversations ──────────────────────────────────────────────────────────
  async getConversations(tenantId: string) {
    const convRows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.tenantId, tenantId))
      .orderBy(desc(conversations.createdAt));

    const results = await Promise.all(
      convRows.map(async (conv) => {
        const [customerRows, msgRows] = await Promise.all([
          db.select().from(customers).where(eq(customers.id, conv.customerId)),
          db.select().from(messages).where(eq(messages.conversationId, conv.id)).orderBy(desc(messages.createdAt)).limit(1),
        ]);
        return {
          ...conv,
          customer: customerRows[0] as Customer,
          lastMessage: msgRows[0] as Message | undefined,
        };
      })
    );
    return results;
  }

  async getConversation(id: string) {
    const rows = await db.select().from(conversations).where(eq(conversations.id, id));
    return firstOrUndef(rows) as Conversation | undefined;
  }

  async createConversation(data: InsertConversation) {
    const rows = await db.insert(conversations).values(data as any).returning();
    return rows[0] as Conversation;
  }

  // ── Messages ───────────────────────────────────────────────────────────────
  async getMessages(conversationId: string) {
    return db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt) as Promise<Message[]>;
  }

  async createMessage(data: InsertMessage) {
    const rows = await db.insert(messages).values(data as any).returning();
    return rows[0] as Message;
  }

  // ── WhatsApp Sessions (one active session per tenant) ─────────────────────
  async getSession(tenantId: string) {
    const rows = await db.select().from(whatsappSessions).where(eq(whatsappSessions.tenantId, tenantId)).limit(1);
    const s = firstOrUndef(rows);
    if (!s) return undefined;
    return { ...s, stateData: (s.stateData ?? {}) as Record<string, unknown> } as WhatsAppSession;
  }

  async upsertSession(tenantId: string, data: Partial<WhatsAppSession>) {
    const { id, tenantId: _tid, ...rest } = data as any;

    // Update existing session if present
    const existing = await this.getSession(tenantId);
    if (existing) {
      const rows = await db
        .update(whatsappSessions)
        .set({ stateData: rest.stateData ?? existing.stateData })
        .where(eq(whatsappSessions.id, existing.id))
        .returning();
      const s = rows[0];
      return { ...s, stateData: (s.stateData ?? {}) as Record<string, unknown> } as WhatsAppSession;
    }

    const rows = await db
      .insert(whatsappSessions)
      .values({ tenantId, stateData: rest.stateData ?? {} })
      .returning();
    const s = rows[0];
    return { ...s, stateData: (s.stateData ?? {}) as Record<string, unknown> } as WhatsAppSession;
  }

  // ── Campaigns ──────────────────────────────────────────────────────────────
  async getCampaigns(tenantId: string) {
    return db.select().from(campaigns).where(eq(campaigns.tenantId, tenantId)) as Promise<Campaign[]>;
  }

  async getCampaign(id: string) {
    const rows = await db.select().from(campaigns).where(eq(campaigns.id, id));
    return firstOrUndef(rows) as Campaign | undefined;
  }

  async createCampaign(data: InsertCampaign) {
    const rows = await db.insert(campaigns).values(data as any).returning();
    return rows[0] as Campaign;
  }

  async updateCampaign(id: string, data: Partial<Campaign>) {
    const { id: _id, tenantId: _tid, ...rest } = data as any;
    const rows = await db.update(campaigns).set(rest).where(eq(campaigns.id, id)).returning();
    return rows[0] as Campaign;
  }

  async deleteCampaign(id: string) {
    await db.delete(campaigns).where(eq(campaigns.id, id));
  }

  // ── Stats ──────────────────────────────────────────────────────────────────
  async getStats(tenantId: string) {
    const [customerCount, convCount, campCount, tenantRow] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(customers).where(eq(customers.tenantId, tenantId)),
      db.select({ count: sql<number>`count(*)::int` }).from(conversations).where(eq(conversations.tenantId, tenantId)),
      db.select({ count: sql<number>`count(*)::int` }).from(campaigns).where(eq(campaigns.tenantId, tenantId)),
      db.select({ messagesUsed: tenants.messagesUsed, tokensUsed: tenants.tokensUsed }).from(tenants).where(eq(tenants.id, tenantId)),
    ]);
    return {
      totalCustomers: customerCount[0]?.count ?? 0,
      activeConversations: convCount[0]?.count ?? 0,
      totalCampaigns: campCount[0]?.count ?? 0,
      messagesUsed: tenantRow[0]?.messagesUsed ?? 0,
      tokensUsed: tenantRow[0]?.tokensUsed ?? 0,
    };
  }

  async getAdminStats() {
    const PLAN_MRR: Record<string, number> = { FREE: 0, PRO: 29, BUSINESS: 99 };
    const [allTenants, campCount] = await Promise.all([
      db.select().from(tenants),
      db.select({ count: sql<number>`count(*)::int` }).from(campaigns),
    ]);
    const totalMessagesUsed = allTenants.reduce((s, t) => s + (t.messagesUsed ?? 0), 0);
    const estimatedMRR = allTenants
      .filter((t) => t.status === "ACTIVE" && t.paymentVerified)
      .reduce((s, t) => s + (PLAN_MRR[t.plan ?? "FREE"] ?? 0), 0);
    return {
      totalTenants: allTenants.length,
      activeTenants: allTenants.filter((t) => t.status === "ACTIVE").length,
      suspendedTenants: allTenants.filter((t) => t.status === "SUSPENDED").length,
      unverifiedTenants: allTenants.filter((t) => !t.paymentVerified).length,
      totalMessagesUsed,
      totalCampaigns: campCount[0]?.count ?? 0,
      estimatedMRR,
    };
  }

  async getAllCampaigns() {
    const rows = await db
      .select({
        id: campaigns.id,
        tenantId: campaigns.tenantId,
        name: campaigns.name,
        status: campaigns.status,
        tasks: campaigns.tasks,
        completed: campaigns.completed,
        tenantName: tenants.name,
        tenantEmail: tenants.email,
      })
      .from(campaigns)
      .leftJoin(tenants, eq(campaigns.tenantId, tenants.id));
    return rows.map((r) => ({
      ...r,
      tenantName: r.tenantName ?? "Unknown",
      tenantEmail: r.tenantEmail ?? "",
    })) as (Campaign & { tenantName: string; tenantEmail: string })[];
  }

  async deductTokensAndLog(tenantId: string, usage: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    requestId?: string;
  }) {
    if (usage.totalTokens <= 0) return;
    await db.transaction(async (tx) => {
      const [tenant] = await tx
        .select({ tokensUsed: tenants.tokensUsed, messagesUsed: tenants.messagesUsed })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .for("update");
      if (!tenant) return;

      await tx.update(tenants).set({
        tokensUsed: (tenant.tokensUsed ?? 0) + usage.totalTokens,
        messagesUsed: (tenant.messagesUsed ?? 0) + 1,
      }).where(eq(tenants.id, tenantId));

      await tx.insert(usageLogs).values({
        tenantId,
        model: usage.model,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        requestId: usage.requestId ?? null,
      });
    });
  }

  async createAuditLog(entry: {
    adminEmail: string;
    actionType: "TOP_UP" | "SET_PAID" | "SUSPEND" | "ACTIVATE" | "UPDATE_SETTINGS";
    tenantId?: string;
    deltaTokens?: number;
    note?: string;
  }) {
    await db.insert(adminAuditLogs).values({
      adminEmail: entry.adminEmail,
      actionType: entry.actionType,
      tenantId: entry.tenantId ?? null,
      deltaTokens: entry.deltaTokens ?? 0,
      note: entry.note ?? null,
    });
  }

  async getAuditLogs(limit = 100) {
    return db
      .select()
      .from(adminAuditLogs)
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(limit);
  }

  async getAdminSettings() {
    const rows = await db.select().from(adminSettings).where(eq(adminSettings.id, 1));
    return rows[0] as { id: number; defaultModel: string; adminEmail: string } | undefined;
  }
}

export const storage = new DrizzleStorage();
