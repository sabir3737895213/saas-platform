import { Router, type Request, type Response } from "express";
import Stripe from "stripe";
import { storage } from "../storage";

const router = Router();

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, { apiVersion: "2025-01-27.acacia" });
}

// POST /api/webhooks/stripe
// Body arrives as raw Buffer (express.raw applied in index.ts before express.json)
router.post("/stripe", async (req: Request, res: Response) => {
  const sig = req.headers["stripe-signature"] as string | undefined;

  if (!sig) {
    return res.status(400).send("Webhook Error: Missing Stripe-Signature header");
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("STRIPE_WEBHOOK_SECRET is not set");
    return res.status(500).send("Webhook Error: Server misconfiguration");
  }

  let event: Stripe.Event;

  try {
    const stripe = getStripe();
    // req.body is a raw Buffer because index.ts mounts this router with express.raw()
    event = stripe.webhooks.constructEvent(req.body as Buffer, sig, webhookSecret);
  } catch (err: any) {
    console.error("⚠️  Webhook signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {

      // ── Payment completed → activate tenant ──────────────────────────────────
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const tenantId = session.metadata?.tenantId;
        const planType = session.metadata?.planType as "PRO" | "BUSINESS" | undefined;

        if (!tenantId) {
          console.warn("checkout.session.completed — no tenantId in metadata, skipping");
          break;
        }

        await storage.updateTenant(tenantId, {
          status: "ACTIVE",
          ...(planType ? { plan: planType } : {}),
        } as any);

        console.log(`✅ Tenant ${tenantId} activated. Plan: ${planType ?? "unchanged"}`);
        break;
      }

      // ── Subscription cancelled → suspend tenant ──────────────────────────────
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const tenantId = subscription.metadata?.tenantId;

        if (!tenantId) {
          console.warn("customer.subscription.deleted — no tenantId in metadata, skipping");
          break;
        }

        await storage.updateTenant(tenantId, { status: "SUSPENDED" } as any);
        console.log(`🚫 Tenant ${tenantId} suspended — subscription cancelled`);
        break;
      }

      // ── Invoice paid → keep tenant active (renewal) ──────────────────────────
      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const tenantId = invoice.subscription_details?.metadata?.tenantId;

        if (tenantId) {
          await storage.updateTenant(tenantId, { status: "ACTIVE" } as any);
          console.log(`🔄 Tenant ${tenantId} subscription renewed`);
        }
        break;
      }

      // ── Invoice payment failed → warn (do not suspend yet) ───────────────────
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const tenantId = invoice.subscription_details?.metadata?.tenantId;
        if (tenantId) {
          console.warn(`⚠️  Invoice payment failed for tenant ${tenantId}`);
        }
        break;
      }

      default:
        break;
    }
  } catch (err: any) {
    console.error(`Error processing Stripe event ${event.type}:`, err.message);
    return res.status(500).send("Internal error processing webhook");
  }

  res.status(200).send();
});

export default router;
