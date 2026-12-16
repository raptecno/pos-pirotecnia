import { createSeedDatabase } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  AppDatabase,
  AuditAction,
  AuditLog,
  CartItem,
  CashMovement,
  CashSession,
  Combo,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  SalePayment,
  StockMovement,
  UserProfile,
} from '../types';
import { generateId } from '../utils/formatters';

const STORAGE_KEY = 'piropos_db_v1';

export function getStorageMode(): 'supabase' | 'local' {
  return isSupabaseConfigured && supabase ? 'supabase' : 'local';
}

export function loadLocalDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDatabase;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.users)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to seed if corrupted
  }
  const seed = createSeedDatabase();
  saveLocalDatabase(seed);
  return seed;
}

export function saveLocalDatabase(db: AppDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function resetLocalDatabase(): AppDatabase {
  const seed = createSeedDatabase();
  saveLocalDatabase(seed);
  return seed;
}

/**
 * Carga la base completa: si Supabase está configurado, lee desde PostgreSQL;
 * de lo contrario utiliza el Modo Local Persistente (localStorage).
 */
export async function loadDatabase(): Promise<AppDatabase> {
  if (!isSupabaseConfigured || !supabase) {
    return loadLocalDatabase();
  }

  try {
    const [
      profilesRes,
      productsRes,
      combosRes,
      comboItemsRes,
      sessionsRes,
      cashMovRes,
      salesRes,
      saleItemsRes,
      salePayRes,
      stockMovRes,
      auditRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: true }),
      supabase.from('products').select('*').order('code', { ascending: true }),
      supabase.from('combos').select('*').order('code', { ascending: true }),
      supabase.from('combo_items').select('*'),
      supabase.from('cash_sessions').select('*').order('opened_at', { ascending: false }),
      supabase.from('cash_movements').select('*').order('created_at', { ascending: false }),
      supabase.from('sales').select('*').order('created_at', { ascending: false }),
      supabase.from('sale_items').select('*'),
      supabase.from('sale_payments').select('*'),
      supabase.from('stock_movements').select('*').order('created_at', { ascending: false }),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(500),
    ]);

    if (productsRes.error || profilesRes.error) {
      console.warn('Supabase error, usando fallback local:', productsRes.error ?? profilesRes.error);
      return loadLocalDatabase();
    }

    const users: UserProfile[] = (profilesRes.data ?? []).map((r) => ({
      id: r.id,
      username: r.username,
      fullName: r.full_name,
      role: r.role,
      password: r.password_hash ?? '1234',
      supervisorPin: r.supervisor_pin ?? undefined,
      active: r.active,
      createdAt: r.created_at,
    }));

    const products: Product[] = (productsRes.data ?? []).map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category,
      unitPrice: Number(r.unit_price),
      boxPrice: Number(r.box_price),
      unitsPerBox: Number(r.units_per_box),
      stockUnits: Number(r.stock_units),
      minStockUnits: Number(r.min_stock_units),
      active: r.active,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const comboItemsRows = comboItemsRes.data ?? [];
    const combos: Combo[] = (combosRes.data ?? []).map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description ?? '',
      promoPrice: Number(r.promo_price),
      items: comboItemsRows
        .filter((ci) => ci.combo_id === r.id)
        .map((ci) => ({
          productId: ci.product_id,
          quantityUnits: Number(ci.quantity_units),
        })),
      active: r.active,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const saleItemsRows = saleItemsRes.data ?? [];
    const salePayRows = salePayRes.data ?? [];

    const sales: Sale[] = (salesRes.data ?? []).map((r) => ({
      id: r.id,
      ticketNumber: r.ticket_number,
      sessionId: r.session_id ?? undefined,
      cashierId: r.cashier_id,
      cashierName: r.cashier_name,
      customerName: r.customer_name ?? undefined,
      customerPhone: r.customer_phone ?? undefined,
      subtotal: Number(r.subtotal),
      discountAmount: Number(r.discount_amount),
      surchargeAmount: Number(r.surcharge_amount),
      total: Number(r.total),
      authorizedById: r.authorized_by_id ?? undefined,
      authorizedByName: r.authorized_by_name ?? undefined,
      status: r.status,
      voidedAt: r.voided_at ?? undefined,
      voidedById: r.voided_by_id ?? undefined,
      voidedByName: r.voided_by_name ?? undefined,
      voidReason: r.void_reason ?? undefined,
      createdAt: r.created_at,
      items: saleItemsRows
        .filter((si) => si.sale_id === r.id)
        .map((si) => ({
          id: si.id,
          itemType: si.item_type,
          productId: si.product_id ?? undefined,
          comboId: si.combo_id ?? undefined,
          code: si.code,
          name: si.name,
          saleMode: si.sale_mode,
          quantity: Number(si.quantity),
          unitsPerBox: Number(si.units_per_box),
          totalBaseUnits: Number(si.total_base_units),
          unitPrice: Number(si.unit_price),
          subtotal: Number(si.subtotal),
        })),
      payments: salePayRows
        .filter((sp) => sp.sale_id === r.id)
        .map((sp) => ({
          id: sp.id,
          method: sp.payment_method,
          amount: Number(sp.amount),
        })),
    }));

    const cashSessions: CashSession[] = (sessionsRes.data ?? []).map((r) => ({
      id: r.id,
      openedById: r.opened_by,
      openedByName: r.opened_by_name,
      openedAt: r.opened_at,
      openingCash: Number(r.opening_cash),
      closedById: r.closed_by ?? undefined,
      closedByName: r.closed_by_name ?? undefined,
      closedAt: r.closed_at ?? undefined,
      status: r.status,
      countedCash: r.counted_cash !== null ? Number(r.counted_cash) : undefined,
      expectedCash: r.expected_cash !== null ? Number(r.expected_cash) : undefined,
      differenceCash: r.difference_cash !== null ? Number(r.difference_cash) : undefined,
      notes: r.notes ?? undefined,
    }));

    const cashMovements: CashMovement[] = (cashMovRes.data ?? []).map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      type: r.type,
      paymentMethod: r.payment_method,
      amount: Number(r.amount),
      reason: r.reason,
      userId: r.user_id,
      userName: r.user_name,
      createdAt: r.created_at,
    }));

    const stockMovements: StockMovement[] = (stockMovRes.data ?? []).map((r) => ({
      id: r.id,
      productId: r.product_id,
      productCode: r.product_code,
      productName: r.product_name,
      type: r.type,
      quantityDelta: Number(r.quantity_delta),
      previousStock: Number(r.previous_stock),
      newStock: Number(r.new_stock),
      reason: r.reason,
      referenceId: r.reference_id ?? undefined,
      userId: r.user_id,
      userName: r.user_name,
      createdAt: r.created_at,
    }));

    const auditLogs: AuditLog[] = (auditRes.data ?? []).map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      action: r.action,
      executedById: r.executed_by_id ?? '',
      executedByName: r.executed_by_name,
      executedByRole: r.executed_by_role,
      authorizedById: r.authorized_by_id ?? undefined,
      authorizedByName: r.authorized_by_name ?? undefined,
      entityType: r.entity_type,
      entityId: r.entity_id ?? undefined,
      details: r.details,
    }));

    return {
      users: users.length > 0 ? users : createSeedDatabase().users,
      products,
      combos,
      sales,
      cashSessions,
      cashMovements,
      stockMovements,
      auditLogs,
      ticketSequence: sales.length + 1,
    };
  } catch (err) {
    console.warn('Error conectando a Supabase, usando localStorage:', err);
    return loadLocalDatabase();
  }
}

