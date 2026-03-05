import { drizzle } from "drizzle-orm/node-postgres";
import { eq, desc, count, sql, and } from "drizzle-orm";
import pg from "pg";
import {
  instances, contacts, templates, campaigns, campaignContacts, messages,
  type Instance, type InsertInstance,
  type Contact, type InsertContact,
  type Template, type InsertTemplate,
  type Campaign, type InsertCampaign,
  type CampaignContact, type Message, type InsertMessage,
  users, type User, type InsertUser,
} from "@shared/schema";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool);

export interface IStorage {
  // Instances
  getInstances(): Promise<Instance[]>;
  getInstance(id: string): Promise<Instance | undefined>;
  createInstance(data: InsertInstance): Promise<Instance>;
  updateInstance(id: string, data: Partial<InsertInstance>): Promise<Instance>;
  deleteInstance(id: string): Promise<void>;

  // Contacts
  getContacts(instanceId?: string): Promise<Contact[]>;
  getContact(id: string): Promise<Contact | undefined>;
  createContact(data: InsertContact): Promise<Contact>;
  updateContact(id: string, data: Partial<InsertContact>): Promise<Contact>;
  deleteContact(id: string): Promise<void>;

  // Templates
  getTemplates(): Promise<Template[]>;
  getTemplate(id: string): Promise<Template | undefined>;
  createTemplate(data: InsertTemplate): Promise<Template>;
  updateTemplate(id: string, data: Partial<InsertTemplate>): Promise<Template>;
  deleteTemplate(id: string): Promise<void>;

  // Campaigns
  getCampaigns(): Promise<Campaign[]>;
  getCampaign(id: string): Promise<Campaign | undefined>;
  createCampaign(data: InsertCampaign): Promise<Campaign>;
  updateCampaign(id: string, data: Partial<InsertCampaign>): Promise<Campaign>;
  deleteCampaign(id: string): Promise<void>;
  addCampaignContacts(campaignId: string, contactIds: string[]): Promise<void>;
  getCampaignContacts(campaignId: string): Promise<(CampaignContact & { contact: Contact })[]>;

  // Messages
  getMessages(instanceId?: string, contactId?: string): Promise<Message[]>;
  createMessage(data: InsertMessage): Promise<Message>;

  // Stats
  getStats(): Promise<{ totalInstances: number; connectedInstances: number; totalContacts: number; totalCampaigns: number; messagesSent: number }>;

  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
}

export class DbStorage implements IStorage {
  async getInstances() {
    return db.select().from(instances).orderBy(desc(instances.createdAt));
  }
  async getInstance(id: string) {
    const [r] = await db.select().from(instances).where(eq(instances.id, id));
    return r;
  }
  async createInstance(data: InsertInstance) {
    const [r] = await db.insert(instances).values(data).returning();
    return r;
  }
  async updateInstance(id: string, data: Partial<InsertInstance>) {
    const [r] = await db.update(instances).set(data).where(eq(instances.id, id)).returning();
    return r;
  }
  async deleteInstance(id: string) {
    await db.delete(instances).where(eq(instances.id, id));
  }

  async getContacts(instanceId?: string) {
    if (instanceId) {
      return db.select().from(contacts).where(eq(contacts.instanceId, instanceId)).orderBy(desc(contacts.createdAt));
    }
    return db.select().from(contacts).orderBy(desc(contacts.createdAt));
  }
  async getContact(id: string) {
    const [r] = await db.select().from(contacts).where(eq(contacts.id, id));
    return r;
  }
  async createContact(data: InsertContact) {
    const [r] = await db.insert(contacts).values(data).returning();
    return r;
  }
  async updateContact(id: string, data: Partial<InsertContact>) {
    const [r] = await db.update(contacts).set(data).where(eq(contacts.id, id)).returning();
    return r;
  }
  async deleteContact(id: string) {
    await db.delete(contacts).where(eq(contacts.id, id));
  }

  async getTemplates() {
    return db.select().from(templates).orderBy(desc(templates.createdAt));
  }
  async getTemplate(id: string) {
    const [r] = await db.select().from(templates).where(eq(templates.id, id));
    return r;
  }
  async createTemplate(data: InsertTemplate) {
    const [r] = await db.insert(templates).values(data).returning();
    return r;
  }
  async updateTemplate(id: string, data: Partial<InsertTemplate>) {
    const [r] = await db.update(templates).set(data).where(eq(templates.id, id)).returning();
    return r;
  }
  async deleteTemplate(id: string) {
    await db.delete(templates).where(eq(templates.id, id));
  }

  async getCampaigns() {
    return db.select().from(campaigns).orderBy(desc(campaigns.createdAt));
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
  async addCampaignContacts(campaignId: string, contactIds: string[]) {
    if (!contactIds.length) return;
    await db.insert(campaignContacts).values(contactIds.map(cid => ({ campaignId, contactId: cid })));
  }
  async getCampaignContacts(campaignId: string) {
    const rows = await db
      .select({ cc: campaignContacts, contact: contacts })
      .from(campaignContacts)
      .innerJoin(contacts, eq(campaignContacts.contactId, contacts.id))
      .where(eq(campaignContacts.campaignId, campaignId));
    return rows.map(r => ({ ...r.cc, contact: r.contact }));
  }

  async getMessages(instanceId?: string, contactId?: string) {
    const conditions = [];
    if (instanceId) conditions.push(eq(messages.instanceId, instanceId));
    if (contactId) conditions.push(eq(messages.contactId, contactId));
    let q = db.select().from(messages);
    if (conditions.length === 1) {
      return q.where(conditions[0]).orderBy(desc(messages.timestamp)).limit(100);
    } else if (conditions.length === 2) {
      return q.where(and(...conditions as [any, any])).orderBy(desc(messages.timestamp)).limit(100);
    }
    return q.orderBy(desc(messages.timestamp)).limit(100);
  }
  async createMessage(data: InsertMessage) {
    const [r] = await db.insert(messages).values(data).returning();
    return r;
  }

  async getStats() {
    const [instCount] = await db.select({ count: count() }).from(instances);
    const [connCount] = await db.select({ count: count() }).from(instances).where(eq(instances.status, "connected"));
    const [ctCount] = await db.select({ count: count() }).from(contacts);
    const [campCount] = await db.select({ count: count() }).from(campaigns);
    const [msgCount] = await db.select({ count: count() }).from(messages).where(eq(messages.direction, "outbound"));
    return {
      totalInstances: instCount.count,
      connectedInstances: connCount.count,
      totalContacts: ctCount.count,
      totalCampaigns: campCount.count,
      messagesSent: msgCount.count,
    };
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
