'use client';

import React from 'react';
import { Plus, X } from 'lucide-react';
import {
  calculateAccountBalance,
  formatColombiaDate,
  formatCOP,
  type CoreAccount,
  type CoreTransaction,
} from '@financeflow/core';
import { ProUpsellBanner } from '@/components/subscription/pro-upsell-banner';
import type { GoalItem } from '@/lib/vault/defaults';

export interface GoalsViewProps {
  goals: GoalItem[];
  accounts: CoreAccount[];
  pocketAccounts: CoreAccount[];
  transactions: CoreTransaction[];
  isPremiumUser: boolean;
  showNewGoal: boolean;
  onToggleNewGoal: () => void;
  newGoalName: string;
  onChangeNewGoalName: (v: string) => void;
  newGoalTarget: string;
  onChangeNewGoalTarget: (v: string) => void;
  newGoalPocketId: string;
  onChangeNewGoalPocketId: (v: string) => void;
  onCreateGoal: (e: React.FormEvent) => void;
  onGoCreatePocket: () => void;
  onQuickSaveToGoal: (goal: GoalItem) => void;
  onOpenProCheckout: () => void;
}

/**
 * Vista 5: Metas de Ahorro vinculadas a bolsillos reales.
 */
export function GoalsView({
  goals,
  accounts,
  pocketAccounts,
  transactions,
  isPremiumUser,
  showNewGoal,
  onToggleNewGoal,
  newGoalName,
  onChangeNewGoalName,
  newGoalTarget,
  onChangeNewGoalTarget,
  newGoalPocketId,
  onChangeNewGoalPocketId,
  onCreateGoal,
  onGoCreatePocket,
  onQuickSaveToGoal,
  onOpenProCheckout,
}: GoalsViewProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <p className="text-[14px] text-zinc-600 dark:text-zinc-400">
          Lo que ahorras en cada bolsillo cuenta para su meta.
        </p>
        {(isPremiumUser || goals.length < 1) && (
          <button
            type="button"
            onClick={onToggleNewGoal}
            aria-expanded={showNewGoal}
            className="spring-interactive min-h-[44px] px-4 rounded-full bg-brand-red text-white text-[14px] font-semibold inline-flex items-center gap-2"
          >
            {showNewGoal ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4 stroke-[2.2]" aria-hidden="true" />}
            {showNewGoal ? 'Cancelar' : 'Nueva meta'}
          </button>
        )}
      </div>

      {showNewGoal && (
        <section className="dock-panel-in rounded-3xl bg-rose-card border border-rose-subtle p-5 sm:p-7">
          <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-50">Nueva meta</h2>
          {pocketAccounts.length === 0 ? (
            <div className="mt-3">
              <p className="text-[14px] text-zinc-600 dark:text-zinc-300">
                Cada meta se guarda en un bolsillo de ahorro. Crea uno primero en Cuentas.
              </p>
              <button
                type="button"
                onClick={onGoCreatePocket}
                className="spring-interactive mt-4 min-h-[44px] px-4 rounded-full border border-hairline-strong text-[14px] font-semibold text-zinc-800 dark:text-zinc-100"
              >
                Crear un bolsillo
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                onCreateGoal(e);
                onToggleNewGoal();
              }}
              className="mt-4 grid gap-4 sm:grid-cols-3"
            >
              <label className="block">
                <span className="text-[14px] font-medium text-zinc-600 dark:text-zinc-400">¿Para qué ahorras?</span>
                <input
                  type="text"
                  required
                  value={newGoalName}
                  onChange={(e) => onChangeNewGoalName(e.target.value)}
                  placeholder="Ej. Viaje a Santa Marta"
                  className="mt-1.5 w-full min-h-[48px] px-4 rounded-2xl surface-sunken border border-hairline text-[15px] text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
                />
              </label>
              <label className="block">
                <span className="text-[14px] font-medium text-zinc-600 dark:text-zinc-400">¿Cuánto necesitas?</span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={newGoalTarget}
                  onChange={(e) => onChangeNewGoalTarget(e.target.value)}
                  placeholder="$ 0"
                  className="mt-1.5 w-full min-h-[48px] px-4 rounded-2xl surface-sunken border border-hairline text-[15px] font-mono font-semibold text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
                />
              </label>
              <label className="block">
                <span className="text-[14px] font-medium text-zinc-600 dark:text-zinc-400">¿En qué bolsillo?</span>
                <select
                  value={newGoalPocketId}
                  onChange={(e) => onChangeNewGoalPocketId(e.target.value)}
                  className="ff-select mt-1.5 w-full min-h-[48px] px-4 text-[15px]"
                >
                  {pocketAccounts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className="sm:col-span-3 spring-interactive min-h-[52px] rounded-full bg-brand-red shadow-brand-red text-white text-[15px] font-semibold"
              >
                Crear meta
              </button>
            </form>
          )}
        </section>
      )}

      {goals.length === 0 && !showNewGoal ? (
        <p className="px-1 text-[15px] text-zinc-600 dark:text-zinc-300">
          Aún no tienes metas. Crea una para ver cuánto te falta.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {goals.map((goal) => {
            const pocket = accounts.find((a) => a.id === goal.pocketAccountId);
            const currentMinor = pocket ? calculateAccountBalance(pocket, transactions) : 0;
            const pct =
              goal.targetMinor > 0
                ? Math.min(100, Math.max(0, Math.round((currentMinor / goal.targetMinor) * 100)))
                : 0;
            const missingMinor = Math.max(0, goal.targetMinor - currentMinor);
            return (
              <section key={goal.id} className="rounded-3xl bg-rose-card border border-rose-subtle ff-bento-hover p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[16px] font-bold text-zinc-950 dark:text-zinc-50 truncate">{goal.name}</h3>
                    <p className="text-[13px] text-zinc-600 dark:text-zinc-400">
                      En {pocket?.name ?? 'tu bolsillo'}, para el {formatColombiaDate(goal.targetDate)}
                    </p>
                  </div>
                  <span className="text-[16px] font-mono font-extrabold text-zinc-950 dark:text-zinc-50">{pct}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Progreso de ${goal.name}`}
                  className="mt-4 h-2.5 rounded-full surface-sunken overflow-hidden"
                >
                  <div className="h-full rounded-full bg-brand-red transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="text-[13.5px] text-zinc-700 dark:text-zinc-300">
                    {missingMinor > 0 ? (
                      <>
                        Te faltan <span className="font-mono font-bold">{formatCOP(missingMinor)}</span>
                      </>
                    ) : (
                      '¡Lo lograste!'
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => onQuickSaveToGoal(goal)}
                    className="spring-interactive min-h-[44px] px-4 rounded-full bg-brand-red text-white shadow-brand-red text-[14px] font-semibold"
                  >
                    Ahorrar
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {!isPremiumUser && goals.length >= 1 && (
        <ProUpsellBanner
          title="Crea todas las metas de ahorro que quieras"
          description="Separa viajes, fondo de emergencia, apartamento o estudios con bolsillos independientes sin límites."
          highlights={['Metas ilimitadas', 'Bolsillos reservados', 'Seguimiento automático']}
          ctaLabel="Activar Metas Pro"
          onOpenCheckout={onOpenProCheckout}
        />
      )}
    </div>
  );
}
