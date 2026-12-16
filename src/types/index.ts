export type Role = 'supervisor' | 'cajero';

export type ProductCategory =
  | 'Tortas'
  | 'Cañas'
  | 'Petardos'
  | 'Bengalas'
  | 'Infantiles';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Tortas',
  'Cañas',
  'Petardos',
  'Bengalas',
  'Infantiles',
];

export type PaymentMethod =
  | 'efectivo'
  | 'transferencia'
  | 'debito'
  | 'credito'
  | 'qr';

export const PAYMENT_METHODS: { id: PaymentMethod; label: string; shortLabel: string }[] = [
  { id: 'efectivo', label: 'Efectivo', shortLabel: 'Efectivo' },
  { id: 'transferencia', label: 'Transferencia', shortLabel: 'Transf.' },
  { id: 'debito', label: 'Tarjeta de Débito', shortLabel: 'Débito' },
  { id: 'credito', label: 'Tarjeta de Crédito', shortLabel: 'Crédito' },
  { id: 'qr', label: 'QR (Mercado Pago)', shortLabel: 'QR MP' },
];

export type SaleMode = 'unit' | 'box' | 'combo';

export interface UserProfile {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  password: string;
  supervisorPin?: string;
  active: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  category: ProductCategory;
  unitPrice: number;
  boxPrice: number;
  unitsPerBox: number;
  stockUnits: number;
  minStockUnits: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ComboItem {
  productId: string;
  quantityUnits: number;
}

export interface Combo {
  id: string;
  code: string;
  name: string;
  description: string;
  promoPrice: number;
  items: ComboItem[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  cartId: string;
  itemType: 'product' | 'combo';
  productId?: string;
  comboId?: string;
  code: string;
  name: string;
  saleMode: SaleMode;
  quantity: number;
  unitsPerBox: number;
  unitPrice: number;
  boxPrice: number;
  promoPrice?: number;
}

export interface SaleItem {
  id: string;
  itemType: 'product' | 'combo';
  productId?: string;
  comboId?: string;
  code: string;
  name: string;
  saleMode: SaleMode;
  quantity: number;
  unitsPerBox: number;
  totalBaseUnits: number;
  unitPrice: number;
  subtotal: number;
  comboComponentsSnapshot?: { productId: string; code: string; name: string; quantityUnits: number }[];
}

export interface SalePayment {
  id: string;
  method: PaymentMethod;
  amount: number;
}

export interface Sale {
  id: string;
  ticketNumber: string;
  sessionId?: string;
  cashierId: string;
  cashierName: string;
  customerName?: string;
  customerPhone?: string;
  items: SaleItem[];
  payments: SalePayment[];
  subtotal: number;
  discountAmount: number;
  surchargeAmount: number;
  total: number;
  authorizedById?: string;
  authorizedByName?: string;
  status: 'completed' | 'voided';
  voidedAt?: string;
  voidedById?: string;
  voidedByName?: string;
  voidReason?: string;
  createdAt: string;
}

export interface CashSession {
  id: string;
  openedById: string;
  openedByName: string;
  openedAt: string;
  openingCash: number;
  closedById?: string;
  closedByName?: string;
  closedAt?: string;
  status: 'open' | 'closed';
  countedCash?: number;
  expectedCash?: number;
  differenceCash?: number;
  notes?: string;
}

export interface CashMovement {
  id: string;
  sessionId: string;
  type: 'income' | 'expense';
  paymentMethod: PaymentMethod;
  amount: number;
  reason: string;
  userId: string;
  userName: string;
  createdAt: string;
}

export type StockMovementType = 'sale' | 'void_return' | 'restock' | 'adjustment';

export interface StockMovement {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  type: StockMovementType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  referenceId?: string;
  userId: string;
  userName: string;
  createdAt: string;
}

export type AuditAction =
  | 'sale_created'
  | 'sale_voided'
  | 'discount_authorized'
  | 'surcharge_authorized'
  | 'item_void_authorized'
  | 'stock_restock'
  | 'stock_adjustment'
  | 'product_created'
  | 'product_updated'
  | 'combo_created'
  | 'combo_updated'
  | 'cash_opened'
  | 'cash_movement'
  | 'cash_closed'
  | 'user_created'
  | 'user_updated'
  | 'login';

export interface AuditLog {
  id: string;
  createdAt: string;
  action: AuditAction;
  executedById: string;
  executedByName: string;
  executedByRole: Role;
  authorizedById?: string;
  authorizedByName?: string;
  entityType: string;
  entityId?: string;
  details: string;
}

export interface AppDatabase {
  users: UserProfile[];
  products: Product[];
  combos: Combo[];
  sales: Sale[];
  cashSessions: CashSession[];
  cashMovements: CashMovement[];
  stockMovements: StockMovement[];
  auditLogs: AuditLog[];
  ticketSequence: number;
}
