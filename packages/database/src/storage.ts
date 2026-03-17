import { db, eq, desc, sql, and, gte, isNull, or, isNotNull } from "./client.js";
import { ilike } from "drizzle-orm";
import {
  admins, tenants, businessProfiles, products, customers,
  orders,
  conversations, messages, whatsappSessions, campaigns,
  usageLogs, adminAuditLogs, adminSettings,
  contacts, emailCampaigns, emailLogs,
  devis as devisTable,
  devisSettings as devisSettingsTable,
  passwordResetCodes,
  providerSecrets,
  mediaItems,
  tenantIntegrations,
  factures as facturesTable,
  tenantEmailConfig as tenantEmailConfigTable,
  emailTemplates,
  integrationLogs,
  billableActionRules,
} from "@shared/schema";
import type { ProviderSecret, TenantIntegration, IntegrationLog, BillableActionRule } from "@shared/schema";
import type {
  Admin, InsertAdmin,
  Tenant, InsertTenant,
  BusinessProfile, InsertBusinessProfile,
  Product, InsertProduct,
  Customer, InsertCustomer,
  Order, InsertOrder,
  Conversation, InsertConversation,
  Message, InsertMessage,
  WhatsAppSession, Campaign, InsertCampaign,
  Contact, InsertContact,
  EmailCampaign, InsertEmailCampaign,
  EmailLog, InsertEmailLog,
  Devis, InsertDevis,
  DevisSettings, InsertDevisSettings,
  MediaItem, InsertMediaItem,
  Facture, InsertFacture,
  EmailTemplate, InsertEmailTemplate,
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
  getProduct(id: string): Promise<Product | undefined>;
  createProduct(data: InsertProduct): Promise<Product>;
  updateProduct(id: string, data: Partial<InsertProduct>): Promise<Product>;
  deleteProduct(id: string): Promise<void>;

  getCustomers(tenantId: string): Promise<Customer[]>;
  searchCustomers(tenantId: string, opts: { search?: string; page?: number; limit?: number }): Promise<{ data: Customer[]; total: number; pages: number }>;
  getCustomerIdsForCampaign(tenantId: string, opts?: { limit?: number }): Promise<string[]>;
  getCustomer(id: string): Promise<Customer | undefined>;
  getCustomerByPhone(tenantId: string, phone: string): Promise<Customer | undefined>;
  createCustomer(data: InsertCustomer): Promise<Customer>;
  updateCustomer(id: string, data: Partial<InsertCustomer>): Promise<Customer>;
  deleteCustomer(id: string): Promise<void>;

  getOrders(tenantId: string): Promise<Order[]>;
  getOrdersByCustomer(tenantId: string, customerId: string): Promise<Order[]>;
  getOrder(id: string): Promise<Order | undefined>;
  createOrder(data: InsertOrder): Promise<Order>;
  updateOrderStatus(id: string, status: string): Promise<Order>;

  getConversations(tenantId: string): Promise<(Conversation & { customer: Customer; lastMessage?: Message })[]>;
  getConversation(id: string): Promise<Conversation | undefined>;
  getConversationByCustomer(tenantId: string, customerId: string): Promise<Conversation | undefined>;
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
    pendingTenants: number;
    totalMessagesUsed: number;
    totalCampaigns: number;
    estimatedMRR: number;
  }>;

  getAdminBillingOverview(windowMs: number): Promise<{
    tenants: Array<{
      tenantId: string;
      name: string;
      email: string;
      plan: string;
      tokensUsed: number;
      tokenTopupTotal: number;
      planLimit: number;
      remaining: number;
      integrationCount: number;
      isLowBalance: boolean;
    }>;
    purposeBreakdown: Array<{ purpose: string; callCount: number; totalTokens: number }>;
    totals: {
      tokensInWindow: number;
      lowBalanceCount: number;
      activeIntegrationCount: number;
      integrationMonthlyEur: number;
    };
  }>;

  getAllCampaigns(): Promise<(Campaign & { tenantName: string; tenantEmail: string })[]>;

  deductTokensAndLog(tenantId: string, usage: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    requestId?: string;
    purpose?: string;
  }): Promise<void>;

  createAuditLog(entry: {
    adminEmail: string;
    actionType: "TOP_UP" | "SET_PAID" | "SUSPEND" | "ACTIVATE" | "UPDATE_SETTINGS";
    tenantId?: string;
    deltaTokens?: number;
    note?: string;
  }): Promise<void>;

  getAuditLogs(limit?: number): Promise<any[]>;
  addTopupTokens(tenantId: string, amount: number, stripeSessionId: string): Promise<void>;
  getUsageLogs(limit?: number): Promise<any[]>;
  getTenantUsageLogs(tenantId: string, limit?: number): Promise<any[]>;
  logAdminUsage(usage: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    requestId?: string;
    purpose?: string;
  }): Promise<void>;
  getAdminSettings(): Promise<{ id: number; defaultModel: string; adminEmail: string; providerTokenCostPer1M: string | null; markupPct: string | null; sellTokenPricePer1M: string | null; currency: string | null; resendFromEmail: string | null; openrouterSiteUrl: string | null; tenantAiGlobalPrompt: string | null } | undefined>;
  updateAdminSettings(data: { defaultModel?: string; providerTokenCostPer1M?: string; markupPct?: string; sellTokenPricePer1M?: string; currency?: string; resendFromEmail?: string; openrouterSiteUrl?: string; tenantAiGlobalPrompt?: string }): Promise<void>;

  getBillableActionRules(): Promise<BillableActionRule[]>;
  upsertBillableActionRule(actionKey: string, tokenCost: number | null): Promise<void>;
  getBillableActionCost(actionKey: string): Promise<number | null>;

  getTenantContext(tenantId: string): Promise<{
    tenant: Tenant | undefined;
    profile: BusinessProfile | undefined;
    products: Product[];
    isConfigured: boolean;
  }>;

  // ── Email Marketing ──────────────────────────────────────────────────────────
  getContacts(tenantId: string): Promise<Contact[]>;
  getContact(id: string): Promise<Contact | undefined>;
  upsertContacts(tenantId: string, rows: Array<{ email: string; firstName?: string; lastName?: string }>): Promise<{ imported: number; skipped: number }>;
  deleteContact(id: string): Promise<void>;
  unsubscribeContact(id: string): Promise<void>;

  getEmailCampaigns(tenantId: string): Promise<EmailCampaign[]>;
  getEmailCampaign(id: string): Promise<EmailCampaign | undefined>;
  createEmailCampaign(data: InsertEmailCampaign): Promise<EmailCampaign>;
  updateEmailCampaign(id: string, data: Partial<EmailCampaign>): Promise<EmailCampaign>;
  deleteEmailCampaign(id: string): Promise<void>;

  createEmailLog(data: InsertEmailLog): Promise<EmailLog>;
  getEmailLogs(campaignId: string): Promise<EmailLog[]>;

  getEmailStats(tenantId: string): Promise<{ totalContacts: number; emailsSentThisMonth: number; campaignCount: number }>;
  getPendingScheduledCampaigns(): Promise<EmailCampaign[]>;

  getAdminEmailStats(): Promise<Array<{ tenantId: string; tenantName: string; sentCount: number }>>;

  // ── Devis AI ─────────────────────────────────────────────────────────────────
  allocateEstimateNumber(tenantId: string): Promise<string>;
  getDevisSettings(tenantId: string): Promise<DevisSettings | undefined>;
  upsertDevisSettings(data: InsertDevisSettings): Promise<DevisSettings>;
  getDevisList(tenantId: string): Promise<Array<Devis & { customerName?: string | null; customerCompanyName?: string | null }>>;
  getDevisByCustomer(tenantId: string, customerId: string): Promise<Array<Devis & { customerName?: string | null; customerCompanyName?: string | null }>>;
  getDevis(id: string): Promise<Devis | undefined>;
  createDevis(data: InsertDevis): Promise<Devis>;
  updateDevis(id: string, data: Partial<InsertDevis>): Promise<Devis>;
  deleteDevis(id: string): Promise<void>;

  // ── Factures ──────────────────────────────────────────────────────────────
  createFacture(data: InsertFacture): Promise<Facture>;
  getFacture(id: string): Promise<Facture | undefined>;
  getFacturesForDevis(devisId: string): Promise<Facture[]>;
  getFacturesByTenant(tenantId: string): Promise<Facture[]>;

  // ── Media Library ─────────────────────────────────────────────────────────
  getMediaItems(tenantId: string): Promise<MediaItem[]>;
  createMediaItem(data: InsertMediaItem): Promise<MediaItem>;
  updateMediaItem(id: string, data: Partial<Pick<MediaItem, "title" | "description" | "alt">>): Promise<MediaItem>;
  deleteMediaItem(id: string): Promise<void>;

  getTenantIntegrations(tenantId: string): Promise<TenantIntegration[]>;
  findIntegrationByZapierToken(token: string): Promise<TenantIntegration | null>;
  setTenantIntegrationStatus(tenantId: string, integrationName: string, connected: boolean): Promise<TenantIntegration>;

  // ── Password Reset ─────────────────────────────────────────────────────────
  createPasswordResetCode(tenantId: string, codeHash: string, expiresAt: Date): Promise<void>;
  getLatestValidResetCode(tenantId: string): Promise<{ id: string; codeHash: string; expiresAt: Date; createdAt: Date } | undefined>;
  invalidateResetCodesForTenant(tenantId: string): Promise<void>;
  markResetCodeUsed(id: string): Promise<void>;

  // ── Tenant Email Config ───────────────────────────────────────────────────
  getTenantEmailConfig(tenantId: string): Promise<import("./types.js").TenantEmailConfig | null>;
  upsertTenantEmailConfig(tenantId: string, data: { resendApiKeyEnc: string | null; resendFromEmail: string | null }): Promise<import("./types.js").TenantEmailConfig>;

  // ── Provider Secrets ──────────────────────────────────────────────────────
  getProviderSecret(provider: string, key: string): Promise<ProviderSecret | undefined>;
  getAllProviderSecrets(provider: string): Promise<ProviderSecret[]>;
  upsertProviderSecret(provider: string, key: string, encryptedValue: string, hint: string): Promise<ProviderSecret>;
  deleteProviderSecret(provider: string, key: string): Promise<void>;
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
    return db.select().from(products).where(eq(products.tenantId, tenantId)).orderBy(desc(products.createdAt)) as Promise<Product[]>;
  }

  async getProduct(id: string) {
    const rows = await db.select().from(products).where(eq(products.id, id));
    return rows[0] as Product | undefined;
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
    return db.select().from(customers).where(eq(customers.tenantId, tenantId)).orderBy(desc(customers.createdAt)) as Promise<Customer[]>;
  }

  async getCustomerIdsForCampaign(tenantId: string, opts: { limit?: number } = {}) {
    const safeLimit = opts.limit ? Math.min(opts.limit, 50_000) : undefined;
    const query = db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.tenantId, tenantId))
      .orderBy(customers.id);
    const rows = safeLimit ? await query.limit(safeLimit) : await query;
    return rows.map(r => r.id);
  }

  async searchCustomers(tenantId: string, opts: { search?: string; page?: number; limit?: number } = {}) {
    const { search = "", page = 1, limit = 25 } = opts;
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const offset = (safePage - 1) * safeLimit;
    const baseWhere = eq(customers.tenantId, tenantId);
    const where = search
      ? and(baseWhere, or(
          ilike(customers.name, `%${search}%`),
          ilike(customers.phone, `%${search}%`),
          ilike(customers.email, `%${search}%`),
          ilike(customers.companyName, `%${search}%`),
          ilike(customers.city, `%${search}%`),
        ))
      : baseWhere;
    const [data, countRows] = await Promise.all([
      db.select().from(customers).where(where).orderBy(desc(customers.createdAt)).limit(safeLimit).offset(offset),
      db.select({ total: sql<number>`count(*)::int` }).from(customers).where(where),
    ]);
    const total = countRows[0]?.total ?? 0;
    return { data: data as Customer[], total, pages: Math.max(1, Math.ceil(total / safeLimit)) };
  }

  async getCustomer(id: string) {
    const rows = await db.select().from(customers).where(eq(customers.id, id));
    return firstOrUndef(rows) as Customer | undefined;
  }

  async getCustomerByPhone(tenantId: string, phone: string) {
    const rows = await db.select().from(customers)
      .where(and(eq(customers.tenantId, tenantId), eq(customers.phone, phone)))
      .limit(1);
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

  // ── Orders ─────────────────────────────────────────────────────────────────
  async getOrders(tenantId: string) {
    return db.select().from(orders).where(eq(orders.tenantId, tenantId)).orderBy(desc(orders.createdAt)) as Promise<Order[]>;
  }

  async getOrdersByCustomer(tenantId: string, customerId: string) {
    return db.select().from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.customerId, customerId)))
      .orderBy(desc(orders.createdAt)) as Promise<Order[]>;
  }

  async getOrder(id: string) {
    const rows = await db.select().from(orders).where(eq(orders.id, id));
    return rows[0] as Order | undefined;
  }

  async createOrder(data: InsertOrder) {
    const rows = await db.insert(orders).values(data as any).returning();
    return rows[0] as Order;
  }

  async updateOrderStatus(id: string, status: string) {
    const rows = await db.update(orders).set({ status }).where(eq(orders.id, id)).returning();
    return rows[0] as Order;
  }

  // ── Conversations ──────────────────────────────────────────────────────────
  async getConversations(tenantId: string) {
    const convRows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.tenantId, tenantId))
      .orderBy(desc(conversations.updatedAt));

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

  async getConversationByCustomer(tenantId: string, customerId: string) {
    const rows = await db.select().from(conversations)
      .where(and(eq(conversations.tenantId, tenantId), eq(conversations.customerId, customerId)))
      .limit(1);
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
    await db.update(conversations).set({ updatedAt: new Date() } as any).where(eq(conversations.id, data.conversationId));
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
      pendingTenants: allTenants.filter((t) => !t.paymentVerified).length,
      totalMessagesUsed,
      totalCampaigns: campCount[0]?.count ?? 0,
      estimatedMRR,
    };
  }

  async getAdminBillingOverview(windowMs: number) {
    const BILLING_PLAN_LIMITS: Record<string, number> = { FREE: 100, PRO: 10_000, BUSINESS: 100_000 };
    const INTEGRATION_EUR = 7;
    const windowStart = new Date(Date.now() - windowMs);

    const [allTenants, intRows, usageInWindow] = await Promise.all([
      db.select().from(tenants),
      db.select({
        tenantId: tenantIntegrations.tenantId,
        connCount: sql<number>`count(*)::int`,
      })
        .from(tenantIntegrations)
        .where(eq(tenantIntegrations.connected, true))
        .groupBy(tenantIntegrations.tenantId),
      db.select({
        purpose: usageLogs.purpose,
        callCount: sql<number>`count(*)::int`,
        totalTokens: sql<number>`sum(total_tokens)::int`,
      })
        .from(usageLogs)
        .where(gte(usageLogs.createdAt, windowStart))
        .groupBy(usageLogs.purpose),
    ]);

    const intMap = new Map(intRows.map((r) => [r.tenantId, r.connCount]));

    const tenantRows = allTenants.map((t) => {
      const planLimit = BILLING_PLAN_LIMITS[t.plan ?? "PRO"] ?? BILLING_PLAN_LIMITS.PRO;
      const topup     = t.tokenTopupTotal ?? 0;
      const used      = t.tokensUsed ?? 0;
      const remaining = Math.max(0, planLimit + topup - used);
      const total     = planLimit + topup;
      const pct       = total > 0 ? (used / total) : 0;
      const intCnt    = intMap.get(t.id) ?? 0;
      return {
        tenantId:         t.id,
        name:             t.name ?? "",
        email:            t.email ?? "",
        plan:             t.plan ?? "FREE",
        tokensUsed:       used,
        tokenTopupTotal:  topup,
        planLimit,
        remaining,
        integrationCount: intCnt,
        isLowBalance:     remaining <= 100 || pct >= 0.95,
      };
    });

    const lowBalanceCount        = tenantRows.filter((t) => t.isLowBalance).length;
    const activeIntegrationCount = intRows.reduce((s, r) => s + r.connCount, 0);

    const tokensInWindow = usageInWindow.reduce((s, r) => s + (r.totalTokens ?? 0), 0);
    const purposeBreakdown = usageInWindow.map((r) => ({
      purpose:     r.purpose ?? "unknown",
      callCount:   r.callCount,
      totalTokens: r.totalTokens ?? 0,
    })).sort((a, b) => b.totalTokens - a.totalTokens);

    return {
      tenants: tenantRows.sort((a, b) => b.tokensUsed - a.tokensUsed),
      purposeBreakdown,
      totals: {
        tokensInWindow,
        lowBalanceCount,
        activeIntegrationCount,
        integrationMonthlyEur: activeIntegrationCount * INTEGRATION_EUR,
      },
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
    purpose?: string;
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
        purpose: usage.purpose ?? null,
      });
    });
  }

  async createAuditLog(entry: {
    adminEmail: string;
    actionType: "TOP_UP" | "SET_PAID" | "SUSPEND" | "ACTIVATE" | "UPDATE_SETTINGS" | "DELETE";
    tenantId?: string;
    deltaTokens?: number;
    note?: string;
  }) {
    await db.insert(adminAuditLogs).values({
      adminEmail: entry.adminEmail,
      actionType: entry.actionType as any,
      tenantId: entry.tenantId ?? null,
      deltaTokens: entry.deltaTokens ?? 0,
      note: entry.note ?? null,
    });
  }

  async addTopupTokens(tenantId: string, amount: number, stripeSessionId: string) {
    const idempotencyKey = `stripe-topup:${stripeSessionId}`;
    const existing = await db
      .select({ id: adminAuditLogs.id })
      .from(adminAuditLogs)
      .where(eq(adminAuditLogs.note, idempotencyKey))
      .limit(1);
    if (existing.length > 0) {
      console.log(`[addTopupTokens] Already processed ${stripeSessionId} — skipping`);
      return;
    }
    await db.transaction(async (tx) => {
      await tx
        .update(tenants)
        .set({ tokenTopupTotal: sql`COALESCE(token_topup_total, 0) + ${amount}` })
        .where(eq(tenants.id, tenantId));
      await tx.insert(adminAuditLogs).values({
        adminEmail: "stripe-webhook",
        actionType: "TOP_UP",
        tenantId,
        deltaTokens: amount,
        note: idempotencyKey,
      });
    });
  }

  async getAuditLogs(limit = 100) {
    return db
      .select()
      .from(adminAuditLogs)
      .orderBy(desc(adminAuditLogs.createdAt))
      .limit(limit);
  }

  async getUsageLogs(limit = 200) {
    return db
      .select()
      .from(usageLogs)
      .orderBy(desc(usageLogs.createdAt))
      .limit(limit);
  }

  async getTenantUsageLogs(tenantId: string, limit = 100) {
    return db
      .select()
      .from(usageLogs)
      .where(eq(usageLogs.tenantId, tenantId))
      .orderBy(desc(usageLogs.createdAt))
      .limit(limit);
  }

  async logAdminUsage(usage: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    requestId?: string;
    purpose?: string;
  }) {
    if (usage.totalTokens <= 0) return;
    await db.insert(usageLogs).values({
      tenantId: null,
      model: usage.model,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      totalTokens: usage.totalTokens,
      requestId: usage.requestId ?? null,
      purpose: usage.purpose ?? "admin_ai_agent",
    });
  }

  async getAdminSettings() {
    const rows = await db.select().from(adminSettings).where(eq(adminSettings.id, 1));
    return rows[0] as { id: number; defaultModel: string; adminEmail: string; providerTokenCostPer1M: string | null; markupPct: string | null; sellTokenPricePer1M: string | null; currency: string | null; resendFromEmail: string | null; openrouterSiteUrl: string | null; tenantAiGlobalPrompt: string | null } | undefined;
  }

  async updateAdminSettings(data: { defaultModel?: string; providerTokenCostPer1M?: string; markupPct?: string; sellTokenPricePer1M?: string; currency?: string; resendFromEmail?: string; openrouterSiteUrl?: string; tenantAiGlobalPrompt?: string }) {
    const current = await db.select().from(adminSettings).where(eq(adminSettings.id, 1)).then((r) => r[0]);
    const updates: Record<string, any> = {};
    if (data.defaultModel !== undefined) updates.defaultModel = data.defaultModel;
    if (data.providerTokenCostPer1M !== undefined) updates.providerTokenCostPer1M = data.providerTokenCostPer1M;
    if (data.markupPct !== undefined || data.providerTokenCostPer1M !== undefined) {
      const cost = parseFloat(data.providerTokenCostPer1M ?? current?.providerTokenCostPer1M ?? "0");
      const markup = parseFloat(data.markupPct ?? current?.markupPct ?? "0");
      if (data.markupPct !== undefined) updates.markupPct = data.markupPct;
      if (cost > 0) updates.sellTokenPricePer1M = (cost * (1 + markup / 100)).toFixed(4);
    }
    if (data.sellTokenPricePer1M !== undefined) updates.sellTokenPricePer1M = data.sellTokenPricePer1M;
    if (data.currency !== undefined) updates.currency = data.currency;
    if (data.resendFromEmail !== undefined) updates.resendFromEmail = data.resendFromEmail;
    if (data.openrouterSiteUrl !== undefined) updates.openrouterSiteUrl = data.openrouterSiteUrl;
    if (data.tenantAiGlobalPrompt !== undefined) updates.tenantAiGlobalPrompt = data.tenantAiGlobalPrompt || null;
    if (Object.keys(updates).length > 0) {
      updates.updatedAt = new Date();
      await db.update(adminSettings).set(updates).where(eq(adminSettings.id, 1));
    }
  }

  async getBillableActionRules(): Promise<BillableActionRule[]> {
    return db.select().from(billableActionRules).orderBy(billableActionRules.actionKey);
  }

  async upsertBillableActionRule(actionKey: string, tokenCost: number | null): Promise<void> {
    await db
      .insert(billableActionRules)
      .values({ actionKey, label: actionKey, tokenCost, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: billableActionRules.actionKey,
        set: { tokenCost, updatedAt: new Date() },
      });
  }

  async getBillableActionCost(actionKey: string): Promise<number | null> {
    const rows = await db
      .select()
      .from(billableActionRules)
      .where(eq(billableActionRules.actionKey, actionKey));
    const row = rows[0];
    return row && row.tokenCost != null ? row.tokenCost : null;
  }

  async getTenantContext(tenantId: string) {
    const [tenant, profile, productItems] = await Promise.all([
      db.select().from(tenants).where(eq(tenants.id, tenantId)).then((r) => r[0] as Tenant | undefined),
      db.select().from(businessProfiles).where(eq(businessProfiles.tenantId, tenantId)).then((r) => r[0] as BusinessProfile | undefined),
      db.select().from(products).where(eq(products.tenantId, tenantId)) as Promise<Product[]>,
    ]);
    return { tenant, profile, products: productItems, isConfigured: !!profile };
  }

  // ── Email Marketing ──────────────────────────────────────────────────────────

  async getContacts(tenantId: string) {
    return db.select().from(contacts).where(eq(contacts.tenantId, tenantId)).orderBy(desc(contacts.createdAt)) as Promise<Contact[]>;
  }

  async getContact(id: string) {
    const rows = await db.select().from(contacts).where(eq(contacts.id, id));
    return firstOrUndef(rows) as Contact | undefined;
  }

  async upsertContacts(tenantId: string, rows: Array<{ email: string; firstName?: string; lastName?: string }>) {
    const existing = await db.select({ email: contacts.email }).from(contacts).where(eq(contacts.tenantId, tenantId));
    const existingEmails = new Set(existing.map((r) => r.email.toLowerCase()));
    const seen = new Set<string>();
    const toInsert: Array<{ email: string; firstName?: string; lastName?: string }> = [];
    for (const r of rows) {
      const e = r.email.toLowerCase();
      if (!existingEmails.has(e) && !seen.has(e)) {
        seen.add(e);
        toInsert.push(r);
      }
    }
    if (toInsert.length > 0) {
      await db.insert(contacts).values(
        toInsert.map((r) => ({
          tenantId,
          email: r.email.toLowerCase(),
          firstName: r.firstName ?? null,
          lastName: r.lastName ?? null,
        }))
      );
    }
    return { imported: toInsert.length, skipped: rows.length - toInsert.length };
  }

  async deleteContact(id: string) {
    await db.delete(contacts).where(eq(contacts.id, id));
  }

  async unsubscribeContact(id: string) {
    await db.update(contacts).set({ unsubscribedAt: new Date() }).where(eq(contacts.id, id));
  }

  async getEmailCampaigns(tenantId: string) {
    return db.select().from(emailCampaigns).where(eq(emailCampaigns.tenantId, tenantId)).orderBy(desc(emailCampaigns.createdAt)) as Promise<EmailCampaign[]>;
  }

  async getEmailCampaign(id: string) {
    const rows = await db.select().from(emailCampaigns).where(eq(emailCampaigns.id, id));
    return firstOrUndef(rows) as EmailCampaign | undefined;
  }

  async createEmailCampaign(data: InsertEmailCampaign) {
    const rows = await db.insert(emailCampaigns).values(data as any).returning();
    return rows[0] as EmailCampaign;
  }

  async updateEmailCampaign(id: string, data: Partial<EmailCampaign>) {
    const rows = await db.update(emailCampaigns).set(data as any).where(eq(emailCampaigns.id, id)).returning();
    return rows[0] as EmailCampaign;
  }

  async deleteEmailCampaign(id: string) {
    await db.delete(emailCampaigns).where(eq(emailCampaigns.id, id));
  }

  async createEmailLog(data: InsertEmailLog) {
    const rows = await db.insert(emailLogs).values(data as any).returning();
    return rows[0] as EmailLog;
  }

  async getEmailLogs(campaignId: string) {
    return db.select().from(emailLogs).where(eq(emailLogs.campaignId, campaignId)).orderBy(desc(emailLogs.createdAt)) as Promise<EmailLog[]>;
  }

  async getEmailStats(tenantId: string) {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [contactCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), isNull(contacts.unsubscribedAt)));

    const [sentCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(emailLogs)
      .where(
        and(
          eq(emailLogs.tenantId, tenantId),
          eq(emailLogs.status, "SENT"),
          gte(emailLogs.createdAt, startOfMonth)
        )
      );

    const [campCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(emailCampaigns)
      .where(eq(emailCampaigns.tenantId, tenantId));

    return {
      totalContacts: contactCount?.count ?? 0,
      emailsSentThisMonth: sentCount?.count ?? 0,
      campaignCount: campCount?.count ?? 0,
    };
  }

  async getPendingScheduledCampaigns() {
    return db
      .select()
      .from(emailCampaigns)
      .where(
        and(
          eq(emailCampaigns.status, "SCHEDULED"),
          sql`scheduled_at <= NOW()`
        )
      ) as Promise<EmailCampaign[]>;
  }

  async getAdminEmailStats() {
    const rows = await db
      .select({
        tenantId: emailLogs.tenantId,
        tenantName: tenants.name,
        sentCount: sql<number>`count(*)::int`,
      })
      .from(emailLogs)
      .leftJoin(tenants, eq(emailLogs.tenantId, tenants.id))
      .where(eq(emailLogs.status, "SENT"))
      .groupBy(emailLogs.tenantId, tenants.name);
    return rows.map((r) => ({
      tenantId: r.tenantId,
      tenantName: r.tenantName ?? "Unknown",
      sentCount: r.sentCount,
    }));
  }

  // ── Devis AI ─────────────────────────────────────────────────────────────────

  async allocateEstimateNumber(tenantId: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `DEV-${year}-`;
    const rows = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${tenantId})::bigint)`);
      return tx.execute(sql`
        SELECT COALESCE(
          MAX(CAST(SPLIT_PART(estimate_number, '-', 3) AS INTEGER)), 0
        ) + 1 AS next_seq
        FROM devis
        WHERE tenant_id = ${tenantId}
          AND estimate_number LIKE ${prefix + "%"}
      `);
    });
    const nextSeq = Number((rows.rows[0] as any)?.next_seq ?? 1);
    return `${prefix}${String(nextSeq).padStart(4, "0")}`;
  }

  async getDevisSettings(tenantId: string) {
    const rows = await db.select().from(devisSettingsTable).where(eq(devisSettingsTable.tenantId, tenantId));
    return firstOrUndef(rows) as DevisSettings | undefined;
  }

  async upsertDevisSettings(data: InsertDevisSettings) {
    const rows = await db
      .insert(devisSettingsTable)
      .values({ ...data, updatedAt: new Date() } as any)
      .onConflictDoUpdate({
        target: devisSettingsTable.tenantId,
        set: { ...data, updatedAt: new Date() } as any,
      })
      .returning();
    return rows[0] as DevisSettings;
  }

  async getDevisList(tenantId: string) {
    const rows = await db
      .select({
        id: devisTable.id,
        tenantId: devisTable.tenantId,
        title: devisTable.title,
        countryCode: devisTable.countryCode,
        currency: devisTable.currency,
        language: devisTable.language,
        vatRate: devisTable.vatRate,
        items: devisTable.items,
        globalAssumptions: devisTable.globalAssumptions,
        clientQuestions: devisTable.clientQuestions,
        exclusions: devisTable.exclusions,
        pricingNotes: devisTable.pricingNotes,
        subtotal: devisTable.subtotal,
        vatAmount: devisTable.vatAmount,
        total: devisTable.total,
        userRequest: devisTable.userRequest,
        status: devisTable.status,
        city: devisTable.city,
        marginPct: devisTable.marginPct,
        tradeTypes: devisTable.tradeTypes,
        estimateNumber: devisTable.estimateNumber,
        description: devisTable.description,
        customerId: devisTable.customerId,
        workflowStage: devisTable.workflowStage,
        createdAt: devisTable.createdAt,
        updatedAt: devisTable.updatedAt,
        customerName: customers.name,
        customerCompanyName: customers.companyName,
      })
      .from(devisTable)
      .leftJoin(customers, eq(devisTable.customerId, customers.id))
      .where(eq(devisTable.tenantId, tenantId))
      .orderBy(desc(devisTable.createdAt));
    return rows as Array<Devis & { customerName?: string | null; customerCompanyName?: string | null }>;
  }

  async getDevisByCustomer(tenantId: string, customerId: string) {
    const rows = await db
      .select({
        id: devisTable.id,
        tenantId: devisTable.tenantId,
        title: devisTable.title,
        countryCode: devisTable.countryCode,
        currency: devisTable.currency,
        language: devisTable.language,
        vatRate: devisTable.vatRate,
        items: devisTable.items,
        globalAssumptions: devisTable.globalAssumptions,
        clientQuestions: devisTable.clientQuestions,
        exclusions: devisTable.exclusions,
        pricingNotes: devisTable.pricingNotes,
        subtotal: devisTable.subtotal,
        vatAmount: devisTable.vatAmount,
        total: devisTable.total,
        userRequest: devisTable.userRequest,
        status: devisTable.status,
        city: devisTable.city,
        marginPct: devisTable.marginPct,
        tradeTypes: devisTable.tradeTypes,
        estimateNumber: devisTable.estimateNumber,
        description: devisTable.description,
        customerId: devisTable.customerId,
        workflowStage: devisTable.workflowStage,
        createdAt: devisTable.createdAt,
        updatedAt: devisTable.updatedAt,
        customerName: customers.name,
        customerCompanyName: customers.companyName,
      })
      .from(devisTable)
      .leftJoin(customers, eq(devisTable.customerId, customers.id))
      .where(and(eq(devisTable.tenantId, tenantId), eq(devisTable.customerId, customerId)))
      .orderBy(desc(devisTable.createdAt));
    return rows as Array<Devis & { customerName?: string | null; customerCompanyName?: string | null }>;
  }

  async getDevis(id: string) {
    const rows = await db.select().from(devisTable).where(eq(devisTable.id, id));
    return firstOrUndef(rows) as Devis | undefined;
  }

  async createDevis(data: InsertDevis) {
    if (data.estimateNumber) {
      const rows = await db.insert(devisTable).values(data as any).returning();
      return rows[0] as Devis;
    }
    const tenantId = data.tenantId as string;
    const year = new Date().getFullYear();
    const prefix = `DEV-${year}-`;
    return db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${tenantId})::bigint)`);
      const result = await tx.execute(sql`
        SELECT COALESCE(
          MAX(CAST(SPLIT_PART(estimate_number, '-', 3) AS INTEGER)), 0
        ) + 1 AS next_seq
        FROM devis
        WHERE tenant_id = ${tenantId}
          AND estimate_number LIKE ${prefix + "%"}
      `);
      const nextSeq = Number((result.rows[0] as any)?.next_seq ?? 1);
      const estimateNumber = `${prefix}${String(nextSeq).padStart(4, "0")}`;
      const rows = await tx.insert(devisTable).values({ ...data, estimateNumber } as any).returning();
      return rows[0] as Devis;
    });
  }

  async updateDevis(id: string, data: Partial<InsertDevis>) {
    const rows = await db
      .update(devisTable)
      .set({ ...data, updatedAt: new Date() } as any)
      .where(eq(devisTable.id, id))
      .returning();
    return rows[0] as Devis;
  }

  async deleteDevis(id: string) {
    await db.delete(devisTable).where(eq(devisTable.id, id));
  }

  // ── Factures ──────────────────────────────────────────────────────────────
  async createFacture(data: InsertFacture) {
    const rows = await db.insert(facturesTable).values(data as any).returning();
    return rows[0] as Facture;
  }

  async getFacture(id: string) {
    const rows = await db.select().from(facturesTable).where(eq(facturesTable.id, id));
    return rows[0] as Facture | undefined;
  }

  async getFacturesForDevis(devisId: string) {
    return db.select().from(facturesTable).where(eq(facturesTable.devisId, devisId)) as Promise<Facture[]>;
  }

  async getFacturesByTenant(tenantId: string) {
    return db.select().from(facturesTable).where(eq(facturesTable.tenantId, tenantId)).orderBy(desc(facturesTable.createdAt)) as Promise<Facture[]>;
  }

  // ── Media Library ──────────────────────────────────────────────────────────
  async getMediaItems(tenantId: string): Promise<MediaItem[]> {
    return db
      .select()
      .from(mediaItems)
      .where(eq(mediaItems.tenantId, tenantId))
      .orderBy(desc(mediaItems.createdAt)) as Promise<MediaItem[]>;
  }

  async createMediaItem(data: InsertMediaItem): Promise<MediaItem> {
    const rows = await db.insert(mediaItems).values(data as any).returning();
    return rows[0] as MediaItem;
  }

  async updateMediaItem(
    id: string,
    data: Partial<Pick<MediaItem, "title" | "description" | "alt">>,
  ): Promise<MediaItem> {
    const rows = await db
      .update(mediaItems)
      .set(data)
      .where(eq(mediaItems.id, id))
      .returning();
    return rows[0] as MediaItem;
  }

  async getTenantIntegrations(tenantId: string): Promise<TenantIntegration[]> {
    return db
      .select()
      .from(tenantIntegrations)
      .where(eq(tenantIntegrations.tenantId, tenantId));
  }

  async findIntegrationByZapierToken(token: string): Promise<TenantIntegration | null> {
    const rows = await db
      .select()
      .from(tenantIntegrations)
      .where(
        and(
          eq(tenantIntegrations.integrationName, "Zapier"),
          sql`${tenantIntegrations.config}->>'webhook_token' = ${token}`,
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async getTenantIntegration(tenantId: string, integrationName: string): Promise<TenantIntegration | null> {
    const rows = await db
      .select()
      .from(tenantIntegrations)
      .where(
        and(
          eq(tenantIntegrations.tenantId, tenantId),
          eq(tenantIntegrations.integrationName, integrationName),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async setTenantIntegrationStatus(tenantId: string, integrationName: string, connected: boolean): Promise<TenantIntegration> {
    const now = new Date();
    const rows = await db
      .insert(tenantIntegrations)
      .values({
        tenantId,
        integrationName,
        connected,
        connectedAt: connected ? now : null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [tenantIntegrations.tenantId, tenantIntegrations.integrationName],
        set: {
          connected,
          connectedAt: connected ? now : null,
          updatedAt: now,
        },
      })
      .returning();
    return rows[0];
  }

  async updateTenantIntegration(
    tenantId: string,
    integrationName: string,
    data: { config?: Record<string, unknown>; lastSyncAt?: Date | null; lastError?: string | null; errorCount?: number },
  ): Promise<void> {
    await db
      .update(tenantIntegrations)
      .set({ ...data, updatedAt: new Date() })
      .where(
        and(
          eq(tenantIntegrations.tenantId, tenantId),
          eq(tenantIntegrations.integrationName, integrationName),
        ),
      );
  }

  // ── Integration Logs ────────────────────────────────────────────────────────
  async addIntegrationLog(data: {
    tenantId: string;
    integrationName: string;
    eventType: string;
    status: string;
    message?: string;
    durationMs?: number;
  }): Promise<IntegrationLog> {
    const rows = await db.insert(integrationLogs).values(data).returning();
    return rows[0];
  }

  async getIntegrationLogs(tenantId: string, integrationName: string, limit = 50): Promise<IntegrationLog[]> {
    return db
      .select()
      .from(integrationLogs)
      .where(
        and(
          eq(integrationLogs.tenantId, tenantId),
          eq(integrationLogs.integrationName, integrationName),
        ),
      )
      .orderBy(desc(integrationLogs.createdAt))
      .limit(limit);
  }

  async getRecentIntegrationLogs(tenantId: string, limit = 20): Promise<IntegrationLog[]> {
    return db
      .select()
      .from(integrationLogs)
      .where(eq(integrationLogs.tenantId, tenantId))
      .orderBy(desc(integrationLogs.createdAt))
      .limit(limit);
  }

  async deleteMediaItem(id: string): Promise<void> {
    await db.delete(mediaItems).where(eq(mediaItems.id, id));
  }

  // ── Password Reset ──────────────────────────────────────────────────────────
  async createPasswordResetCode(tenantId: string, codeHash: string, expiresAt: Date) {
    await db.insert(passwordResetCodes).values({ tenantId, codeHash, expiresAt });
  }

  async getLatestValidResetCode(tenantId: string) {
    const now = new Date();
    const rows = await db
      .select()
      .from(passwordResetCodes)
      .where(and(
        eq(passwordResetCodes.tenantId, tenantId),
        eq(passwordResetCodes.used, false),
        gte(passwordResetCodes.expiresAt, now),
      ))
      .orderBy(desc(passwordResetCodes.createdAt))
      .limit(1);
    return rows[0] as { id: string; codeHash: string; expiresAt: Date; createdAt: Date } | undefined;
  }

  async invalidateResetCodesForTenant(tenantId: string) {
    await db
      .update(passwordResetCodes)
      .set({ used: true })
      .where(eq(passwordResetCodes.tenantId, tenantId));
  }

  async markResetCodeUsed(id: string) {
    await db
      .update(passwordResetCodes)
      .set({ used: true })
      .where(eq(passwordResetCodes.id, id));
  }

  // ── Tenant Email Config ───────────────────────────────────────────────────
  async getTenantEmailConfig(tenantId: string) {
    const rows = await db
      .select()
      .from(tenantEmailConfigTable)
      .where(eq(tenantEmailConfigTable.tenantId, tenantId))
      .limit(1);
    return rows[0] ?? null;
  }

  async upsertTenantEmailConfig(tenantId: string, data: { resendApiKeyEnc: string | null; resendFromEmail: string | null }) {
    const rows = await db
      .insert(tenantEmailConfigTable)
      .values({ tenantId, ...data, configuredAt: new Date() })
      .onConflictDoUpdate({
        target: tenantEmailConfigTable.tenantId,
        set: { ...data, configuredAt: new Date() },
      })
      .returning();
    return rows[0];
  }

  // ── Provider Secrets ──────────────────────────────────────────────────────
  async getProviderSecret(provider: string, key: string): Promise<ProviderSecret | undefined> {
    const rows = await db
      .select()
      .from(providerSecrets)
      .where(and(eq(providerSecrets.provider, provider), eq(providerSecrets.key, key)))
      .limit(1);
    return rows[0];
  }

  async getAllProviderSecrets(provider: string): Promise<ProviderSecret[]> {
    return db.select().from(providerSecrets).where(eq(providerSecrets.provider, provider));
  }

  // ── Email Templates ────────────────────────────────────────────────────────
  async getEmailTemplates(tenantId: string): Promise<EmailTemplate[]> {
    return db
      .select()
      .from(emailTemplates)
      .where(eq(emailTemplates.tenantId, tenantId))
      .orderBy(desc(emailTemplates.createdAt));
  }

  async getEmailTemplate(id: string, tenantId: string): Promise<EmailTemplate | undefined> {
    const rows = await db
      .select()
      .from(emailTemplates)
      .where(and(eq(emailTemplates.id, id), eq(emailTemplates.tenantId, tenantId)));
    return rows[0];
  }

  async createEmailTemplate(data: InsertEmailTemplate): Promise<EmailTemplate> {
    const rows = await db.insert(emailTemplates).values(data).returning();
    return rows[0];
  }

  async updateEmailTemplate(id: string, tenantId: string, data: Partial<InsertEmailTemplate>): Promise<EmailTemplate | undefined> {
    const rows = await db
      .update(emailTemplates)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(emailTemplates.id, id), eq(emailTemplates.tenantId, tenantId)))
      .returning();
    return rows[0];
  }

  async deleteEmailTemplate(id: string, tenantId: string): Promise<void> {
    await db
      .delete(emailTemplates)
      .where(and(eq(emailTemplates.id, id), eq(emailTemplates.tenantId, tenantId)));
  }

  async upsertProviderSecret(provider: string, key: string, encryptedValue: string, hint: string): Promise<ProviderSecret> {
    const rows = await db
      .insert(providerSecrets)
      .values({ provider, key, encryptedValue, hint, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [providerSecrets.provider, providerSecrets.key],
        set: { encryptedValue, hint, updatedAt: new Date() },
      })
      .returning();
    return rows[0];
  }

  async deleteProviderSecret(provider: string, key: string): Promise<void> {
    await db
      .delete(providerSecrets)
      .where(and(eq(providerSecrets.provider, provider), eq(providerSecrets.key, key)));
  }
}

export const storage = new DrizzleStorage();
