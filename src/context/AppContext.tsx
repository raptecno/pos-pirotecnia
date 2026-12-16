import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildSaleItemsFromCart,
  computeCartBaseUnitConsumption,
  computeSessionPaymentBreakdown,
  createAuditEntry,
  getStorageMode,
  loadDatabase,
  resetLocalDatabase,
  saveLocalDatabase,
  syncAuditLogToSupabase,
  syncCashMovementToSupabase,
  syncCashSessionToSupabase,
  syncComboToSupabase,
  syncProductToSupabase,
  syncSaleToSupabase,
  syncStockMovementsToSupabase,
  syncUserToSupabase,
  validateCartStock,
  type NewSalePaymentInput,
} from '../services/dataService';
import type {
  AppDatabase,
  AuditAction,
  CartItem,
  CashMovement,
  CashSession,
  Combo,
  ComboItem,
  PaymentMethod,
  Product,
  ProductCategory,
  Role,
  Sale,
  StockMovement,
  UserProfile,
} from '../types';
import { formatCurrency, generateId, getPaymentMethodLabel } from '../utils/formatters';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  text: string;
}

export interface SupervisorAuthRequest {
  title: string;
  description: string;
}

interface AppContextValue {
  db: AppDatabase;
  loading: boolean;
  storageMode: 'local' | 'supabase';
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  currentUser: UserProfile | null;
  activeCashSession: CashSession | null;
  lowStockProducts: Product[];
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (type: ToastMessage['type'], text: string) => void;

  // Auth
  login: (username: string, password: string) => { ok: boolean; error?: string };
  quickDemoLogin: (role: Role) => void;
  logout: () => void;

  // Supervisor PIN Modal
  pendingAuthRequest: SupervisorAuthRequest | null;
  requestSupervisorAuth: (title: string, description: string) => Promise<UserProfile | null>;
  submitSupervisorPin: (pinOrPassword: string) => { ok: boolean; error?: string };
  cancelSupervisorAuth: () => void;

  // Audit helper
  recordManualAudit: (params: {
    action: AuditAction;
    entityType: string;
    entityId?: string;
    details: string;
    authorizedBy?: UserProfile | null;
  }) => void;

  // Sales
  completeSale: (params: {
    cart: CartItem[];
    payments: NewSalePaymentInput[];
    discountAmount: number;
    surchargeAmount: number;
    customerName?: string;
    customerPhone?: string;
    authorizedBy?: UserProfile | null;
  }) => { ok: boolean; sale?: Sale; error?: string };

  voidSale: (saleId: string, reason: string, authorizedBy: UserProfile) => { ok: boolean; error?: string };

  // Products & Stock (Supervisor)
  saveProduct: (data: {
    id?: string;
    code: string;
    name: string;
    category: ProductCategory;
    unitPrice: number;
    boxPrice: number;
    unitsPerBox: number;
    stockUnits: number;
    minStockUnits: number;
    active?: boolean;
  }) => { ok: boolean; error?: string };

  adjustProductStock: (params: {
    productId: string;
    type: 'restock' | 'adjustment';
    quantityDelta: number;
    reason: string;
  }) => { ok: boolean; error?: string };

  // Combos (Supervisor)
  saveCombo: (data: {
    id?: string;
    code: string;
    name: string;
    description: string;
    promoPrice: number;
    items: ComboItem[];
    active?: boolean;
  }) => { ok: boolean; error?: string };

  // Cash register
  openCashSession: (openingCash: number) => { ok: boolean; error?: string };
  addCashMovement: (params: {
    type: 'income' | 'expense';
    paymentMethod: PaymentMethod;
    amount: number;
    reason: string;
  }) => { ok: boolean; error?: string };
  closeCashSession: (countedCash: number, notes?: string) => { ok: boolean; error?: string };

  // Users (Supervisor)
  saveUser: (data: {
    id?: string;
    username: string;
    fullName: string;
    role: Role;
    password: string;
    supervisorPin?: string;
    active: boolean;
  }) => { ok: boolean; error?: string };

