import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { storage } from "./storage";
import { tenantMiddleware, jwtOnly, type AuthRequest } from "./middleware/tenant";
import { registerAdminRoutes } from "./admin-routes";
import { insertTenantSchema } from "@shared/schema";
import { z } from "zod";

function signToken(tenantId: string) {
  const secret = process.env.JWT_SECRET!;
  return jwt.sign({ tenantId }, secret, { expiresIn: "7d" });
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {

  // ── Admin ─────────────────────────────────────────────────────────────────
  registerAdminRoutes(app);

  // ── Auth ──────────────────────────────────────────────────────────────────

  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const schema = z.object({
        name: z.string().min(1),
        email: z.string().email(),
        password: z.string().min(6, "Password must be at least 6 characters"),
      });
      const body = schema.parse(req.body);

      const existing = await storage.getTenantByEmail(body.email);
      if (existing) {
        return res.status(409).json({ error: "Email already registered" });
      }

      const passwordHash = await bcrypt.hash(body.password, 10);
      const tenant = await storage.createTenant({
        name: body.name,
        email: body.email,
        passwordHash,
        plan: "PRO",
        status: "PENDING_PAYMENT",
      });

      // Create empty business profile
      await storage.upsertBusinessProfile({
        tenantId: tenant.id,
        profession: "",
        description: "",
      });

      const token = signToken(tenant.id);
      res.json({ token, tenant: sanitizeTenant(tenant) });
    } catch (e: any) {
      if (e instanceof z.ZodError) {
        return res.status(400).json({ error: e.errors[0].message });
      }
      res.status(400).json({ error: e.message });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const schema = z.object({
        email: z.string().email(),
        password: z.string().min(1),
      });
      const { email, password } = schema.parse(req.body);

      const tenant = await storage.getTenantByEmail(email);
      if (!tenant) {
        return res.status(401).json({ error: "Invalid email or password" });
      }
      if (tenant.status === "SUSPENDED") {
        return res.status(403).json({ error: "Account suspended" });
      }

      const valid = await bcrypt.compare(password, tenant.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      const token = signToken(tenant.id);
      res.json({ token, tenant: sanitizeTenant(tenant) });
    } catch (e: any) {
      if (e instanceof z.ZodError) {
        return res.status(400).json({ error: e.errors[0].message });
      }
      res.status(400).json({ error: e.message });
    }
  });

  app.get("/api/auth/me", jwtOnly(), async (req: AuthRequest, res: Response) => {
    res.json(sanitizeTenant(req.tenant!));
  });

  // Simulate payment activation (in production: Stripe webhook sets status to ACTIVE)
  app.post("/api/auth/activate", jwtOnly(), async (req: AuthRequest, res: Response) => {
    try {
      if (req.tenant!.status === "ACTIVE") {
        return res.json(sanitizeTenant(req.tenant!));
      }
      if (req.tenant!.status === "SUSPENDED") {
        return res.status(403).json({ error: "Account suspended. Please contact support." });
      }
      const updated = await storage.updateTenant(req.tenant!.id, { status: "ACTIVE" } as any);
      res.json(sanitizeTenant(updated));
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── Stats ─────────────────────────────────────────────────────────────────

  app.get("/api/stats", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.getStats(req.tenant!.id));
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── Tenant ────────────────────────────────────────────────────────────────

  // jwtOnly — PENDING_PAYMENT users must be able to read their tenant status
  app.get("/api/tenant", jwtOnly(), async (req: AuthRequest, res: Response) => {
    res.json(sanitizeTenant(req.tenant!));
  });

  app.patch("/api/tenant", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      const updated = await storage.updateTenant(req.tenant!.id, req.body);
      res.json(sanitizeTenant(updated));
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // ── Business Profile ──────────────────────────────────────────────────────

  app.get("/api/profile", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.getBusinessProfile(req.tenant!.id) ?? null);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put("/api/profile", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      const profile = await storage.upsertBusinessProfile({ ...req.body, tenantId: req.tenant!.id });
      res.json(profile);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // ── Products ──────────────────────────────────────────────────────────────

  app.get("/api/products", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.getProducts(req.tenant!.id));
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/products", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.createProduct({ ...req.body, tenantId: req.tenant!.id }));
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.patch("/api/products/:id", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.updateProduct(req.params.id, req.body));
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.delete("/api/products/:id", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      await storage.deleteProduct(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── Customers ─────────────────────────────────────────────────────────────

  app.get("/api/customers", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.getCustomers(req.tenant!.id));
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/customers", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.createCustomer({ ...req.body, tenantId: req.tenant!.id }));
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.patch("/api/customers/:id", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.updateCustomer(req.params.id, req.body));
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.delete("/api/customers/:id", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      await storage.deleteCustomer(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── Conversations ─────────────────────────────────────────────────────────

  app.get("/api/conversations", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.getConversations(req.tenant!.id));
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/conversations", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.createConversation({ ...req.body, tenantId: req.tenant!.id }));
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // ── Messages ──────────────────────────────────────────────────────────────

  app.get("/api/conversations/:id/messages", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.getMessages(req.params.id));
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post(
    "/api/conversations/:id/messages",
    tenantMiddleware({ checkLimit: true }),
    async (req: AuthRequest, res: Response) => {
      try {
        const msg = await storage.createMessage({ conversationId: req.params.id, ...req.body });
        // Increment messagesUsed
        await storage.updateTenant(req.tenant!.id, {
          messagesUsed: (req.tenant!.messagesUsed ?? 0) + 1,
        } as any);
        res.json(msg);
      } catch (e: any) {
        res.status(400).json({ error: e.message });
      }
    }
  );

  // ── WhatsApp Session ──────────────────────────────────────────────────────

  app.get("/api/session", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.getSession(req.tenant!.id) ?? null);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/session/connect", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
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

  app.post("/api/session/disconnect", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      const session = await storage.upsertSession(req.tenant!.id, { connected: false, phone: undefined, stateData: {} });
      res.json(session);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // ── Campaigns ─────────────────────────────────────────────────────────────

  app.get("/api/campaigns", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.getCampaigns(req.tenant!.id));
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/campaigns", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.createCampaign({ ...req.body, tenantId: req.tenant!.id, status: "PENDING" }));
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.patch("/api/campaigns/:id", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      res.json(await storage.updateCampaign(req.params.id, req.body));
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.delete("/api/campaigns/:id", tenantMiddleware(), async (req: AuthRequest, res: Response) => {
    try {
      await storage.deleteCampaign(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post(
    "/api/campaigns/:id/run",
    tenantMiddleware({ checkLimit: true }),
    async (req: AuthRequest, res: Response) => {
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
    }
  );

  return httpServer;
}

function sanitizeTenant(tenant: any) {
  const { passwordHash, ...safe } = tenant;
  return safe;
}
