"use client";

// Project-owned toast + confirm-dialog system.
//
// Replaces window.alert / window.confirm so we get:
//   - consistent styling with the rest of the app
//   - non-blocking toasts for success/info messages
//   - testable confirm flows (the dialog is a real DOM node, not a native popup)
//
// Usage anywhere inside <ToastProvider>:
//   const { toast, confirm } = useToast();
//   toast.success("Saved");
//   if (await confirm({ message: "Delete?" })) { ... }

import { createContext, useCallback, useContext, useState } from "react";

type ToastKind = "info" | "success" | "error" | "warning";

interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface ConfirmState extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

interface ToastApi {
  toast: {
    info: (message: string) => void;
    success: (message: string) => void;
    error: (message: string) => void;
    warning: (message: string) => void;
  };
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}

let nextId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const push = useCallback((kind: ToastKind, message: string) => {
    const id = nextId++;
    setToasts((cur) => [...cur, { id, kind, message }]);
    setTimeout(() => {
      setToasts((cur) => cur.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const api: ToastApi = {
    toast: {
      info: (m) => push("info", m),
      success: (m) => push("success", m),
      error: (m) => push("error", m),
      warning: (m) => push("warning", m)
    },
    confirm: (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setConfirmState({ ...options, resolve });
      })
  };

  function close(ok: boolean) {
    if (!confirmState) return;
    confirmState.resolve(ok);
    setConfirmState(null);
  }

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Toast stack */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-md border px-4 py-3 text-sm shadow-lg backdrop-blur ${kindClasses(t.kind)}`}
          >
            {t.message}
          </div>
        ))}
      </div>
      {/* Confirm dialog */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => close(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="card-panel max-w-md w-full"
            onClick={(e) => e.stopPropagation()}
          >
            {confirmState.title && (
              <h3 className="font-semibold text-lg mb-1">{confirmState.title}</h3>
            )}
            <p className="text-white/80">{confirmState.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => close(false)} className="btn-secondary">
                {confirmState.cancelLabel ?? "Cancel"}
              </button>
              <button
                onClick={() => close(true)}
                className={confirmState.destructive ? "btn-danger" : "btn-primary"}
                autoFocus
              >
                {confirmState.confirmLabel ?? (confirmState.destructive ? "Delete" : "Confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

function kindClasses(kind: ToastKind): string {
  switch (kind) {
    case "success":
      return "bg-emerald-500/10 border-emerald-500/40 text-emerald-100";
    case "error":
      return "bg-red-500/10 border-red-500/40 text-red-100";
    case "warning":
      return "bg-yellow-500/10 border-yellow-500/40 text-yellow-100";
    default:
      return "bg-white/10 border-white/20 text-white";
  }
}
