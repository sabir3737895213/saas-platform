import { Router, type Request, type Response } from "express";

const router = Router();

// POST /api/webhooks/stripe
// Body is raw Buffer (express.raw middleware applied in index.ts before express.json)
// In production: verify Stripe-Signature header using stripe.webhooks.constructEvent(rawBody, sig, secret)
router.post("/stripe", (req: Request, res: Response) => {
  const sig = req.headers["stripe-signature"];

  if (!sig) {
    return res.status(400).json({ error: "Missing Stripe-Signature header" });
  }

  // TODO: Replace with real Stripe verification:
  // const event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  // switch (event.type) {
  //   case "checkout.session.completed":
  //     const session = event.data.object;
  //     const tenantId = session.metadata.tenantId;
  //     await storage.updateTenant(tenantId, { status: "ACTIVE" });
  //     break;
  //   case "customer.subscription.deleted":
  //     await storage.updateTenant(tenantId, { status: "SUSPENDED" });
  //     break;
  // }

  res.json({ received: true });
});

export default router;
