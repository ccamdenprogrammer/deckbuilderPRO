// Tiny API helpers shared across route handlers.
import { NextResponse } from "next/server";
import { ZodError, type ZodTypeAny, type infer as ZodInfer } from "zod";
import { log } from "@/lib/log";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

/**
 * Parse JSON body and validate with a Zod schema. The generic is bound to the
 * schema so callers get the schema's *output* type — which means defaults and
 * transforms are reflected (e.g. `z.number().default(1)` is `number`, not
 * `number | undefined`).
 */
export async function parseJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<ZodInfer<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError("Invalid JSON body", 400);
  }
  try {
    return schema.parse(body);
  } catch (err) {
    if (err instanceof ZodError) {
      throw new ApiError("Validation failed", 400, { issues: err.flatten() });
    }
    throw err;
  }
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public extra?: Record<string, unknown>) {
    super(message);
  }
}

export async function handle(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (err) {
    if (err instanceof ApiError) {
      return fail(err.message, err.status, err.extra);
    }
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as Error)?.message ?? "Internal error";
    if (status >= 500) log.error("api.unhandled", { err, status });
    return fail(message, status);
  }
}
