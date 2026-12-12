'use client';

import React, { useId, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  HandCoins,
  PieChart,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  calculateDebtSummary,
  formatCOP,
  parseCOPInput,
  type CategoryBudget,
  type CategoryBudgetEvaluation,
  type CoreAccount,
  type DebtDirection,
  type DebtItem,
  type RecurringPayment,
  type UpcomingRecurringPayment,
} from '@financeflow/core';
import { ProUpsellBanner } from '@/components/subscription/pro-upsell-banner';

type PlanningTab = 'recurring' | 'budgets' | 'debts';

export interface FinancialPlanningHubProps {
  accounts: CoreAccount[];
  categories: ReadonlyArray<{ id: string; name: string }>;
  upcomingRecurring: UpcomingRecurringPayment[];
  budgetEvaluations: CategoryBudgetEvaluation[];
  debts: DebtItem[];
  onAddRecurring: (item: Omit<RecurringPayment, 'id' | 'lastPaidMonth' | 'active'>) => void;
  onPayRecurring: (paymentId: string) => void;
  onDeleteRecurring: (paymentId: string) => void;
  onSaveBudget: (budget: CategoryBudget) => void;
  onDeleteBudget: (categoryId: string) => void;
  onAddDebt: (debt: Omit<DebtItem, 'id' | 'paidAmountMinor' | 'installmentsPaid' | 'payments' | 'settled'>) => void;
  onRecordDebtPayment: (debtId: string, amountMinor: number, recordInLedger: boolean) => void;
  onDeleteDebt: (debtId: string) => void;
  isPremiumUser?: boolean;
  onOpenProCheckout?: () => void;
}

/**
 * Hub modular de Planificación (Short-Term Roadmap 1, 2 y 3):
 * - Pagos recurrentes (arriendo, servicios, suscripciones) con aviso y pago en 1 clic.
 * - Presupuestos mensuales por categoría con barras de avance semánticas.
 * - Deudas (lo que debes y lo que te deben) con abonos y plan de cuotas.
 */
