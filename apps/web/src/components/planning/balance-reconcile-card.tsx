'use client';

import React, { useState } from 'react';
import { CheckCircle2, Scale } from 'lucide-react';
import {
  calculateBalanceReconciliationDelta,
  formatCOP,
  parseCOPInput,
  type CoreAccount,
} from '@financeflow/core';

export interface BalanceReconcileCardProps {
  accounts: Array<{ account: CoreAccount; currentBalanceMinor: number }>;
  onReconcile: (accountId: string, deltaMinor: number, accountName: string) => void;
  embedded?: boolean;
}

/**
 * Asistente rápido para confirmar que el saldo en FinanceFlow cuadra al peso con el banco.
 */
export function BalanceReconcileCard({
  accounts,
  onReconcile,
  embedded = false,
}: BalanceReconcileCardProps) {
  const [selectedId, setSelectedId] = useState(accounts[0]?.account.id ?? '');
  const [realBalanceInput, setRealBalanceInput] = useState('');

  const active = accounts.find((a) => a.account.id === selectedId) ?? accounts[0];
  if (!active) return null;

  const typedMinor = realBalanceInput.trim() ? parseCOPInput(realBalanceInput) : null;
  const recon =
    typedMinor !== null
      ? calculateBalanceReconciliationDelta(active.currentBalanceMinor, typedMinor)
      : null;

  return (
    <section
      className={
        embedded
          ? 'space-y-4'
          : 'rounded-[28px] bg-rose-card border border-rose-subtle p-5 sm:p-6 space-y-4'
      }
    >
      {!embedded && (
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <Scale className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <span>¿Tu saldo cuadra con el banco?</span>
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              Escribe el saldo real que ves en tu app bancaria y ajustamos la diferencia en 1 clic.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <label className="sm:col-span-4 space-y-1">
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Cuenta</span>
          <select
            value={active.account.id}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setRealBalanceInput('');
            }}
            className="ff-select w-full min-h-[44px] px-3 text-sm"
          >
            {accounts.map(({ account, currentBalanceMinor }) => (
              <option key={account.id} value={account.id}>
                {account.name} ({formatCOP(currentBalanceMinor)})
              </option>
            ))}
          </select>
        </label>

        <label className="sm:col-span-5 space-y-1">
          <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Saldo real en tu banco (COP)
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={realBalanceInput}
            onChange={(e) => setRealBalanceInput(e.target.value)}
            placeholder={`Ej: ${Math.round(active.currentBalanceMinor / 100).toLocaleString('es-CO')}`}
            className="w-full min-h-[44px] px-3.5 rounded-xl surface-sunken border border-hairline text-sm font-mono font-bold text-zinc-950 dark:text-zinc-50"
          />
        </label>

        <button
          type="button"
          disabled={!recon || recon.kind === 'matched'}
          onClick={() => {
            if (!recon || recon.deltaMinor === 0) return;
            onReconcile(active.account.id, recon.deltaMinor, active.account.name);
            setRealBalanceInput('');
          }}
          className="spring-interactive sm:col-span-3 min-h-[44px] px-4 rounded-xl bg-brand-red text-white shadow-brand-red text-xs font-bold disabled:opacity-45"
        >
          Cuadrar saldo
        </button>
      </div>

      {recon && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
            recon.kind === 'matched'
              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
              : 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {recon.kind === 'matched' ? (
            <span>¡Perfecto! Tu cuenta {active.account.name} ya cuadra al peso con tu banco.</span>
          ) : (
            <span>
              Diferencia detectada:{' '}
              <strong className="font-mono">{formatCOP(recon.deltaMinor, { explicitSign: true })}</strong>. Al
              pulsar «Cuadrar saldo» crearemos el ajuste automático.
            </span>
          )}
        </div>
      )}
    </section>
  );
}
