import { Router, type Response } from "express";
import { storage } from "@whatsdash/database";
import { getSocketManager } from "@whatsdash/whatsapp";
import { handleIncomingMessage } from "@whatsdash/ai";
import { enqueueCampaign } from "@whatsdash/campaign";
import type { AuthRequest } from "../middleware/tenant.js";

const router = Router();

function sanitize(tenant: any) {
  const { passwordHash, ...safe } = tenant;
  return safe;
}

// ── Tenant profile ─────────────────────────────────────────────────────────────
router.patch("/", async (req: AuthRequest, res: Response) => {
  try {
    res.json(sanitize(await storage.updateTenant(req.tenant!.id, req.body)));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ── Stats ──────────────────────────────────────────────────────────────────────
router.get("/stats", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getStats(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Business Profile ───────────────────────────────────────────────────────────
router.get("/profile", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getBusinessProfile(req.tenant!.id) ?? null); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put("/profile", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.upsertBusinessProfile({ ...req.body, tenantId: req.tenant!.id })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ── Products ───────────────────────────────────────────────────────────────────
router.get("/products", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getProducts(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/products", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.createProduct({ ...req.body, tenantId: req.tenant!.id })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.patch("/products/:id", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.updateProduct(req.params.id, req.body)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.delete("/products/:id", async (req: AuthRequest, res: Response) => {
  try { await storage.deleteProduct(req.params.id); res.json({ success: true }); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Customers ──────────────────────────────────────────────────────────────────
router.get("/customers", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getCustomers(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/customers", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.createCustomer({ ...req.body, tenantId: req.tenant!.id })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.patch("/customers/:id", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.updateCustomer(req.params.id, req.body)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.delete("/customers/:id", async (req: AuthRequest, res: Response) => {
  try { await storage.deleteCustomer(req.params.id); res.json({ success: true }); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Conversations ──────────────────────────────────────────────────────────────
router.get("/conversations", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getConversations(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/conversations", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.createConversation({ ...req.body, tenantId: req.tenant!.id })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ── Messages ───────────────────────────────────────────────────────────────────
router.get("/conversations/:id/messages", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getMessages(req.params.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/conversations/:id/messages", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const { sender, content } = req.body;

    const msg = await storage.createMessage({ conversationId: req.params.id, sender, content });
    await storage.updateTenant(tenantId, { messagesUsed: (req.tenant!.messagesUsed ?? 0) + 1 });

    if (sender === "USER") {
      handleIncomingMessage(tenantId, content)
        .then((reply) => storage.createMessage({ conversationId: req.params.id, sender: "BOT", content: reply }))
        .catch((err: any) => console.warn("[AI Reply]", err.message));
    }

    res.json(msg);
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// ── WhatsApp Session ──────────────────────────────────────────────────────────
router.get("/session", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const dbSession = await storage.getSession(tenantId);
    const liveState = getSocketManager(tenantId).connectionState;
    res.json({
      ...dbSession,
      connected: liveState.connected,
      phone: liveState.phone ?? null,
      qrCode: liveState.qrCode ?? null,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/session/connect", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const manager = getSocketManager(tenantId);

    manager.removeAllListeners("qr");
    manager.removeAllListeners("connected");
    manager.removeAllListeners("disconnected");
    manager.removeAllListeners("message");

    manager.once("connected", async () => {
      await storage.upsertSession(tenantId, { stateData: {} });
    });
    manager.on("message", async (msg) => {
      const existing = await storage.getCustomers(tenantId);
      let customer = existing.find((c) => c.phone === msg.from);
      if (!customer) {
        customer = await storage.createCustomer({ tenantId, phone: msg.from });
      }
      const convs = await storage.getConversations(tenantId);
      let conv = convs.find((c) => c.customerId === customer!.id);
      if (!conv) {
        conv = await storage.createConversation({ tenantId, customerId: customer.id });
      }
      await storage.createMessage({ conversationId: conv.id, sender: "USER", content: msg.body });

      // Auto-reply via AI
      handleIncomingMessage(tenantId, msg.body)
        .then(async (reply) => {
          await storage.createMessage({ conversationId: conv!.id, sender: "BOT", content: reply });
          await manager.sendMessage(msg.from, reply);
        })
        .catch((err: any) => console.warn("[AI Auto-Reply]", err.message));
    });

    manager.connect();
    res.json({ connecting: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/session/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    await getSocketManager(tenantId).disconnect();
    res.json({ connected: false });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Campaigns ─────────────────────────────────────────────────────────────────
router.get("/campaigns", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.getCampaigns(req.tenant!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.post("/campaigns", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.createCampaign({ ...req.body, tenantId: req.tenant!.id, status: "PENDING" })); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.patch("/campaigns/:id", async (req: AuthRequest, res: Response) => {
  try { res.json(await storage.updateCampaign(req.params.id, req.body)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});
router.delete("/campaigns/:id", async (req: AuthRequest, res: Response) => {
  try { await storage.deleteCampaign(req.params.id); res.json({ success: true }); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /campaigns/:id/run — accepts optional { message } in body for broadcast text
router.post("/campaigns/:id/run", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const camp = await storage.getCampaign(req.params.id);
    if (!camp) return res.status(404).json({ error: "Campaign not found" });

    const customers = await storage.getCustomers(tenantId);
    const updated = await storage.updateCampaign(req.params.id, { status: "RUNNING", tasks: customers.length });

    await enqueueCampaign({
      campaignId: camp.id,
      tenantId,
      message: req.body?.message ?? `Campaign: ${camp.name}`,
      customerIds: customers.map((c) => c.id),
    });

    res.json(updated);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
