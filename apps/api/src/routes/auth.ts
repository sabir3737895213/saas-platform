import { Router, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { storage } from "@whatsdash/database";
import { jwtOnly, type AuthRequest } from "../middleware/tenant.js";
import { z } from "zod";

const router = Router();

function signToken(tenantId: string) {
  return jwt.sign({ tenantId }, process.env.JWT_SECRET!, { expiresIn: "7d" });
}

function sanitize(tenant: any) {
  const { passwordHash, ...safe } = tenant;
  return safe;
}

router.post("/register", async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().min(1),
      email: z.string().email(),
      phone: z.string()
        .trim()
        .regex(/^\+?[\d\s\-().]+$/, "Phone must contain only digits, +, spaces, or dashes")
        .refine(v => v.replace(/\D/g, "").length >= 8, "Phone must contain at least 8 digits"),
      password: z.string().min(8, "Password must be at least 8 characters"),
    });
    const body = schema.parse(req.body);

    const existing = await storage.getTenantByEmail(body.email);
    if (existing) return res.status(409).json({ error: "Email already registered" });

    const passwordHash = await bcrypt.hash(body.password, 10);
    const tenant = await storage.createTenant({
      name: body.name,
      email: body.email,
      phone: body.phone,
      passwordHash,
      plan: "PRO",
      status: "ACTIVE",
      paymentVerified: false,
      tokensUsed: 0,
      messagesUsed: 0,
    });
    await storage.upsertBusinessProfile({ tenantId: tenant.id, profession: "", description: "" });

    res.json({ token: signToken(tenant.id), tenant: sanitize(tenant) });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(400).json({ error: e.message });
  }
});

router.post("/login", async (req: Request, res: Response) => {
  try {
    const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
    const { email, password } = schema.parse(req.body);

    const tenant = await storage.getTenantByEmail(email);
    if (!tenant) return res.status(401).json({ error: "Invalid email or password" });
    if (tenant.status === "SUSPENDED") return res.status(403).json({ error: "Account suspended" });

    const valid = await bcrypt.compare(password, tenant.passwordHash);
    if (!valid) return res.status(401).json({ error: "Invalid email or password" });

    res.json({ token: signToken(tenant.id), tenant: sanitize(tenant) });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(400).json({ error: e.message });
  }
});

router.get("/me", jwtOnly(), (req: AuthRequest, res: Response) => {
  res.json(sanitize(req.tenant!));
});

// Simulate payment verification (sets paymentVerified = true and applies plan)
router.post("/activate", jwtOnly(), async (req: AuthRequest, res: Response) => {
  try {
    if (req.tenant!.status === "SUSPENDED")
      return res.status(403).json({ error: "Account suspended. Please contact support." });
    const { plan } = z.object({
      plan: z.enum(["PRO", "BUSINESS"]).optional(),
    }).parse(req.body);
    const updates: Record<string, unknown> = { paymentVerified: true };
    if (plan) updates.plan = plan;
    const updated = await storage.updateTenant(req.tenant!.id, updates as any);
    res.json(sanitize(updated));
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

export default router;
