import { Router, type Response } from "express";
import { storage } from "../storage";
import type { AuthRequest } from "../middleware/tenant";

// All routes here are mounted at /api/tenant with tenantMiddleware already applied.
// req.tenant is guaranteed to be present and ACTIVE.

const router = Router();

function sanitizeTenant(tenant: any) {
  const { passwordHash, ...safe } = tenant;
  return safe;
}

// ── Tenant Profile ─────────────────────────────────────────────────────────────
// NOTE: GET / is NOT here — it is registered in routes.ts with jwtOnly()
//       so PENDING_PAYMENT tenants can still read their profile for the activation wall.

router.patch("/", async (req: AuthRequest, res: Response) => {
  try {
    const updated = await storage.updateTenant(req.tenant!.id, req.body);
    res.json(sanitizeTenant(updated));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

// ── Stats ──────────────────────────────────────────────────────────────────────

router.get("/stats", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.getStats(req.tenant!.id));
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Business Profile ───────────────────────────────────────────────────────────

router.get("/profile", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.getBusinessProfile(req.tenant!.id) ?? null);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.put("/profile", async (req: AuthRequest, res: Response) => {
  try {
    const profile = await storage.upsertBusinessProfile({ ...req.body, tenantId: req.tenant!.id });
    res.json(profile);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

// ── Products ───────────────────────────────────────────────────────────────────

router.get("/products", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.getProducts(req.tenant!.id));
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/products", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.createProduct({ ...req.body, tenantId: req.tenant!.id }));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.patch("/products/:id", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.updateProduct(req.params.id, req.body));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.delete("/products/:id", async (req: AuthRequest, res: Response) => {
  try {
    await storage.deleteProduct(req.params.id);
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Customers ──────────────────────────────────────────────────────────────────

router.get("/customers", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.getCustomers(req.tenant!.id));
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/customers", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.createCustomer({ ...req.body, tenantId: req.tenant!.id }));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.patch("/customers/:id", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.updateCustomer(req.params.id, req.body));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.delete("/customers/:id", async (req: AuthRequest, res: Response) => {
  try {
    await storage.deleteCustomer(req.params.id);
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Conversations ──────────────────────────────────────────────────────────────

router.get("/conversations", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.getConversations(req.tenant!.id));
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/conversations", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.createConversation({ ...req.body, tenantId: req.tenant!.id }));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

// ── Messages ───────────────────────────────────────────────────────────────────

router.get("/conversations/:id/messages", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.getMessages(req.params.id));
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/conversations/:id/messages", async (req: AuthRequest, res: Response) => {
  try {
    const msg = await storage.createMessage({ conversationId: req.params.id, ...req.body });
    await storage.updateTenant(req.tenant!.id, {
      messagesUsed: (req.tenant!.messagesUsed ?? 0) + 1,
    } as any);
    res.json(msg);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

// ── WhatsApp Session ───────────────────────────────────────────────────────────

router.get("/session", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.getSession(req.tenant!.id) ?? null);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/session/connect", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const session = await storage.upsertSession(tenantId, { connected: false, stateData: { qrPending: true } });
    setTimeout(async () => {
      await storage.upsertSession(tenantId, { connected: true, phone: "+1 (555) 234-5678", stateData: {} });
    }, 6000);
    res.json(session);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/session/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    const session = await storage.upsertSession(req.tenant!.id, {
      connected: false,
      phone: undefined,
      stateData: {},
    });
    res.json(session);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Campaigns ──────────────────────────────────────────────────────────────────

router.get("/campaigns", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.getCampaigns(req.tenant!.id));
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/campaigns", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.createCampaign({ ...req.body, tenantId: req.tenant!.id, status: "PENDING" }));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.patch("/campaigns/:id", async (req: AuthRequest, res: Response) => {
  try {
    res.json(await storage.updateCampaign(req.params.id, req.body));
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

router.delete("/campaigns/:id", async (req: AuthRequest, res: Response) => {
  try {
    await storage.deleteCampaign(req.params.id);
    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/campaigns/:id/run", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant!.id;
    const camp = await storage.getCampaign(req.params.id);
    if (!camp) return res.status(404).json({ error: "Not found" });

    const customers = await storage.getCustomers(tenantId);
    const tasks = customers.length;
    const updated = await storage.updateCampaign(req.params.id, { status: "RUNNING", tasks });

    setTimeout(async () => {
      await storage.updateCampaign(req.params.id, { status: "COMPLETED", completed: tasks });
      await storage.updateTenant(tenantId, {
        messagesUsed: (req.tenant!.messagesUsed ?? 0) + tasks,
      } as any);
    }, 5000);

    res.json(updated);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
