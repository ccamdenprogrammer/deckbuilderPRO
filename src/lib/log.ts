// Tiny structured-logging helper.
//
// Production: emits one JSON object per line, ready for Vercel's log
// aggregator (or any line-based collector).
// Development: emits a readable single-line form.
//
// Usage:
//   log.info("user.registered", { userId: u.id });
//   log.error("deck.generate.failed", { userId: u.id, err });
//
// The keys are intentionally dot-namespaced so a future move to a real
// observability platform doesn't require changing call sites.

type Level = "debug" | "info" | "warn" | "error";

const isProd = process.env.NODE_ENV === "production";

function emit(level: Level, event: string, fields: Record<string, unknown> = {}) {
  const base = {
    level,
    event,
    ts: new Date().toISOString(),
    ...fields
  };
  if ("err" in base && base.err instanceof Error) {
    base.err = {
      name: base.err.name,
      message: base.err.message,
      stack: base.err.stack
    } as unknown as Error;
  }

  const line = isProd
    ? JSON.stringify(base)
    : `[${level}] ${event} ${Object.keys(fields).length ? JSON.stringify(fields) : ""}`;

  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  debug: (event: string, fields?: Record<string, unknown>) => emit("debug", event, fields),
  info: (event: string, fields?: Record<string, unknown>) => emit("info", event, fields),
  warn: (event: string, fields?: Record<string, unknown>) => emit("warn", event, fields),
  error: (event: string, fields?: Record<string, unknown>) => emit("error", event, fields)
};
