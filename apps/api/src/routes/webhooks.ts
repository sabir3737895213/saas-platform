import { Router, type Request, type Response } from "express";
import Stripe from "stripe";
import { storage } from "@whatsdash/database";

const router = Router();

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, { apiVersion: "2025-01-27.acacia" });
}

router.post("/stripe", async (req: Request, res: Response) => {
  const sig = req.headers["stripe-signature"] as string | undefined;
  if (!sig) return res.status(400).send("Webhook Error: Missing Stripe-Signature header");

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("STRIPE_WEBHOOK_SECRET is not set");
    return res.status(500).send("Webhook Error: Server misconfiguration");
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(req.body as Buffer, sig, webhookSecret);
  } catch (err: any) {
    console.error("⚠️  Webhook signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const tenantId = session.metadata?.tenantId;
        const planType = session.metadata?.planType as "PRO" | "BUSINESS" | undefined;
        if (tenantId) {
          await storage.updateTenant(tenantId, { status: "ACTIVE", paymentVerified: true, ...(planType ? { plan: planType } : {}) } as any);
          console.log(`✅ Tenant ${tenantId} activated. Plan: ${planType ?? "unchanged"}`);
        }
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const tenantId = sub.metadata?.tenantId;
        if (tenantId) {
          await storage.updateTenant(tenantId, { status: "SUSPENDED" } as any);
          console.log(`🚫 Tenant ${tenantId} suspended`);
        }
        break;
      }
      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const tenantId = invoice.subscription_details?.metadata?.tenantId;
        if (tenantId) await storage.updateTenant(tenantId, { status: "ACTIVE" } as any);
        break;
      }
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const tenantId = invoice.subscription_details?.metadata?.tenantId;
        if (tenantId) {
          await storage.updateTenant(tenantId, { status: "SUSPENDED" } as any);
          console.warn(`⚠️  Invoice payment failed for tenant ${tenantId} — account suspended`);
        }
        break;
      }
    }
  } catch (err: any) {
    console.error(`Error processing ${event.type}:`, err.message);
    return res.status(500).send("Internal error");
  }

  res.status(200).send();
});

export default router;