/**
 * Sincronización best-effort hacia Supabase cuando está habilitado
 */
export async function syncProductToSupabase(product: Product): Promise<void> {
  if (!supabase) return;
  await supabase.from('products').upsert({
    id: product.id,
    code: product.code,
    name: product.name,
    category: product.category,
    unit_price: product.unitPrice,
    box_price: product.boxPrice,
    units_per_box: product.unitsPerBox,
    stock_units: product.stockUnits,
    min_stock_units: product.minStockUnits,
    active: product.active,
  });
}

export async function syncComboToSupabase(combo: Combo): Promise<void> {
  if (!supabase) return;
  await supabase.from('combos').upsert({
    id: combo.id,
    code: combo.code,
    name: combo.name,
    description: combo.description,
    promo_price: combo.promoPrice,
    active: combo.active,
  });
  await supabase.from('combo_items').delete().eq('combo_id', combo.id);
  if (combo.items.length > 0) {
    await supabase.from('combo_items').insert(
      combo.items.map((item) => ({
        combo_id: combo.id,
        product_id: item.productId,
        quantity_units: item.quantityUnits,
      }))
    );
  }
}

export async function syncSaleToSupabase(sale: Sale): Promise<void> {
  if (!supabase) return;
  await supabase.from('sales').upsert({
    id: sale.id,
    ticket_number: sale.ticketNumber,
    session_id: sale.sessionId ?? null,
    cashier_id: sale.cashierId,
    cashier_name: sale.cashierName,
    customer_name: sale.customerName ?? null,
    customer_phone: sale.customerPhone ?? null,
    subtotal: sale.subtotal,
    discount_amount: sale.discountAmount,
    surcharge_amount: sale.surchargeAmount,
    total: sale.total,
    authorized_by_id: sale.authorizedById ?? null,
    authorized_by_name: sale.authorizedByName ?? null,
    status: sale.status,
    voided_at: sale.voidedAt ?? null,
    voided_by_id: sale.voidedById ?? null,
    voided_by_name: sale.voidedByName ?? null,
    void_reason: sale.voidReason ?? null,
    created_at: sale.createdAt,
  });
  if (sale.status === 'completed') {
    await supabase.from('sale_items').insert(
      sale.items.map((item) => ({
        id: item.id,
        sale_id: sale.id,
        item_type: item.itemType,
        product_id: item.productId ?? null,
        combo_id: item.comboId ?? null,
        code: item.code,
        name: item.name,
        sale_mode: item.saleMode,
        quantity: item.quantity,
        units_per_box: item.unitsPerBox,
        total_base_units: item.totalBaseUnits,
        unit_price: item.unitPrice,
        subtotal: item.subtotal,
      }))
    );
    await supabase.from('sale_payments').insert(
      sale.payments.map((p) => ({
        id: p.id,
        sale_id: sale.id,
        payment_method: p.method,
        amount: p.amount,
      }))
    );
  }
}

