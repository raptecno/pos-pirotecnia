import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function SupervisorPinModal() {
  const { pendingAuthRequest, submitSupervisorPin, cancelSupervisorAuth } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pendingAuthRequest) {
      setPin('');
      setError(null);
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [pendingAuthRequest]);

  if (!pendingAuthRequest) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitSupervisorPin(pin);
    if (!res.ok) {
      setError(res.error ?? 'PIN inválido');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-white p-6 shadow-2xl dark:bg-slate-900">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Autorización de Supervisor
              </h3>
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                {pendingAuthRequest.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={cancelSupervisorAuth}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 rounded-xl bg-slate-100 px-3.5 py-2.5 text-sm text-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
          {pendingAuthRequest.description}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              PIN o contraseña de Supervisor
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={inputRef}
                type="password"
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  setError(null);
                }}
                placeholder="Ingresá PIN de supervisor..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-base font-mono tracking-widest text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              PIN Demo de Supervisor: <code className="rounded bg-slate-200 px-1.5 py-0.5 font-mono font-bold text-slate-800 dark:bg-slate-800 dark:text-amber-400">1234</code>
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-sm font-medium text-rose-600 dark:text-rose-400">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={cancelSupervisorAuth}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
            >
              Autorizar Operación
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
