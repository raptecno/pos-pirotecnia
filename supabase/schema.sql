-- ============================================================================
-- PiroPOS — Esquema PostgreSQL / Supabase
-- Sistema POS y Control de Stock para Local de Fuegos Artificiales (Pirotecnia)
-- Ejecutar completo en el SQL Editor de Supabase
-- ============================================================================

-- Extensiones útiles
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. USUARIOS Y ROLES (Perfiles vinculados a auth.users o gestión interna)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  username TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('supervisor', 'cajero')),
  password_hash TEXT, -- Solo para modo PIN/login simplificado si no se usa Supabase Auth
  supervisor_pin TEXT, -- PIN numérico para autorización rápida de supervisores (ej. '1234')
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. PRODUCTOS SIMPLES (Stock siempre en unidades base individuales)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Tortas', 'Cañas', 'Petardos', 'Bengalas', 'Infantiles')),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  box_price NUMERIC(12, 2) NOT NULL CHECK (box_price >= 0),
  units_per_box INTEGER NOT NULL CHECK (units_per_box >= 1),
  stock_units INTEGER NOT NULL DEFAULT 0 CHECK (stock_units >= 0),
  min_stock_units INTEGER NOT NULL DEFAULT 10 CHECK (min_stock_units >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_code ON public.products (code);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category);

