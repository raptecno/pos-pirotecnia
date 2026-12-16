import { useMemo, useState } from 'react';
import {
  Ban,
  Download,
  Eye,
  MessageCircle,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Sale } from '../types';
import { formatCurrency, formatDateTime, getPaymentMethodLabel } from '../utils/formatters';
import { buildWhatsAppShareUrl, generateSaleTicketPdf } from '../utils/pdfTicket';

export function SalesHistoryView() {
  const { db, currentUser, voidSale, requestSupervisorAuth, notify } = useApp();
  const isSupervisor = currentUser?.role === 'supervisor';

  const [search, setSearch] = useState('');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [voidModalSale, setVoidModalSale] = useState<Sale | null>(null);
  const [voidReason, setVoidReason] = useState('');

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.sales.filter((s) => {
      if (!q) return true;
      return (
        s.ticketNumber.toLowerCase().includes(q) ||
        s.cashierName.toLowerCase().includes(q) ||
        (s.customerName ?? '').toLowerCase().includes(q)
      );
    });
  }, [db.sales, search]);

  const handleConfirmVoid = async () => {
    if (!voidModalSale || !currentUser) return;
    if (!voidReason.trim()) {
      notify('error', 'Debes escribir el motivo de la anulación.');
      return;
    }

    let approver = isSupervisor ? currentUser : null;
    if (!isSupervisor) {
      const sup = await requestSupervisorAuth(
        `Anular Venta ${voidModalSale.ticketNumber}`,
        `El cajero solicita anular la venta ${voidModalSale.ticketNumber} por ${formatCurrency(voidModalSale.total)}. Esto devolverá automáticamente los productos al stock.`
      );
      if (!sup) return;
      approver = sup;
    }

    if (!approver) return;
    const res = voidSale(voidModalSale.id, voidReason, approver);
    if (!res.ok) {
      notify('error', res.error ?? 'Error al anular venta');
      return;
    }
    setVoidModalSale(null);
    setVoidReason('');
    setSelectedSale(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Historial de Ventas y Comprobantes
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Reimprimí tickets en PDF, compartí por WhatsApp o gestioná anulaciones auditadas.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar ticket, cajero o cliente..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Ticket</th>
              <th className="px-4 py-3">Fecha y Hora</th>
              <th className="px-4 py-3">Cajero / Cliente</th>
              <th className="px-4 py-3">Medios de Pago</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-center">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredSales.map((sale) => (
              <tr key={sale.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3 font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                  {sale.ticketNumber}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                  {formatDateTime(sale.createdAt)}
                </td>
                <td className="px-4 py-3 text-xs">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {sale.cashierName}
                  </div>
                  {sale.customerName && (
                    <div className="text-slate-400">Cliente: {sale.customerName}</div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {sale.payments.map((p) => (
                      <span
                        key={p.id}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {getPaymentMethodLabel(p.method)}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-extrabold text-slate-900 dark:text-white">
                  <span className={sale.status === 'voided' ? 'line-through opacity-50' : ''}>
                    {formatCurrency(sale.total)}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      sale.status === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {sale.status === 'completed' ? 'Completada' : 'Anulada'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedSale(sale)}
                      title="Ver detalle"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => generateSaleTicketPdf(sale)}
                      title="Descargar Ticket PDF"
                      className="rounded-lg bg-amber-500/15 p-1.5 text-amber-600 hover:bg-amber-500/25 dark:text-amber-400"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <a
                      href={buildWhatsAppShareUrl(sale)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Enviar por WhatsApp"
                      className="rounded-lg bg-emerald-500/15 p-1.5 text-emerald-600 hover:bg-emerald-500/25 dark:text-emerald-400"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </a>
                    {sale.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidModalSale(sale);
                          setVoidReason('');
                        }}
                        title={
                          isSupervisor
                            ? 'Anular venta'
                            : 'Anular venta (requiere PIN de Supervisor)'
                        }
                        className="rounded-lg bg-rose-500/15 p-1.5 text-rose-600 hover:bg-rose-500/25 dark:text-rose-400"
                      >
                        <Ban className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* SALE DETAIL MODAL */}
      {selectedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Detalle de Venta {selectedSale.ticketNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  {formatDateTime(selectedSale.createdAt)} · Cajero: {selectedSale.cashierName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSale(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedSale.status === 'voided' && (
              <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400">
                <strong>VENTA ANULADA</strong> por {selectedSale.voidedByName} — Motivo:{' '}
                {selectedSale.voidReason}
              </div>
            )}

            <div className="space-y-2 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-950">
              {selectedSale.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                      {item.code}
                    </span>{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.name}
                    </span>
                    <div className="text-[11px] text-slate-400">
                      {item.quantity}x{' '}
                      {item.saleMode === 'combo'
                        ? 'Combo'
                        : item.saleMode === 'box'
                          ? `Caja (${item.unitsPerBox}u)`
                          : 'Unidad'}{' '}
                      · Descontó {item.totalBaseUnits} u. base
                    </div>
                  </div>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatCurrency(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-1 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatCurrency(selectedSale.subtotal)}</span>
              </div>
              {selectedSale.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-500">
                  <span>Descuento</span>
                  <span>-{formatCurrency(selectedSale.discountAmount)}</span>
                </div>
              )}
              {selectedSale.surchargeAmount > 0 && (
                <div className="flex justify-between text-amber-500">
                  <span>Recargo</span>
                  <span>+{formatCurrency(selectedSale.surchargeAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900 dark:border-slate-800 dark:text-white">
                <span>Total</span>
                <span>{formatCurrency(selectedSale.total)}</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => generateSaleTicketPdf(selectedSale)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </button>
              <a
                href={buildWhatsAppShareUrl(selectedSale)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {/* VOID SALE MODAL */}
      {voidModalSale && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Anular Venta {voidModalSale.ticketNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Total: {formatCurrency(voidModalSale.total)} · Se devolverá el stock base.
                </p>
              </div>
            </div>

            {!isSupervisor && (
              <p className="mb-3 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                Al confirmar, un Supervisor deberá ingresar su PIN para autorizar esta anulación.
              </p>
            )}

            <label className="mb-1 block text-xs font-bold text-slate-500">
              Motivo de la anulación *
            </label>
            <input
              autoFocus
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Ej. Error de carga / devolución del cliente"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidModalSale(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmVoid()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
              >
                Confirmar Anulación
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
