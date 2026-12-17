-- ============================================================================
-- PiroPOS — Esquema PostgreSQL / Supabase (Producción + RLS Hardened)
-- Sistema POS y Control de Stock para Local de Fuegos Artificiales (Pirotecnia)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. USUARIOS Y ROLES (Vinculados a auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  username TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('supervisor', 'cajero')),
  password_hash TEXT,
  supervisor_pin TEXT,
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
CREATE INDEX IF NOT EXISTS idx_combo_items_product ON public.combo_items (product_id);

-- ============================================================================
-- 4. CAJA DIARIA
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
CREATE INDEX IF NOT EXISTS idx_cash_sessions_opened_by ON public.cash_sessions (opened_by);
CREATE INDEX IF NOT EXISTS idx_cash_sessions_closed_by ON public.cash_sessions (closed_by);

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
CREATE INDEX IF NOT EXISTS idx_cash_movements_user ON public.cash_movements (user_id);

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
CREATE INDEX IF NOT EXISTS idx_sales_cashier ON public.sales (cashier_id);
CREATE INDEX IF NOT EXISTS idx_sales_authorized_by ON public.sales (authorized_by_id);
CREATE INDEX IF NOT EXISTS idx_sales_voided_by ON public.sales (voided_by_id);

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
  subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
  combo_components_snapshot JSONB
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON public.sale_items (sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON public.sale_items (product_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_combo ON public.sale_items (combo_id);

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
CREATE INDEX IF NOT EXISTS idx_stock_movements_user ON public.stock_movements (user_id);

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
CREATE INDEX IF NOT EXISTS idx_audit_logs_executed_by ON public.audit_logs (executed_by_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_authorized_by ON public.audit_logs (authorized_by_id);

-- ============================================================================
-- 8. TRIGGERS Y HELPERS EN SCHEMA PRIVADO
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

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

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = (SELECT auth.uid())
      AND active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION private.is_supervisor()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = (SELECT auth.uid())
      AND role = 'supervisor'
      AND active = TRUE
  );
$$;

REVOKE ALL ON FUNCTION private.is_active_staff() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_supervisor() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_active_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_supervisor() TO authenticated;

CREATE OR REPLACE FUNCTION private.enforce_product_update_permissions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL AND NOT private.is_supervisor() THEN
    IF NEW.code IS DISTINCT FROM OLD.code
      OR NEW.name IS DISTINCT FROM OLD.name
      OR NEW.category IS DISTINCT FROM OLD.category
      OR NEW.unit_price IS DISTINCT FROM OLD.unit_price
      OR NEW.box_price IS DISTINCT FROM OLD.box_price
      OR NEW.units_per_box IS DISTINCT FROM OLD.units_per_box
      OR NEW.min_stock_units IS DISTINCT FROM OLD.min_stock_units
      OR NEW.active IS DISTINCT FROM OLD.active
    THEN
      RAISE EXCEPTION 'Solo un Supervisor puede modificar precios o datos de productos';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_product_update_permissions() FROM PUBLIC;

DROP TRIGGER IF EXISTS check_product_update_permissions ON public.products;
CREATE TRIGGER check_product_update_permissions
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION private.enforce_product_update_permissions();

-- ============================================================================
-- 9. ROW LEVEL SECURITY (RLS — Solo usuarios autenticados)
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

CREATE POLICY "profiles_select_staff" ON public.profiles FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "profiles_insert_supervisor" ON public.profiles FOR INSERT TO authenticated WITH CHECK (private.is_supervisor());
CREATE POLICY "profiles_update_supervisor" ON public.profiles FOR UPDATE TO authenticated USING (private.is_supervisor()) WITH CHECK (private.is_supervisor());
CREATE POLICY "profiles_delete_supervisor" ON public.profiles FOR DELETE TO authenticated USING (private.is_supervisor());

CREATE POLICY "products_select_staff" ON public.products FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "products_insert_supervisor" ON public.products FOR INSERT TO authenticated WITH CHECK (private.is_supervisor());
CREATE POLICY "products_update_staff" ON public.products FOR UPDATE TO authenticated USING (private.is_active_staff()) WITH CHECK (private.is_active_staff());
CREATE POLICY "products_delete_supervisor" ON public.products FOR DELETE TO authenticated USING (private.is_supervisor());

CREATE POLICY "combos_select_staff" ON public.combos FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "combos_insert_supervisor" ON public.combos FOR INSERT TO authenticated WITH CHECK (private.is_supervisor());
CREATE POLICY "combos_update_supervisor" ON public.combos FOR UPDATE TO authenticated USING (private.is_supervisor()) WITH CHECK (private.is_supervisor());
CREATE POLICY "combos_delete_supervisor" ON public.combos FOR DELETE TO authenticated USING (private.is_supervisor());

CREATE POLICY "combo_items_select_staff" ON public.combo_items FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "combo_items_insert_supervisor" ON public.combo_items FOR INSERT TO authenticated WITH CHECK (private.is_supervisor());
CREATE POLICY "combo_items_update_supervisor" ON public.combo_items FOR UPDATE TO authenticated USING (private.is_supervisor()) WITH CHECK (private.is_supervisor());
CREATE POLICY "combo_items_delete_supervisor" ON public.combo_items FOR DELETE TO authenticated USING (private.is_supervisor());

CREATE POLICY "cash_sessions_select_staff" ON public.cash_sessions FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "cash_sessions_insert_staff" ON public.cash_sessions FOR INSERT TO authenticated WITH CHECK (private.is_active_staff());
CREATE POLICY "cash_sessions_update_staff" ON public.cash_sessions FOR UPDATE TO authenticated USING (private.is_active_staff()) WITH CHECK (private.is_active_staff());

CREATE POLICY "cash_movements_select_staff" ON public.cash_movements FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "cash_movements_insert_staff" ON public.cash_movements FOR INSERT TO authenticated WITH CHECK (private.is_active_staff());

CREATE POLICY "sales_select_staff" ON public.sales FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "sales_insert_staff" ON public.sales FOR INSERT TO authenticated WITH CHECK (private.is_active_staff());
CREATE POLICY "sales_update_staff" ON public.sales FOR UPDATE TO authenticated USING (private.is_active_staff()) WITH CHECK (private.is_active_staff());

CREATE POLICY "sale_items_select_staff" ON public.sale_items FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "sale_items_insert_staff" ON public.sale_items FOR INSERT TO authenticated WITH CHECK (private.is_active_staff());

CREATE POLICY "sale_payments_select_staff" ON public.sale_payments FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "sale_payments_insert_staff" ON public.sale_payments FOR INSERT TO authenticated WITH CHECK (private.is_active_staff());

CREATE POLICY "stock_movements_select_staff" ON public.stock_movements FOR SELECT TO authenticated USING (private.is_active_staff());
CREATE POLICY "stock_movements_insert_staff" ON public.stock_movements FOR INSERT TO authenticated WITH CHECK (private.is_active_staff());

CREATE POLICY "audit_logs_insert_staff" ON public.audit_logs FOR INSERT TO authenticated WITH CHECK (private.is_active_staff());
CREATE POLICY "audit_logs_select_supervisor" ON public.audit_logs FOR SELECT TO authenticated USING (private.is_supervisor());

-- ============================================================================
-- 10. REALTIME (Sincronización automática en vivo entre PCs y tablets)
-- ============================================================================
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'profiles',
    'products',
    'combos',
    'combo_items',
    'cash_sessions',
    'cash_movements',
    'sales',
    'stock_movements',
    'audit_logs'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