  // Demo reset
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_STORAGE_KEY = 'piropos_theme';
const USER_STORAGE_KEY = 'piropos_active_user_id';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<AppDatabase>(() => ({
    users: [],
    products: [],
    combos: [],
    sales: [],
    cashSessions: [],
    cashMovements: [],
    stockMovements: [],
    auditLogs: [],
    ticketSequence: 1,
  }));
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() =>
    sessionStorage.getItem(USER_STORAGE_KEY)
  );
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Supervisor PIN Promise Ref
  const [pendingAuthRequest, setPendingAuthRequest] = useState<SupervisorAuthRequest | null>(null);
  const authResolverRef = useRef<((supervisor: UserProfile | null) => void) | null>(null);

  const storageMode = getStorageMode();

  // Sync dark/light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  // Load database on mount
  useEffect(() => {
    let active = true;
    loadDatabase().then((loaded) => {
      if (!active) return;
      setDb(loaded);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const persistDb = useCallback((next: AppDatabase) => {
    setDb(next);
    saveLocalDatabase(next);
  }, []);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const currentUser = useMemo(
    () => db.users.find((u) => u.id === currentUserId && u.active) ?? null,
    [db.users, currentUserId]
  );

  const activeCashSession = useMemo(
    () => db.cashSessions.find((s) => s.status === 'open') ?? null,
    [db.cashSessions]
  );

  const lowStockProducts = useMemo(
    () => db.products.filter((p) => p.active && p.stockUnits <= p.minStockUnits),
    [db.products]
  );

  // Auth
  const login = useCallback(
    (username: string, password: string) => {
      const normalized = username.trim().toLowerCase();
      const user = db.users.find(
        (u) => u.username.toLowerCase() === normalized && u.password === password
      );
      if (!user) {
        return { ok: false, error: 'Usuario o contraseña incorrectos.' };
      }
      if (!user.active) {
        return { ok: false, error: 'Esta cuenta de usuario se encuentra inactiva.' };
      }
      setCurrentUserId(user.id);
      sessionStorage.setItem(USER_STORAGE_KEY, user.id);

      const log = createAuditEntry({
        action: 'login',
        executedBy: user,
        entityType: 'user',
        entityId: user.id,
        details: `Inicio de sesión como ${user.role.toUpperCase()} (${user.username}).`,
      });
      const next: AppDatabase = { ...db, auditLogs: [log, ...db.auditLogs] };
      persistDb(next);
      void syncAuditLogToSupabase(log);
      notify('success', `Bienvenido/a, ${user.fullName}`);
      return { ok: true };
    },
    [db, persistDb, notify]
  );

  const quickDemoLogin = useCallback(
    (role: Role) => {
      const user = db.users.find((u) => u.role === role && u.active);
      if (!user) {
        notify('error', `No hay usuario activo con rol ${role}.`);
        return;
      }
      setCurrentUserId(user.id);
      sessionStorage.setItem(USER_STORAGE_KEY, user.id);

      const log = createAuditEntry({
        action: 'login',
        executedBy: user,
        entityType: 'user',
        entityId: user.id,
        details: `Acceso rápido Demo como ${user.role.toUpperCase()} (${user.fullName}).`,
      });
      const next: AppDatabase = { ...db, auditLogs: [log, ...db.auditLogs] };
      persistDb(next);
      void syncAuditLogToSupabase(log);
      notify('info', `Sesión iniciada: ${user.fullName} (${role === 'supervisor' ? 'Supervisor' : 'Cajero'})`);
    },
    [db, persistDb, notify]
  );

  const logout = useCallback(() => {
    setCurrentUserId(null);
    sessionStorage.removeItem(USER_STORAGE_KEY);
    notify('info', 'Sesión cerrada correctamente.');
  }, [notify]);

  // Supervisor PIN Modal
  const requestSupervisorAuth = useCallback(
    (title: string, description: string): Promise<UserProfile | null> => {
      return new Promise((resolve) => {
        authResolverRef.current = resolve;
        setPendingAuthRequest({ title, description });
      });
    },
    []
  );

  const submitSupervisorPin = useCallback(
    (pinOrPassword: string) => {
      const value = pinOrPassword.trim();
      const supervisor = db.users.find(
        (u) =>
          u.role === 'supervisor' &&
          u.active &&
          ((u.supervisorPin && u.supervisorPin === value) || u.password === value)
      );

      if (!supervisor) {
        return { ok: false, error: 'PIN o contraseña de Supervisor inválido.' };
      }

      const resolver = authResolverRef.current;
      authResolverRef.current = null;
      setPendingAuthRequest(null);
      resolver?.(supervisor);
      return { ok: true };
    },
    [db.users]
  );

  const cancelSupervisorAuth = useCallback(() => {
    const resolver = authResolverRef.current;
    authResolverRef.current = null;
    setPendingAuthRequest(null);
    resolver?.(null);
  }, []);

  const recordManualAudit = useCallback(
    (params: {
      action: AuditAction;
      entityType: string;
      entityId?: string;
      details: string;
      authorizedBy?: UserProfile | null;
    }) => {
      if (!currentUser) return;
      const log = createAuditEntry({
        action: params.action,
        executedBy: currentUser,
        authorizedBy: params.authorizedBy,
        entityType: params.entityType,
        entityId: params.entityId,
        details: params.details,
      });
      const next: AppDatabase = { ...db, auditLogs: [log, ...db.auditLogs] };
      persistDb(next);
      void syncAuditLogToSupabase(log);
    },
    [currentUser, db, persistDb]
  );

  // Complete Sale
  const completeSale = useCallback(
    (params: {
      cart: CartItem[];
      payments: NewSalePaymentInput[];
      discountAmount: number;
      surchargeAmount: number;
      customerName?: string;
      customerPhone?: string;
      authorizedBy?: UserProfile | null;
    }) => {
      if (!currentUser) return { ok: false, error: 'No hay usuario autenticado.' };
      if (!activeCashSession) {
        return { ok: false, error: 'Debes abrir la Caja Diaria antes de registrar ventas.' };
      }
      if (params.cart.length === 0) {
        return { ok: false, error: 'El carrito está vacío.' };
      }

      const validation = validateCartStock(params.cart, db.products, db.combos);
      if (!validation.valid) {
        return { ok: false, error: validation.errors[0] };
      }

      const saleItems = buildSaleItemsFromCart(params.cart, db.products, db.combos);
      const subtotal = saleItems.reduce((sum, i) => sum + i.subtotal, 0);
      const total = Math.max(0, subtotal - params.discountAmount + params.surchargeAmount);
      const paidTotal = params.payments.reduce((sum, p) => sum + p.amount, 0);

      if (paidTotal < total - 0.01) {
        return { ok: false, error: 'El monto abonado es menor al total de la venta.' };
      }

      const ticketNumber = `T-${String(db.ticketSequence).padStart(4, '0')}`;
      const now = new Date().toISOString();

      // Adjust cash overpayment change so recorded sale payments match exact total
      const adjustedPayments = params.payments.map((p) => ({
        id: generateId('sp'),
        method: p.method,
        amount: p.amount,
      }));
      const excess = paidTotal - total;
      if (excess > 0) {
        const cashPayment = adjustedPayments.find((p) => p.method === 'efectivo');
        if (cashPayment) {
          cashPayment.amount = Math.max(0, cashPayment.amount - excess);
        }
      }

      const newSale: Sale = {
        id: generateId('sal'),
        ticketNumber,
        sessionId: activeCashSession.id,
        cashierId: currentUser.id,
        cashierName: currentUser.fullName,
        customerName: params.customerName?.trim() || undefined,
        customerPhone: params.customerPhone?.trim() || undefined,
        items: saleItems,
        payments: adjustedPayments.filter((p) => p.amount > 0),
        subtotal,
        discountAmount: params.discountAmount,
        surchargeAmount: params.surchargeAmount,
        total,
        authorizedById: params.authorizedBy?.id,
        authorizedByName: params.authorizedBy?.fullName,
        status: 'completed',
        createdAt: now,
      };

      // Deduct base units from inventory & record stock movements
      const consumption = computeCartBaseUnitConsumption(params.cart, db.combos);
      const newMovements: StockMovement[] = [];
      const updatedProducts = db.products.map((product) => {
        const consumed = consumption.get(product.id);
        if (!consumed) return product;
        const previousStock = product.stockUnits;
        const newStock = Math.max(0, previousStock - consumed);
        newMovements.push({
          id: generateId('stm'),
          productId: product.id,
          productCode: product.code,
          productName: product.name,
          type: 'sale',
          quantityDelta: -consumed,
          previousStock,
          newStock,
          reason: `Venta ${ticketNumber} (-${consumed} u.)`,
          referenceId: ticketNumber,
          userId: currentUser.id,
          userName: currentUser.fullName,
          createdAt: now,
        });
        return { ...product, stockUnits: newStock, updatedAt: now };
      });

      const paymentSummary = newSale.payments
        .map((p) => `${getPaymentMethodLabel(p.method)} ${formatCurrency(p.amount)}`)
        .join(' + ');

      const extraNotes: string[] = [];
      if (params.discountAmount > 0) {
        extraNotes.push(`Descuento: -${formatCurrency(params.discountAmount)}`);
      }
      if (params.surchargeAmount > 0) {
        extraNotes.push(`Recargo: +${formatCurrency(params.surchargeAmount)}`);
      }

      const auditLog = createAuditEntry({
        action: 'sale_created',
        executedBy: currentUser,
        authorizedBy: params.authorizedBy,
        entityType: 'sale',
        entityId: ticketNumber,
        details: `Venta ${ticketNumber} por ${formatCurrency(total)} (${paymentSummary})${
          extraNotes.length ? ` | ${extraNotes.join(', ')}` : ''
        }.`,
      });

      const nextDb: AppDatabase = {
        ...db,
        products: updatedProducts,
        sales: [newSale, ...db.sales],
        stockMovements: [...newMovements, ...db.stockMovements],
        auditLogs: [auditLog, ...db.auditLogs],
        ticketSequence: db.ticketSequence + 1,
      };

      persistDb(nextDb);

      // Sync to Supabase if configured
      void syncSaleToSupabase(newSale);
      void syncStockMovementsToSupabase(newMovements);
      void syncAuditLogToSupabase(auditLog);
      updatedProducts
        .filter((p) => consumption.has(p.id))
        .forEach((p) => {
          void syncProductToSupabase(p);
        });

      notify('success', `Venta ${ticketNumber} registrada (${formatCurrency(total)})`);
      return { ok: true, sale: newSale };
    },
    [currentUser, activeCashSession, db, persistDb, notify]
  );

  // Void completed sale
  const voidSale = useCallback(
    (saleId: string, reason: string, authorizedBy: UserProfile) => {
      if (!currentUser) return { ok: false, error: 'Sin sesión activa.' };
      if (!reason.trim()) return { ok: false, error: 'El motivo de anulación es obligatorio.' };

      const sale = db.sales.find((s) => s.id === saleId);
      if (!sale) return { ok: false, error: 'Venta no encontrada.' };
      if (sale.status === 'voided') return { ok: false, error: 'La venta ya fue anulada.' };

      const now = new Date().toISOString();

      // Calculate base units to return to stock
      const returnMap = new Map<string, number>();
      for (const item of sale.items) {
        if (item.itemType === 'product' && item.productId) {
          returnMap.set(item.productId, (returnMap.get(item.productId) ?? 0) + item.totalBaseUnits);
        } else if (item.itemType === 'combo') {
          if (item.comboComponentsSnapshot && item.comboComponentsSnapshot.length > 0) {
            for (const comp of item.comboComponentsSnapshot) {
              const units = comp.quantityUnits * item.quantity;
              returnMap.set(comp.productId, (returnMap.get(comp.productId) ?? 0) + units);
            }
          } else if (item.comboId) {
            const combo = db.combos.find((c) => c.id === item.comboId);
            if (combo) {
              for (const ci of combo.items) {
                const units = ci.quantityUnits * item.quantity;
                returnMap.set(ci.productId, (returnMap.get(ci.productId) ?? 0) + units);
              }
            }
          }
        }
      }

      const returnMovements: StockMovement[] = [];
      const updatedProducts = db.products.map((product) => {
        const returned = returnMap.get(product.id);
        if (!returned) return product;
        const previousStock = product.stockUnits;
        const newStock = previousStock + returned;
        returnMovements.push({
          id: generateId('stm'),
          productId: product.id,
          productCode: product.code,
          productName: product.name,
          type: 'void_return',
          quantityDelta: returned,
          previousStock,
          newStock,
          reason: `Anulación de venta ${sale.ticketNumber}: ${reason.trim()}`,
          referenceId: sale.ticketNumber,
          userId: currentUser.id,
          userName: currentUser.fullName,
          createdAt: now,
        });
        return { ...product, stockUnits: newStock, updatedAt: now };
      });

      const updatedSale: Sale = {
        ...sale,
        status: 'voided',
        voidedAt: now,
        voidedById: authorizedBy.id,
        voidedByName: authorizedBy.fullName,
        voidReason: reason.trim(),
      };

      const auditLog = createAuditEntry({
        action: 'sale_voided',
        executedBy: currentUser,
        authorizedBy,
        entityType: 'sale',
        entityId: sale.ticketNumber,
        details: `Anulación de venta ${sale.ticketNumber} (${formatCurrency(sale.total)}). Motivo: ${reason.trim()}. Stock restaurado automáticamente.`,
      });

      const nextDb: AppDatabase = {
        ...db,
        products: updatedProducts,
        sales: db.sales.map((s) => (s.id === saleId ? updatedSale : s)),
        stockMovements: [...returnMovements, ...db.stockMovements],
        auditLogs: [auditLog, ...db.auditLogs],
      };

      persistDb(nextDb);
      void syncSaleToSupabase(updatedSale);
      void syncStockMovementsToSupabase(returnMovements);
      void syncAuditLogToSupabase(auditLog);
      updatedProducts
        .filter((p) => returnMap.has(p.id))
        .forEach((p) => {
          void syncProductToSupabase(p);
        });

      notify('warning', `Venta ${sale.ticketNumber} anulada y stock restaurado.`);
      return { ok: true };
    },
    [currentUser, db, persistDb, notify]
  );

  // Save Product (Supervisor only)
  const saveProduct = useCallback(
    (data: {
      id?: string;
      code: string;
      name: string;
      category: ProductCategory;
      unitPrice: number;
      boxPrice: number;
      unitsPerBox: number;
      stockUnits: number;
      minStockUnits: number;
      active?: boolean;
    }) => {
      if (!currentUser || currentUser.role !== 'supervisor') {
        return { ok: false, error: 'Solo un Supervisor puede crear o editar productos.' };
      }

      const code = data.code.trim().toUpperCase();
      const duplicate = db.products.find(
        (p) => p.code.toUpperCase() === code && p.id !== data.id
      );
      if (duplicate) {
        return { ok: false, error: `Ya existe un producto con el código ${code}.` };
      }

      const now = new Date().toISOString();
      const isEdit = Boolean(data.id);

      let saved: Product;
      let nextProducts: Product[];
      let newStockMovements = [...db.stockMovements];

      if (isEdit) {
        const existing = db.products.find((p) => p.id === data.id);
        if (!existing) return { ok: false, error: 'Producto no encontrado.' };
        saved = {
          ...existing,
          code,
          name: data.name.trim(),
          category: data.category,
          unitPrice: data.unitPrice,
          boxPrice: data.boxPrice,
          unitsPerBox: Math.max(1, Math.round(data.unitsPerBox)),
          minStockUnits: Math.max(0, Math.round(data.minStockUnits)),
          active: data.active ?? existing.active,
          updatedAt: now,
        };
        nextProducts = db.products.map((p) => (p.id === saved.id ? saved : p));
      } else {
        saved = {
          id: generateId('prd'),
          code,
          name: data.name.trim(),
          category: data.category,
          unitPrice: data.unitPrice,
          boxPrice: data.boxPrice,
          unitsPerBox: Math.max(1, Math.round(data.unitsPerBox)),
          stockUnits: Math.max(0, Math.round(data.stockUnits)),
          minStockUnits: Math.max(0, Math.round(data.minStockUnits)),
          active: true,
          createdAt: now,
          updatedAt: now,
        };
        nextProducts = [...db.products, saved];
        if (saved.stockUnits > 0) {
          const mov: StockMovement = {
            id: generateId('stm'),
            productId: saved.id,
            productCode: saved.code,
            productName: saved.name,
            type: 'restock',
            quantityDelta: saved.stockUnits,
            previousStock: 0,
            newStock: saved.stockUnits,
            reason: 'Stock inicial al crear producto',
            userId: currentUser.id,
            userName: currentUser.fullName,
            createdAt: now,
          };
          newStockMovements = [mov, ...newStockMovements];
          void syncStockMovementsToSupabase([mov]);
        }
      }

      const auditLog = createAuditEntry({
        action: isEdit ? 'product_updated' : 'product_created',
        executedBy: currentUser,
        entityType: 'product',
        entityId: saved.code,
        details: isEdit
          ? `Editado ${saved.code} (${saved.name}) — Unit: ${formatCurrency(saved.unitPrice)}, Caja x${saved.unitsPerBox}u: ${formatCurrency(saved.boxPrice)}.`
          : `Creado ${saved.code} (${saved.name}) en ${saved.category} con ${saved.stockUnits} u. iniciales.`,
      });

      const nextDb: AppDatabase = {
        ...db,
        products: nextProducts,
        stockMovements: newStockMovements,
        auditLogs: [auditLog, ...db.auditLogs],
      };

      persistDb(nextDb);
      void syncProductToSupabase(saved);
      void syncAuditLogToSupabase(auditLog);
      notify('success', isEdit ? `Producto ${saved.code} actualizado.` : `Producto ${saved.code} creado.`);
      return { ok: true };
    },
    [currentUser, db, persistDb, notify]
  );

  // Restock / Manual Stock Adjustment (Supervisor only)
  const adjustProductStock = useCallback(
    (params: {
      productId: string;
      type: 'restock' | 'adjustment';
      quantityDelta: number;
      reason: string;
    }) => {
      if (!currentUser || currentUser.role !== 'supervisor') {
        return { ok: false, error: 'Solo un Supervisor puede reponer o ajustar el stock.' };
      }
      if (!params.reason.trim()) {
        return { ok: false, error: 'Debes indicar un motivo para el movimiento de stock.' };
      }
      if (params.quantityDelta === 0) {
        return { ok: false, error: 'La cantidad debe ser distinta de cero.' };
      }

      const product = db.products.find((p) => p.id === params.productId);
      if (!product) return { ok: false, error: 'Producto no encontrado.' };

      const previousStock = product.stockUnits;
      const newStock = previousStock + params.quantityDelta;
      if (newStock < 0) {
        return { ok: false, error: 'El stock resultante no puede ser negativo.' };
      }

      const now = new Date().toISOString();
      const updatedProduct: Product = { ...product, stockUnits: newStock, updatedAt: now };

      const movement: StockMovement = {
        id: generateId('stm'),
        productId: product.id,
        productCode: product.code,
        productName: product.name,
        type: params.type,
        quantityDelta: params.quantityDelta,
        previousStock,
        newStock,
        reason: params.reason.trim(),
        userId: currentUser.id,
        userName: currentUser.fullName,
        createdAt: now,
      };

      const sign = params.quantityDelta > 0 ? `+${params.quantityDelta}` : `${params.quantityDelta}`;
      const auditLog = createAuditEntry({
        action: params.type === 'restock' ? 'stock_restock' : 'stock_adjustment',
        executedBy: currentUser,
        entityType: 'product',
        entityId: product.code,
        details: `${params.type === 'restock' ? 'Reposición' : 'Ajuste manual'} de ${sign} u. en ${product.code} (${previousStock} → ${newStock} u.). Motivo: ${params.reason.trim()}.`,
      });

      const nextDb: AppDatabase = {
        ...db,
        products: db.products.map((p) => (p.id === product.id ? updatedProduct : p)),
        stockMovements: [movement, ...db.stockMovements],
        auditLogs: [auditLog, ...db.auditLogs],
      };

      persistDb(nextDb);
      void syncProductToSupabase(updatedProduct);
      void syncStockMovementsToSupabase([movement]);
      void syncAuditLogToSupabase(auditLog);
      notify('success', `Stock de ${product.code} actualizado: ${newStock} unidades.`);
      return { ok: true };
    },
    [currentUser, db, persistDb, notify]
  );

  // Save Combo (Supervisor only)
  const saveCombo = useCallback(
    (data: {
      id?: string;
      code: string;
      name: string;
      description: string;
      promoPrice: number;
      items: ComboItem[];
      active?: boolean;
    }) => {
      if (!currentUser || currentUser.role !== 'supervisor') {
        return { ok: false, error: 'Solo un Supervisor puede gestionar combos.' };
      }
      if (data.items.length === 0) {
        return { ok: false, error: 'El combo debe contener al menos un producto.' };
      }

      const code = data.code.trim().toUpperCase();
      const duplicate = db.combos.find((c) => c.code.toUpperCase() === code && c.id !== data.id);
      if (duplicate) {
        return { ok: false, error: `Ya existe un combo con el código ${code}.` };
      }

      const now = new Date().toISOString();
      const isEdit = Boolean(data.id);
      let saved: Combo;
      let nextCombos: Combo[];

      if (isEdit) {
        const existing = db.combos.find((c) => c.id === data.id);
        if (!existing) return { ok: false, error: 'Combo no encontrado.' };
        saved = {
          ...existing,
          code,
          name: data.name.trim(),
          description: data.description.trim(),
          promoPrice: data.promoPrice,
          items: data.items,
          active: data.active ?? existing.active,
          updatedAt: now,
        };
        nextCombos = db.combos.map((c) => (c.id === saved.id ? saved : c));
      } else {
        saved = {
          id: generateId('cmb'),
          code,
          name: data.name.trim(),
          description: data.description.trim(),
          promoPrice: data.promoPrice,
          items: data.items,
          active: true,
          createdAt: now,
          updatedAt: now,
        };
        nextCombos = [...db.combos, saved];
      }

      const auditLog = createAuditEntry({
        action: isEdit ? 'combo_updated' : 'combo_created',
        executedBy: currentUser,
        entityType: 'combo',
        entityId: saved.code,
        details: `${isEdit ? 'Combo actualizado' : 'Combo creado'}: ${saved.code} (${saved.name}) a ${formatCurrency(saved.promoPrice)} con ${saved.items.length} componentes.`,
      });

      const nextDb: AppDatabase = {
        ...db,
        combos: nextCombos,
        auditLogs: [auditLog, ...db.auditLogs],
      };

      persistDb(nextDb);
      void syncComboToSupabase(saved);
      void syncAuditLogToSupabase(auditLog);
      notify('success', isEdit ? `Combo ${saved.code} actualizado.` : `Combo ${saved.code} creado.`);
      return { ok: true };
    },
    [currentUser, db, persistDb, notify]
  );

  // Cash Register
  const openCashSession = useCallback(
    (openingCash: number) => {
      if (!currentUser) return { ok: false, error: 'Sin sesión activa.' };
      if (activeCashSession) return { ok: false, error: 'Ya existe una caja abierta.' };
      if (openingCash < 0) return { ok: false, error: 'El monto inicial no puede ser negativo.' };

      const now = new Date().toISOString();
      const newSession: CashSession = {
        id: generateId('ses'),
        openedById: currentUser.id,
        openedByName: currentUser.fullName,
        openedAt: now,
        openingCash,
        status: 'open',
      };

      const auditLog = createAuditEntry({
        action: 'cash_opened',
        executedBy: currentUser,
        entityType: 'cash_session',
        entityId: newSession.id,
        details: `Apertura de caja con fondo inicial en efectivo de ${formatCurrency(openingCash)}.`,
      });

      const nextDb: AppDatabase = {
        ...db,
        cashSessions: [newSession, ...db.cashSessions],
        auditLogs: [auditLog, ...db.auditLogs],
      };

      persistDb(nextDb);
      void syncCashSessionToSupabase(newSession);
      void syncAuditLogToSupabase(auditLog);
      notify('success', `Caja abierta con ${formatCurrency(openingCash)}.`);
      return { ok: true };
    },
    [currentUser, activeCashSession, db, persistDb, notify]
  );

  const addCashMovement = useCallback(
    (params: {
      type: 'income' | 'expense';
      paymentMethod: PaymentMethod;
      amount: number;
      reason: string;
    }) => {
      if (!currentUser) return { ok: false, error: 'Sin sesión activa.' };
      if (!activeCashSession) return { ok: false, error: 'Debes tener una caja abierta.' };
      if (params.amount <= 0) return { ok: false, error: 'El monto debe ser mayor a cero.' };
      if (!params.reason.trim()) return { ok: false, error: 'El motivo es obligatorio.' };

      const movement: CashMovement = {
        id: generateId('cmv'),
        sessionId: activeCashSession.id,
        type: params.type,
        paymentMethod: params.paymentMethod,
        amount: params.amount,
        reason: params.reason.trim(),
        userId: currentUser.id,
        userName: currentUser.fullName,
        createdAt: new Date().toISOString(),
      };

      const label = params.type === 'income' ? 'Ingreso' : 'Egreso';
      const auditLog = createAuditEntry({
        action: 'cash_movement',
        executedBy: currentUser,
        entityType: 'cash_movement',
        entityId: movement.id,
        details: `${label} en ${getPaymentMethodLabel(params.paymentMethod)} por ${formatCurrency(params.amount)}. Motivo: ${params.reason.trim()}.`,
      });

      const nextDb: AppDatabase = {
        ...db,
        cashMovements: [movement, ...db.cashMovements],
        auditLogs: [auditLog, ...db.auditLogs],
      };

      persistDb(nextDb);
      void syncCashMovementToSupabase(movement);
      void syncAuditLogToSupabase(auditLog);
      notify('success', `${label} de ${formatCurrency(params.amount)} registrado.`);
      return { ok: true };
    },
    [currentUser, activeCashSession, db, persistDb, notify]
  );

  const closeCashSession = useCallback(
    (countedCash: number, notes?: string) => {
      if (!currentUser) return { ok: false, error: 'Sin sesión activa.' };
      if (!activeCashSession) return { ok: false, error: 'No hay una caja abierta para cerrar.' };

      const summary = computeSessionPaymentBreakdown(
        activeCashSession,
        db.sales,
        db.cashMovements
      );
      const difference = countedCash - summary.expectedCash;
      const now = new Date().toISOString();

      const closedSession: CashSession = {
        ...activeCashSession,
        status: 'closed',
        closedById: currentUser.id,
        closedByName: currentUser.fullName,
        closedAt: now,
        expectedCash: summary.expectedCash,
        countedCash,
        differenceCash: difference,
        notes: notes?.trim() || undefined,
      };

      const diffText =
        difference === 0
          ? 'Sin diferencia (Exacto)'
          : difference > 0
            ? `Sobrante de ${formatCurrency(difference)}`
            : `Faltante de ${formatCurrency(Math.abs(difference))}`;

      const auditLog = createAuditEntry({
        action: 'cash_closed',
        executedBy: currentUser,
        entityType: 'cash_session',
        entityId: closedSession.id,
        details: `Cierre de caja. Esperado efectivo: ${formatCurrency(summary.expectedCash)} | Contado: ${formatCurrency(countedCash)} (${diffText}). Total vendido en turno: ${formatCurrency(summary.salesTotal)}.`,
      });

      const nextDb: AppDatabase = {
        ...db,
        cashSessions: db.cashSessions.map((s) => (s.id === closedSession.id ? closedSession : s)),
        auditLogs: [auditLog, ...db.auditLogs],
      };

      persistDb(nextDb);
      void syncCashSessionToSupabase(closedSession);
      void syncAuditLogToSupabase(auditLog);
      notify('info', `Caja cerrada. Arqueo: ${diffText}.`);
      return { ok: true };
    },
    [currentUser, activeCashSession, db, persistDb, notify]
  );

  // Users (Supervisor only)
  const saveUser = useCallback(
    (data: {
      id?: string;
      username: string;
      fullName: string;
      role: Role;
      password: string;
      supervisorPin?: string;
      active: boolean;
    }) => {
      if (!currentUser || currentUser.role !== 'supervisor') {
        return { ok: false, error: 'Solo un Supervisor puede gestionar usuarios.' };
      }

      const username = data.username.trim().toLowerCase();
      const dup = db.users.find((u) => u.username.toLowerCase() === username && u.id !== data.id);
      if (dup) return { ok: false, error: `El nombre de usuario "${username}" ya existe.` };

      const isEdit = Boolean(data.id);
      let saved: UserProfile;
      let nextUsers: UserProfile[];

      if (isEdit) {
        const existing = db.users.find((u) => u.id === data.id);
        if (!existing) return { ok: false, error: 'Usuario no encontrado.' };
        saved = {
          ...existing,
          username,
          fullName: data.fullName.trim(),
          role: data.role,
          password: data.password || existing.password,
          supervisorPin: data.role === 'supervisor' ? data.supervisorPin || existing.supervisorPin || '1234' : undefined,
          active: data.active,
        };
        nextUsers = db.users.map((u) => (u.id === saved.id ? saved : u));
      } else {
        saved = {
          id: generateId('usr'),
          username,
          fullName: data.fullName.trim(),
          role: data.role,
          password: data.password || '1234',
          supervisorPin: data.role === 'supervisor' ? data.supervisorPin || '1234' : undefined,
          active: data.active,
          createdAt: new Date().toISOString(),
        };
        nextUsers = [...db.users, saved];
      }

      const auditLog = createAuditEntry({
        action: isEdit ? 'user_updated' : 'user_created',
        executedBy: currentUser,
        entityType: 'user',
        entityId: saved.username,
        details: `${isEdit ? 'Usuario actualizado' : 'Usuario creado'}: ${saved.fullName} (@${saved.username}, rol ${saved.role}, ${saved.active ? 'activo' : 'inactivo'}).`,
      });

      const nextDb: AppDatabase = {
        ...db,
        users: nextUsers,
        auditLogs: [auditLog, ...db.auditLogs],
      };

      persistDb(nextDb);
      void syncUserToSupabase(saved);
      void syncAuditLogToSupabase(auditLog);
      notify('success', isEdit ? `Usuario ${saved.fullName} actualizado.` : `Usuario ${saved.fullName} creado.`);
      return { ok: true };
    },
    [currentUser, db, persistDb, notify]
  );

  const resetDemoData = useCallback(() => {
    const fresh = resetLocalDatabase();
    setDb(fresh);
    notify('info', 'Datos demo restaurados a su estado inicial.');
  }, [notify]);

  const value: AppContextValue = {
    db,
    loading,
    storageMode,
    theme,
    toggleTheme,
    currentUser,
    activeCashSession,
    lowStockProducts,
    toasts,
    dismissToast,
    notify,
    login,
    quickDemoLogin,
    logout,
    pendingAuthRequest,
    requestSupervisorAuth,
    submitSupervisorPin,
    cancelSupervisorAuth,
    recordManualAudit,
    completeSale,
    voidSale,
    saveProduct,
    adjustProductStock,
    saveCombo,
    openCashSession,
    addCashMovement,
    closeCashSession,
    saveUser,
    resetDemoData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe utilizarse dentro de AppProvider');
  return ctx;
}
