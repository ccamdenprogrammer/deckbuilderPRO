import { handle, ok } from "@/lib/api";
import { clearSession } from "@/lib/auth";

export async function POST() {
  return handle(async () => {
    clearSession();
    return ok({ ok: true });
  });
}
