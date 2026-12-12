'use client';

import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Flame,
  TrendingUp,
} from 'lucide-react';
import {
  formatCOP,
  type CategoryBudgetEvaluation,
  type CategorySpendingSpike,
  type UpcomingRecurringPayment,
} from '@financeflow/core';

export interface SmartAlertsStripProps {
  upcomingPayments: UpcomingRecurringPayment[];
  budgetAlerts: CategoryBudgetEvaluation[];
  spendingSpikes: CategorySpendingSpike[];
  onPayRecurring: (paymentId: string) => void;
  onOpenPlanning: () => void;
}

/**
 * Centro compacto de avisos proactivos en el Dashboard:
 * - Pagos recurrentes vencidos o por vencer (con pago en 1 clic).
 * - Presupuestos por categoría ≥ 75 %.
 * - Gastos inusuales por categoría frente al promedio histórico.
 */
export function SmartAlertsStrip({
  upcomingPayments,
  budgetAlerts,
  spendingSpikes,
  onPayRecurring,
  onOpenPlanning,
}: SmartAlertsStripProps) {
  const urgentRecurring = upcomingPayments.filter(
    (u) => !u.isPaidThisMonth && (u.status === 'overdue' || u.status === 'due_soon'),
  );
  const flaggedBudgets = budgetAlerts.filter((b) => b.status === 'warning' || b.status === 'exceeded');

  if (urgentRecurring.length === 0 && flaggedBudgets.length === 0 && spendingSpikes.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Avisos importantes del mes"
      className="rounded-[28px] bg-rose-card border border-rose-subtle p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
          <span>Atención este mes</span>
        </h2>
        <button
          type="button"
          onClick={onOpenPlanning}
          className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline min-h-[36px] px-2"
        >
          Ver planificación →
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {urgentRecurring.slice(0, 2).map((item) => (
          <div
            key={item.payment.id}
            className={`rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 ${
              item.status === 'overdue' ? 'ff-tile-coral' : 'ff-tile-amber'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                  <span className="truncate">{item.payment.name}</span>
                </p>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-0.5">
                  {item.status === 'overdue'
                    ? `Venció hace ${Math.abs(item.daysUntilDue)} día(s)`
                    : item.daysUntilDue === 0
                      ? 'Vence hoy'
                      : `Vence en ${item.daysUntilDue} día(s)`}
                </p>
              </div>
              <span className="font-mono font-bold text-xs text-zinc-950 dark:text-white shrink-0">
                {formatCOP(item.payment.amountMinor)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onPayRecurring(item.payment.id)}
              className="spring-interactive self-start min-h-[36px] px-3 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-[11px] font-bold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Marcar pagado</span>
            </button>
          </div>
        ))}

        {flaggedBudgets.slice(0, 2).map((b) => (
          <div
            key={b.categoryId}
            className={`rounded-2xl p-3.5 space-y-2 ${
              b.status === 'exceeded' ? 'ff-tile-coral' : 'ff-tile-amber'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden="true" />
                <span>Presupuesto · {b.categoryName}</span>
              </p>
              <span className="font-mono font-extrabold text-xs text-rose-700 dark:text-rose-300">
                {b.usedPct}%
              </span>
            </div>
            <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-snug">{b.message}</p>
            <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden" aria-hidden="true">
              <div
                className={`h-full rounded-full ${
                  b.status === 'exceeded' ? 'bg-rose-600' : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(100, b.usedPct)}%` }}
              />
            </div>
          </div>
        ))}

        {spendingSpikes.slice(0, 2).map((spike) => (
          <div key={spike.categoryId} className="ff-tile-violet rounded-2xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-violet-900 dark:text-violet-200 flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Gasto inusual</span>
              </p>
              <span className="font-mono font-bold text-xs text-violet-800 dark:text-violet-200">
                {spike.ratio}×
              </span>
            </div>
            <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-snug">{spike.message}</p>
            <p className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
              Hoy: {formatCOP(spike.currentMonthMinor)} · Promedio: {formatCOP(spike.historicalAvgMinor)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
