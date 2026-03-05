import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";

// Demo tenant — in production this comes from auth session
const DEMO_TENANT_ID = "tenant-acme-001";

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {

  // Stats
  app.get("/api/stats", async (req, res) => {
    try {
      const tenantId = (req.query.tenantId as string) || DEMO_TENANT_ID;
      res.json(await storage.getStats(tenantId));
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Tenant info
  app.get("/api/tenant", async (req, res) => {
    try {
      const tenant = await storage.getTenant(DEMO_TENANT_ID);
      if (!tenant) return res.status(404).json({ message: "Tenant not found" });
      res.json(tenant);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.patch("/api/tenant", async (req, res) => {
    try {
      const data = await storage.updateTenant(DEMO_TENANT_ID, req.body);
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  // Business Profile
  app.get("/api/profile", async (req, res) => {
    try {
      const profile = await storage.getBusinessProfile(DEMO_TENANT_ID);
      res.json(profile ?? null);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.put("/api/profile", async (req, res) => {
    try {
      const profile = await storage.upsertBusinessProfile({ ...req.body, tenantId: DEMO_TENANT_ID });
      res.json(profile);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  // Products
  app.get("/api/products", async (req, res) => {
    try {
      res.json(await storage.getProducts(DEMO_TENANT_ID));
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/products", async (req, res) => {
    try {
      const data = await storage.createProduct({ ...req.body, tenantId: DEMO_TENANT_ID });
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.patch("/api/products/:id", async (req, res) => {
    try {
      res.json(await storage.updateProduct(req.params.id, req.body));
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.delete("/api/products/:id", async (req, res) => {
    try {
      await storage.deleteProduct(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Customers
  app.get("/api/customers", async (req, res) => {
    try {
      res.json(await storage.getCustomers(DEMO_TENANT_ID));
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/customers", async (req, res) => {
    try {
      const data = await storage.createCustomer({ ...req.body, tenantId: DEMO_TENANT_ID });
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.patch("/api/customers/:id", async (req, res) => {
    try {
      res.json(await storage.updateCustomer(req.params.id, req.body));
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.delete("/api/customers/:id", async (req, res) => {
    try {
      await storage.deleteCustomer(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Conversations
  app.get("/api/conversations", async (req, res) => {
    try {
      res.json(await storage.getConversations(DEMO_TENANT_ID));
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/conversations", async (req, res) => {
    try {
      const data = await storage.createConversation({ ...req.body, tenantId: DEMO_TENANT_ID });
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  // Messages
  app.get("/api/conversations/:id/messages", async (req, res) => {
    try {
      res.json(await storage.getMessages(req.params.id));
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/conversations/:id/messages", async (req, res) => {
    try {
      const msg = await storage.createMessage({ conversationId: req.params.id, ...req.body });
      // Simulate bot auto-reply after 2s for user messages
      if (req.body.sender === "BOT") {
        await storage.updateTenant(DEMO_TENANT_ID, {
          messagesUsed: undefined as any,
        });
      }
      res.json(msg);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  // WhatsApp Session
  app.get("/api/session", async (req, res) => {
    try {
      const session = await storage.getSession(DEMO_TENANT_ID);
      res.json(session ?? null);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/session/connect", async (req, res) => {
    try {
      const session = await storage.upsertSession(DEMO_TENANT_ID, { connected: false, stateData: { qrPending: true } });
      setTimeout(async () => {
        await storage.upsertSession(DEMO_TENANT_ID, { connected: true, phone: "+1 (555) 234-5678", stateData: {} });
      }, 6000);
      res.json(session);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/session/disconnect", async (req, res) => {
    try {
      const session = await storage.upsertSession(DEMO_TENANT_ID, { connected: false, phone: null as any, stateData: {} });
      res.json(session);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Campaigns
  app.get("/api/campaigns", async (req, res) => {
    try {
      res.json(await storage.getCampaigns(DEMO_TENANT_ID));
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/campaigns", async (req, res) => {
    try {
      const data = await storage.createCampaign({ ...req.body, tenantId: DEMO_TENANT_ID, status: "PENDING" });
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.patch("/api/campaigns/:id", async (req, res) => {
    try {
      res.json(await storage.updateCampaign(req.params.id, req.body));
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.delete("/api/campaigns/:id", async (req, res) => {
    try {
      await storage.deleteCampaign(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/campaigns/:id/run", async (req, res) => {
    try {
      const camp = await storage.getCampaign(req.params.id);
      if (!camp) return res.status(404).json({ message: "Not found" });
      const customers = await storage.getCustomers(DEMO_TENANT_ID);
      const tasks = customers.length;
      const updated = await storage.updateCampaign(req.params.id, { status: "RUNNING", tasks });
      setTimeout(async () => {
        await storage.updateCampaign(req.params.id, { status: "COMPLETED", completed: tasks });
      }, 5000);
      res.json(updated);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  return httpServer;
}