export async function syncStockMovementsToSupabase(movements: StockMovement[]): Promise<void> {
  if (!supabase || movements.length === 0) return;
  await supabase.from('stock_movements').insert(
    movements.map((m) => ({
      id: m.id,
      product_id: m.productId,
      product_code: m.productCode,
      product_name: m.productName,
      type: m.type,
      quantity_delta: m.quantityDelta,
      previous_stock: m.previousStock,
      new_stock: m.newStock,
      reason: m.reason,
      reference_id: m.referenceId ?? null,
      user_id: m.userId,
      user_name: m.userName,
      created_at: m.createdAt,
    }))
  );
}

export async function syncAuditLogToSupabase(log: AuditLog): Promise<void> {
  if (!supabase) return;
  await supabase.from('audit_logs').insert({
    id: log.id,
    created_at: log.createdAt,
    action: log.action,
    executed_by_id: log.executedById || null,
    executed_by_name: log.executedByName,
    executed_by_role: log.executedByRole,
    authorized_by_id: log.authorizedById ?? null,
    authorized_by_name: log.authorizedByName ?? null,
    entity_type: log.entityType,
    entity_id: log.entityId ?? null,
    details: log.details,
  });
}

export async function syncCashSessionToSupabase(session: CashSession): Promise<void> {
  if (!supabase) return;
  await supabase.from('cash_sessions').upsert({
    id: session.id,
    opened_by: session.openedById,
    opened_by_name: session.openedByName,
    opened_at: session.openedAt,
    opening_cash: session.openingCash,
    closed_by: session.closedById ?? null,
    closed_by_name: session.closedByName ?? null,
    closed_at: session.closedAt ?? null,
    status: session.status,
    counted_cash: session.countedCash ?? null,
    expected_cash: session.expectedCash ?? null,
    difference_cash: session.differenceCash ?? null,
    notes: session.notes ?? null,
  });
}