export function FinancialPlanningHub({
  accounts,
  categories,
  upcomingRecurring,
  budgetEvaluations,
  debts,
  onAddRecurring,
  onPayRecurring,
  onDeleteRecurring,
  onSaveBudget,
  onDeleteBudget,
  onAddDebt,
  onRecordDebtPayment,
  onDeleteDebt,
  isPremiumUser = true,
  onOpenProCheckout,
}: FinancialPlanningHubProps) {
  const baseId = useId();
  const [activeTab, setActiveTab] = useState<PlanningTab>('recurring');

  // Formulario: Nuevo pago recurrente
  const [recName, setRecName] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recDueDay, setRecDueDay] = useState('5');
  const [recCategoryId, setRecCategoryId] = useState(categories[0]?.id ?? '');
  const [recAccountId, setRecAccountId] = useState(accounts[0]?.id ?? '');
  const [recRemindDays, setRecRemindDays] = useState('5');

  // Formulario: Presupuesto por categoría
  const [budgetCatId, setBudgetCatId] = useState(categories[0]?.id ?? '');
  const [budgetAmount, setBudgetAmount] = useState('');

  // Formulario: Deudas
  const [debtDirection, setDebtDirection] = useState<DebtDirection>('i_owe');
  const [debtPerson, setDebtPerson] = useState('');
  const [debtDesc, setDebtDesc] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtInstallments, setDebtInstallments] = useState('1');
  const [debtDueDate, setDebtDueDate] = useState('');
  const [abonoAmounts, setAbonoAmounts] = useState<Record<string, string>>({});

  const debtSummary = calculateDebtSummary(debts);

  const tabs: Array<{ id: PlanningTab; label: string; count: number; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'recurring', label: 'Pagos fijos', count: upcomingRecurring.length, icon: CalendarClock },
    { id: 'budgets', label: 'Presupuestos', count: budgetEvaluations.length, icon: PieChart },
    { id: 'debts', label: 'Deudas', count: debtSummary.activeCount, icon: HandCoins },
  ];

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const idx = tabs.findIndex((t) => t.id === activeTab);
    const nextIdx = event.key === 'ArrowRight' ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
    setActiveTab(tabs[nextIdx]!.id);
  };

  const handleCreateRecurring = (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = parseCOPInput(recAmount);
    if (!recName.trim() || !amountMinor || amountMinor <= 0) return;
    onAddRecurring({
      name: recName.trim(),
      amountMinor,
      categoryId: recCategoryId || categories[0]?.id || '',
      accountId: recAccountId || accounts[0]?.id || '',
      dueDay: Math.max(1, Math.min(31, Number(recDueDay) || 1)),
      frequency: 'monthly',
      remindDaysBefore: Math.max(1, Math.min(15, Number(recRemindDays) || 5)),
    });
    setRecName('');
    setRecAmount('');
  };

  const handleCreateBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const limitMinor = parseCOPInput(budgetAmount);
    const cat = categories.find((c) => c.id === budgetCatId) ?? categories[0];
    if (!cat || !limitMinor || limitMinor <= 0) return;
    onSaveBudget({
      categoryId: cat.id,
      categoryName: cat.name,
      monthlyLimitMinor: limitMinor,
    });
    setBudgetAmount('');
  };

  const handleCreateDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const totalAmountMinor = parseCOPInput(debtAmount);
    if (!debtPerson.trim() || !totalAmountMinor || totalAmountMinor <= 0) return;
    onAddDebt({
      direction: debtDirection,
      counterparty: debtPerson.trim(),
      description: debtDesc.trim() || (debtDirection === 'i_owe' ? 'Préstamo por pagar' : 'Préstamo por cobrar'),
      totalAmountMinor,
      installmentsTotal: Math.max(1, Math.min(120, Number(debtInstallments) || 1)),
      dueDate: debtDueDate || null,
    });
    setDebtPerson('');
    setDebtDesc('');
    setDebtAmount('');
    setDebtDueDate('');
  };

  return (
    <section className="rounded-[32px] bg-rose-card border border-rose-subtle p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Planificación mensual
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Controla tus pagos fijos, límites por categoría y deudas en un solo lugar.
          </p>
        </div>

        {/* Selector de pestañas accesible */}
        <div
          role="tablist"
          aria-label="Secciones de planificación"
          onKeyDown={handleTabKeyDown}
          className="inline-flex flex-wrap gap-1.5 p-1 rounded-2xl surface-sunken border border-hairline"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`${baseId}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`spring-interactive min-h-[40px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                  selected
                    ? 'bg-brand-red text-white shadow-brand-red'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                    selected ? 'bg-white/20 text-white' : 'bg-black/[0.06] dark:bg-white/[0.08]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ====================================================================
          TAB 1: PAGOS RECURRENTES
      ===================================================================== */}
      {activeTab === 'recurring' && (
        <div
          id={`${baseId}-panel-recurring`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-recurring`}
          className="space-y-5 animate-apple-view"
        >
          <form onSubmit={handleCreateRecurring} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 p-4 rounded-2xl surface-sunken border border-hairline">
            <input
              type="text"
              required
              value={recName}
              onChange={(e) => setRecName(e.target.value)}
              placeholder="Ej: Arriendo, Internet, Spotify..."
              aria-label="Nombre del pago recurrente"
              className="lg:col-span-3 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-hairline text-sm text-zinc-950 dark:text-zinc-50"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={recAmount}
              onChange={(e) => setRecAmount(e.target.value)}
              placeholder="Monto (ej. 1.200.000)"
              aria-label="Monto en pesos colombianos"
              className="lg:col-span-2 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-hairline text-sm font-mono font-semibold text-zinc-950 dark:text-zinc-50"
            />
            <select
              value={recDueDay}
              onChange={(e) => setRecDueDay(e.target.value)}
              aria-label="Día del mes en que vence"
              className="ff-select lg:col-span-2 min-h-[44px] px-3 text-sm"
            >
              {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                <option key={day} value={day}>
                  Día {day}
                </option>
              ))}
            </select>
            <select
              value={recCategoryId}
              onChange={(e) => setRecCategoryId(e.target.value)}
              aria-label="Categoría del pago"
              className="ff-select lg:col-span-2 min-h-[44px] px-3 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={recRemindDays}
              onChange={(e) => setRecRemindDays(e.target.value)}
              aria-label="Días de aviso previo"
              className="ff-select lg:col-span-1 min-h-[44px] px-2 text-xs"
            >
              <option value="3">3d</option>
              <option value="5">5d</option>
              <option value="7">7d</option>
            </select>
            <button
              type="submit"
              className="spring-interactive lg:col-span-2 min-h-[44px] px-4 rounded-xl bg-brand-red text-white shadow-brand-red text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Añadir</span>
            </button>
          </form>

          {upcomingRecurring.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400 text-center py-6">
              Aún no tienes pagos fijos. Agrega tu arriendo, servicios o suscripciones para recibir avisos antes de que venzan y descontarlos de «¿Me alcanza?».
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {upcomingRecurring.map((item) => {
                const tileClass =
                  item.status === 'paid'
                    ? 'ff-tile-emerald'
                    : item.status === 'overdue'
                      ? 'ff-tile-coral'
                      : item.status === 'due_soon'
                        ? 'ff-tile-amber'
                        : 'bg-white/60 dark:bg-white/[0.04] border border-hairline';
                return (
                  <article
                    key={item.payment.id}
                    className={`${tileClass} rounded-2xl p-4 flex items-center justify-between gap-3`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
                        {item.payment.name}
                      </p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5">
                        {item.isPaidThisMonth
                          ? `Pagado este mes · Próximo: día ${item.payment.dueDay}`
                          : item.status === 'overdue'
                            ? `Vencido hace ${Math.abs(item.daysUntilDue)} día(s)`
                            : item.daysUntilDue === 0
                              ? 'Vence hoy'
                              : `Vence en ${item.daysUntilDue} día(s) (${item.nextDueDate})`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-sm text-zinc-950 dark:text-white">
                        {formatCOP(item.payment.amountMinor)}
                      </span>
                      {!item.isPaidThisMonth && (
                        <button
                          type="button"
                          onClick={() => onPayRecurring(item.payment.id)}
                          className="spring-interactive min-h-[38px] px-3 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pagar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteRecurring(item.payment.id)}
                        aria-label={`Eliminar pago recurrente ${item.payment.name}`}
                        className="h-10 w-10 rounded-xl flex items-center justify-center text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 2: PRESUPUESTO POR CATEGORÍA
      ===================================================================== */}
      {activeTab === 'budgets' && (
        <div
          id={`${baseId}-panel-budgets`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-budgets`}
          className="space-y-5 animate-apple-view"
        >
          {isPremiumUser || budgetEvaluations.length < 1 ? (
            <form onSubmit={handleCreateBudget} className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-2xl surface-sunken border border-hairline">
              <select
                value={budgetCatId}
                onChange={(e) => setBudgetCatId(e.target.value)}
                aria-label="Categoría para presupuestar"
                className="ff-select sm:col-span-5 min-h-[44px] px-3 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                inputMode="numeric"
                required
                value={budgetAmount}
                onChange={(e) => setBudgetAmount(e.target.value)}
                placeholder="Tope mensual (ej. 400.000)"
                aria-label="Tope mensual en pesos"
                className="sm:col-span-4 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-hairline text-sm font-mono font-semibold text-zinc-950 dark:text-zinc-50"
              />
              <button
                type="submit"
                className="spring-interactive sm:col-span-3 min-h-[44px] px-4 rounded-xl bg-brand-red text-white shadow-brand-red text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Guardar tope</span>
              </button>
            </form>
          ) : (
            onOpenProCheckout && (
              <ProUpsellBanner
                compact
                title="Presupuestos ilimitados por categoría"
                description="En el plan gratuito puedes controlar 1 categoría. Con Pro controla Restaurantes, Transporte, Mercado y todas las demás con alertas automáticas."
                highlights={['Topes ilimitados', 'Alertas al 75% y 100%', 'Control visual mensual']}
                ctaLabel="Desbloquear Presupuestos Pro"
                onOpenCheckout={onOpenProCheckout}
              />
            )
          )}

          {budgetEvaluations.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400 text-center py-6">
              Define un tope mensual para categorías como Restaurantes o Transporte y te avisaremos cuando te acerques al límite.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {budgetEvaluations.map((b) => {
                const tileClass =
                  b.status === 'exceeded'
                    ? 'ff-tile-coral'
                    : b.status === 'warning'
                      ? 'ff-tile-amber'
                      : 'ff-tile-emerald';
                const barColor =
                  b.status === 'exceeded'
                    ? 'bg-rose-600'
                    : b.status === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';
                return (
                  <article key={b.categoryId} className={`${tileClass} rounded-2xl p-4 space-y-2.5`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                          {b.categoryName}
                        </h3>
                        <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-0.5">{b.message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteBudget(b.categoryId)}
                        aria-label={`Quitar presupuesto de ${b.categoryName}`}
                        className="h-10 w-10 rounded-xl flex items-center justify-center text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10 shrink-0"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuenow={Math.min(100, b.usedPct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Progreso presupuesto ${b.categoryName}`}
                      className="h-2 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${Math.min(100, Math.max(4, b.usedPct))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                      <span>Gastado: {formatCOP(b.spentMinor)}</span>
                      <span>Tope: {formatCOP(b.monthlyLimitMinor)}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 3: DEUDAS (A QUIÉN LE DEBES Y QUIÉN TE DEBE)
      ===================================================================== */}
      {activeTab === 'debts' && (
        <div
          id={`${baseId}-panel-debts`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-debts`}
          className="space-y-5 animate-apple-view"
        >
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="ff-tile-coral rounded-2xl p-4">
              <dt className="text-xs font-bold text-rose-800 dark:text-rose-300">Lo que debes</dt>
              <dd className="mt-1 text-xl font-mono font-extrabold text-rose-700 dark:text-rose-200">
                {formatCOP(debtSummary.iOweTotalMinor)}
              </dd>
            </div>
            <div className="ff-tile-emerald rounded-2xl p-4">
              <dt className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Lo que te deben</dt>
              <dd className="mt-1 text-xl font-mono font-extrabold text-emerald-700 dark:text-emerald-200">
                {formatCOP(debtSummary.owedToMeTotalMinor)}
              </dd>
            </div>
            <div className="ff-tile-violet rounded-2xl p-4">
              <dt className="text-xs font-bold text-violet-800 dark:text-violet-300">Balance de deudas</dt>
              <dd className="mt-1 text-xl font-mono font-extrabold text-violet-700 dark:text-violet-200">
                {formatCOP(debtSummary.netBalanceMinor, { explicitSign: true })}
              </dd>
            </div>
          </dl>

          <form onSubmit={handleCreateDebt} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 p-4 rounded-2xl surface-sunken border border-hairline">
            <select
              value={debtDirection}
              onChange={(e) => setDebtDirection(e.target.value as DebtDirection)}
              aria-label="Tipo de deuda"
              className="ff-select lg:col-span-2 min-h-[44px] px-3 text-sm"
            >
              <option value="i_owe">Yo debo</option>
              <option value="owed_to_me">Me deben</option>
            </select>
            <input
              type="text"
              required
              value={debtPerson}
              onChange={(e) => setDebtPerson(e.target.value)}
              placeholder="Persona o entidad"
              aria-label="Persona o entidad"
              className="lg:col-span-3 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-hairline text-sm text-zinc-950 dark:text-zinc-50"
            />
            <input
              type="text"
              value={debtDesc}
              onChange={(e) => setDebtDesc(e.target.value)}
              placeholder="Motivo (ej. Viaje, Tarjeta)"
              aria-label="Motivo de la deuda"
              className="lg:col-span-2 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-hairline text-sm text-zinc-950 dark:text-zinc-50"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={debtAmount}
              onChange={(e) => setDebtAmount(e.target.value)}
              placeholder="Total COP"
              aria-label="Monto total en pesos"
              className="lg:col-span-2 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-hairline text-sm font-mono font-semibold text-zinc-950 dark:text-zinc-50"
            />
            <input
              type="number"
              min={1}
              max={120}
              value={debtInstallments}
              onChange={(e) => setDebtInstallments(e.target.value)}
              placeholder="Cuotas"
              aria-label="Número de cuotas"
              className="lg:col-span-1 min-h-[44px] px-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-hairline text-sm font-mono text-zinc-950 dark:text-zinc-50"
            />
            <button
              type="submit"
              className="spring-interactive lg:col-span-2 min-h-[44px] px-4 rounded-xl bg-brand-red text-white shadow-brand-red text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Registrar</span>
            </button>
          </form>

          {debts.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400 text-center py-6">
              No tienes deudas registradas. Lleva el control de préstamos a amigos, familiares o cuotas sin perder un solo abono.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {debts.map((debt) => {
                const remaining = Math.max(0, debt.totalAmountMinor - debt.paidAmountMinor);
                const pct = debt.totalAmountMinor > 0 ? Math.round((debt.paidAmountMinor / debt.totalAmountMinor) * 100) : 100;
                const defaultInstallmentMinor = Math.ceil(remaining / Math.max(1, debt.installmentsTotal - debt.installmentsPaid));
                return (
                  <article
                    key={debt.id}
                    className={`rounded-2xl p-4 space-y-3 ${
                      debt.settled
                        ? 'ff-tile-emerald opacity-80'
                        : debt.direction === 'i_owe'
                          ? 'ff-tile-coral'
                          : 'ff-tile-violet'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/10 dark:bg-white/15">
                          {debt.settled ? 'Saldada' : debt.direction === 'i_owe' ? 'Debes a' : 'Te debe'}
                        </span>
                        <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50 mt-1">
                          {debt.counterparty} · <span className="font-medium text-zinc-700 dark:text-zinc-300">{debt.description}</span>
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteDebt(debt.id)}
                        aria-label={`Eliminar deuda con ${debt.counterparty}`}
                        className="h-10 w-10 rounded-xl flex items-center justify-center text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10 shrink-0"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex items-baseline justify-between text-xs font-mono">
                      <span className="font-bold text-zinc-950 dark:text-white">
                        Pendiente: {formatCOP(remaining)}
                      </span>
                      <span className="text-zinc-600 dark:text-zinc-300">
                        Cuotas: {debt.installmentsPaid}/{debt.installmentsTotal} ({pct}%)
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden" aria-hidden="true">
                      <div
                        className="h-full rounded-full bg-brand-red transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                      />
                    </div>

                    {!debt.settled && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={abonoAmounts[debt.id] ?? ''}
                          onChange={(e) =>
                            setAbonoAmounts((prev) => ({ ...prev, [debt.id]: e.target.value }))
                          }
                          placeholder={`Abono (ej. ${Math.round(defaultInstallmentMinor / 100).toLocaleString('es-CO')})`}
                          aria-label={`Monto de abono para ${debt.counterparty}`}
                          className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/85 dark:bg-zinc-900/90 border border-hairline text-xs font-mono font-semibold text-zinc-950 dark:text-zinc-50"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const typed = parseCOPInput(abonoAmounts[debt.id] ?? '');
                            const payMinor = typed && typed > 0 ? typed : defaultInstallmentMinor;
                            onRecordDebtPayment(debt.id, payMinor, true);
                            setAbonoAmounts((prev) => ({ ...prev, [debt.id]: '' }));
                          }}
                          className="spring-interactive min-h-[40px] px-3.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-bold shrink-0"
                        >
                          Registrar abono
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
