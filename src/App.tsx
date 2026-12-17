import { useEffect, useState, type ComponentType } from 'react';
import {
  BarChart3,
  ClipboardList,
  Database,
  Flame,
  HardDrive,
  LogOut,
  Moon,
  Package,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Sun,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { AuditLogView } from './components/AuditLogView';
import { CashRegisterView } from './components/CashRegisterView';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { LoginScreen } from './components/LoginScreen';
import { PosView } from './components/PosView';
import { SalesHistoryView } from './components/SalesHistoryView';
import { SupervisorPinModal } from './components/SupervisorPinModal';
import { ToastContainer } from './components/ToastContainer';
import { UsersView } from './components/UsersView';
import { useApp } from './context/AppContext';

type NavTab =
  | 'pos'
  | 'inventory'
  | 'cash'
  | 'sales'
  | 'dashboard'
  | 'audit'
  | 'users';

interface NavItem {
  id: NavTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
  supervisorOnly?: boolean;
  badge?: number;
}

export function App() {
  const {
    currentUser,
    loading,
    realtimeConnected,
    storageMode,
    theme,
    toggleTheme,
    logout,
    activeCashSession,
    lowStockProducts,
  } = useApp();

  const [activeTab, setActiveTab] = useState<NavTab>('pos');

  const isSupervisor = currentUser?.role === 'supervisor';

  // Ensure Cajero never stays on a supervisor-only tab after switching user
  useEffect(() => {
    if (
      currentUser &&
      currentUser.role === 'cajero' &&
      (activeTab === 'dashboard' || activeTab === 'audit' || activeTab === 'users')
    ) {
      setActiveTab('pos');
    }
  }, [currentUser, activeTab]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex items-center gap-3">
          <Flame className="h-6 w-6 animate-pulse text-amber-500" />
          <span className="text-sm font-semibold">Cargando PiroPOS...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginScreen />
        <ToastContainer />
      </>
    );
  }

  const allNavItems: NavItem[] = [
    { id: 'pos', label: 'Punto de Venta', icon: ShoppingCart },
    {
      id: 'inventory',
      label: isSupervisor ? 'Stock y Combos' : 'Consultar Stock',
      icon: Package,
      badge: lowStockProducts.length > 0 ? lowStockProducts.length : undefined,
    },
    { id: 'cash', label: 'Caja Diaria', icon: Wallet },
    { id: 'sales', label: 'Ventas', icon: Receipt },
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3, supervisorOnly: true },
    { id: 'audit', label: 'Auditoría', icon: ClipboardList, supervisorOnly: true },
    { id: 'users', label: 'Usuarios', icon: Users, supervisorOnly: true },
  ];
  const navItems = allNavItems.filter((item) => !item.supervisorOnly || isSupervisor);

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* TOP BAR */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600 text-white shadow-md shadow-orange-500/20">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                  Piro<span className="text-amber-500">POS</span>
                </span>
                <span
                  className={`hidden items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-flex ${
                    activeCashSession
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      activeCashSession ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                  {activeCashSession ? 'Caja Abierta' : 'Caja Cerrada'}
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-500 dark:text-slate-400 md:block">
                Gestión de Pirotecnia y Control de Stock
              </p>
            </div>
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Storage indicator / Realtime Live Badge */}
            {storageMode === 'supabase' ? (
              <span
                title={
                  realtimeConnected
                    ? 'Conectado a Supabase Realtime — sincronización automática en vivo'
                    : 'Conectando a Supabase Realtime...'
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400"
              >
                <span className="relative flex h-2 w-2">
                  {realtimeConnected && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      realtimeConnected ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                </span>
                <Database className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {realtimeConnected ? 'En vivo' : 'Conectando...'}
                </span>
              </span>
            ) : (
              <span
                title="Modo Local Persistente (localStorage)"
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 lg:inline-flex dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
              >
                <HardDrive className="h-3.5 w-3.5 text-amber-500" />
                Modo Local
              </span>
            )}

            {/* Dark/Light Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar tema oscuro o claro"
              title={theme === 'dark' ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200/70 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-400 dark:hover:bg-slate-700"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4" />
                  <span className="hidden sm:inline">Claro</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" />
                  <span className="hidden sm:inline">Oscuro</span>
                </>
              )}
            </button>

            {/* User badge */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-950">
              {isSupervisor ? (
                <ShieldCheck className="h-4 w-4 text-amber-500" />
              ) : (
                <UserCheck className="h-4 w-4 text-sky-500" />
              )}
              <div className="hidden leading-tight sm:block">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {currentUser.fullName}
                </div>
                <div className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">
                  {currentUser.role}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void logout()}
              title="Cerrar sesión"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* NAVIGATION BAR */}
        <nav className="border-t border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="mx-auto flex max-w-[1600px] items-center gap-1 overflow-x-auto px-4 py-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/25'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                        active
                          ? 'bg-slate-950 text-amber-400'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* MAIN CONTENT */}
      <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-5">
        {activeTab === 'pos' && <PosView onGoToCashRegister={() => setActiveTab('cash')} />}
        {activeTab === 'inventory' && <InventoryView />}
        {activeTab === 'cash' && <CashRegisterView />}
        {activeTab === 'sales' && <SalesHistoryView />}
        {activeTab === 'dashboard' && isSupervisor && (
          <DashboardView onGoToInventory={() => setActiveTab('inventory')} />
        )}
        {activeTab === 'audit' && isSupervisor && <AuditLogView />}
        {activeTab === 'users' && isSupervisor && <UsersView />}
      </main>

      <SupervisorPinModal />
      <ToastContainer />
    </div>
  );
}

export default App;
