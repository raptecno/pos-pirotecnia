import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Box,
  Edit3,
  Gift,
  History,
  Lock,
  Package,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getComboAvailableStock, getComboRegularValue } from '../services/dataService';
import {
  PRODUCT_CATEGORIES,
  type Combo,
  type ComboItem,
  type Product,
  type ProductCategory,
} from '../types';
import {
  formatCurrency,
  formatDateTime,
  getCategoryColor,
  getStockMovementLabel,
} from '../utils/formatters';

export function InventoryView() {
  const { db, currentUser, saveProduct, adjustProductStock, saveCombo, notify } = useApp();
  const isSupervisor = currentUser?.role === 'supervisor';

  const [tab, setTab] = useState<'products' | 'combos' | 'movements'>('products');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Todas' | ProductCategory>('Todas');

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pCode, setPCode] = useState('');
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState<ProductCategory>('Tortas');
  const [pUnitPrice, setPUnitPrice] = useState('');
  const [pBoxPrice, setPBoxPrice] = useState('');
  const [pUnitsPerBox, setPUnitsPerBox] = useState('12');
  const [pStockUnits, setPStockUnits] = useState('0');
  const [pMinStockUnits, setPMinStockUnits] = useState('10');

  // Stock restock/adjust modal
  const [stockModal, setStockModal] = useState<{
    product: Product;
    type: 'restock' | 'adjustment';
  } | null>(null);
  const [stockDeltaInput, setStockDeltaInput] = useState('');
  const [stockInputMode, setStockInputMode] = useState<'units' | 'boxes'>('units');
  const [stockReason, setStockReason] = useState('');

  // Combo modal state
  const [comboModalOpen, setComboModalOpen] = useState(false);
  const [editingCombo, setEditingCombo] = useState<Combo | null>(null);
  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cDescription, setCDescription] = useState('');
  const [cPromoPrice, setCPromoPrice] = useState('');
  const [cItems, setCItems] = useState<ComboItem[]>([]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.products.filter((p) => {
      const catOk = categoryFilter === 'Todas' || p.category === categoryFilter;
      const qOk = !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [db.products, search, categoryFilter]);

  const openNewProduct = () => {
    setEditingProduct(null);
    setPCode('');
    setPName('');
    setPCategory('Tortas');
    setPUnitPrice('');
    setPBoxPrice('');
    setPUnitsPerBox('12');
    setPStockUnits('20');
    setPMinStockUnits('10');
    setProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setPCode(product.code);
    setPName(product.name);
    setPCategory(product.category);
    setPUnitPrice(String(product.unitPrice));
    setPBoxPrice(String(product.boxPrice));
    setPUnitsPerBox(String(product.unitsPerBox));
    setPStockUnits(String(product.stockUnits));
    setPMinStockUnits(String(product.minStockUnits));
    setProductModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveProduct({
      id: editingProduct?.id,
      code: pCode,
      name: pName,
      category: pCategory,
      unitPrice: Number(pUnitPrice) || 0,
      boxPrice: Number(pBoxPrice) || 0,
      unitsPerBox: Math.max(1, Number(pUnitsPerBox) || 1),
      stockUnits: Math.max(0, Number(pStockUnits) || 0),
      minStockUnits: Math.max(0, Number(pMinStockUnits) || 0),
    });
    if (!res.ok) {
      notify('error', res.error ?? 'Error al guardar producto');
      return;
    }
    setProductModalOpen(false);
  };

  const openStockModal = (product: Product, type: 'restock' | 'adjustment') => {
    setStockModal({ product, type });
    setStockDeltaInput('');
    setStockInputMode(type === 'restock' ? 'boxes' : 'units');
    setStockReason('');
  };

  const handleStockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModal) return;
    const rawQty = Number(stockDeltaInput);
    if (!rawQty) {
      notify('error', 'Ingresá una cantidad válida distinta de cero.');
      return;
    }
    const deltaUnits =
      stockInputMode === 'boxes' ? rawQty * stockModal.product.unitsPerBox : rawQty;

    if (stockModal.type === 'restock' && deltaUnits <= 0) {
      notify('error', 'Una reposición de mercadería debe ser mayor a cero.');
      return;
    }

    const res = adjustProductStock({
      productId: stockModal.product.id,
      type: stockModal.type,
      quantityDelta: deltaUnits,
      reason: stockReason,
    });
    if (!res.ok) {
      notify('error', res.error ?? 'Error al actualizar stock');
      return;
    }
    setStockModal(null);
  };

  const openNewCombo = () => {
    setEditingCombo(null);
    setCCode('');
    setCName('');
    setCDescription('');
    setCPromoPrice('');
    setCItems(
      db.products[0] ? [{ productId: db.products[0].id, quantityUnits: 1 }] : []
    );
    setComboModalOpen(true);
  };

  const openEditCombo = (combo: Combo) => {
    setEditingCombo(combo);
    setCCode(combo.code);
    setCName(combo.name);
    setCDescription(combo.description);
    setCPromoPrice(String(combo.promoPrice));
    setCItems([...combo.items]);
    setComboModalOpen(true);
  };

  const handleSaveCombo = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveCombo({
      id: editingCombo?.id,
      code: cCode,
      name: cName,
      description: cDescription,
      promoPrice: Number(cPromoPrice) || 0,
      items: cItems.filter((i) => i.productId && i.quantityUnits > 0),
    });
    if (!res.ok) {
      notify('error', res.error ?? 'Error al guardar combo');
      return;
    }
    setComboModalOpen(false);
  };

  const comboDraftRegularValue = useMemo(() => {
    return cItems.reduce((sum, ci) => {
      const prod = db.products.find((p) => p.id === ci.productId);
      return sum + (prod ? prod.unitPrice * ci.quantityUnits : 0);
    }, 0);
  }, [cItems, db.products]);

  return (
    <div className="space-y-5">
      {!isSupervisor && (
        <div className="flex items-center gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-700 dark:text-sky-300">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            <strong>Modo Consulta (Cajero):</strong> Podés consultar precios y stock en tiempo real. Crear productos, editar precios, reponer mercadería o ajustar stock está restringido al rol Supervisor.
          </span>
        </div>
      )}

      {/* Header + Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'products'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Package className="h-4 w-4" />
            Productos ({db.products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('combos')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'combos'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Gift className="h-4 w-4" />
            Combos ({db.combos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'movements'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <History className="h-4 w-4" />
            Movimientos de Stock
          </button>
        </div>

        {isSupervisor && tab === 'products' && (
          <button
            type="button"
            onClick={openNewProduct}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            Nuevo Producto
          </button>
        )}

        {isSupervisor && tab === 'combos' && (
          <button
            type="button"
            onClick={openNewCombo}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            Crear Combo
          </button>
        )}
      </div>

      {/* TAB: PRODUCTS */}
      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar por código o nombre..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['Todas', ...PRODUCT_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    categoryFilter === cat
                      ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Código</th>
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3">Categoría</th>
                  <th className="px-4 py-3 text-right">Precio Unit.</th>
                  <th className="px-4 py-3 text-right">Precio Caja</th>
                  <th className="px-4 py-3 text-center">Stock Base</th>
                  {isSupervisor && <th className="px-4 py-3 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProducts.map((p) => {
                  const isLow = p.stockUnits <= p.minStockUnits;
                  const boxes = Math.floor(p.stockUnits / p.unitsPerBox);
                  const remainder = p.stockUnits % p.unitsPerBox;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                        {p.code}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {p.name}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getCategoryColor(
                            p.category
                          )}`}
                        >
                          {p.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-slate-200">
                        {formatCurrency(p.unitPrice)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {formatCurrency(p.boxPrice)}
                        </div>
                        <div className="text-[11px] text-slate-400">x {p.unitsPerBox} u.</div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div
                          className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-extrabold ${
                            isLow
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {isLow && <AlertTriangle className="h-3.5 w-3.5" />}
                          {p.stockUnits} u.
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {boxes} cajas {remainder > 0 ? `+ ${remainder} u.` : ''} (mín {p.minStockUnits})
                        </div>
                      </td>
                      {isSupervisor && (
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openStockModal(p, 'restock')}
                              title="Reponer mercadería"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-500/25 dark:text-emerald-400"
                            >
                              <PackagePlus className="h-3.5 w-3.5" />
                              Reponer
                            </button>
                            <button
                              type="button"
                              onClick={() => openStockModal(p, 'adjustment')}
                              title="Ajuste manual de stock"
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1.5 text-xs font-bold text-sky-600 hover:bg-sky-500/25 dark:text-sky-400"
                            >
                              <ArrowDownUp className="h-3.5 w-3.5" />
                              Ajustar
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              title="Editar producto y precios"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: COMBOS */}
      {tab === 'combos' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {db.combos.map((combo) => {
            const avail = getComboAvailableStock(combo, db.products);
            const regular = getComboRegularValue(combo, db.products);
            const saving = Math.max(0, regular - combo.promoPrice);
            return (
              <div
                key={combo.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                        {combo.code}
                      </span>
                      <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                        {combo.name}
                      </h3>
                    </div>
                    {isSupervisor && (
                      <button
                        type="button"
                        onClick={() => openEditCombo(combo)}
                        className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {combo.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {combo.description}
                    </p>
                  )}

                  <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/70">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Componentes (descuenta stock individual):
                    </div>
                    {combo.items.map((ci) => {
                      const prod = db.products.find((p) => p.id === ci.productId);
                      return (
                        <div
                          key={ci.productId}
                          className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300"
                        >
                          <span>
                            <strong className="text-amber-600 dark:text-amber-400">
                              {ci.quantityUnits} u.
                            </strong>{' '}
                            {prod ? `${prod.code} — ${prod.name}` : 'Producto eliminado'}
                          </span>
                          <span className="text-slate-400">
                            Stock: {prod?.stockUnits ?? 0} u.
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div>
                    <div className="text-xs text-slate-400">
                      Valor individual: <span className="line-through">{formatCurrency(regular)}</span>{' '}
                      {saving > 0 && (
                        <span className="font-bold text-emerald-500">
                          (Ahorro {formatCurrency(saving)})
                        </span>
                      )}
                    </div>
                    <div className="text-xl font-black text-amber-600 dark:text-amber-400">
                      {formatCurrency(combo.promoPrice)}
                    </div>
                  </div>
                  <div
                    className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                      avail > 0
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/15 text-rose-500'
                    }`}
                  >
                    Armables: {avail}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB: STOCK MOVEMENTS */}
      {tab === 'movements' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Fecha y Hora</th>
                <th className="px-4 py-3">Producto</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3 text-right">Variación</th>
                <th className="px-4 py-3 text-center">Stock Ant. → Nuevo</th>
                <th className="px-4 py-3">Motivo</th>
                <th className="px-4 py-3">Usuario</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.stockMovements.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    {formatDateTime(m.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                      {m.productCode}
                    </span>{' '}
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {m.productName}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {getStockMovementLabel(m.type)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-extrabold">
                    <span
                      className={
                        m.quantityDelta > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-500'
                      }
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta} u.
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-mono text-xs text-slate-500 dark:text-slate-400">
                    {m.previousStock} → <strong className="text-slate-900 dark:text-white">{m.newStock}</strong>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {m.reason}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    {m.userName}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* PRODUCT CREATE/EDIT MODAL */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingProduct ? `Editar ${editingProduct.code}` : 'Nuevo Producto de Pirotecnia'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-500">
                    Código interno *
                  </label>
                  <input
                    required
                    value={pCode}
                    onChange={(e) => setPCode(e.target.value)}
                    placeholder="Ej. CAÑ-02"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono uppercase text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-500">Categoría *</label>
                  <select
                    value={pCategory}
                    onChange={(e) => setPCategory(e.target.value as ProductCategory)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">Nombre *</label>
                <input
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="Ej. Caña Voladora Doble Trueno"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-500">
                    Precio Unitario ($)
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={pUnitPrice}
                    onChange={(e) => setPUnitPrice(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-500">
                    Precio Caja ($)
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={pBoxPrice}
                    onChange={(e) => setPBoxPrice(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-500">
                    Unidades / Caja
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={pUnitsPerBox}
                    onChange={(e) => setPUnitsPerBox(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {!editingProduct && (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-500">
                      Stock Inicial (unidades base)
                    </label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={pStockUnits}
                      onChange={(e) => setPStockUnits(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                )}
                <div className={editingProduct ? 'col-span-2' : ''}>
                  <label className="mb-1 block text-xs font-bold text-slate-500">
                    Stock Mínimo de Alerta (unidades)
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={pMinStockUnits}
                    onChange={(e) => setPMinStockUnits(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Guardar Producto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESTOCK / MANUAL ADJUSTMENT MODAL */}
      {stockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {stockModal.type === 'restock'
                    ? 'Reponer Mercadería'
                    : 'Ajuste Manual de Stock'}
                </h3>
                <p className="text-xs text-slate-500">
                  {stockModal.product.code} — {stockModal.product.name} (Actual:{' '}
                  <strong>{stockModal.product.stockUnits} u.</strong>)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStockModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleStockSubmit} className="space-y-4">
              <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setStockInputMode('boxes')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold ${
                    stockInputMode === 'boxes'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-500 dark:text-slate-300'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  Por Cajas ({stockModal.product.unitsPerBox}u c/u)
                </button>
                <button
                  type="button"
                  onClick={() => setStockInputMode('units')}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-bold ${
                    stockInputMode === 'units'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-500 dark:text-slate-300'
                  }`}
                >
                  Unidades Sueltas
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">
                  {stockModal.type === 'restock'
                    ? `Cantidad a ingresar (${stockInputMode === 'boxes' ? 'cajas' : 'unidades'})`
                    : `Diferencia (+ suma / - resta en ${stockInputMode === 'boxes' ? 'cajas' : 'unidades'})`}
                </label>
                <input
                  required
                  type="number"
                  value={stockDeltaInput}
                  onChange={(e) => setStockDeltaInput(e.target.value)}
                  placeholder={stockModal.type === 'restock' ? 'Ej. 5' : 'Ej. -3 o +10'}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                {Number(stockDeltaInput) !== 0 && !Number.isNaN(Number(stockDeltaInput)) && (
                  <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                    Impacto en unidades base:{' '}
                    <strong>
                      {stockInputMode === 'boxes'
                        ? Number(stockDeltaInput) * stockModal.product.unitsPerBox
                        : Number(stockDeltaInput)}{' '}
                      u.
                    </strong>{' '}
                    → Nuevo stock:{' '}
                    <strong>
                      {stockModal.product.stockUnits +
                        (stockInputMode === 'boxes'
                          ? Number(stockDeltaInput) * stockModal.product.unitsPerBox
                          : Number(stockDeltaInput))}{' '}
                      u.
                    </strong>
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">
                  Motivo obligatorio *
                </label>
                <input
                  required
                  value={stockReason}
                  onChange={(e) => setStockReason(e.target.value)}
                  placeholder={
                    stockModal.type === 'restock'
                      ? 'Ej. Remito proveedor #442'
                      : 'Ej. Mercadería dañada / conteo físico'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStockModal(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Confirmar Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COMBO CREATE/EDIT MODAL */}
      {comboModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingCombo ? `Editar Combo ${editingCombo.code}` : 'Nuevo Combo / Promoción'}
              </h3>
              <button
                type="button"
                onClick={() => setComboModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCombo} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-500">
                    Código del Combo *
                  </label>
                  <input
                    required
                    value={cCode}
                    onChange={(e) => setCCode(e.target.value)}
                    placeholder="Ej. CMB-NAV"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono uppercase text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-500">
                    Precio Promocional ($) *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={cPromoPrice}
                    onChange={(e) => setCPromoPrice(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">Nombre *</label>
                <input
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Ej. Combo Navidad Infantil"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-500">Descripción</label>
                <input
                  value={cDescription}
                  onChange={(e) => setCDescription(e.target.value)}
                  placeholder="Detalle breve del combo..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-amber-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {/* Components builder */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">
                    Productos que integran el combo
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextProd =
                        db.products.find((p) => !cItems.some((ci) => ci.productId === p.id)) ??
                        db.products[0];
                      if (nextProd) {
                        setCItems([...cItems, { productId: nextProd.id, quantityUnits: 1 }]);
                      }
                    }}
                    className="text-xs font-bold text-amber-600 hover:text-amber-500 dark:text-amber-400"
                  >
                    + Agregar producto
                  </button>
                </div>

                {cItems.map((ci, idx) => (
                  <div key={`${ci.productId}-${idx}`} className="flex items-center gap-2">
                    <select
                      value={ci.productId}
                      onChange={(e) =>
                        setCItems(
                          cItems.map((row, i) =>
                            i === idx ? { ...row, productId: e.target.value } : row
                          )
                        )
                      }
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {db.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name} ({formatCurrency(p.unitPrice)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={ci.quantityUnits}
                      onChange={(e) =>
                        setCItems(
                          cItems.map((row, i) =>
                            i === idx
                              ? { ...row, quantityUnits: Math.max(1, Number(e.target.value) || 1) }
                              : row
                          )
                        )
                      }
                      className="w-20 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-center text-xs font-bold text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <span className="text-xs text-slate-400">u.</span>
                    <button
                      type="button"
                      disabled={cItems.length <= 1}
                      onClick={() => setCItems(cItems.filter((_, i) => i !== idx))}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs dark:border-slate-800">
                  <span className="text-slate-500">Suma a precio unitario regular:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {formatCurrency(comboDraftRegularValue)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setComboModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Guardar Combo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
