import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2">
      {toasts.map((t) => {
        const styles =
          t.type === 'success'
            ? 'border-emerald-500/40 bg-emerald-950/95 text-emerald-100'
            : t.type === 'error'
              ? 'border-rose-500/40 bg-rose-950/95 text-rose-100'
              : t.type === 'warning'
                ? 'border-amber-500/40 bg-amber-950/95 text-amber-100'
                : 'border-sky-500/40 bg-slate-900/95 text-slate-100';

        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'error'
              ? XCircle
              : t.type === 'warning'
                ? AlertTriangle
                : Info;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-xl backdrop-blur ${styles}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
