'use client';

import React from 'react';
import { ArrowRight, Check, Crown, Sparkles } from 'lucide-react';

export interface ProUpsellBannerProps {
  badge?: string;
  title: string;
  description: string;
  highlights: string[];
  ctaLabel?: string;
  onOpenCheckout: () => void;
  compact?: boolean;
}

/**
 * Tarjeta VIP de conversión a FinanceFlow Pro:
 * - Estética obsidiana + oro + rubí (`.ff-pro-card`) con profundidad 3D y botón luminoso (`.ff-pro-cta`).
 * - Abre siempre `ProCheckoutModal` (Regla de Oro #5 de AGENTS.md).
 */
export function ProUpsellBanner({
  badge = 'FINANCEFLOW PRO · PASE VIP',
  title,
  description,
  highlights,
  ctaLabel = 'Desbloquear Pro ahora',
  onOpenCheckout,
  compact = false,
}: ProUpsellBannerProps) {
  return (
    <section
      className={`ff-pro-card ff-grid-pattern rounded-[28px] ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      }`}
    >
      <div className="relative z-10 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-500 to-rose-600 text-white flex items-center justify-center shadow-lg ring-1 ring-amber-200/60 shrink-0">
              <Crown className="h-6 w-6 drop-shadow-sm" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-[10px] font-extrabold tracking-wider text-amber-200 uppercase">
                  <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  {badge}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/35 text-[10px] font-bold text-emerald-200">
                  Ahorras 37% anual
                </span>
              </div>
              <h2
                className={`mt-1.5 font-extrabold tracking-tight text-white ${
                  compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
                }`}
              >
                {title}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-white/80 leading-relaxed max-w-2xl">
                {description}
              </p>
            </div>
          </div>
        </div>

        <ul className="flex flex-wrap gap-2">
          {highlights.map((item) => (
            <li
              key={item}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-white/95"
            >
              <Check className="h-3.5 w-3.5 text-amber-300 stroke-[2.6] shrink-0" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/15">
          <div className="text-xs text-white/80">
            Desde{' '}
            <span className="font-mono font-extrabold text-amber-200 text-sm">$12.416 COP</span>
            <span className="text-white/70">/mes · Cancela cuando quieras</span>
          </div>
          <button
            type="button"
            onClick={onOpenCheckout}
            className="spring-interactive ff-pro-cta min-h-[46px] px-5 rounded-full text-sm font-extrabold inline-flex items-center gap-2"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
