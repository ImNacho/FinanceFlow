'use client';

import React from 'react';
import { AlertTriangle, ArrowLeftRight, Trash2 } from 'lucide-react';
import {
  addCivilDays,
  formatColombiaDate,
  formatCOP,
  isUnusualExpense,
  type CoreAccount,
  type CoreTransaction,
} from '@financeflow/core';
import { getCategoryVisuals } from '@/components/ui/visual-components';
import { LocationLine } from '@/components/location/location-line';
import { SYSTEM_CATEGORIES } from '@/lib/vault/defaults';

export interface TransactionsViewProps {
  accounts: CoreAccount[];
  transactions: CoreTransaction[];
  todayBogota: string;
  ownTransferSuggestionsCount: number;
  onStartFirstExpense: () => void;
  onRequestDelete: (txn: CoreTransaction) => void;
}

/**
 * Vista 3: Historial de Actividad & Movimientos agrupados por día civil en Colombia.
 */
export function TransactionsView({
  accounts,
  transactions,
  todayBogota,
  ownTransferSuggestionsCount,
  onStartFirstExpense,
  onRequestDelete,
}: TransactionsViewProps) {
  const activeTxns = transactions.filter((t) => !t.deletedAt);

  return (
    <section className="rounded-3xl bg-rose-card border border-rose-subtle p-5 sm:p-7">
      {ownTransferSuggestionsCount > 0 && (
        <p className="mb-4 rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] p-3 text-[13.5px] text-amber-800 dark:text-amber-200">
          {ownTransferSuggestionsCount === 1
            ? 'Hay un movimiento que parece ser entre tus propias cuentas.'
            : `Hay ${ownTransferSuggestionsCount} movimientos que parecen ser entre tus propias cuentas.`}{' '}
          No cuentan como gasto si los registras como «Entre cuentas».
        </p>
      )}

      {activeTxns.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-[15px] text-zinc-600 dark:text-zinc-300">Aún no tienes movimientos.</p>
          <button
            type="button"
            onClick={onStartFirstExpense}
            className="spring-interactive mt-4 min-h-[48px] px-5 rounded-full bg-brand-red text-white text-[15px] font-semibold"
          >
            Registrar el primero
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {Array.from(
            activeTxns.reduce((groups, t) => {
              const list = groups.get(t.bookedOn) ?? [];
              list.push(t);
              groups.set(t.bookedOn, list);
              return groups;
            }, new Map<string, CoreTransaction[]>()),
          )
            .sort(([a], [b]) => (a < b ? 1 : -1))
            .map(([day, dayTxns]) => (
              <div key={day}>
                <h3 className="text-[13px] font-semibold text-zinc-500 dark:text-zinc-400">
                  {day === todayBogota
                    ? 'Hoy'
                    : day === addCivilDays(todayBogota, -1)
                      ? 'Ayer'
                      : formatColombiaDate(day, 'long')}
                </h3>
                <ul className="mt-1 divide-y divide-[var(--hairline)]">
                  {dayTxns.map((t) => {
                    const firstEntry = t.entries[0];
                    const secondEntry = t.entries[1];
                    const acc1 = accounts.find((a) => a.id === firstEntry?.accountId);
                    const acc2 = accounts.find((a) => a.id === secondEntry?.accountId);
                    const category = SYSTEM_CATEGORIES.find((c) => c.id === t.categoryId);
                    const vis = getCategoryVisuals(t.categoryId);
                    const CatIcon = t.kind === 'transfer' ? ArrowLeftRight : vis.icon;
                    const categoryHistory = activeTxns
                      .filter(
                        (other) =>
                          other.id !== t.id &&
                          other.kind === 'expense' &&
                          other.categoryId === t.categoryId,
                      )
                      .map((other) => Math.abs(other.entries[0]?.amountMinor ?? 0));
                    const isUnusual =
                      t.kind === 'expense' && isUnusualExpense(firstEntry?.amountMinor ?? 0, categoryHistory).isUnusual;

                    return (
                      <li key={t.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span
                            className="mt-0.5 h-10 w-10 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-sm"
                            style={{
                              backgroundColor:
                                t.kind === 'income'
                                  ? '#10b981'
                                  : t.kind === 'transfer'
                                    ? '#6366f1'
                                    : vis.hex,
                            }}
                          >
                            <CatIcon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[14.5px] font-semibold text-zinc-950 dark:text-zinc-50 line-clamp-2 break-words">
                              {t.description}
                            </p>
                            <p className="text-[12.5px] text-zinc-600 dark:text-zinc-400 truncate">
                              {t.kind === 'transfer'
                                ? `De ${acc1?.name ?? 'una cuenta'} a ${acc2?.name ?? 'otra cuenta'}`
                                : `${category?.name ?? 'Sin categoría'}, ${acc1?.name ?? 'Cuenta'}`}
                            </p>
                            {isUnusual && (
                              <p className="mt-0.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-amber-700 dark:text-amber-400">
                                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                Más alto de lo que sueles gastar aquí
                              </p>
                            )}
                            {t.location && <LocationLine location={t.location} showMap />}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={`text-[14.5px] font-mono font-bold ${
                              t.kind === 'income'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : t.kind === 'transfer'
                                  ? 'text-indigo-600 dark:text-indigo-300'
                                  : 'text-zinc-950 dark:text-zinc-50'
                            }`}
                          >
                            {t.kind === 'transfer'
                              ? formatCOP(Math.abs(firstEntry?.amountMinor ?? 0))
                              : formatCOP(firstEntry?.amountMinor ?? 0, { explicitSign: true })}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRequestDelete(t)}
                            className="h-11 w-11 rounded-full text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                            aria-label={`Eliminar ${t.description}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
