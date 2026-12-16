import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  CreditCard,
  Download,
  Gift,
  MessageCircle,
  Minus,
  Percent,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  computeCartBaseUnitConsumption,
  getComboAvailableStock,
  getComboRegularValue,
  validateCartStock,
  type NewSalePaymentInput,
} from '../services/dataService';
import {
  PAYMENT_METHODS,
  PRODUCT_CATEGORIES,
  type CartItem,
  type Combo,
  type PaymentMethod,
  type Product,
  type ProductCategory,
  type Sale,
  type SaleMode,
  type UserProfile,
} from '../types';
import {
  formatCurrency,
  generateId,
  getCategoryColor,
  getPaymentMethodLabel,
} from '../utils/formatters';
import { buildWhatsAppShareUrl, generateSaleTicketPdf } from '../utils/pdfTicket';

interface PosViewProps {
  onGoToCashRegister: () => void;
}

export function PosView({ onGoToCashRegister }: PosViewProps) {
  const {
    db,
    currentUser,
    activeCashSession,
    completeSale,
    requestSupervisorAuth,
    recordManualAudit,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'Todos' | 'Combos' | ProductCategory>('Todos');
  const [cart, setCart] = useState<CartItem[]>([]);

  // Discount & surcharge state
  const [discountAmount, setDiscountAmount] = useState(0);
  const [surchargeAmount, setSurchargeAmount] = useState(0);
  const [authorizedBy, setAuthorizedBy] = useState<UserProfile | null>(null);
  const [adjustmentModal, setAdjustmentModal] = useState<'discount' | 'surcharge' | null>(null);
  const [adjustmentInput, setAdjustmentInput] = useState('');

  // Customer info (optional for ticket / WhatsApp)
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Split payments
  const [payments, setPayments] = useState<(NewSalePaymentInput & { rowId: string })[]>([
    { rowId: 'pay-1', method: 'efectivo', amount: 0 },
  ]);

  // Completed sale receipt modal
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  const isSupervisor = currentUser?.role === 'supervisor';

  // Live consumption of base units in current cart
  const cartConsumption = useMemo(
    () => computeCartBaseUnitConsumption(cart, db.combos),
    [cart, db.combos]
  );

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        const price =
          item.itemType === 'combo'
            ? (item.promoPrice ?? item.unitPrice)
            : item.saleMode === 'box'
              ? item.boxPrice
              : item.unitPrice;
        return sum + price * item.quantity;
      }, 0),
    [cart]
  );

  const total = Math.max(0, subtotal - discountAmount + surchargeAmount);

  const paidTotal = useMemo(
    () => payments.reduce((sum, p) => sum + (Number.isFinite(p.amount) ? p.amount : 0), 0),
    [payments]
  );

  const remainingToPay = Math.max(0, total - paidTotal);
  const changeAmount = Math.max(0, paidTotal - total);

  // Sync single payment line smoothly when cart total changes if only 1 line and untouched or 0
  const autoFillRemaining = (rowId: string) => {
    setPayments((prev) => {
      const otherSum = prev.filter((p) => p.rowId !== rowId).reduce((s, p) => s + p.amount, 0);
      const needed = Math.max(0, total - otherSum);
      return prev.map((p) => (p.rowId === rowId ? { ...p, amount: needed } : p));
    });
  };

  // Filtered catalog
  const activeProducts = useMemo(
    () => db.products.filter((p) => p.active),
    [db.products]
  );

  const activeCombos = useMemo(
    () => db.combos.filter((c) => c.active),
    [db.combos]
  );

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'Combos') return [];
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      const matchesCat = selectedCategory === 'Todos' || p.category === selectedCategory;
      const matchesSearch =
        !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [activeProducts, search, selectedCategory]);

  const filteredCombos = useMemo(() => {
    if (selectedCategory !== 'Todos' && selectedCategory !== 'Combos') return [];
    const q = search.trim().toLowerCase();
    return activeCombos.filter(
      (c) =>
        !q ||
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [activeCombos, search, selectedCategory]);

  // Add simple product to cart
  const addProductToCart = (product: Product, mode: 'unit' | 'box') => {
    const unitsNeeded = mode === 'box' ? product.unitsPerBox : 1;
    const alreadyUsed = cartConsumption.get(product.id) ?? 0;
    if (alreadyUsed + unitsNeeded > product.stockUnits) {
      notify(
        'error',
        `Stock insuficiente para ${product.code}. Disponible: ${product.stockUnits - alreadyUsed} u.`
      );
      return;
    }

    setCart((prev) => {
      const existing = prev.find(
        (i) => i.itemType === 'product' && i.productId === product.id && i.saleMode === mode
      );
      if (existing) {
        return prev.map((i) =>
          i.cartId === existing.cartId ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          cartId: generateId('ci'),
          itemType: 'product',
          productId: product.id,
          code: product.code,
          name: product.name,
          saleMode: mode,
          quantity: 1,
          unitsPerBox: product.unitsPerBox,
          unitPrice: product.unitPrice,
          boxPrice: product.boxPrice,
        },
      ];
    });
  };

  // Add combo to cart
  const addComboToCart = (combo: Combo) => {
    const nextCart: CartItem[] = (() => {
      const existing = cart.find((i) => i.itemType === 'combo' && i.comboId === combo.id);
      if (existing) {
        return cart.map((i) =>
          i.cartId === existing.cartId ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...cart,
        {
          cartId: generateId('ci'),
          itemType: 'combo',
          comboId: combo.id,
          code: combo.code,
          name: combo.name,
          saleMode: 'combo',
          quantity: 1,
          unitsPerBox: 1,
          unitPrice: combo.promoPrice,
          boxPrice: combo.promoPrice,
          promoPrice: combo.promoPrice,
        },
      ];
    })();

    const validation = validateCartStock(nextCart, db.products, db.combos);
    if (!validation.valid) {
      notify('error', validation.errors[0]);
      return;
    }

    setCart(nextCart);
  };

  // Update quantity
  const updateCartItemQuantity = async (item: CartItem, delta: number) => {
    const newQty = item.quantity + delta;
    if (newQty <= 0) {
      await handleRemoveCartItem(item);
      return;
    }

    if (delta > 0) {
      const candidate = cart.map((i) =>
        i.cartId === item.cartId ? { ...i, quantity: newQty } : i
      );
      const validation = validateCartStock(candidate, db.products, db.combos);
      if (!validation.valid) {
        notify('error', validation.errors[0]);
        return;
      }
    }

    setCart((prev) =>
      prev.map((i) => (i.cartId === item.cartId ? { ...i, quantity: newQty } : i))
    );
  };

  // Switch item between Unidad and Caja/Bulto
  const toggleItemMode = (item: CartItem, nextMode: SaleMode) => {
    if (item.itemType !== 'product' || item.saleMode === nextMode) return;
    const candidate = cart.map((i) =>
      i.cartId === item.cartId ? { ...i, saleMode: nextMode } : i
    );
    const validation = validateCartStock(candidate, db.products, db.combos);
    if (!validation.valid) {
      notify('error', validation.errors[0]);
      return;
    }
    setCart(candidate);
  };

  // Remove item (Cajero requires Supervisor PIN to void an item)
  const handleRemoveCartItem = async (item: CartItem) => {
    if (!isSupervisor) {
      const sup = await requestSupervisorAuth(
        'Anular ítem del carrito',
        `El cajero solicita eliminar "${item.name}" (${item.quantity}x) del pedido actual.`
      );
      if (!sup) return;
      recordManualAudit({
        action: 'item_void_authorized',
        entityType: 'cart_item',
        entityId: item.code,
        authorizedBy: sup,
        details: `Ítem eliminado del carrito: ${item.quantity}x ${item.code} (${item.name}). Autorizado por ${sup.fullName}.`,
      });
    }
    setCart((prev) => prev.filter((i) => i.cartId !== item.cartId));
  };

  // Clear entire cart
  const handleClearCart = async () => {
    if (cart.length === 0) return;
    if (!isSupervisor) {
      const sup = await requestSupervisorAuth(
        'Anular pedido en curso',
        `El cajero solicita vaciar el carrito actual (${cart.length} ítems por ${formatCurrency(subtotal)}).`
      );
      if (!sup) return;
      recordManualAudit({
        action: 'item_void_authorized',
        entityType: 'cart',
        authorizedBy: sup,
        details: `Carrito completo anulado (${cart.length} ítems, subtotal ${formatCurrency(subtotal)}). Autorizado por ${sup.fullName}.`,
      });
    }
    setCart([]);
    setDiscountAmount(0);
    setSurchargeAmount(0);
    setAuthorizedBy(null);
    setPayments([{ rowId: generateId('pay'), method: 'efectivo', amount: 0 }]);
  };

  // Open Discount or Surcharge modal
  const openAdjustment = (type: 'discount' | 'surcharge') => {
    setAdjustmentModal(type);
    setAdjustmentInput(
      type === 'discount'
        ? discountAmount > 0
          ? String(discountAmount)
          : ''
        : surchargeAmount > 0
          ? String(surchargeAmount)
          : ''
    );
  };

  const applyAdjustment = async () => {
    const val = Math.max(0, Number(adjustmentInput) || 0);
    if (adjustmentModal === 'discount' && val > subtotal) {
      notify('error', 'El descuento no puede superar el subtotal.');
      return;
    }

    let approver: UserProfile | null = isSupervisor ? currentUser : null;

    if (!isSupervisor && val > 0) {
      const label = adjustmentModal === 'discount' ? 'Aplicar Descuento' : 'Aplicar Recargo';
      const sup = await requestSupervisorAuth(
        label,
        `El cajero solicita aplicar un ${adjustmentModal === 'discount' ? 'descuento' : 'recargo'} de ${formatCurrency(val)} sobre una venta de ${formatCurrency(subtotal)}.`
      );
      if (!sup) return;
      approver = sup;
      recordManualAudit({
        action: adjustmentModal === 'discount' ? 'discount_authorized' : 'surcharge_authorized',
        entityType: 'sale_draft',
        authorizedBy: sup,
        details: `${label} de ${formatCurrency(val)} en carrito (subtotal ${formatCurrency(subtotal)}). Autorizado por ${sup.fullName}.`,
      });
    }

    if (adjustmentModal === 'discount') {
      setDiscountAmount(val);
    } else if (adjustmentModal === 'surcharge') {
      setSurchargeAmount(val);
    }
    if (approver && val > 0) {
      setAuthorizedBy(approver);
    }
    setAdjustmentModal(null);
    notify(
      'success',
      adjustmentModal === 'discount'
        ? `Descuento actualizado: ${formatCurrency(val)}`
        : `Recargo actualizado: ${formatCurrency(val)}`
    );
  };

  // Payment row helpers
  const addPaymentLine = () => {
    const usedMethods = new Set(payments.map((p) => p.method));
    const nextMethod =
      PAYMENT_METHODS.find((m) => !usedMethods.has(m.id))?.id ?? 'transferencia';
    setPayments((prev) => [
      ...prev,
      { rowId: generateId('pay'), method: nextMethod, amount: remainingToPay },
    ]);
  };

  const updatePaymentLine = (rowId: string, patch: Partial<NewSalePaymentInput>) => {
    setPayments((prev) => prev.map((p) => (p.rowId === rowId ? { ...p, ...patch } : p)));
  };

  const removePaymentLine = (rowId: string) => {
    if (payments.length <= 1) return;
    setPayments((prev) => prev.filter((p) => p.rowId !== rowId));
  };

  // Checkout
  const handleCheckout = () => {
    if (!activeCashSession) {
      notify('warning', 'Debes abrir la Caja Diaria antes de cobrar.');
      return;
    }
    if (cart.length === 0) {
      notify('warning', 'Agrega productos o combos al carrito.');
      return;
    }

    // If user didn't type amount on a single payment line, default to exact total
    let effectivePayments = payments.filter((p) => p.amount > 0);
    if (effectivePayments.length === 0 && payments.length === 1 && total > 0) {
      effectivePayments = [{ ...payments[0], amount: total }];
    }

    const effectivePaid = effectivePayments.reduce((s, p) => s + p.amount, 0);
    if (effectivePaid < total - 0.01) {
      notify(
        'error',
        `Faltan ${formatCurrency(total - effectivePaid)} para cubrir el total de la venta.`
      );
      return;
    }

    const res = completeSale({
      cart,
      payments: effectivePayments.map(({ method, amount }) => ({ method, amount })),
      discountAmount,
      surchargeAmount,
      customerName,
      customerPhone,
      authorizedBy,
    });

    if (!res.ok || !res.sale) {
      notify('error', res.error ?? 'Error al registrar la venta.');
      return;
    }

    setCompletedSale(res.sale);
    setCart([]);
    setDiscountAmount(0);
    setSurchargeAmount(0);
    setAuthorizedBy(null);
    setCustomerName('');
    setCustomerPhone('');
    setPayments([{ rowId: generateId('pay'), method: 'efectivo', amount: 0 }]);
  };

  return (
    <div className="flex flex-col gap-5 lg:flex-row">
      {/* LEFT: CATALOG */}
      <div className="flex-1 space-y-4">
        {!activeCashSession && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>
                <strong>Caja cerrada:</strong> Abrí la Caja Diaria para poder finalizar cobros.
              </span>
            </div>
            <button
              type="button"
              onClick={onGoToCashRegister}
              className="rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
            >
              Ir a Abrir Caja
            </button>
          </div>
        )}

        {/* Search + Categories */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código (ej. CAÑ-01, TOR-16, CMB-FA) o nombre..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {(['Todos', 'Combos', ...PRODUCT_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat === 'Combos' ? '🎁 Combos' : cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Combos section */}
        {filteredCombos.length > 0 && (
          <div>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <Gift className="h-4 w-4" />
              Combos y Promociones
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredCombos.map((combo) => {
                const maxCombos = getComboAvailableStock(combo, db.products);
                const regularPrice = getComboRegularValue(combo, db.products);
                const savings = Math.max(0, regularPrice - combo.promoPrice);
                const outOfStock = maxCombos <= 0;

                return (
                  <div
                    key={combo.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      outOfStock
                        ? 'border-slate-200 bg-slate-100/70 opacity-60 dark:border-slate-800 dark:bg-slate-900/40'
                        : 'border-amber-500/30 bg-gradient-to-br from-amber-500/5 to-orange-500/5 hover:border-amber-500/60 dark:bg-slate-900'
                    }`}
                  >
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                          {combo.code}
                        </span>
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          Disp: {maxCombos} combos
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {combo.name}
                      </h4>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {combo.items
                          .map((ci) => {
                            const prod = db.products.find((p) => p.id === ci.productId);
                            return `${ci.quantityUnits}x ${prod?.code ?? '?'}`;
                          })
                          .join(' · ')}
                      </p>
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                      <div>
                        {savings > 0 && (
                          <div className="text-[11px] text-slate-400 line-through">
                            {formatCurrency(regularPrice)}
                          </div>
                        )}
                        <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
                          {formatCurrency(combo.promoPrice)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => addComboToCart(combo)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Combo
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Simple Products section */}
        {filteredProducts.length > 0 && (
          <div>
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Productos ({filteredProducts.length})
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => {
                const inCartUnits = cartConsumption.get(product.id) ?? 0;
                const remainingUnits = Math.max(0, product.stockUnits - inCartUnits);
                const fullBoxes = Math.floor(remainingUnits / product.unitsPerBox);
                const isLowStock = product.stockUnits <= product.minStockUnits;

                return (
                  <div
                    key={product.id}
                    className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm transition dark:bg-slate-900 ${
                      remainingUnits <= 0
                        ? 'border-slate-200 opacity-60 dark:border-slate-800'
                        : isLowStock
                          ? 'border-rose-500/35 hover:border-rose-500/60'
                          : 'border-slate-200 hover:border-amber-500/50 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                          {product.code}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getCategoryColor(
                            product.category
                          )}`}
                        >
                          {product.category}
                        </span>
                      </div>

                      <h4 className="line-clamp-2 text-sm font-bold text-slate-900 dark:text-white">
                        {product.name}
                      </h4>

                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span
                          className={`font-semibold ${
                            remainingUnits <= 0
                              ? 'text-rose-500'
                              : isLowStock
                                ? 'text-amber-500'
                                : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          Stock: {remainingUnits} u. ({fullBoxes} cajas)
                        </span>
                        {inCartUnits > 0 && (
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-400">
                            -{inCartUnits} en carrito
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={remainingUnits < 1}
                        onClick={() => addProductToCart(product, 'unit')}
                        className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-center transition hover:border-amber-500 hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800/70"
                      >
                        <span className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                          + Unidad
                        </span>
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(product.unitPrice)}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={remainingUnits < product.unitsPerBox}
                        onClick={() => addProductToCart(product, 'box')}
                        className="flex flex-col items-center rounded-xl border border-amber-500/30 bg-amber-500/10 px-2 py-2 text-center transition hover:border-amber-500 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <span className="flex items-center gap-0.5 text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-400">
                          <Box className="h-3 w-3" />
                          Caja ({product.unitsPerBox}u)
                        </span>
                        <span className="text-sm font-extrabold text-amber-700 dark:text-amber-300">
                          {formatCurrency(product.boxPrice)}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {filteredProducts.length === 0 && filteredCombos.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
            No se encontraron productos ni combos para "{search}".
          </div>
        )}
      </div>

      {/* RIGHT: CART & CHECKOUT */}
      <div className="w-full shrink-0 lg:w-[410px] xl:w-[440px]">
        <div className="sticky top-20 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">
          {/* Cart header */}
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5 text-amber-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Carrito de Venta
              </h2>
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                {cart.reduce((s, i) => s + i.quantity, 0)}
              </span>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearCart()}
                className="text-xs font-semibold text-rose-500 hover:text-rose-400"
              >
                Vaciar
              </button>
            )}
          </div>

          {/* Cart items list */}
          <div className="max-h-[300px] divide-y divide-slate-100 overflow-y-auto px-4 dark:divide-slate-800">
            {cart.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                Seleccioná productos o combos para comenzar una venta.
              </div>
            ) : (
              cart.map((item) => {
                const activePrice =
                  item.itemType === 'combo'
                    ? (item.promoPrice ?? item.unitPrice)
                    : item.saleMode === 'box'
                      ? item.boxPrice
                      : item.unitPrice;
                const lineSubtotal = activePrice * item.quantity;

                return (
                  <div key={item.cartId} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-amber-600 dark:text-amber-400">
                            {item.code}
                          </span>
                          <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {item.name}
                          </span>
                        </div>
                        {item.itemType === 'product' ? (
                          <div className="mt-1.5 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                            <button
                              type="button"
                              onClick={() => toggleItemMode(item, 'unit')}
                              className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                                item.saleMode === 'unit'
                                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              Unidad
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleItemMode(item, 'box')}
                              className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                                item.saleMode === 'box'
                                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              Caja ({item.unitsPerBox}u)
                            </button>
                          </div>
                        ) : (
                          <span className="mt-1 inline-block rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            COMBO PROMO
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveCartItem(item)}
                        title={
                          isSupervisor
                            ? 'Eliminar ítem'
                            : 'Eliminar ítem (requiere PIN de Supervisor)'
                        }
                        className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void updateCartItemQuantity(item, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-bold text-slate-900 dark:text-white">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => void updateCartItemQuantity(item, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <span className="ml-1 text-xs text-slate-400">
                          x {formatCurrency(activePrice)}
                        </span>
                      </div>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatCurrency(lineSubtotal)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Totals, discount & surcharge */}
          <div className="space-y-3 border-t border-slate-200 p-4 dark:border-slate-800">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => openAdjustment('discount')}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-40 dark:text-emerald-400"
              >
                <Percent className="h-3.5 w-3.5" />
                {discountAmount > 0 ? `Desc: -${formatCurrency(discountAmount)}` : 'Descuento'}
              </button>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => openAdjustment('surcharge')}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 py-1.5 text-xs font-bold text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-40 dark:text-amber-400"
              >
                <Plus className="h-3.5 w-3.5" />
                {surchargeAmount > 0 ? `Rec: +${formatCurrency(surchargeAmount)}` : 'Recargo'}
              </button>
            </div>

            <div className="space-y-1 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/70">
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <span>Descuento</span>
                  <span>- {formatCurrency(discountAmount)}</span>
                </div>
              )}
              {surchargeAmount > 0 && (
                <div className="flex justify-between text-xs font-semibold text-amber-600 dark:text-amber-400">
                  <span>Recargo</span>
                  <span>+ {formatCurrency(surchargeAmount)}</span>
                </div>
              )}
              {authorizedBy && (discountAmount > 0 || surchargeAmount > 0) && (
                <div className="text-[11px] text-slate-400">
                  Autorizado por: <strong className="text-amber-500">{authorizedBy.fullName}</strong>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-2 dark:border-slate-800">
                <span className="text-sm font-bold text-slate-900 dark:text-white">TOTAL</span>
                <span className="text-2xl font-black text-amber-600 dark:text-amber-400">
                  {formatCurrency(total)}
                </span>
              </div>
            </div>

            {/* Optional Customer */}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Cliente (opcional)"
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="WhatsApp (ej. 54911...)"
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            {/* Split Payments */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <CreditCard className="h-3.5 w-3.5" />
                  Medios de Pago
                </span>
                <button
                  type="button"
                  onClick={addPaymentLine}
                  className="text-xs font-bold text-amber-600 hover:text-amber-500 dark:text-amber-400"
                >
                  + Dividir pago
                </button>
              </div>

              {payments.map((p) => (
                <div key={p.rowId} className="flex items-center gap-1.5">
                  <select
                    value={p.method}
                    onChange={(e) =>
                      updatePaymentLine(p.rowId, { method: e.target.value as PaymentMethod })
                    }
                    className="w-36 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={p.amount || ''}
                    onChange={(e) =>
                      updatePaymentLine(p.rowId, { amount: Math.max(0, Number(e.target.value) || 0) })
                    }
                    placeholder={total > 0 ? String(total) : '0'}
                    className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-right text-xs font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => autoFillRemaining(p.rowId)}
                    title="Completar monto exacto"
                    className="rounded-xl border border-slate-300 bg-slate-100 px-2.5 py-2 text-[11px] font-bold text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Exacto
                  </button>
                  {payments.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePaymentLine(p.rowId)}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}

              {total > 0 && paidTotal > 0 && (
                <div className="flex items-center justify-between text-xs font-semibold">
                  {remainingToPay > 0 ? (
                    <span className="text-rose-500">Faltan: {formatCurrency(remainingToPay)}</span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Cubierto ({formatCurrency(paidTotal)})
                    </span>
                  )}
                  {changeAmount > 0 && (
                    <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-emerald-600 dark:text-emerald-400">
                      Vuelto: {formatCurrency(changeAmount)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Finalize button */}
            <button
              type="button"
              disabled={cart.length === 0 || !activeCashSession}
              onClick={handleCheckout}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:from-amber-400 hover:to-orange-400 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Wallet className="h-4 w-4" />
              Finalizar Venta · {formatCurrency(total)}
            </button>
          </div>
        </div>
      </div>

      {/* DISCOUNT / SURCHARGE MODAL */}
      {adjustmentModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {adjustmentModal === 'discount' ? 'Aplicar Descuento ($)' : 'Aplicar Recargo ($)'}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isSupervisor
                ? 'Ingresá el monto fijo en pesos a aplicar sobre la venta.'
                : 'Al confirmar se solicitará el PIN de un Supervisor para aprobar la operación.'}
            </p>
            <input
              type="number"
              min={0}
              step={100}
              autoFocus
              value={adjustmentInput}
              onChange={(e) => setAdjustmentInput(e.target.value)}
              placeholder="Ej. 2000"
              className="mt-4 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustmentModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void applyAdjustment()}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POST-SALE RECEIPT & WHATSAPP MODAL */}
      {completedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-emerald-500/30 bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  ¡Venta Registrada!
                </h3>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Comprobante {completedSale.ticketNumber} · Stock descontado automáticamente
                </p>
              </div>
            </div>

            <div className="mb-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-950">
              <div className="flex justify-between">
                <span className="text-slate-500">Total cobrado:</span>
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(completedSale.total)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>Ítems vendidos:</span>
                <span>{completedSale.items.length} líneas</span>
              </div>
              <div className="border-t border-slate-200 pt-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                {completedSale.payments
                  .map((p) => `${getPaymentMethodLabel(p.method)}: ${formatCurrency(p.amount)}`)
                  .join(' · ')}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => generateSaleTicketPdf(completedSale)}
                className="flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                <Download className="h-4 w-4" />
                Descargar Ticket PDF
              </button>

              <a
                href={buildWhatsAppShareUrl(completedSale)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" />
                Enviar por WhatsApp
              </a>
            </div>

            <button
              type="button"
              onClick={() => setCompletedSale(null)}
              className="mt-3 w-full rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Nueva Venta
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
