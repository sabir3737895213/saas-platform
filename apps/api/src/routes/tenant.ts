import { Router, type Response } from "express";
import axios from "axios";
import { storage } from "@whatsdash/database";
import { getSocketManager, getOrCreateSession, rawQrCodes } from "@whatsdash/whatsapp";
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

// ── Dedicated WhatsApp status + QR endpoints ────────────────────────────────
// GET /whatsapp/status — lightweight read from in-memory state, no socket spawning
router.get("/whatsapp/status", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const manager = getSocketManager(tenantId);
    const status = manager.getStatus();
    res.json({ status, phone: manager.connectionState.phone ?? null });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /whatsapp/qr — triggers getOrCreateSession (no-op if already active), returns QR
router.get("/whatsapp/qr", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const manager = getOrCreateSession(tenantId);
    const state = manager.connectionState;

    if (state.connected) {
      return res.json({ status: "CONNECTED", qr: null, qrDataUrl: null, phone: state.phone });
    }

    const rawQr = rawQrCodes.get(tenantId) ?? null;
    res.json({
      status: rawQr ? "WAITING_FOR_SCAN" : "DISCONNECTED",
      qr: rawQr,
      qrDataUrl: state.qrCode ?? null,
    });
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

// ── AI Test Endpoint ────────────────────────────────────────────────────────────
router.post("/ai/test", async (req: AuthRequest, res: Response) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== "string" || message.trim().length === 0 || message.length > 2000) {
      return res.status(400).json({ error: "message must be a non-empty string (max 2000 chars)" });
    }

    const tenant = req.tenant!;
    const threshold = parseInt(process.env.MIN_TOKENS_THRESHOLD ?? "500", 10);
    const planLimits: Record<string, number> = { FREE: 100, PRO: 10_000, BUSINESS: 100_000 };
    const planLimit = planLimits[tenant.plan ?? "FREE"] ?? planLimits.FREE;
    const remaining = planLimit - (tenant.tokensUsed ?? 0);

    if (remaining < threshold) {
      return res.status(402).json({
        error: "Insufficient AI credits. Please top up to continue.",
        remaining,
      });
    }

    const settings = await storage.getAdminSettings();
    const model = settings?.defaultModel ?? "openai/gpt-4o-mini";

    const response = await axios.post(
      "https://openrouter.ai/api/v1/chat/completions",
      { model, messages: [{ role: "user", content: message.trim() }] },
      {
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.OPENROUTER_SITE_URL ?? "https://localhost",
          "X-Title": "WhatsDash AI Test",
        },
      }
    );

    const reply: string = response.data.choices[0].message.content;
    const usage = response.data.usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

    await storage.deductTokensAndLog(tenant.id, {
      model,
      promptTokens: usage.prompt_tokens ?? 0,
      completionTokens: usage.completion_tokens ?? 0,
      totalTokens: usage.total_tokens ?? 0,
      requestId: response.data.id,
    });

    res.json({
      reply,
      model,
      usage,
      remainingTokens: remaining - (usage.total_tokens ?? 0),
    });
  } catch (e: any) {
    console.error("[AI Test] Error:", e.message);
    const status = e.response?.status ?? 500;
    res.status(status).json({ error: e.response?.data?.error?.message ?? e.message });
  }
});

export default router;
