import { Router, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { storage } from "@whatsdash/database";
import { jwtOnly, type AuthRequest } from "../middleware/tenant.js";
import { z } from "zod";
import { createStripeClient, getPriceId, isStripeConfigured } from "../lib/stripe-client.js";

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

// Direct activation — only allowed when Stripe is NOT configured (dev/test environments)
router.post("/activate", jwtOnly(), async (req: AuthRequest, res: Response) => {
  try {
    if (await isStripeConfigured()) {
      return res.status(403).json({
        error: "Direct activation is disabled. Use the Stripe checkout flow.",
        code: "USE_STRIPE_CHECKOUT",
      });
    }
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

// Create a real Stripe Checkout Session and return the hosted payment URL
router.post("/create-checkout-session", jwtOnly(), async (req: AuthRequest, res: Response) => {
  try {
    if (req.tenant!.status === "SUSPENDED")
      return res.status(403).json({ error: "Account suspended. Please contact support." });

    const { plan } = z.object({
      plan: z.enum(["PRO", "BUSINESS"]),
    }).parse(req.body);

    let stripe: any;
    let priceId: string;
    try {
      stripe = await createStripeClient();
    } catch {
      // Stripe key not configured at all — frontend will fall back to dev-mode activate
      return res.status(503).json({ error: "Stripe not configured", code: "STRIPE_NOT_CONFIGURED" });
    }
    try {
      priceId = getPriceId(plan);
    } catch (cfgErr: any) {
      // Stripe IS configured but price IDs are missing — this is an admin config error
      return res.status(503).json({ error: `Payment not ready: ${cfgErr.message}`, code: "PRICE_ID_MISSING" });
    }

    const appUrl = (process.env.APP_URL ?? "").replace(/\/$/, "") || `http://localhost:${process.env.PORT ?? 5000}`;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      metadata: { tenantId: req.tenant!.id, planType: plan },
      subscription_data: { metadata: { tenantId: req.tenant!.id, planType: plan } },
      customer_email: req.tenant!.email,
      success_url: `${appUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/checkout?plan=${plan}&cancelled=true`,
    });

    res.json({ url: session.url });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: e.message });
  }
});

router.post("/forgot-password", async (req: Request, res: Response) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);

    // Check Resend is reachable BEFORE any DB lookup.
    // Failing here reveals nothing about account existence — the check is unconditional.
    try {
      const { getResendApiKey, getResendFromEmail } = await import("../lib/resend-client.js");
      const settings = await storage.getAdminSettings();
      await getResendApiKey();
      await getResendFromEmail(settings?.resendFromEmail ?? null);
    } catch (configErr: any) {
      console.error("[ForgotPassword] Email service misconfigured:", configErr.message);
      return res.status(503).json({ error: "Email service is not configured. Please contact support." });
    }

    const tenant = await storage.getTenantByEmail(email);

    // Always return ok — anti-enumeration: never reveal whether email exists
    if (!tenant) return res.json({ ok: true });

    // Cooldown: skip if a code was issued within the last 2 minutes
    const existing = await storage.getLatestValidResetCode(tenant.id);
    if (existing) {
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
      if (existing.createdAt > twoMinutesAgo) return res.json({ ok: true });
    }

    // Invalidate all existing codes for this tenant
    await storage.invalidateResetCodesForTenant(tenant.id);

    // Generate 6-digit code, hash it
    const { randomInt } = await import("crypto");
    const plainCode = randomInt(100000, 1000000).toString();
    const codeHash = await bcrypt.hash(plainCode, 10);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await storage.createPasswordResetCode(tenant.id, codeHash, expiresAt);

    // Send email — Resend is confirmed reachable above; catch only transient delivery errors
    try {
      const { createResendClient, getResendFromEmail } = await import("../lib/resend-client.js");
      const settings = await storage.getAdminSettings();
      const fromEmail = await getResendFromEmail(settings?.resendFromEmail ?? null);
      const resend = await createResendClient();
      await resend.emails.send({
        from: fromEmail,
        to: tenant.email,
        subject: "Your WhatsDash password reset code",
        html: `
          <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
            <h2 style="color:#111;margin-bottom:8px">Password Reset</h2>
            <p style="color:#444">Your one-time reset code is:</p>
            <div style="font-size:36px;font-weight:bold;letter-spacing:10px;padding:20px;background:#f4f4f5;border-radius:8px;text-align:center;margin:16px 0">${plainCode}</div>
            <p style="color:#888;font-size:13px">This code expires in <strong>15 minutes</strong> and can only be used once.</p>
            <p style="color:#888;font-size:13px">If you did not request a password reset, you can safely ignore this email.</p>
          </div>
        `,
      });
    } catch (emailErr: any) {
      console.error("[ForgotPassword] Email send failed:", emailErr.message);
    }

    res.json({ ok: true });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: "An error occurred" });
  }
});

router.post("/reset-password", async (req: Request, res: Response) => {
  try {
    const body = z.object({
      email: z.string().email(),
      code: z.string().length(6, "Code must be 6 digits"),
      newPassword: z.string().min(8, "Password must be at least 8 characters"),
    }).parse(req.body);

    const tenant = await storage.getTenantByEmail(body.email);
    if (!tenant) return res.status(400).json({ error: "Invalid or expired reset code" });

    const resetCode = await storage.getLatestValidResetCode(tenant.id);
    if (!resetCode) return res.status(400).json({ error: "Invalid or expired reset code" });

    const valid = await bcrypt.compare(body.code, resetCode.codeHash);
    if (!valid) return res.status(400).json({ error: "Invalid or expired reset code" });

    // Mark used + invalidate remaining codes + update password
    await storage.markResetCodeUsed(resetCode.id);
    await storage.invalidateResetCodesForTenant(tenant.id);
    const passwordHash = await bcrypt.hash(body.newPassword, 10);
    await storage.updateTenant(tenant.id, { passwordHash });

    res.json({ ok: true });
  } catch (e: any) {
    if (e instanceof z.ZodError) return res.status(400).json({ error: e.errors[0].message });
    res.status(500).json({ error: "An error occurred" });
  }
});

export default router;
