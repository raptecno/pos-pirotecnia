import React, { useState } from 'react';
import {
  Database,
  Flame,
  HardDrive,
  Lock,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export function LoginScreen() {
  const { login, quickDemoLogin, storageMode, theme, toggleTheme } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = login(username, password);
    if (!res.ok) {
      setError(res.error ?? 'Error al iniciar sesión');
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-slate-100 px-4 py-10 dark:bg-slate-950">
      {/* Subtle ambient glow */}
      <div className="pointer-events-none absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-amber-500/15 blur-3xl dark:bg-amber-500/10" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-rose-500/10 blur-3xl" />

      {/* Top right controls */}
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-600 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300">
          {storageMode === 'supabase' ? (
            <>
              <Database className="h-3.5 w-3.5 text-emerald-500" />
              Supabase Cloud
            </>
          ) : (
            <>
              <HardDrive className="h-3.5 w-3.5 text-amber-500" />
              Modo Local Persistente
            </>
          )}
        </span>
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-amber-400 dark:hover:bg-slate-800"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="relative z-10 w-full max-w-md">
        {/* Brand header */}
        <div className="mb-7 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600 text-white shadow-xl shadow-orange-500/25">
            <Flame className="h-9 w-9" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Piro<span className="text-amber-500">POS</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Punto de Venta, Stock y Caja para Pirotecnia
          </p>
        </div>

        {/* Main Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900/95">
          {/* Quick Demo Access */}
          <div className="mb-6">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Acceso rápido Demo
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => quickDemoLogin('supervisor')}
                className="group flex flex-col items-start rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-left transition hover:border-amber-500 hover:bg-amber-500/20"
              >
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shadow-sm">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Supervisor
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Control total · PIN 1234
                </span>
              </button>

              <button
                type="button"
                onClick={() => quickDemoLogin('cajero')}
                className="group flex flex-col items-start rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-left transition hover:border-sky-500 hover:bg-sky-500/20"
              >
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500 text-white shadow-sm">
                  <UserCheck className="h-5 w-5" />
                </div>
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Cajero
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Ventas y caja diaria
                </span>
              </button>
            </div>
          </div>

          <div className="relative my-5 flex items-center">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="mx-3 shrink-0 text-xs font-medium text-slate-400">
              o ingresá con credenciales
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Usuario
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError(null);
                  }}
                  placeholder="supervisor o cajero"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="••••"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:bg-slate-950"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:from-amber-400 hover:to-orange-400"
            >
              Ingresar al Sistema
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
            Credenciales demo: <code className="font-mono">supervisor / 1234</code> ·{' '}
            <code className="font-mono">cajero / 1234</code>
          </p>
        </div>
      </div>
    </div>
  );
}
