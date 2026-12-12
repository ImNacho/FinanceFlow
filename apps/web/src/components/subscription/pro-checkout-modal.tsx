'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  FileSpreadsheet,
  Lock,
  Radio,
  ShieldCheck,
  Sparkles,
  Target,
  X,
  Zap,
} from 'lucide-react';
import { formatCOP } from '@financeflow/core';
import { AccessibleModal } from '@/components/ui/accessible-modal';

export interface PlanOption {
  id: 'monthly' | 'annual' | 'lifetime';
  name: string;
  badge?: string;
  priceCOP: number;
  periodText: string;
  equivalentMonthlyText?: string;
  savingsText?: string;
}

const PLANS: PlanOption[] = [
  {
    id: 'annual',
    name: 'Plan Anual Pro',
    badge: 'Ahorras 37%',
    priceCOP: 149000,
    periodText: 'año',
    equivalentMonthlyText: '$12.416 COP / mes',
    savingsText: 'Ahorras $89.800 frente al plan mensual',
  },
  {
    id: 'monthly',
    name: 'Plan Mensual',
    priceCOP: 19900,
    periodText: 'mes',
    equivalentMonthlyText: '$19.900 COP / mes',
  },
  {
    id: 'lifetime',
    name: 'Para siempre',
    badge: 'Pago Único',
    priceCOP: 299000,
    periodText: 'única vez',
    savingsText: 'Un solo pago, sin suscripción',
  },
];

const PRO_BENEFITS = [
  {
    icon: Target,
    title: '¿Me alcanza? + Pagos fijos',
    description: 'Antes de comprar, descontamos tus pagos fijos pendientes hasta tu quincena.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Extractos CSV y PDF con clave',
    description: 'Sube extractos de tu banco (incluso PDFs con contraseña) sin salir de tu equipo.',
  },
  {
    icon: Sparkles,
    title: 'Asistente e IA de categorías',
    description: 'Pregunta «¿cuánto gasté en comida?» y clasifica comercios sin enviar cuentas.',
  },
  {
    icon: ShieldCheck,
    title: 'Patrimonio mes a mes',
    description: 'Gráfica histórica de tu patrimonio neto y cálculo de meses de respaldo.',
  },
  {
    icon: Zap,
    title: 'Prima, cesantías y presupuestos',
    description: 'Cálculo exacto en Colombia + presupuestos ilimitados por categoría.',
  },
  {
    icon: Crown,
    title: 'Metas sin límite',
    description: 'Crea todas las metas de ahorro y bolsillos reservados que quieras.',
  },
];

type PaymentMethodId = 'pse' | 'card' | 'nequi' | 'apple_pay';

interface ProCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCompletePurchase: (plan: PlanOption) => void;
  userFullName?: string;
  userEmail?: string;
}

