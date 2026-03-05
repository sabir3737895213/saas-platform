import { Router, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { storage } from "../storage";
import { jwtOnly, type AuthRequest } from "../middleware/tenant";
import { z } from "zod";

const router = Router();

function signToken(tenantId: string) {
  return jwt.sign({ tenantId }, process.env.JWT_SECRET!, { expiresIn: "7d" });
}

function sanitizeTenant(tenant: any) {
  const { passwordHash, ...safe } = tenant;
  return safe;
}

// POST /api/auth/register
router.post("/register", async (req: Request, res: Response) => {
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

// POST /api/auth/login
router.post("/login", async (req: Request, res: Response) => {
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

// GET /api/auth/me — JWT-only, no payment check
router.get("/me", jwtOnly(), (req: AuthRequest, res: Response) => {
  res.json(sanitizeTenant(req.tenant!));
});

// POST /api/auth/activate — simulate Stripe payment completing
router.post("/activate", jwtOnly(), async (req: AuthRequest, res: Response) => {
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

export default router;
