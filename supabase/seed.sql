-- =============================================================================
-- FinanceFlow V3 — Semillas del sistema (Categorías y Diccionario Colombia)
-- =============================================================================

insert into public.categories (id, user_id, parent_id, kind, name, slug, icon, color, is_system)
values
  -- Ingresos
  ('10000000-0000-0000-0000-000000000001', null, null, 'income', 'Salario y Nómina', 'salario', 'briefcase', '#059669', true),
  ('10000000-0000-0000-0000-000000000002', null, null, 'income', 'Prima y Prestaciones', 'prestaciones', 'award', '#10b981', true),
  ('10000000-0000-0000-0000-000000000003', null, null, 'income', 'Honorarios e Independiente', 'honorarios', 'laptop', '#0d9488', true),
  ('10000000-0000-0000-0000-000000000004', null, null, 'income', 'Rendimientos y Otros', 'otros-ingresos', 'trending-up', '#14b8a6', true),

  -- Gastos principales
  ('20000000-0000-0000-0000-000000000001', null, null, 'expense', 'Alimentación', 'alimentacion', 'utensils', '#ea580c', true),
  ('20000000-0000-0000-0000-000000000002', null, '20000000-0000-0000-0000-000000000001', 'expense', 'Supermercado', 'supermercado', 'shopping-cart', '#f97316', true),
  ('20000000-0000-0000-0000-000000000003', null, '20000000-0000-0000-0000-000000000001', 'expense', 'Restaurantes y Café', 'restaurantes', 'coffee', '#fb923c', true),
  -- Sección 9: "Domicilios" es subcategoría de Alimentación (categories.parent_id)
  ('20000000-0000-0000-0000-000000000004', null, '20000000-0000-0000-0000-000000000001', 'expense', 'Domicilios', 'domicilios', 'bike', '#fdba74', true),

  ('20000000-0000-0000-0000-000000000005', null, null, 'expense', 'Vivienda y Servicios', 'vivienda', 'home', '#2563eb', true),
  ('20000000-0000-0000-0000-000000000006', null, '20000000-0000-0000-0000-000000000005', 'expense', 'Servicios Públicos y Hogar', 'servicios-publicos', 'zap', '#3b82f6', true),

  ('20000000-0000-0000-0000-000000000007', null, null, 'expense', 'Transporte y Movilidad', 'transporte', 'car', '#7c3aed', true),
  ('20000000-0000-0000-0000-000000000008', null, null, 'expense', 'Suscripciones y Entretenimiento', 'entretenimiento', 'tv', '#db2777', true),
  ('20000000-0000-0000-0000-000000000009', null, null, 'expense', 'Salud y Bienestar', 'salud', 'heart-pulse', '#e11d48', true),
  ('20000000-0000-0000-0000-000000000010', null, null, 'expense', 'Gastos Financieros', 'gastos-financieros', 'landmark', '#64748b', true),
  ('20000000-0000-0000-0000-000000000011', null, null, 'expense', 'Impuestos (GMF 4x1000)', 'impuestos', 'receipt', '#475569', true),
  ('20000000-0000-0000-0000-000000000012', null, null, 'expense', 'Otros Gastos', 'otros-gastos', 'circle-ellipsis', '#94a3b8', true)
on conflict (id) do nothing;

-- Diccionario del sistema de comercios colombianos frecuentes (Sección 9)
insert into public.classification_rules (user_id, pattern, match_type, category_id, priority, origin)
values
  (null, 'rappi', 'contains', '20000000-0000-0000-0000-000000000004', 50, 'system'),
  (null, 'didi food', 'contains', '20000000-0000-0000-0000-000000000004', 55, 'system'),
  (null, 'exito', 'contains', '20000000-0000-0000-0000-000000000002', 50, 'system'),
  (null, 'carulla', 'contains', '20000000-0000-0000-0000-000000000002', 50, 'system'),
  (null, 'tiendas d1', 'contains', '20000000-0000-0000-0000-000000000002', 50, 'system'),
  (null, 'd1', 'exact', '20000000-0000-0000-0000-000000000002', 50, 'system'),
  (null, 'ara', 'exact', '20000000-0000-0000-0000-000000000002', 50, 'system'),
  (null, 'juan valdez', 'contains', '20000000-0000-0000-0000-000000000003', 50, 'system'),
  (null, 'crepes', 'contains', '20000000-0000-0000-0000-000000000003', 50, 'system'),
  (null, 'uber', 'contains', '20000000-0000-0000-0000-000000000007', 50, 'system'),
  (null, 'didi', 'contains', '20000000-0000-0000-0000-000000000007', 45, 'system'),
  (null, 'cabify', 'contains', '20000000-0000-0000-0000-000000000007', 50, 'system'),
  (null, 'terpel', 'contains', '20000000-0000-0000-0000-000000000007', 50, 'system'),
  (null, 'netflix', 'contains', '20000000-0000-0000-0000-000000000008', 50, 'system'),
  (null, 'spotify', 'contains', '20000000-0000-0000-0000-000000000008', 50, 'system'),
  (null, 'epm', 'contains', '20000000-0000-0000-0000-000000000006', 50, 'system'),
  (null, 'enel', 'contains', '20000000-0000-0000-0000-000000000006', 50, 'system'),
  (null, 'claro', 'contains', '20000000-0000-0000-0000-000000000006', 50, 'system'),
  (null, 'movistar', 'contains', '20000000-0000-0000-0000-000000000006', 50, 'system'),
  (null, 'tigo', 'contains', '20000000-0000-0000-0000-000000000006', 50, 'system'),
  (null, 'gmf', 'contains', '20000000-0000-0000-0000-000000000011', 90, 'system'),
  (null, '4x1000', 'contains', '20000000-0000-0000-0000-000000000011', 90, 'system'),
  (null, 'gravamen', 'contains', '20000000-0000-0000-0000-000000000011', 90, 'system'),
  (null, 'cuota de manejo', 'contains', '20000000-0000-0000-0000-000000000010', 80, 'system');
