import type { AuditAction, PaymentMethod, ProductCategory, StockMovementType } from '../types';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
  }).format(d);
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  const map: Record<PaymentMethod, string> = {
    efectivo: 'Efectivo',
    transferencia: 'Transferencia',
    debito: 'Tarjeta de Débito',
    credito: 'Tarjeta de Crédito',
    qr: 'QR (Mercado Pago)',
  };
  return map[method];
}

export function getCategoryColor(category: ProductCategory): string {
  const map: Record<ProductCategory, string> = {
    Tortas: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
    Cañas: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
    Petardos: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30',
    Bengalas: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30',
    Infantiles: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30',
  };
  return map[category];
}

export function getStockMovementLabel(type: StockMovementType): string {
  const map: Record<StockMovementType, string> = {
    sale: 'Venta',
    void_return: 'Devolución (Anulación)',
    restock: 'Reposición / Ingreso',
    adjustment: 'Ajuste Manual',
  };
  return map[type];
}

export function getAuditActionLabel(action: AuditAction): string {
  const map: Record<AuditAction, string> = {
    sale_created: 'Venta registrada',
    sale_voided: 'Venta anulada',
    discount_authorized: 'Descuento autorizado',
    surcharge_authorized: 'Recargo autorizado',
    item_void_authorized: 'Anulación de ítem autorizada',
    stock_restock: 'Reposición de stock',
    stock_adjustment: 'Ajuste de stock',
    product_created: 'Producto creado',
    product_updated: 'Producto editado',
    combo_created: 'Combo creado',
    combo_updated: 'Combo editado',
    cash_opened: 'Apertura de caja',
    cash_movement: 'Movimiento de caja',
    cash_closed: 'Cierre de caja',
    user_created: 'Usuario creado',
    user_updated: 'Usuario actualizado',
    login: 'Inicio de sesión',
  };
  return map[action];
}

export function generateId(_prefix?: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC 4122 v4 fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
