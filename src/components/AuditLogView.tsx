import { useMemo, useState } from 'react';
import { ClipboardList, Search, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AuditAction } from '../types';
import { formatDateTime, getAuditActionLabel } from '../utils/formatters';

export function AuditLogView() {
  const { db } = useApp();
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | AuditAction>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.auditLogs.filter((log) => {
      const actionOk = actionFilter === 'all' || log.action === actionFilter;
      const qOk =
        !q ||
        log.details.toLowerCase().includes(q) ||
        log.executedByName.toLowerCase().includes(q) ||
        (log.authorizedByName ?? '').toLowerCase().includes(q) ||
        (log.entityId ?? '').toLowerCase().includes(q);
      return actionOk && qOk;
    });
  }, [db.auditLogs, search, actionFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Registro de Auditoría (audit_logs)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Trazabilidad inmutable de ventas, descuentos/anulaciones autorizadas, stock y caja.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar usuario, ticket o detalle..."
              className="w-56 rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as 'all' | AuditAction)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="all">Todas las acciones ({db.auditLogs.length})</option>
            <option value="sale_created">Ventas registradas</option>
            <option value="sale_voided">Ventas anuladas</option>
            <option value="discount_authorized">Descuentos autorizados</option>
            <option value="surcharge_authorized">Recargos autorizados</option>
            <option value="item_void_authorized">Ítems anulados en carrito</option>
            <option value="stock_restock">Reposiciones de stock</option>
            <option value="stock_adjustment">Ajustes de stock</option>
            <option value="cash_opened">Aperturas de caja</option>
            <option value="cash_movement">Movimientos de caja</option>
            <option value="cash_closed">Cierres de caja</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Fecha y Hora Exacta</th>
              <th className="px-4 py-3">Acción</th>
              <th className="px-4 py-3">Ejecutó</th>
              <th className="px-4 py-3">Autorizó (PIN)</th>
              <th className="px-4 py-3">Detalle de Operación</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-500 dark:text-slate-400">
                  {formatDateTime(log.createdAt)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-lg px-2 py-0.5 font-bold ${
                      log.action.includes('void')
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : log.action.includes('authorized')
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : log.action.includes('sale')
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {getAuditActionLabel(log.action)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {log.executedByName}
                  </div>
                  <div className="text-[10px] uppercase text-slate-400">
                    {log.executedByRole}
                  </div>
                </td>
                <td className="px-4 py-3">
                  {log.authorizedByName ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 font-bold text-amber-600 dark:text-amber-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {log.authorizedByName}
                    </span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{log.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