export async function syncCashMovementToSupabase(movement: CashMovement): Promise<void> {
  if (!supabase) return;
  await supabase.from('cash_movements').insert({
    id: movement.id,
    session_id: movement.sessionId,
    type: movement.type,
    payment_method: movement.paymentMethod,
    amount: movement.amount,
    reason: movement.reason,
    user_id: movement.userId,
    user_name: movement.userName,
    created_at: movement.createdAt,
  });
}

export async function syncUserToSupabase(user: UserProfile): Promise<void> {
  if (!supabase) return;
  await supabase.from('profiles').upsert({
    id: user.id,
    username: user.username,
    full_name: user.fullName,
    role: user.role,
    password_hash: user.password,
    supervisor_pin: user.supervisorPin ?? null,
    active: user.active,
  });
}

// ============================================================================
// Lógica pura de cálculo de inventario, combos y validaciones
// ============================================================================

export function getComboAvailableStock(combo: Combo, products: Product[]): number {
  if (combo.items.length === 0) return 0;
  let maxCombos = Infinity;
  for (const ci of combo.items) {
    const product = products.find((p) => p.id === ci.productId);
    if (!product || !product.active) return 0;
    const possible = Math.floor(product.stockUnits / ci.quantityUnits);
    if (possible < maxCombos) maxCombos = possible;
  }
  return maxCombos === Infinity ? 0 : maxCombos;
}

export function getComboRegularValue(combo: Combo, products: Product[]): number {
  return combo.items.reduce((sum, ci) => {
    const product = products.find((p) => p.id === ci.productId);
    return sum + (product ? product.unitPrice * ci.quantityUnits : 0);
  }, 0);
}

/**
 * Calcula el consumo total en unidades base por cada productId en el carrito
 * (incluyendo ventas por unidad, por caja cerrada y componentes de combos).
 */
export function computeCartBaseUnitConsumption(
  cart: CartItem[],
  combos: Combo[]
): Map<string, number> {
  const consumption = new Map<string, number>();

  for (const item of cart) {
    if (item.itemType === 'product' && item.productId) {
      const units =
        item.saleMode === 'box' ? item.quantity * item.unitsPerBox : item.quantity;
      consumption.set(item.productId, (consumption.get(item.productId) ?? 0) + units);
    } else if (item.itemType === 'combo' && item.comboId) {
      const combo = combos.find((c) => c.id === item.comboId);
      if (combo) {
        for (const ci of combo.items) {
          const units = ci.quantityUnits * item.quantity;
          consumption.set(ci.productId, (consumption.get(ci.productId) ?? 0) + units);
        }
      }
    }
  }

  return consumption;
}