-- ============================================================================
-- 3. COMBOS Y PROMOCIONES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.combos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  promo_price NUMERIC(12, 2) NOT NULL CHECK (promo_price >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.combo_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  combo_id UUID NOT NULL REFERENCES public.combos(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity_units INTEGER NOT NULL CHECK (quantity_units >= 1),
  UNIQUE (combo_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_combo_items_combo ON public.combo_items (combo_id);

-- ============================================================================
-- 4. CAJA DIARIA (Turnos / Arqueos)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.cash_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opened_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  opened_by_name TEXT NOT NULL,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  opening_cash NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  closed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  closed_by_name TEXT,
  closed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  counted_cash NUMERIC(12, 2),
  expected_cash NUMERIC(12, 2),
  difference_cash NUMERIC(12, 2),
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_cash_sessions_status ON public.cash_sessions (status);

CREATE TABLE IF NOT EXISTS public.cash_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.cash_sessions(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('efectivo', 'transferencia', 'debito', 'credito', 'qr')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  user_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_movements_session ON public.cash_movements (session_id);

-- ============================================================================
-- 5. VENTAS, ÍTEMS Y PAGOS DIVIDIDOS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT UNIQUE NOT NULL,
  session_id UUID REFERENCES public.cash_sessions(id) ON DELETE SET NULL,
  cashier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  cashier_name TEXT NOT NULL,
  customer_name TEXT,
  customer_phone TEXT,
  subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  surcharge_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (surcharge_amount >= 0),
  total NUMERIC(12, 2) NOT NULL CHECK (total >= 0),
  authorized_by_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  authorized_by_name TEXT,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'voided')),
  voided_at TIMESTAMPTZ,
  voided_by_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  voided_by_name TEXT,
  void_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_created_at ON public.sales (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_session ON public.sales (session_id);

CREATE TABLE IF NOT EXISTS public.sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('product', 'combo')),
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  combo_id UUID REFERENCES public.combos(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  sale_mode TEXT NOT NULL CHECK (sale_mode IN ('unit', 'box', 'combo')),
  quantity INTEGER NOT NULL CHECK (quantity >= 1),
  units_per_box INTEGER NOT NULL DEFAULT 1,
  total_base_units INTEGER NOT NULL CHECK (total_base_units >= 1),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON public.sale_items (sale_id);

CREATE TABLE IF NOT EXISTS public.sale_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('efectivo', 'transferencia', 'debito', 'credito', 'qr')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_sale_payments_sale ON public.sale_payments (sale_id);

-- ============================================================================
-- 6. MOVIMIENTOS DE STOCK
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  product_code TEXT NOT NULL,
  product_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('sale', 'void_return', 'restock', 'adjustment')),
  quantity_delta INTEGER NOT NULL,
  previous_stock INTEGER NOT NULL,
  new_stock INTEGER NOT NULL,
  reason TEXT NOT NULL,
  reference_id TEXT,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  user_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON public.stock_movements (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements (product_id);

-- ============================================================================
-- 7. LOG DE AUDITORÍA (audit_logs)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  action TEXT NOT NULL CHECK (
    action IN (
      'sale_created',
      'sale_voided',
      'discount_authorized',
      'surcharge_authorized',
      'item_void_authorized',
      'stock_restock',
      'stock_adjustment',
      'product_created',
      'product_updated',
      'combo_created',
      'combo_updated',
      'cash_opened',
      'cash_movement',
      'cash_closed',
      'user_created',
      'user_updated',
      'login'
    )
  ),
  executed_by_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  executed_by_name TEXT NOT NULL,
  executed_by_role TEXT NOT NULL,
  authorized_by_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  authorized_by_name TEXT,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs (action);

-- ============================================================================
-- 8. TRIGGERS DE UPDATED_AT
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_products_updated_at ON public.products;
CREATE TRIGGER set_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_combos_updated_at ON public.combos;
CREATE TRIGGER set_combos_updated_at
  BEFORE UPDATE ON public.combos
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================================
-- 9. ROW LEVEL SECURITY (RLS) Y POLÍTICAS POR ROL
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combo_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Función auxiliar para verificar si el usuario autenticado es supervisor
CREATE OR REPLACE FUNCTION public.is_supervisor()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid()
      AND role = 'supervisor'
      AND active = TRUE
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Función auxiliar para verificar si el usuario está autenticado y activo
CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid()
      AND active = TRUE
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- PROFILES: lectura para staff autenticado, escritura solo supervisor
CREATE POLICY "profiles_select_staff" ON public.profiles
  FOR SELECT USING (auth.role() = 'authenticated' OR auth.role() = 'anon');
CREATE POLICY "profiles_manage_supervisor" ON public.profiles
  FOR ALL USING (public.is_supervisor());

-- PRODUCTS: lectura para todo el staff, creación/edición solo supervisor
CREATE POLICY "products_select_staff" ON public.products
  FOR SELECT USING (public.is_active_staff() OR auth.role() = 'anon');
CREATE POLICY "products_insert_supervisor" ON public.products
  FOR INSERT WITH CHECK (public.is_supervisor());
CREATE POLICY "products_update_supervisor" ON public.products
  FOR UPDATE USING (public.is_supervisor());
CREATE POLICY "products_delete_supervisor" ON public.products
  FOR DELETE USING (public.is_supervisor());

-- COMBOS & COMBO_ITEMS: lectura staff, escritura solo supervisor
CREATE POLICY "combos_select_staff" ON public.combos
  FOR SELECT USING (public.is_active_staff() OR auth.role() = 'anon');
CREATE POLICY "combos_manage_supervisor" ON public.combos
  FOR ALL USING (public.is_supervisor());

CREATE POLICY "combo_items_select_staff" ON public.combo_items
  FOR SELECT USING (public.is_active_staff() OR auth.role() = 'anon');
CREATE POLICY "combo_items_manage_supervisor" ON public.combo_items
  FOR ALL USING (public.is_supervisor());

-- CASH SESSIONS & MOVEMENTS: staff activo puede leer, abrir, registrar movimientos y cerrar
CREATE POLICY "cash_sessions_staff" ON public.cash_sessions
  FOR ALL USING (public.is_active_staff());
CREATE POLICY "cash_movements_staff" ON public.cash_movements
  FOR ALL USING (public.is_active_staff());

-- SALES, SALE_ITEMS, SALE_PAYMENTS: staff puede leer y crear; anular (update) solo supervisor
CREATE POLICY "sales_select_staff" ON public.sales
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "sales_insert_staff" ON public.sales
  FOR INSERT WITH CHECK (public.is_active_staff());
CREATE POLICY "sales_update_supervisor" ON public.sales
  FOR UPDATE USING (public.is_supervisor());

CREATE POLICY "sale_items_select_staff" ON public.sale_items
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "sale_items_insert_staff" ON public.sale_items
  FOR INSERT WITH CHECK (public.is_active_staff());

CREATE POLICY "sale_payments_select_staff" ON public.sale_payments
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "sale_payments_insert_staff" ON public.sale_payments
  FOR INSERT WITH CHECK (public.is_active_staff());

-- STOCK MOVEMENTS: staff puede leer y registrar salidas por venta; ajustes/reposición supervisor
CREATE POLICY "stock_movements_select_staff" ON public.stock_movements
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "stock_movements_insert_staff" ON public.stock_movements
  FOR INSERT WITH CHECK (public.is_active_staff());

-- AUDIT LOGS: inmutable (solo insert para staff y select para supervisor)
CREATE POLICY "audit_logs_insert_staff" ON public.audit_logs
  FOR INSERT WITH CHECK (public.is_active_staff());
CREATE POLICY "audit_logs_select_supervisor" ON public.audit_logs
  FOR SELECT USING (public.is_supervisor());

-- ============================================================================
-- 10. DATOS INICIALES DEMO (Opcional)
-- ============================================================================
INSERT INTO public.profiles (username, full_name, role, supervisor_pin, active)
VALUES
  ('supervisor', 'Carlos Méndez (Supervisor)', 'supervisor', '1234', TRUE),
  ('cajero', 'Lucía Gómez (Cajera)', 'cajero', NULL, TRUE)
ON CONFLICT (username) DO NOTHING;
