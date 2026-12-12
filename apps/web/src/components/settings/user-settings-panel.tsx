'use client';

import React, { useState } from 'react';
import {
  Bell,
  Briefcase,
  Check,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Landmark,
  LogOut,
  MapPin,
  Moon,
  RefreshCw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import {
  formatCOP,
  minorToPesos,
  pesosToMinor,
  type CoreAccount,
} from '@financeflow/core';
import {
  canAccessAdminPanel,
  normalizeFinanceUser,
  ROLE_CATALOG,
  saveActiveUserSession,
  type FinanceUser,
} from '@/lib/supabase/client';
import { GoogleLogoSvg, saveKnownAccount } from '@/components/auth/auth-screen';
import { BankBrandLogo } from '@/components/ui/visual-components';

const COLOMBIA_CITIES = [
  'Medellín, CO',
  'Bogotá D.C., CO',
  'Cali, CO',
  'Barranquilla, CO',
  'Bucaramanga, CO',
  'Cartagena, CO',
  'Pereira, CO',
  'Manizales, CO',
];

export function UserSettingsPanel({
  currentUser,
  accounts,
  currentMonthExpenseMinor,
  gmfUsageRatio,
  isDark,
  dataConsent,
  aiConsent,
  onToggleTheme,
  onChangeDataConsent,
  onChangeAiConsent,
  onUpdateUser,
  onSelectExemptAccount,
  onExportCsv,
  onOpenOnboarding,
  onResetAccountData,
  onSignOut,
  onOpenAdminPanel,
  onNotify,
}: {
  currentUser: FinanceUser;
  accounts: CoreAccount[];
  currentMonthExpenseMinor: number;
  gmfUsageRatio: number;
  isDark: boolean;
  dataConsent: boolean;
  aiConsent: boolean;
  onToggleTheme: () => void;
  onChangeDataConsent: (val: boolean) => void;
  onChangeAiConsent: (val: boolean) => void;
  onUpdateUser: (updated: FinanceUser) => void;
  onSelectExemptAccount: (accountId: string) => void;
  onExportCsv: () => void;
  onOpenOnboarding: () => void;
  onResetAccountData: () => void;
  onSignOut: () => void;
  onOpenAdminPanel?: () => void;
  onNotify: (msg: string) => void;
}) {
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [phone, setPhone] = useState(currentUser.phone ?? '');
  const [city, setCity] = useState(currentUser.city ?? 'Medellín, CO');
  const [bio, setBio] = useState(currentUser.bio ?? 'Bóveda personal FinanceFlow');
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl ?? '');
  const [occupationType, setOccupationType] = useState<'employee' | 'independent' | 'mixed'>(
    currentUser.occupationType ?? 'employee',
  );
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState(
    String(currentUser.monthlyBudgetCOP ?? 3200000),
  );
  const [budgetAlertPct, setBudgetAlertPct] = useState<number>(
    currentUser.budgetAlertPct ?? 85,
  );
  const [hideBalances, setHideBalances] = useState<boolean>(
    currentUser.hideBalances ?? false,
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    currentUser.notificationsEnabled ?? true,
  );

  const exemptAccount = accounts.find((a) => a.isGmfExempt && !a.deletedAt);
  const budgetCOP = Math.max(
    100000,
    Number.parseInt(monthlyBudgetInput.replace(/[^0-9]/g, '') || '3200000', 10),
  );
  const budgetMinor = pesosToMinor(budgetCOP);
  const budgetUsedPct = Math.min(
    100,
    Math.round((currentMonthExpenseMinor / Math.max(1, budgetMinor)) * 100),
  );

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = normalizeFinanceUser({
      ...currentUser,
      fullName: fullName.trim() || currentUser.fullName,
      phone: phone.trim(),
      city,
      bio: bio.trim(),
      avatarUrl: avatarUrl.trim() || undefined,
      occupationType,
      monthlyBudgetCOP: budgetCOP,
      budgetAlertPct,
      hideBalances,
      notificationsEnabled,
    });

    saveActiveUserSession(updated);
    saveKnownAccount(updated);
    onUpdateUser(updated);
    onNotify('Configuración de usuario guardada y sincronizada.');
  };

  const handleInstantToggle = (
    patch: Partial<FinanceUser>,
    toastMessage: string,
  ) => {
    const updated = normalizeFinanceUser({
      ...currentUser,
      fullName: fullName.trim() || currentUser.fullName,
      phone: phone.trim(),
      city,
      bio: bio.trim(),
      avatarUrl: avatarUrl.trim() || undefined,
      occupationType,
      monthlyBudgetCOP: budgetCOP,
      budgetAlertPct,
      hideBalances,
      notificationsEnabled,
      ...patch,
    });
    saveActiveUserSession(updated);
    saveKnownAccount(updated);
    onUpdateUser(updated);
    onNotify(toastMessage);
  };

  return (
    <div className="space-y-5 animate-apple-view">
      {/* Fila 1 Bento: Tarjeta Hero de Identidad Personal + Editor de Perfil */}
      <form
        onSubmit={handleSaveProfile}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-card-1"
      >
        {/* Columna Izquierda (5 cols): Tarjeta de Identidad Aurora Prism */}
        <div className="lg:col-span-5 ff-hero-prism rounded-3xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-xl object-cover border border-white/15 shadow-sm"
                />
              ) : (
                <div className="h-12 w-12 rounded-xl bg-brand-red text-white font-bold text-base flex items-center justify-center border border-white/15">
                  {fullName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-medium text-zinc-300">
                  <GoogleLogoSvg className="h-3 w-3" />
                  <span>Cuenta de Google</span>
                </div>
                <h2 className="text-base font-bold tracking-tight truncate mt-1">
                  {fullName}
                </h2>
                <p className="text-xs text-zinc-400 truncate">{currentUser.email}</p>
              </div>
            </div>
          </div>

          {/* Roles: solo informativos para cuentas con permisos de administración */}
          {canAccessAdminPanel(currentUser) && (
          <div className="relative z-10 space-y-1.5">
            <p className="text-[10px] font-semibold text-zinc-400">
              Tus roles
            </p>
            <div className="flex flex-wrap gap-1.5">
              {currentUser.roles.map((r) => {
                const def = ROLE_CATALOG[r] ?? ROLE_CATALOG.user!;
                return (
                  <span
                    key={r}
                    className="px-2 py-0.5 rounded-md bg-white/10 text-zinc-200 text-[11px] font-medium border border-white/10 flex items-center gap-1"
                  >
                    <Check className="h-3 w-3 text-emerald-400 stroke-[2.5]" />
                    {def.name}
                  </span>
                );
              })}
            </div>
          </div>

          )}

          {/* Resumen rápido de ubicación y modalidad */}
          <div className="relative z-10 grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
            <div className="rounded-xl bg-white/[0.04] p-2.5 border border-white/[0.06]">
              <span className="text-[10px] text-zinc-400 font-medium flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                Ciudad
              </span>
              <p className="font-semibold text-white mt-0.5 truncate">{city}</p>
            </div>
            <div className="rounded-xl bg-white/[0.04] p-2.5 border border-white/[0.06]">
              <span className="text-[10px] text-zinc-400 font-medium flex items-center gap-1">
                <Briefcase className="h-3 w-3" />
                Perfil
              </span>
              <p className="font-semibold text-white mt-0.5 truncate">
                {occupationType === 'employee'
                  ? 'Con contrato'
                  : occupationType === 'independent'
                    ? 'Independiente'
                    : 'Mixto'}
              </p>
            </div>
          </div>
        </div>

        {/* Columna Derecha (7 cols): Formulario Visual de Datos Personales */}
        <div className="lg:col-span-7 rounded-2xl bg-rose-card p-5 sm:p-6 border border-rose-subtle flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-zinc-950 dark:text-zinc-100 flex items-center gap-2">
                <User className="h-4 w-4 text-zinc-500" />
                Tu perfil
              </h3>
            </div>
            <button
              type="submit"
              className="spring-interactive min-h-[36px] px-3.5 py-1.5 rounded-xl bg-brand-red text-white text-xs font-semibold shadow-sm flex items-center gap-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Guardar</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Nombre
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] text-xs sm:text-sm font-semibold text-zinc-950 dark:text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Ciudad
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="ff-select w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold focus:outline-none"
              >
                {COLOMBIA_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Celular (opcional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+57 300 000 0000"
                className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] text-xs sm:text-sm text-zinc-950 dark:text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Una nota para ti (opcional)
              </label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Ej. Ahorrar para la casa"
                className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] text-xs sm:text-sm text-zinc-950 dark:text-white focus:outline-none"
              />
            </div>
          </div>

          {/* Selector Visual de Modalidad Laboral */}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              ¿Cómo recibes tus ingresos?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'employee', label: 'Con contrato' },
                { id: 'independent', label: 'Independiente' },
                { id: 'mixed', label: 'Ambos' },
              ].map((opt) => {
                const active = occupationType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setOccupationType(opt.id as 'employee' | 'independent' | 'mixed')
                    }
                    className={`spring-interactive min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-brand-red text-white border-transparent shadow-sm'
                        : 'bg-black/[0.03] dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-300 border-black/[0.06] dark:border-white/[0.07]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </form>

      {/* Fila 2 Bento: Reglas Financieras Personales (Exención 4x1000 + Presupuesto del mes) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-card-2">
        {/* Tarjeta 4x1000 GMF (6 cols) */}
        <section className="lg:col-span-6 rounded-2xl bg-rose-card p-5 sm:p-6 border border-rose-subtle space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-brand-red-soft text-[#c81e43] dark:text-[#ef5470] flex items-center justify-center">
                <Landmark className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-100">
                  Tu cuenta sin 4×1000
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Puedes tener una cuenta sin el cobro del 4×1000. Elige cuál es.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {accounts
              .filter((a) => !a.deletedAt && (a.type === 'bank' || a.type === 'wallet'))
              .map((acc) => {
                const isExempt = Boolean(acc.isGmfExempt);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => onSelectExemptAccount(acc.id)}
                    className={`spring-interactive p-3 rounded-xl border text-left flex items-center justify-between gap-2 ${
                      isExempt
                        ? 'bg-brand-red text-white border-transparent shadow-sm'
                        : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.07] text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <BankBrandLogo
                        bankNameOrId={acc.name}
                        accountType={acc.type}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{acc.name}</p>
                        <p className={`text-[10px] mt-0.5 ${isExempt ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-400'}`}>
                          {isExempt ? 'Sin 4×1000' : 'Elegir esta'}
                        </p>
                      </div>
                    </div>
                    {isExempt && (
                      <span className="h-5 w-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
          </div>

          <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06] space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-500 dark:text-zinc-400">
                Lo que has movido este mes en {exemptAccount?.name ?? 'esa cuenta'}
              </span>
              <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-100">
                {Math.round(gmfUsageRatio * 100)}% del límite
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-black/[0.04] dark:bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full bg-brand-red transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(4, Math.round(gmfUsageRatio * 100)))}%` }}
              />
            </div>
          </div>
        </section>

        {/* Tarjeta de Tope de Presupuesto Mensual y Alertas (6 cols) */}
        <section className="lg:col-span-6 rounded-2xl bg-rose-card p-5 sm:p-6 border border-rose-subtle space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-brand-red-soft text-[#c81e43] dark:text-[#ef5470] flex items-center justify-center">
                <CreditCard className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-100">
                  Presupuesto del mes
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Cuánto quieres gastar como máximo al mes.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300">
              {budgetUsedPct}% usado
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Máximo al mes
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={monthlyBudgetInput}
                onChange={(e) => setMonthlyBudgetInput(e.target.value)}
                onBlur={() =>
                  handleInstantToggle(
                    { monthlyBudgetCOP: budgetCOP },
                    `Presupuesto mensual actualizado a ${formatCOP(budgetMinor)}.`,
                  )
                }
                className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-zinc-950 dark:text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Avísame al llegar al
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[75, 85, 95].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => {
                      setBudgetAlertPct(pct);
                      handleInstantToggle(
                        { budgetAlertPct: pct },
                        `Alerta de presupuesto fijada al ${pct}%.`,
                      );
                    }}
                    className={`spring-interactive min-h-[38px] rounded-xl text-xs font-semibold border ${
                      budgetAlertPct === pct
                        ? 'bg-brand-red text-white border-transparent shadow-sm'
                        : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.07] text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06] space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-500 dark:text-zinc-400">
                Gastado: <strong className="font-mono text-zinc-950 dark:text-zinc-100">{formatCOP(currentMonthExpenseMinor)}</strong>
              </span>
              <span className="font-medium text-zinc-500 dark:text-zinc-400">
                Meta: <strong className="font-mono text-zinc-950 dark:text-zinc-100">{formatCOP(budgetMinor)}</strong>
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-black/[0.04] dark:bg-white/[0.06] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  budgetUsedPct >= budgetAlertPct ? 'bg-rose-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.max(4, budgetUsedPct)}%` }}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Fila 3 Bento: Apariencia, Privacidad Visual y Bóveda Ley 1581 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
        {/* Apariencia y Switches Interactivos (6 cols) */}
        <section className="lg:col-span-6 rounded-2xl bg-rose-card p-4 sm:p-5 border border-rose-subtle space-y-3.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-zinc-500/10 flex items-center justify-center">
              <Sparkles className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-300" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                Apariencia
              </h3>
            </div>
          </div>

          {/* Selector Visual de Tema Claro / Oscuro */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (!isDark) onToggleTheme();
              }}
              className={`spring-interactive p-3 rounded-xl border text-left flex items-center justify-between ${
                isDark
                  ? 'bg-brand-red text-white border-transparent shadow-sm'
                  : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.07] text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <div className="flex items-center gap-2">
                <Moon className="h-3.5 w-3.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold">Oscuro</p>
                </div>
              </div>
              {isDark && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (isDark) onToggleTheme();
              }}
              className={`spring-interactive p-3 rounded-xl border text-left flex items-center justify-between ${
                !isDark
                  ? 'bg-brand-red text-white border-transparent shadow-sm'
                  : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.07] text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <div className="flex items-center gap-2">
                <Sun className="h-3.5 w-3.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold">Claro</p>
                </div>
              </div>
              {!isDark && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
            </button>
          </div>

          {/* Switches de Privacidad en Pantalla y Alertas */}
          <div className="space-y-2 pt-1">
            <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {hideBalances ? (
                  <EyeOff className="h-4 w-4 text-zinc-500 shrink-0" />
                ) : (
                  <Eye className="h-4 w-4 text-zinc-600 dark:text-zinc-300 shrink-0" />
                )}
                <div>
                  <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                    Ocultar saldos
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Útil si abres la app en público
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !hideBalances;
                  setHideBalances(next);
                  handleInstantToggle(
                    { hideBalances: next },
                    next ? 'Saldos ocultos.' : 'Saldos visibles.',
                  );
                }}
                className={`spring-interactive px-3 py-1 rounded-lg text-xs font-semibold border ${
                  hideBalances
                    ? 'bg-brand-red text-white border-transparent shadow-sm'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-400 border-black/[0.05] dark:border-white/[0.06]'
                }`}
              >
                {hideBalances ? 'Activo' : 'Inactivo'}
              </button>
            </div>

            <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-zinc-500 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                    Recordatorios
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Te avisamos de tu quincena y de gastos fuera de lo normal
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !notificationsEnabled;
                  setNotificationsEnabled(next);
                  handleInstantToggle(
                    { notificationsEnabled: next },
                    next ? 'Recordatorios activados.' : 'Recordatorios desactivados.',
                  );
                }}
                className={`spring-interactive px-3 py-1 rounded-lg text-xs font-semibold border ${
                  notificationsEnabled
                    ? 'bg-brand-red text-white border-transparent shadow-sm'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-400 border-black/[0.05] dark:border-white/[0.06]'
                }`}
              >
                {notificationsEnabled ? 'Activas' : 'Silencio'}
              </button>
            </div>
          </div>
        </section>

        {/* Bóveda de Datos, Ley 1581 y Acciones de Cuenta (6 cols) */}
        <section className="lg:col-span-6 rounded-2xl bg-rose-card p-4 sm:p-5 border border-rose-subtle flex flex-col justify-between space-y-3.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-zinc-500/10 flex items-center justify-center">
              <ShieldCheck className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-300" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                Tus datos
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Son tuyos: descárgalos o bórralos cuando quieras.
              </p>
            </div>
          </div>

          <div className="space-y-2 p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06] text-xs text-zinc-700 dark:text-zinc-300">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={dataConsent}
                onChange={(e) => onChangeDataConsent(e.target.checked)}
                className="mt-0.5 w-3.5 h-3.5 rounded accent-zinc-900 dark:accent-white"
              />
              <span className="text-[11px] leading-relaxed">
                Autorizo usar mis datos para calcular saldos y recordatorios (Ley 1581).
              </span>
            </label>
            <label className="flex items-start gap-2.5 pt-2 border-t border-black/[0.05] dark:border-white/[0.06] cursor-pointer">
              <input
                type="checkbox"
                checked={aiConsent}
                onChange={(e) => onChangeAiConsent(e.target.checked)}
                className="mt-0.5 w-3.5 h-3.5 rounded accent-zinc-900 dark:accent-white"
              />
              <span className="text-[11px] leading-relaxed">
                Sugerirme la categoría de cada gasto automáticamente.
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onExportCsv}
              className="spring-interactive min-h-[38px] px-3.5 py-2 rounded-xl bg-brand-red text-white text-xs font-semibold shadow-sm flex items-center justify-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Descargar mis datos</span>
            </button>

            <button
              type="button"
              onClick={onOpenOnboarding}
              className="spring-interactive min-h-[38px] px-3.5 py-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] text-zinc-900 dark:text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
            >
              <RefreshCw className="h-3.5 w-3.5 text-zinc-500" />
              <span>Empezar de nuevo</span>
            </button>

            <button
              type="button"
              onClick={onResetAccountData}
              className="spring-interactive sm:col-span-2 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center justify-center gap-1.5 border border-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Borrar todos mis movimientos</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
