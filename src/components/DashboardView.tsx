import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Package,
  Receipt,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHODS, type PaymentMethod } from '../types';
import { formatCurrency, formatShortDate } from '../utils/formatters';

type DateRangeFilter = 'today' | '7d' | '30d';

const PAYMENT_COLORS: Record<PaymentMethod, string> = {
  efectivo: '#10b981',
  transferencia: '#3b82f6',
  debito: '#8b5cf6',
  credito: '#f59e0b',
  qr: '#06b6d4',
};

export function DashboardView({ onGoToInventory }: { onGoToInventory: () => void }) {
  const { db, lowStockProducts, theme } = useApp();
  const [range, setRange] = useState<DateRangeFilter>('7d');

  const cutoffMs = useMemo(() => {
    const now = new Date();
    if (range === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return start.getTime();
    }
    const days = range === '7d' ? 7 : 30;
    return Date.now() - days * 24 * 60 * 60 * 1000;
  }, [range]);

  const filteredSales = useMemo(
    () =>
      db.sales.filter(
        (s) => s.status === 'completed' && new Date(s.createdAt).getTime() >= cutoffMs
      ),
    [db.sales, cutoffMs]
  );

  const filteredMovements = useMemo(
    () => db.stockMovements.filter((m) => new Date(m.createdAt).getTime() >= cutoffMs),
    [db.stockMovements, cutoffMs]
  );

  const totalRevenue = useMemo(
    () => filteredSales.reduce((sum, s) => sum + s.total, 0),
    [filteredSales]
  );

  const totalUnitsSold = useMemo(
    () =>
      filteredSales.reduce(
        (sum, s) => sum + s.items.reduce((isum, i) => isum + i.totalBaseUnits, 0),
        0
      ),
    [filteredSales]
  );

  const avgTicket = filteredSales.length > 0 ? totalRevenue / filteredSales.length : 0;

  // Chart 1: Sales by day
  const salesByDayData = useMemo(() => {
    const map = new Map<string, { day: string; total: number; ventas: number }>();
    const daysToShow = range === 'today' ? 1 : range === '7d' ? 7 : 14;
    for (let i = daysToShow - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      map.set(key, { day: formatShortDate(d.toISOString()), total: 0, ventas: 0 });
    }
    for (const s of filteredSales) {
      const key = s.createdAt.slice(0, 10);
      const existing = map.get(key);
      if (existing) {
        existing.total += s.total;
        existing.ventas += 1;
      } else {
        map.set(key, { day: formatShortDate(s.createdAt), total: s.total, ventas: 1 });
      }
    }
    return Array.from(map.values());
  }, [filteredSales, range]);

  // Chart 2: Sales by payment method
  const paymentMethodData = useMemo(() => {
    const totals: Record<PaymentMethod, number> = {
      efectivo: 0,
      transferencia: 0,
      debito: 0,
      credito: 0,
      qr: 0,
    };
    for (const s of filteredSales) {
      for (const p of s.payments) {
        totals[p.method] += p.amount;
      }
    }
    return PAYMENT_METHODS.map((m) => ({
      method: m.id,
      name: m.shortLabel,
      total: totals[m.id],
    }));
  }, [filteredSales]);

  // Chart 3: Stock movements by product (Ingresos vs Salidas)
  const stockMovementsData = useMemo(() => {
    const map = new Map<string, { code: string; ingresos: number; salidas: number }>();
    for (const p of db.products) {
      map.set(p.code, { code: p.code, ingresos: 0, salidas: 0 });
    }
    for (const m of filteredMovements) {
      const entry = map.get(m.productCode) ?? { code: m.productCode, ingresos: 0, salidas: 0 };
      if (m.quantityDelta > 0) entry.ingresos += m.quantityDelta;
      else entry.salidas += Math.abs(m.quantityDelta);
      map.set(m.productCode, entry);
    }
    return Array.from(map.values());
  }, [db.products, filteredMovements]);

  // Top 5 products & combos
  const top5Items = useMemo(() => {
    const map = new Map<
      string,
      { key: string; code: string; name: string; type: 'product' | 'combo'; revenue: number; qty: number }
    >();
    for (const s of filteredSales) {
      for (const item of s.items) {
        const key = `${item.itemType}-${item.code}`;
        const existing = map.get(key) ?? {
          key,
          code: item.code,
          name: item.name,
          type: item.itemType,
          revenue: 0,
          qty: 0,
        };
        existing.revenue += item.subtotal;
        existing.qty += item.itemType === 'combo' ? item.quantity : item.totalBaseUnits;
        map.set(key, existing);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [filteredSales]);

  const axisColor = theme === 'dark' ? '#94a3b8' : '#64748b';
  const gridColor = theme === 'dark' ? '#1e293b' : '#e2e8f0';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
    borderColor: theme === 'dark' ? '#334155' : '#e2e8f0',
    borderRadius: '12px',
    fontSize: '12px',
    color: theme === 'dark' ? '#f8fafc' : '#0f172a',
  };

  return (
    <div className="space-y-6">
      {/* Header & Date Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Dashboard Analítico — Supervisor
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Métricas de ventas, recaudación por medio de pago, stock y productos destacados.
          </p>
        </div>

        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'today', label: 'Hoy' },
              { id: '7d', label: 'Últimos 7 días' },
              { id: '30d', label: 'Mes (30 días)' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setRange(f.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                range === f.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              Total Vendido
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {formatCurrency(totalRevenue)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Ticket promedio: {formatCurrency(avgTicket)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              Cantidad de Ventas
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
              <Receipt className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {filteredSales.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">Comprobantes completados</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              Unidades Despachadas
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-500">
              <Package className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {totalUnitsSold} u.
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Incluye unidades, cajas y combos
          </div>
        </div>

        <button
          type="button"
          onClick={onGoToInventory}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${
            lowStockProducts.length > 0
              ? 'border-rose-500/40 bg-rose-500/10 hover:border-rose-500'
              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-rose-600 dark:text-rose-400">
              Alertas de Stock Bajo
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/20 text-rose-500">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {lowStockProducts.length}
          </div>
          <div className="mt-1 truncate text-xs text-rose-600 dark:text-rose-300">
            {lowStockProducts.length > 0
              ? lowStockProducts.map((p) => `${p.code} (${p.stockUnits}u)`).join(', ')
              : 'Todo el stock sobre mínimo'}
          </div>
        </button>
      </div>

      {/* Charts Row 1: Sales by Day & Sales by Payment Method */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <BarChart3 className="h-4 w-4 text-amber-500" />
            Ventas por Día ($)
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesByDayData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="day" stroke={axisColor} fontSize={11} />
                <YAxis
                  stroke={axisColor}
                  fontSize={11}
                  tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [formatCurrency(Number(value ?? 0)), 'Facturación']}
                />
                <Bar dataKey="total" fill="#f59e0b" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <BarChart3 className="h-4 w-4 text-emerald-500" />
            Recaudación por Medio de Pago ($)
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paymentMethodData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="name" stroke={axisColor} fontSize={11} />
                <YAxis
                  stroke={axisColor}
                  fontSize={11}
                  tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [formatCurrency(Number(value ?? 0)), 'Total']}
                />
                <Bar dataKey="total" radius={[8, 8, 0, 0]}>
                  {paymentMethodData.map((entry) => (
                    <Cell key={entry.method} fill={PAYMENT_COLORS[entry.method]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Stock Movements & Top 5 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-bold text-slate-900 dark:text-white">
            Movimientos de Stock (Unidades Base)
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stockMovementsData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="code" stroke={axisColor} fontSize={11} />
                <YAxis stroke={axisColor} fontSize={11} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="ingresos" name="Ingresos / Dev." fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="salidas" name="Salidas / Ventas" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Trophy className="h-4 w-4 text-amber-500" />
            Top 5 Productos y Combos Más Vendidos
          </h3>
          {top5Items.length === 0 ? (
            <p className="py-16 text-center text-xs text-slate-400">
              No hay ventas en el período seleccionado.
            </p>
          ) : (
            <div className="space-y-3">
              {top5Items.map((item, index) => {
                const maxRev = top5Items[0]?.revenue || 1;
                const pct = Math.max(8, Math.round((item.revenue / maxRev) * 100));
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-bold text-amber-600 dark:text-amber-400">
                          {index + 1}
                        </span>
                        <span className="font-mono font-bold text-slate-500">{item.code}</span>
                        <span className="truncate font-semibold text-slate-900 dark:text-white">
                          {item.name}
                        </span>
                      </div>
                      <div className="ml-2 shrink-0 text-right">
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(item.revenue)}
                        </span>
                        <span className="ml-1.5 text-[11px] text-slate-400">
                          ({item.qty} {item.type === 'combo' ? 'combos' : 'u.'})
                        </span>
                      </div>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          item.type === 'combo' ? 'bg-amber-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
