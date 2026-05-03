// Stripe webhook stub. In production this should verify the signature and
// update prisma.subscription status based on customer.subscription.* events.
import { fail, handle, ok } from "@/lib/api";

export async function POST() {
  return handle(async () => {
    if (!process.env.STRIPE_SECRET_KEY) {
      return fail("Stripe not configured", 501);
    }
    return ok({ received: true });
  });
}