export function ProCheckoutModal({
  isOpen,
  onClose,
  onCompletePurchase,
  userFullName,
  userEmail,
}: ProCheckoutModalProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<'monthly' | 'annual' | 'lifetime'>('annual');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('pse');
  const [isProcessing, setIsProcessing] = useState(false);
  const [purchaseSuccess, setPurchaseSuccess] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  // Resetear estado y limpiar timers únicamente cuando el modal se cierra o se desmonta
  useEffect(() => {
    if (!isOpen) {
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current = [];
      setIsProcessing(false);
      setPurchaseSuccess(false);
      setCheckoutError(null);
    }
    return () => {
      if (!isOpen) return;
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current = [];
    };
  }, [isOpen]);

  const currentPlan = PLANS.find((p) => p.id === selectedPlanId) || PLANS[0]!;

  const handleProceedToPayment = async () => {
    setIsProcessing(true);
    setCheckoutError(null);
    try {
      const res = await fetch('/api/billing/wompi-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: currentPlan.id, paymentMethod }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; mode?: 'live' | 'sandbox'; checkoutUrl?: string; error?: string }
        | null;

      if (!res.ok || !data?.ok) {
        setIsProcessing(false);
        setCheckoutError(data?.error || 'No pudimos iniciar el pago. Inténtalo de nuevo.');
        return;
      }

      if (data.mode === 'live' && data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }

      // Modo pruebas (sin llaves de Wompi configuradas en el servidor)
      const t1 = setTimeout(() => {
        setIsProcessing(false);
        setPurchaseSuccess(true);
        const t2 = setTimeout(() => {
          onCompletePurchase(currentPlan);
        }, 1200);
        timersRef.current.push(t2);
      }, 900);
      timersRef.current.push(t1);
    } catch {
      setIsProcessing(false);
      setCheckoutError('Sin conexión para iniciar el pago. Revisa tu internet e inténtalo de nuevo.');
    }
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="Desbloquea FinanceFlow Pro"
      hideHeader
      disableClose={isProcessing}
      maxWidthClass="max-w-xl"
      panelClassName="space-y-5 pb-8 sm:pb-7"
    >
      {/* Encabezado VIP Obsidiana + Oro + Rubí */}
      <div className="ff-pro-card ff-grid-pattern rounded-2xl p-4 sm:p-5 -mx-1">
        <div className="relative z-10 flex items-start gap-3.5 pr-10">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-500 to-rose-600 text-white flex items-center justify-center shadow-lg ring-1 ring-amber-200/60 shrink-0">
            <Crown className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
              <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
              Pase Exclusivo Pro &amp; VIP
            </div>
            <h2
              id="pro-checkout-title"
              className="text-lg sm:text-xl font-extrabold tracking-tight text-white mt-1"
            >
              Desbloquea FinanceFlow Pro
            </h2>
            <p className="text-xs text-white/80 mt-0.5">
              Toma el control total de tu dinero con todas las herramientas avanzadas sin límites.
            </p>
          </div>
        </div>
      </div>

        {purchaseSuccess ? (
          /* Estado de Compra Exitosa */
          <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center space-y-3 animate-apple-view">
            <div className="h-12 w-12 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-md">
              <Check className="h-6 w-6 stroke-[3]" />
            </div>
            <h3 className="text-base font-bold text-emerald-700 dark:text-emerald-400">
              ¡Pago Aprobado y Rol Pro Activado!
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              Gracias por tu compra, <strong>{userFullName || 'Usuario'}</strong>. Tu suscripción a{' '}
              <strong>{currentPlan.name}</strong> se ha vinculado a tu cuenta (
              <span className="font-mono">{userEmail || 'tu correo'}</span>).
            </p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              Cargando tu nueva experiencia Pro...
            </p>
          </div>
        ) : (
          <>
            {/* 1. Selector de Planes de Pago */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center justify-between">
                <span>Elige tu plan</span>
                <span className="text-[11px] text-zinc-400 font-normal">Sin permanencia · Cancela cuando quieras</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {PLANS.map((plan) => {
                  const isSelected = selectedPlanId === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`spring-interactive relative p-3 sm:p-3.5 rounded-xl border text-left flex flex-col justify-between gap-2 transition-all ${
                        isSelected
                          ? 'bg-rose-glass border-rose-600 dark:border-rose-400 ring-1 ring-rose-500'
                          : 'bg-white/60 dark:bg-white/[0.03] border-rose-subtle hover:bg-rose-50/50 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {plan.badge && (
                        <span
                          className={`absolute -top-2.5 right-2 px-2 py-0.5 rounded-full text-[9px] font-bold ${
                            isSelected
                              ? 'bg-brand-red text-white shadow-sm'
                              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {plan.badge}
                        </span>
                      )}

                      <div>
                        <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">{plan.name}</p>
                        <div className="mt-1 flex items-baseline gap-1">
                          <span className="text-base sm:text-lg font-mono font-extrabold text-zinc-950 dark:text-white">
                            {formatCOP(plan.priceCOP * 100)}
                          </span>
                          <span className="text-[10px] text-zinc-400">/{plan.periodText}</span>
                        </div>
                      </div>

                      <div className="text-[10px] text-zinc-500 dark:text-zinc-400 pt-1 border-t border-black/[0.04] dark:border-white/[0.06]">
                        {plan.equivalentMonthlyText && <p>{plan.equivalentMonthlyText}</p>}
                        {plan.savingsText && (
                          <p className="text-rose-600 dark:text-rose-400 font-semibold">{plan.savingsText}</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Beneficios de Compra Detallados */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Todo lo que desbloqueas con Pro:
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PRO_BENEFITS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="p-2.5 rounded-xl bg-white/60 dark:bg-white/[0.03] border border-rose-subtle flex items-start gap-2.5"
                    >
                      <div className="w-6 h-6 rounded-lg bg-rose-500/10 flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-tight">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. Métodos de Pago Seguros */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Método de Pago:
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'pse', label: 'PSE / Bancos' },
                  { id: 'card', label: 'Tarjeta Crédito/Débito' },
                  { id: 'nequi', label: 'Nequi / DaviPlata' },
                  { id: 'apple_pay', label: 'Apple Pay' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id as PaymentMethodId)}
                    className={`spring-interactive p-2 rounded-xl border text-center text-xs font-semibold flex items-center justify-center gap-1.5 ${
                      paymentMethod === m.id
                        ? 'bg-rose-glass border-rose-600 dark:border-rose-400 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500'
                        : 'bg-white/60 dark:bg-white/[0.03] border-rose-subtle text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Resumen y Botón de Pago / Checkout */}
            <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">Total a pagar:</span>
                <span className="text-lg font-mono font-extrabold text-zinc-950 dark:text-white">
                  {formatCOP(currentPlan.priceCOP * 100)}{' '}
                  <span className="text-xs font-normal text-zinc-400">COP</span>
                </span>
              </div>

              {checkoutError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 font-medium"
                >
                  {checkoutError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="spring-interactive flex-1 py-2.5 px-4 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.08] dark:hover:bg-white/[0.1]"
                >
                  Continuar con plan gratuito
                </button>

                <button
                  type="button"
                  onClick={handleProceedToPayment}
                  disabled={isProcessing}
                  className="spring-interactive ff-pro-cta flex-1 min-h-[48px] py-2.5 px-4 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-75"
                >
                  {isProcessing ? (
                    <>
                      <span className="h-3.5 w-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Procesando el pago…</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      <span>Ir a Pagar {formatCOP(currentPlan.priceCOP * 100)}</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-[10px] text-center text-zinc-400 flex items-center justify-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                Pago protegido · Cumplimiento Ley 1581 · Garantía de devolución de 14 días
              </p>
            </div>
          </>
        )}
    </AccessibleModal>
  );
}