export function validateCartStock(
  cart: CartItem[],
  products: Product[],
  combos: Combo[]
): { valid: boolean; errors: string[] } {
  const consumption = computeCartBaseUnitConsumption(cart, combos);
  const errors: string[] = [];

  for (const [productId, needed] of consumption.entries()) {
    const product = products.find((p) => p.id === productId);
    if (!product) {
      errors.push('Uno de los productos del carrito ya no existe.');
      continue;
    }
    if (needed > product.stockUnits) {
      errors.push(
        `Stock insuficiente para ${product.code} (${product.name}): requiere ${needed} u., disponible ${product.stockUnits} u.`
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

export function createAuditEntry(params: {
  action: AuditAction;
  executedBy: UserProfile;
  authorizedBy?: UserProfile | null;
  entityType: string;
  entityId?: string;
  details: string;
}): AuditLog {
  return {
    id: generateId('aud'),
    createdAt: new Date().toISOString(),
    action: params.action,
    executedById: params.executedBy.id,
    executedByName: params.executedBy.fullName,
    executedByRole: params.executedBy.role,
    authorizedById: params.authorizedBy?.id,
    authorizedByName: params.authorizedBy?.fullName,
    entityType: params.entityType,
    entityId: params.entityId,
    details: params.details,
  };
}

export function buildSaleItemsFromCart(cart: CartItem[], products: Product[], combos: Combo[]): SaleItem[] {
  return cart.map((item) => {
    if (item.itemType === 'combo' && item.comboId) {
      const combo = combos.find((c) => c.id === item.comboId);
      const snapshot = (combo?.items ?? []).map((ci) => {
        const prod = products.find((p) => p.id === ci.productId);
        return {
          productId: ci.productId,
          code: prod?.code ?? 'N/A',
          name: prod?.name ?? 'Producto',
          quantityUnits: ci.quantityUnits,
        };
      });
      const totalUnitsPerCombo = snapshot.reduce((acc, s) => acc + s.quantityUnits, 0);
      const unitPrice = item.promoPrice ?? item.unitPrice;
      return {
        id: generateId('si'),
        itemType: 'combo',
        comboId: item.comboId,
        code: item.code,
        name: item.name,
        saleMode: 'combo',
        quantity: item.quantity,
        unitsPerBox: 1,
        totalBaseUnits: totalUnitsPerCombo * item.quantity,
        unitPrice,
        subtotal: unitPrice * item.quantity,
        comboComponentsSnapshot: snapshot,
      };
    }

    const activePrice = item.saleMode === 'box' ? item.boxPrice : item.unitPrice;
    const totalBaseUnits =
      item.saleMode === 'box' ? item.quantity * item.unitsPerBox : item.quantity;

    return {
      id: generateId('si'),
      itemType: 'product',
      productId: item.productId,
      code: item.code,
      name: item.name,
      saleMode: item.saleMode,
      quantity: item.quantity,
      unitsPerBox: item.unitsPerBox,
      totalBaseUnits,
      unitPrice: activePrice,
      subtotal: activePrice * item.quantity,
    };
  });
}

export function computeSessionPaymentBreakdown(
  session: CashSession,
  sales: Sale[],
  movements: CashMovement[]
): {
  byMethod: Record<PaymentMethod, number>;
  salesTotal: number;
  salesCount: number;
  incomeCash: number;
  expenseCash: number;
  expectedCash: number;
} {
  const byMethod: Record<PaymentMethod, number> = {
    efectivo: 0,
    transferencia: 0,
    debito: 0,
    credito: 0,
    qr: 0,
  };

  const sessionSales = sales.filter((s) => s.sessionId === session.id && s.status === 'completed');
  let salesTotal = 0;

  for (const sale of sessionSales) {
    salesTotal += sale.total;
    for (const p of sale.payments) {
      byMethod[p.method] += p.amount;
    }
  }

  const sessionMovs = movements.filter((m) => m.sessionId === session.id);
  let incomeCash = 0;
  let expenseCash = 0;

  for (const m of sessionMovs) {
    if (m.paymentMethod === 'efectivo') {
      if (m.type === 'income') incomeCash += m.amount;
      else expenseCash += m.amount;
    } else {
      if (m.type === 'income') byMethod[m.paymentMethod] += m.amount;
      else byMethod[m.paymentMethod] -= m.amount;
    }
  }

  const expectedCash = session.openingCash + byMethod.efectivo + incomeCash - expenseCash;

  return {
    byMethod,
    salesTotal,
    salesCount: sessionSales.length,
    incomeCash,
    expenseCash,
    expectedCash,
  };
}

export type NewSalePaymentInput = Omit<SalePayment, 'id'>;
