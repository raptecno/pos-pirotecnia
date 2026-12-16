import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  DoorClosed,
  DoorOpen,
  History,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { computeSessionPaymentBreakdown } from '../services/dataService';
import { PAYMENT_METHODS, type PaymentMethod } from '../types';
import { formatCurrency, formatDateTime, getPaymentMethodLabel } from '../utils/formatters';

export function CashRegisterView() {
  const {
    db,
    activeCashSession,
    openCashSession,
    addCashMovement,
    closeCashSession,
    notify,
  } = useApp();

  // Open session form
  const [openingCash, setOpeningCash] = useState('50000');

  // Movement form
  const [movType, setMovType] = useState<'income' | 'expense'>('expense');
  const [movMethod, setMovMethod] = useState<PaymentMethod>('efectivo');
  const [movAmount, setMovAmount] = useState('');
  const [movReason, setMovReason] = useState('');

  // Close session modal
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [countedCashInput, setCountedCashInput] = useState('');
  const [closingNotes, setClosingNotes] = useState('');

  const breakdown = useMemo(() => {
    if (!activeCashSession) return null;
    return computeSessionPaymentBreakdown(activeCashSession, db.sales, db.cashMovements);
  }, [activeCashSession, db.sales, db.cashMovements]);

  const activeSessionMovements = useMemo(() => {
    if (!activeCashSession) return [];
    return db.cashMovements.filter((m) => m.sessionId === activeCashSession.id);
  }, [activeCashSession, db.cashMovements]);

  const closedSessions = useMemo(
    () => db.cashSessions.filter((s) => s.status === 'closed'),
    [db.cashSessions]
  );

  const handleOpenSession = (e: React.FormEvent) => {
    e.preventDefault();
    const res = openCashSession(Math.max(0, Number(openingCash) || 0));
    if (!res.ok) notify('error', res.error ?? 'No se pudo abrir la caja');
  };

  const handleAddMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addCashMovement({
      type: movType,
      paymentMethod: movMethod,
      amount: Number(movAmount) || 0,
      reason: movReason,
    });
    if (!res.ok) {
      notify('error', res.error ?? 'Error al registrar movimiento');
      return;
    }
    setMovAmount('');
    setMovReason('');
  };

  const handleCloseSession = (e: React.FormEvent) => {
    e.preventDefault();
    const res = closeCashSession(Math.max(0, Number(countedCashInput) || 0), closingNotes);
    if (!res.ok) {
      notify('error', res.error ?? 'Error al cerrar caja');
      return;
    }
    setCloseModalOpen(false);
    setClosingNotes('');
  };

  return (
    <div className="space-y-6">
      {!activeCashSession ? (
        <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5 flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
              <DoorOpen className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Apertura de Caja Diaria
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ingresá el fondo inicial en efectivo para iniciar el turno de ventas.
              </p>
            </div>
          </div>

          <form onSubmit={handleOpenSession} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
                Monto inicial en efectivo ($)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                required
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-lg font-extrabold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
            >
              <Wallet className="h-4 w-4" />
              Abrir Caja Ahora
            </button>
          </form>
        </div>
      ) : (
        breakdown && (
          <>
            {/* Active Session Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                      Caja Diaria Abierta
                    </h2>
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      {breakdown.salesCount} ventas en turno
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Abierta por <strong>{activeCashSession.openedByName}</strong> el{' '}
                    {formatDateTime(activeCashSession.openedAt)} · Fondo inicial:{' '}
                    <strong>{formatCurrency(activeCashSession.openingCash)}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCountedCashInput(String(Math.round(breakdown.expectedCash)));
                  setCloseModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-rose-500"
              >
                <DoorClosed className="h-4 w-4" />
                Cerrar Caja y Arqueo
              </button>
            </div>

            {/* Arqueo cards by payment method */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
                <div className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-400">
                  Efectivo Esperado en Caja
                </div>
                <div className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                  {formatCurrency(breakdown.expectedCash)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Ini {formatCurrency(activeCashSession.openingCash)} + Ventas{' '}
                  {formatCurrency(breakdown.byMethod.efectivo)}
                </div>
              </div>

              {PAYMENT_METHODS.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    {m.label}
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                    {formatCurrency(breakdown.byMethod[m.id])}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {m.id === 'efectivo'
                      ? `Ing: +${formatCurrency(breakdown.incomeCash)} / Egr: -${formatCurrency(
                          breakdown.expenseCash
                        )}`
                      : 'Cobros del turno'}
                  </div>
                </div>
              ))}
            </div>

            {/* Movements Form + List */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                  Registrar Ingreso / Egreso de Caja
                </h3>
                <form onSubmit={handleAddMovement} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMovType('income')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
                        movType === 'income'
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'border-slate-200 text-slate-500 dark:border-slate-700'
                      }`}
                    >
                      <ArrowUpCircle className="h-4 w-4" />
                      Ingreso
                    </button>
                    <button
                      type="button"
                      onClick={() => setMovType('expense')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
                        movType === 'expense'
                          ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'border-slate-200 text-slate-500 dark:border-slate-700'
                      }`}
                    >
                      <ArrowDownCircle className="h-4 w-4" />
                      Egreso
                    </button>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Medio
                    </label>
                    <select
                      value={movMethod}
                      onChange={(e) => setMovMethod(e.target.value as PaymentMethod)}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Monto ($) *
                    </label>
                    <input
                      required
                      type="number"
                      min={1}
                      value={movAmount}
                      onChange={(e) => setMovAmount(e.target.value)}
                      placeholder="Ej. 5000"
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Motivo obligatorio *
                    </label>
                    <input
                      required
                      value={movReason}
                      onChange={(e) => setMovReason(e.target.value)}
                      placeholder="Ej. Pago flete / compra bolsas / retiro cambio"
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                  >
                    Registrar Movimiento
                  </button>
                </form>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                  Movimientos Manuales del Turno ({activeSessionMovements.length})
                </h3>
                {activeSessionMovements.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Sin ingresos ni egresos manuales registrados en este turno.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeSessionMovements.map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                m.type === 'income'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {m.type === 'income' ? 'Ingreso' : 'Egreso'}
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              {getPaymentMethodLabel(m.paymentMethod)}
                            </span>
                            <span className="text-xs text-slate-400">
                              · {formatDateTime(m.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                            {m.reason}
                          </p>
                          <p className="text-[11px] text-slate-400">Por {m.userName}</p>
                        </div>
                        <span
                          className={`shrink-0 text-base font-extrabold ${
                            m.type === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-500'
                          }`}
                        >
                          {m.type === 'income' ? '+' : '-'}
                          {formatCurrency(m.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )
      )}

      {/* Closed sessions history */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <History className="h-4 w-4 text-amber-500" />
          Historial de Cierres de Caja ({closedSessions.length})
        </h3>
        {closedSessions.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Aún no hay cierres de caja registrados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Apertura / Cierre</th>
                  <th className="px-3 py-2.5">Responsable</th>
                  <th className="px-3 py-2.5 text-right">Inicial</th>
                  <th className="px-3 py-2.5 text-right">Esperado Efec.</th>
                  <th className="px-3 py-2.5 text-right">Contado Efec.</th>
                  <th className="px-3 py-2.5 text-right">Diferencia</th>
                  <th className="pl-3 py-2.5">Notas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {closedSessions.map((s) => {
                  const diff = s.differenceCash ?? 0;
                  return (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                        <div>{formatDateTime(s.openedAt)}</div>
                        <div className="text-[11px] text-slate-400">
                          {s.closedAt ? formatDateTime(s.closedAt) : '-'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                        {s.closedByName ?? s.openedByName}
                      </td>
                      <td className="px-3 py-2.5 text-right">{formatCurrency(s.openingCash)}</td>
                      <td className="px-3 py-2.5 text-right">
                        {formatCurrency(s.expectedCash ?? 0)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold">
                        {formatCurrency(s.countedCash ?? 0)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-extrabold">
                        <span
                          className={
                            diff === 0
                              ? 'text-emerald-500'
                              : diff > 0
                                ? 'text-sky-500'
                                : 'text-rose-500'
                          }
                        >
                          {diff === 0
                            ? 'Exacto'
                            : diff > 0
                              ? `+${formatCurrency(diff)}`
                              : formatCurrency(diff)}
                        </span>
                      </td>
                      <td className="pl-3 py-2.5 text-slate-500 dark:text-slate-400">
                        {s.notes ?? '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CLOSE SESSION MODAL */}
      {closeModalOpen && breakdown && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Cierre de Caja y Arqueo Final
              </h3>
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 space-y-1.5 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-950">
              <div className="font-bold uppercase text-slate-500">
                Resumen discriminado por medio de pago
              </div>
              {PAYMENT_METHODS.map((m) => (
                <div key={m.id} className="flex justify-between text-slate-700 dark:text-slate-300">
                  <span>{m.label}:</span>
                  <span className="font-bold">{formatCurrency(breakdown.byMethod[m.id])}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-amber-600 dark:border-slate-800 dark:text-amber-400">
                <span>Efectivo esperado en gaveta:</span>
                <span>{formatCurrency(breakdown.expectedCash)}</span>
              </div>
            </div>

            <form onSubmit={handleCloseSession} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">
                  Efectivo físico contado ($) *
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  value={countedCashInput}
                  onChange={(e) => setCountedCashInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-lg font-extrabold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                {countedCashInput !== '' && (
                  <p className="mt-1 text-xs font-bold">
                    Diferencia:{' '}
                    {(() => {
                      const diff = (Number(countedCashInput) || 0) - breakdown.expectedCash;
                      if (diff === 0)
                        return <span className="text-emerald-500">Exacto ($0)</span>;
                      if (diff > 0)
                        return (
                          <span className="text-sky-500">Sobrante +{formatCurrency(diff)}</span>
                        );
                      return (
                        <span className="text-rose-500">
                          Faltante {formatCurrency(diff)}
                        </span>
                      );
                    })()}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">
                  Observaciones del cierre (opcional)
                </label>
                <input
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="Ej. Turno noche cerrado sin novedades"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCloseModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-500"
                >
                  Confirmar Cierre
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
