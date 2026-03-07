import { Router, type Request, type Response, type NextFunction } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { storage } from "@whatsdash/database";

const router = Router();

function guard(req: Request, res: Response, next: NextFunction) {
  if (process.env.E2E_MODE !== "true") {
    return res.status(403).json({ error: "Forbidden" });
  }
  if (req.headers["x-test-secret"] !== process.env.E2E_TEST_SECRET) {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
}

router.use(guard);

router.post("/bootstrap", async (_req: Request, res: Response) => {
  try {
    const email = "e2e@test.com";
    let tenant = await storage.getTenantByEmail(email);
    if (!tenant) {
      const passwordHash = await bcrypt.hash("e2e-test-pass-x9z", 10);
      tenant = await storage.createTenant({
        name: "E2E Test Tenant",
        email,
        passwordHash,
        plan: "PRO",
        status: "ACTIVE",
        paymentVerified: false,
        tokensUsed: 0,
        messagesUsed: 0,
      });
    } else {
      tenant = await storage.updateTenant(tenant.id, {
        plan: "PRO",
        tokensUsed: 0,
        messagesUsed: 0,
        paymentVerified: false,
        status: "ACTIVE",
      });
    }
    const tenantJwt = jwt.sign(
      { tenantId: tenant.id },
      process.env.JWT_SECRET!,
      { expiresIn: "1h" }
    );
    res.json({ tenantId: tenant.id, email: tenant.email, tenantJwt });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/tenant/approve", async (req: Request, res: Response) => {
  try {
    const { tenantId } = req.body;
    if (!tenantId) return res.status(400).json({ error: "tenantId required" });
    await storage.updateTenant(tenantId, { paymentVerified: true });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/seed/devis", async (req: Request, res: Response) => {
  try {
    const { tenantId } = req.body;
    if (!tenantId) return res.status(400).json({ error: "tenantId required" });
    // No estimateNumber passed — storage generates it atomically via pg_advisory_xact_lock
    const created = await storage.createDevis({
      tenantId,
      title: "E2E Smoke Test Estimate",
      countryCode: "FR",
      currency: "EUR",
      language: "FR",
      vatRate: 20,
      items: [],
      globalAssumptions: [],
      clientQuestions: [],
      exclusions: [],
      status: "DRAFT",
      marginPct: 0,
    });
    res.json({ devisId: created.id, estimateNumber: created.estimateNumber });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/tenant/set-tokens", async (req: Request, res: Response) => {
  try {
    const { tenantId, tokensUsed } = req.body;
    if (!tenantId) return res.status(400).json({ error: "tenantId required" });
    await storage.updateTenant(tenantId, { tokensUsed });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
