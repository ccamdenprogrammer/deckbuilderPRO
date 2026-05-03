// Stripe checkout-session stub.
// Returns 501 with instructions until STRIPE_SECRET_KEY + STRIPE_PRICE_ID are
// wired up. Keeping it as a stub means the UI flow is testable end-to-end and
// the upgrade path is just "set 2 env vars + drop in @stripe/stripe-node."

import { handle, ok, fail } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export async function POST() {
  return handle(async () => {
    await requireUser();
    if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_PRICE_ID) {
      return fail(
        "Stripe is not configured. Set STRIPE_SECRET_KEY and STRIPE_PRICE_ID, then add @stripe/stripe-node and call stripe.checkout.sessions.create here.",
        501
      );
    }
    // When Stripe is wired:
    //   const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    //   const session = await stripe.checkout.sessions.create({...});
    //   return ok({ url: session.url });
    return ok({ url: "/upgrade" });
  });
}
