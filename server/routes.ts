import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertInstanceSchema, insertContactSchema, insertTemplateSchema, insertCampaignSchema } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // Stats
  app.get("/api/stats", async (req, res) => {
    try {
      const stats = await storage.getStats();
      res.json(stats);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Instances
  app.get("/api/instances", async (req, res) => {
    try {
      const data = await storage.getInstances();
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.get("/api/instances/:id", async (req, res) => {
    try {
      const data = await storage.getInstance(req.params.id);
      if (!data) return res.status(404).json({ message: "Not found" });
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/instances", async (req, res) => {
    try {
      const parsed = insertInstanceSchema.parse(req.body);
      const data = await storage.createInstance(parsed);
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.patch("/api/instances/:id", async (req, res) => {
    try {
      const data = await storage.updateInstance(req.params.id, req.body);
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.delete("/api/instances/:id", async (req, res) => {
    try {
      await storage.deleteInstance(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/instances/:id/connect", async (req, res) => {
    try {
      const fakeQr = `data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyMDAgMjAwIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgZmlsbD0id2hpdGUiLz48cmVjdCB4PSIyMCIgeT0iMjAiIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJibGFjayIgc3Ryb2tlLXdpZHRoPSI4Ii8+PHJlY3QgeD0iMzAiIHk9IjMwIiB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIGZpbGw9ImJsYWNrIi8+PHJlY3QgeD0iMTIwIiB5PSIyMCIgd2lkdGg9IjYwIiBoZWlnaHQ9IjYwIiBmaWxsPSJub25lIiBzdHJva2U9ImJsYWNrIiBzdHJva2Utd2lkdGg9IjgiLz48cmVjdCB4PSIxMzAiIHk9IjMwIiB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIGZpbGw9ImJsYWNrIi8+PHJlY3QgeD0iMjAiIHk9IjEyMCIgd2lkdGg9IjYwIiBoZWlnaHQ9IjYwIiBmaWxsPSJub25lIiBzdHJva2U9ImJsYWNrIiBzdHJva2Utd2lkdGg9IjgiLz48cmVjdCB4PSIzMCIgeT0iMTMwIiB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIGZpbGw9ImJsYWNrIi8+PHJlY3QgeD0iMTAwIiB5PSIxMDAiIHdpZHRoPSIyMCIgaGVpZ2h0PSIyMCIgZmlsbD0iYmxhY2siLz48cmVjdCB4PSIxNDAiIHk9IjEwMCIgd2lkdGg9IjIwIiBoZWlnaHQ9IjIwIiBmaWxsPSJibGFjayIvPjxyZWN0IHg9IjEyMCIgeT0iMTIwIiB3aWR0aD0iMjAiIGhlaWdodD0iMjAiIGZpbGw9ImJsYWNrIi8+PHJlY3QgeD0iMTYwIiB5PSIxMjAiIHdpZHRoPSIyMCIgaGVpZ2h0PSIyMCIgZmlsbD0iYmxhY2siLz48cmVjdCB4PSIxMDAiIHk9IjE0MCIgd2lkdGg9IjIwIiBoZWlnaHQ9IjIwIiBmaWxsPSJibGFjayIvPjxyZWN0IHg9IjE0MCIgeT0iMTQwIiB3aWR0aD0iMjAiIGhlaWdodD0iMjAiIGZpbGw9ImJsYWNrIi8+PHJlY3QgeD0iMTIwIiB5PSIxNjAiIHdpZHRoPSI2MCIgaGVpZ2h0PSIyMCIgZmlsbD0iYmxhY2siLz48L3N2Zz4=`;
      const data = await storage.updateInstance(req.params.id, { status: "connecting", qrCode: fakeQr });
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/instances/:id/disconnect", async (req, res) => {
    try {
      const data = await storage.updateInstance(req.params.id, { status: "disconnected", qrCode: null });
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Contacts
  app.get("/api/contacts", async (req, res) => {
    try {
      const instanceId = req.query.instanceId as string | undefined;
      const data = await storage.getContacts(instanceId);
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.get("/api/contacts/:id", async (req, res) => {
    try {
      const data = await storage.getContact(req.params.id);
      if (!data) return res.status(404).json({ message: "Not found" });
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/contacts", async (req, res) => {
    try {
      const parsed = insertContactSchema.parse(req.body);
      const data = await storage.createContact(parsed);
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.patch("/api/contacts/:id", async (req, res) => {
    try {
      const data = await storage.updateContact(req.params.id, req.body);
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.delete("/api/contacts/:id", async (req, res) => {
    try {
      await storage.deleteContact(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Templates
  app.get("/api/templates", async (req, res) => {
    try {
      const data = await storage.getTemplates();
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/templates", async (req, res) => {
    try {
      const parsed = insertTemplateSchema.parse(req.body);
      const data = await storage.createTemplate(parsed);
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.patch("/api/templates/:id", async (req, res) => {
    try {
      const data = await storage.updateTemplate(req.params.id, req.body);
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.delete("/api/templates/:id", async (req, res) => {
    try {
      await storage.deleteTemplate(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Campaigns
  app.get("/api/campaigns", async (req, res) => {
    try {
      const data = await storage.getCampaigns();
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.get("/api/campaigns/:id", async (req, res) => {
    try {
      const data = await storage.getCampaign(req.params.id);
      if (!data) return res.status(404).json({ message: "Not found" });
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/campaigns", async (req, res) => {
    try {
      const { contactIds, ...rest } = req.body;
      const parsed = insertCampaignSchema.parse(rest);
      const campaign = await storage.createCampaign({ ...parsed, totalRecipients: (contactIds || []).length });
      if (contactIds?.length) {
        await storage.addCampaignContacts(campaign.id, contactIds);
      }
      res.json(campaign);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });
  app.patch("/api/campaigns/:id", async (req, res) => {
    try {
      const data = await storage.updateCampaign(req.params.id, req.body);
      res.json(data);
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
  app.post("/api/campaigns/:id/launch", async (req, res) => {
    try {
      const campaign = await storage.getCampaign(req.params.id);
      if (!campaign) return res.status(404).json({ message: "Not found" });
      const contacts = await storage.getCampaignContacts(req.params.id);
      const updated = await storage.updateCampaign(req.params.id, {
        status: "running",
        startedAt: new Date(),
        successCount: Math.floor(contacts.length * 0.92),
        failCount: Math.floor(contacts.length * 0.08),
      });
      setTimeout(async () => {
        await storage.updateCampaign(req.params.id, { status: "completed", completedAt: new Date() });
      }, 3000);
      res.json(updated);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.get("/api/campaigns/:id/contacts", async (req, res) => {
    try {
      const data = await storage.getCampaignContacts(req.params.id);
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  // Messages
  app.get("/api/messages", async (req, res) => {
    try {
      const { instanceId, contactId } = req.query as Record<string, string>;
      const data = await storage.getMessages(instanceId, contactId);
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });
  app.post("/api/messages", async (req, res) => {
    try {
      const data = await storage.createMessage(req.body);
      res.json(data);
    } catch (e: any) {
      res.status(400).json({ message: e.message });
    }
  });

  return httpServer;
}
