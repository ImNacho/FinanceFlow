'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Bike,
  Briefcase,
  Calendar,
  Car,
  ChevronDown,
  Coffee,
  CreditCard,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HeartPulse,
  Home,
  Laptop,
  Landmark,
  Lock,
  LogOut,
  MoreHorizontal,
  Moon,
  PiggyBank,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sliders,
  Sparkles,
  Sun,
  Tv,
  Utensils,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';
import { formatCOP, SYSTEM_CATEGORY_IDS, type AccountType } from '@financeflow/core';
import {
  canAccessAdminPanel,
  ROLE_CATALOG,
  type FinanceUser,
} from '@/lib/supabase/client';

/**
 * Mapeo visual minimalista y de baja saturación para cada categoría financiera.
 * Usa contenedores neutros y tonos matizados para no saturar la vista.
 */
export function getCategoryVisuals(categoryId?: string | null): {
  icon: React.ComponentType<{ className?: string }>;
  bgClass: string;
  textClass: string;
  gradientClass: string;
  hex: string;
} {
  const neutralBg = 'bg-zinc-500/[0.08] dark:bg-white/[0.06]';
  switch (categoryId) {
    case SYSTEM_CATEGORY_IDS.SALARIO:
      return {
        icon: Briefcase,
        bgClass: 'bg-emerald-500/[0.08] dark:bg-emerald-500/[0.12]',
        textClass: 'text-emerald-700 dark:text-emerald-400',
        gradientClass: 'from-emerald-600 to-emerald-700',
        hex: '#10b981',
      };
    case SYSTEM_CATEGORY_IDS.PRESTACIONES:
      return {
        icon: Award,
        bgClass: 'bg-emerald-500/[0.08] dark:bg-emerald-500/[0.12]',
        textClass: 'text-emerald-700 dark:text-emerald-400',
        gradientClass: 'from-teal-600 to-emerald-700',
        hex: '#0d9488',
      };
    case SYSTEM_CATEGORY_IDS.HONORARIOS:
      return {
        icon: Laptop,
        bgClass: neutralBg,
        textClass: 'text-slate-700 dark:text-slate-300',
        gradientClass: 'from-slate-600 to-slate-700',
        hex: '#64748b',
      };
    case SYSTEM_CATEGORY_IDS.SUPERMERCADO:
      return {
        icon: ShoppingCart,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-zinc-600 to-zinc-700',
        hex: '#a16207',
      };
    case SYSTEM_CATEGORY_IDS.RESTAURANTES:
      return {
        icon: Coffee,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-zinc-600 to-zinc-700',
        hex: '#b45309',
      };
    case SYSTEM_CATEGORY_IDS.DOMICILIOS:
      return {
        icon: Bike,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-rose-700 to-rose-800',
        hex: '#be123c',
      };
    case SYSTEM_CATEGORY_IDS.ALIMENTACION:
      return {
        icon: Utensils,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-zinc-600 to-zinc-700',
        hex: '#9a3412',
      };
    case SYSTEM_CATEGORY_IDS.VIVIENDA:
      return {
        icon: Home,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-slate-600 to-slate-700',
        hex: '#475569',
      };
    case SYSTEM_CATEGORY_IDS.SERVICIOS_PUBLICOS:
      return {
        icon: Zap,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-slate-600 to-slate-700',
        hex: '#0284c7',
      };
    case SYSTEM_CATEGORY_IDS.TRANSPORTE:
      return {
        icon: Car,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-zinc-600 to-zinc-700',
        hex: '#6366f1',
      };
    case SYSTEM_CATEGORY_IDS.ENTRETENIMIENTO:
      return {
        icon: Tv,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-zinc-600 to-zinc-700',
        hex: '#9f1239',
      };
    case SYSTEM_CATEGORY_IDS.SALUD:
      return {
        icon: HeartPulse,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-rose-700 to-rose-800',
        hex: '#be123c',
      };
    case SYSTEM_CATEGORY_IDS.GASTOS_FINANCIEROS:
      return {
        icon: Landmark,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-slate-600 to-slate-700',
        hex: '#71717a',
      };
    case SYSTEM_CATEGORY_IDS.IMPUESTOS_GMF:
      return {
        icon: Receipt,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-slate-600 to-slate-700',
        hex: '#52525b',
      };
    default:
      return {
        icon: Sparkles,
        bgClass: neutralBg,
        textClass: 'text-zinc-700 dark:text-zinc-300',
        gradientClass: 'from-zinc-600 to-zinc-700',
        hex: '#71717a',
      };
  }
}

/**
 * Anillos de Actividad Financiera con tonos rebajados y minimalistas:
 * - Anillo Exterior (Salvia #10b981): Liquidez disponible
 * - Anillo Medio (Burdeos #be123c): Gasto mensual
 * - Anillo Interior (Pizarra #64748b): Cupo GMF 4x1000
 */
export function AppleActivityRings({
  availableRatio,
  expenseRatio,
  gmfRatio,
}: {
  availableRatio: number; // 0..1
  expenseRatio: number; // 0..1
  gmfRatio: number; // 0..1
}) {
  const size = 140;
  const center = size / 2;
  const rings = [
    {
      radius: 55,
      ratio: Math.min(1, Math.max(0.06, availableRatio)),
      color: '#10b981',
      trackClass: 'stroke-emerald-500/10 dark:stroke-emerald-500/15',
    },
    {
      radius: 41,
      ratio: Math.min(1, Math.max(0.06, expenseRatio)),
      color: '#be123c',
      trackClass: 'stroke-rose-500/10 dark:stroke-rose-500/15',
    },
    {
      radius: 27,
      ratio: Math.min(1, Math.max(0.06, gmfRatio)),
      color: '#64748b',
      trackClass: 'stroke-slate-500/10 dark:stroke-slate-500/15',
    },
  ];

  return (
    <div className="relative flex items-center justify-center shrink-0">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {rings.map((ring, idx) => {
          const circumference = 2 * Math.PI * ring.radius;
          const dashOffset = circumference * (1 - ring.ratio);
          return (
            <g key={idx}>
              <circle
                cx={center}
                cy={center}
                r={ring.radius}
                fill="transparent"
                strokeWidth={11}
                className={ring.trackClass}
              />
              <circle
                cx={center}
                cy={center}
                r={ring.radius}
                fill="transparent"
                stroke={ring.color}
                strokeWidth={11}
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                className="transition-all duration-700 ease-out"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Gráfico de barras verticales estilo Apple Card Weekly / Monthly Activity.
 */
export function AppleCardSpendingBars({
  items,
}: {
  items: ReadonlyArray<{
    label: string;
    amountMinor: number;
    colorHex: string;
  }>;
}) {
  const maxMinor = Math.max(...items.map((i) => i.amountMinor), 1);

  return (
    <div className="pt-2">
      <div className="h-32 flex items-end justify-between gap-2.5 px-1">
        {items.map((bar, idx) => {
          const heightPct = Math.max(10, Math.round((bar.amountMinor / maxMinor) * 100));
          return (
            <div key={idx} className="flex-1 flex flex-col items-center gap-2 group">
              <div className="w-full h-24 rounded-full bg-black/[0.04] dark:bg-white/[0.06] flex items-end p-0.5 overflow-hidden">
                <div
                  className="w-full rounded-full transition-all duration-500 group-hover:opacity-90"
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: bar.colorHex,
                  }}
                />
              </div>
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 truncate max-w-full">
                {bar.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Gráfico de Dona SVG estilo Apple Health / Copilot Money con soporte para modo claro y oscuro.
 */
export function ExpenseDonutChart({
  items,
  totalExpenseMinor,
}: {
  items: ReadonlyArray<{
    categoryId: string;
    name: string;
    color: string;
    amountMinor: number;
    pct: number;
  }>;
  totalExpenseMinor: number;
}) {
  const size = 184;
  const strokeWidth = 20;
  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercent = 0;

  return (
    <div className="relative flex items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="transparent"
          strokeWidth={strokeWidth}
          className="stroke-black/[0.05] dark:stroke-white/[0.08]"
        />
        {items.map((item) => {
          const visual = getCategoryVisuals(item.categoryId);
          const pctRatio = totalExpenseMinor > 0 ? item.amountMinor / totalExpenseMinor : 0;
          const strokeDasharray = `${Math.max(pctRatio * circumference - 3, 2)} ${circumference}`;
          const strokeDashoffset = -cumulativePercent * circumference;
          cumulativePercent += pctRatio;

          return (
            <circle
              key={item.categoryId}
              cx={center}
              cy={center}
              r={radius}
              fill="transparent"
              stroke={visual.hex}
              strokeWidth={strokeWidth}
              strokeDasharray={strokeDasharray}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-all duration-500 ease-out"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
          Gasto Mes
        </span>
        <span className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight mt-0.5">
          {formatCOP(-totalExpenseMinor)}
        </span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
          {items.length} {items.length === 1 ? 'categoría' : 'categorías'}
        </span>
      </div>
    </div>
  );
}

export type BankBrandKey =
  | 'bancolombia'
  | 'nequi'
  | 'nu'
  | 'apple-wallet'
  | 'daviplata'
  | 'davivienda'
  | 'lulo'
  | 'rappipay'
  | 'bre-b'
  | 'bogota'
  | 'bbva'
  | 'scotiabank'
  | 'uala'
  | 'pocket'
  | 'cash'
  | 'custom';

/**
 * Identifica la marca bancaria real a partir del nombre o identificador de la institución/cuenta.
 */
export function resolveBankBrandKey(nameOrId: string, accountType?: AccountType): BankBrandKey {
  const lower = (nameOrId || '').toLowerCase();
  if (lower.includes('bancolombia') || lower.includes('a la mano')) return 'bancolombia';
  if (lower.includes('nequi')) return 'nequi';
  if (
    lower === 'nu' ||
    lower.startsWith('nu ') ||
    lower.includes('nu-') ||
    lower.includes('nubank') ||
    lower.includes('moradita') ||
    lower.includes('nu colombia')
  ) {
    return 'nu';
  }
  if (lower.includes('apple')) return 'apple-wallet';
  if (lower.includes('daviplata')) return 'daviplata';
  if (lower.includes('davivienda')) return 'davivienda';
  if (lower.includes('lulo')) return 'lulo';
  if (lower.includes('rappi')) return 'rappipay';
  if (lower.includes('bre-b') || lower.includes('breb') || lower.includes('transfiya') || lower.includes('pse')) {
    return 'bre-b';
  }
  if (lower.includes('bogot')) return 'bogota';
  if (lower.includes('bbva')) return 'bbva';
  if (lower.includes('scotia') || lower.includes('colpatria')) return 'scotiabank';
  if (lower.includes('uala') || lower.includes('ualá')) return 'uala';
  if (accountType === 'pocket' || lower.includes('bolsillo') || lower.includes('cajita')) return 'pocket';
  if (accountType === 'cash' || lower.includes('efectivo')) return 'cash';
  return 'custom';
}

/**
 * Logos vectoriales auténticos de alta precisión para cada banco y billetera de Colombia y el mundo.
 */
export function BankBrandLogo({
  bankNameOrId,
  accountType,
  customLogoUrl,
  size = 'md',
  className = '',
}: {
  bankNameOrId: string;
  accountType?: AccountType;
  customLogoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const brand = resolveBankBrandKey(bankNameOrId, accountType);

  const dims =
    size === 'xs'
      ? 'h-6 w-6 rounded-lg'
      : size === 'sm'
        ? 'h-8 w-8 rounded-xl'
        : size === 'lg'
          ? 'h-12 w-12 rounded-2xl'
          : 'h-10 w-10 rounded-2xl';

  if (customLogoUrl && !imgError) {
    return (
      <div
        className={`${dims} overflow-hidden bg-white flex items-center justify-center shadow-sm border border-white/25 shrink-0 ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={customLogoUrl}
          alt={bankNameOrId}
          onError={() => setImgError(true)}
          className="h-full w-full object-contain p-1"
        />
      </div>
    );
  }

  switch (brand) {
    case 'bancolombia':
      return (
        <div
          title="Bancolombia"
          className={`${dims} bg-[#101114] border border-white/20 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1.5" fill="none">
            {/* Tres franjas curvas oficiales de Bancolombia: Amarillo, Azul y Rojo */}
            <path
              d="M6 12.5C14.5 9.2 25.5 9.2 34 12.5C31.2 15.2 18.5 15.5 6 12.5Z"
              fill="#FDDA24"
            />
            <path
              d="M5 20.2C15 16.8 26 16.8 35 20.2C31.5 23 18 23.2 5 20.2Z"
              fill="#0033A0"
            />
            <path
              d="M7 27.8C16 24.6 25.5 24.6 33.5 27.8C30 30.5 18.5 30.6 7 27.8Z"
              fill="#E4002B"
            />
          </svg>
        </div>
      );

    case 'nequi':
      return (
        <div
          title="Nequi"
          className={`${dims} bg-[#200020] border border-[#DA0081]/45 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1.5" fill="none">
            {/* Punto rosa característico de Nequi arriba a la izquierda + N geométrica */}
            <rect x="6.5" y="7.5" width="4.8" height="4.8" rx="1.2" fill="#DA0081" />
            <path
              d="M14 29V11H18.4L26.2 22.2V11H30.5V29H26.1L18.3 17.8V29H14Z"
              fill="#FFFFFF"
            />
            <path d="M14 29H18.3V24.5L14 21V29Z" fill="#DA0081" />
          </svg>
        </div>
      );

    case 'nu':
      return (
        <div
          title="Nu Colombia"
          className={`${dims} bg-[#820AD1] border border-purple-300/35 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 44 44" className="h-full w-full p-1.5" fill="none">
            {/* Monograma oficial curvo "nu" de Nubank en blanco */}
            <path
              d="M7.5 28.5V19.2C7.5 15.6 10.1 13 13.5 13C16.9 13 19.5 15.6 19.5 19.2V28.5H15.8V19.5C15.8 17.8 14.8 16.6 13.5 16.6C12.2 16.6 11.2 17.8 11.2 19.5V28.5H7.5Z"
              fill="#FFFFFF"
            />
            <path
              d="M36.5 13.5V22.8C36.5 26.4 33.9 29 30.5 29C27.1 29 24.5 26.4 24.5 22.8V13.5H28.2V22.5C28.2 24.2 29.2 25.4 30.5 25.4C31.8 25.4 32.8 24.2 32.8 22.5V13.5H36.5Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      );

    case 'apple-wallet':
      return (
        <div
          title="Apple Wallet / Apple Pay"
          className={`${dims} bg-[#141417] border border-white/25 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1.5" fill="none">
            {/* Tarjetas multicolores apiladas de Apple Wallet + manzana Apple */}
            <rect x="6" y="7" width="28" height="8" rx="3" fill="#007AFF" />
            <rect x="6" y="11" width="28" height="8" rx="3" fill="#34C759" />
            <rect x="6" y="15" width="28" height="8" rx="3" fill="#FF9500" />
            <rect x="5" y="18.5" width="30" height="15" rx="4" fill="#1C1C1E" stroke="#FFFFFF" strokeOpacity="0.25" />
            <path
              d="M22.1 21.8C22.7 21.1 23.1 20.1 23 19.2C22.1 19.2 21.1 19.8 20.5 20.5C20 21.1 19.5 22.1 19.7 23C20.6 23.1 21.5 22.5 22.1 21.8ZM24.9 26.7C24.9 25.1 26.2 24.3 26.3 24.2C25.5 23.1 24.3 22.9 23.9 22.9C22.9 22.8 21.9 23.5 21.4 23.5C20.9 23.5 20 22.9 19.2 22.9C18 22.9 17 23.6 16.4 24.6C15.2 26.7 16.1 29.8 17.2 31.4C17.8 32.2 18.5 33.1 19.4 33.1C20.2 33 20.6 32.5 21.5 32.5C22.4 32.5 22.7 33.1 23.6 33.1C24.5 33.1 25.1 32.3 25.6 31.5C26.3 30.5 26.5 29.6 26.6 29.5C26.5 29.4 24.9 28.8 24.9 26.7Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      );

    case 'daviplata':
      return (
        <div
          title="DaviPlata"
          className={`${dims} bg-[#ED1C27] border border-red-300/40 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none">
            {/* Techo casita + monograma dP oficial en blanco y amarillo */}
            <path
              d="M11 13.5L20 7.5L29 13.5"
              stroke="#FFD100"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x="20"
              y="29"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="16"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
              letterSpacing="-0.8"
            >
              dP
            </text>
          </svg>
        </div>
      );

    case 'davivienda':
      return (
        <div
          title="Banco Davivienda"
          className={`${dims} bg-[#ED1C27] border border-red-300/40 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1.5" fill="none">
            {/* La Casita Roja de Davivienda */}
            <path
              d="M7 20L20 9L33 20"
              stroke="#FFD100"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M11.5 18.5V30.5H28.5V18.5"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.5 24C17 26.2 23 26.2 24.5 24"
              stroke="#FFD100"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      );

    case 'lulo':
      return (
        <div
          title="Lulo Bank"
          className={`${dims} bg-[#101820] border border-[#00E676]/45 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none">
            <circle cx="20" cy="20" r="14" stroke="#B2FF59" strokeWidth="2.6" />
            <text
              x="20"
              y="24"
              textAnchor="middle"
              fill="#B2FF59"
              fontSize="10.5"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
              letterSpacing="0.4"
            >
              LULO
            </text>
          </svg>
        </div>
      );

    case 'rappipay':
      return (
        <div
          title="RappiPay / RappiCard"
          className={`${dims} bg-[#FF441F] border border-orange-300/40 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1.5" fill="none">
            {/* Bigote icónico de Rappi en blanco */}
            <path
              d="M7 22C7 17.5 11.5 15 15.5 17.5C17.5 18.7 18.8 20.5 20 20.5C21.2 20.5 22.5 18.7 24.5 17.5C28.5 15 33 17.5 33 22C30.5 24.5 25 25 21.5 22.5C20.5 21.8 20 21.2 20 21.2C20 21.2 19.5 21.8 18.5 22.5C15 25 9.5 24.5 7 22Z"
              fill="#FFFFFF"
            />
            <text
              x="20"
              y="33"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="8.5"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
            >
              PAY
            </text>
          </svg>
        </div>
      );

    case 'bre-b':
      return (
        <div
          title="Bre-B Pagos Inmediatos"
          className={`${dims} bg-[#042f2e] border border-emerald-400/40 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none">
            <path
              d="M9 14H23L19 10M31 26H17L21 30"
              stroke="#34D399"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x="20"
              y="23.5"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="10"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
            >
              Bre·B
            </text>
          </svg>
        </div>
      );

    case 'bogota':
      return (
        <div
          title="Banco de Bogotá"
          className={`${dims} bg-[#002C76] border border-amber-400/40 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1.5" fill="none">
            {/* Sol naciente dorado de Banco de Bogotá */}
            <path
              d="M8 27C8 19.8 13.4 14 20 14C26.6 14 32 19.8 32 27H8Z"
              fill="#FFB800"
            />
            <path
              d="M20 7V11M11 10.5L13.5 13.5M29 10.5L26.5 13.5"
              stroke="#FFB800"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      );

    case 'bbva':
      return (
        <div
          title="BBVA Colombia"
          className={`${dims} bg-[#072146] border border-sky-400/40 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none">
            <text
              x="20"
              y="24"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="10.5"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
              letterSpacing="0.5"
            >
              BBVA
            </text>
          </svg>
        </div>
      );

    case 'scotiabank':
      return (
        <div
          title="Scotiabank Colpatria"
          className={`${dims} bg-[#EC111A] border border-red-300/40 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1.5" fill="none">
            <circle cx="20" cy="20" r="6" fill="#FFFFFF" />
            <path
              d="M12 27C16 29.5 25 28 27 23C28.5 19.5 24 17.5 17 16.5C13 15.8 12.5 11.5 18 10C22 9 26 10.5 28 12"
              stroke="#FFFFFF"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </svg>
        </div>
      );

    case 'uala':
      return (
        <div
          title="Ualá"
          className={`${dims} bg-[#022A9B] border border-rose-400/40 flex items-center justify-center shadow-md shrink-0 overflow-hidden ${className}`}
        >
          <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none">
            <text
              x="20"
              y="24.5"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="11.5"
              fontWeight="900"
              fontFamily="system-ui, sans-serif"
            >
              ualá
            </text>
            <circle cx="31" cy="14" r="2.5" fill="#FF3B5C" />
          </svg>
        </div>
      );

    case 'pocket':
      return (
        <div
          title="Bolsillo de Ahorro"
          className={`${dims} bg-emerald-600/90 border border-emerald-300/35 flex items-center justify-center text-white shadow-md shrink-0 ${className}`}
        >
          <PiggyBank className="h-5 w-5" />
        </div>
      );

    case 'cash':
      return (
        <div
          title="Efectivo COP"
          className={`${dims} bg-stone-800 border border-amber-300/30 flex items-center justify-center text-amber-300 shadow-md shrink-0 ${className}`}
        >
          <Wallet className="h-5 w-5" />
        </div>
      );

    default: {
      // Banco personalizado creado por el usuario: monograma nítido con las iniciales de la entidad
      const words = (bankNameOrId || 'BK').trim().split(/\s+/);
      const initials =
        words.length >= 2
          ? `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase()
          : (bankNameOrId || 'BK').slice(0, 2).toUpperCase();
      return (
        <div
          title={bankNameOrId}
          className={`${dims} bg-brand-red border border-white/30 flex items-center justify-center text-white font-black text-xs tracking-tight shadow-md shrink-0 ${className}`}
        >
          {initials}
        </div>
      );
    }
  }
}

/**
 * Tarjeta visual minimalista estilo Apple Card / Mercury con el logo real de cada banco.
 * Usa superficies grafito/obsidiana mate de baja saturación para descansar la vista.
 */
export function AppleWalletCard({
  name,
  type,
  balanceMinor,
  isGmfExempt,
  isReserved,
  customGradientClass,
  customLogoUrl,
  onSelect,
}: {
  name: string;
  type: AccountType;
  balanceMinor: number;
  isGmfExempt?: boolean;
  isReserved?: boolean;
  customGradientClass?: string;
  customLogoUrl?: string;
  onSelect?: () => void;
}) {
  const lower = name.toLowerCase();
  const brandKey = resolveBankBrandKey(name, type);

  // Superficie grafito/pizarra mate sobria para que el logo del banco sea el protagonista sin cansar la vista
  let surfaceClass =
    'bg-[#16161a] dark:bg-[#151519] text-white border-black/[0.08] dark:border-white/[0.08]';
  const badgeText =
    type === 'pocket'
      ? 'Bolsillo'
      : type === 'credit_card'
        ? 'Tarjeta de crédito'
        : type === 'cash'
          ? 'Efectivo'
          : type === 'wallet'
            ? 'Billetera'
            : 'Cuenta de banco';

  if (customGradientClass) {
    surfaceClass = 'bg-[#16161a] text-white border-white/[0.09]';
  } else if (brandKey === 'bancolombia') {
    surfaceClass = 'bg-gradient-to-br from-[#141417] via-[#18181c] to-[#202026] text-white border-white/[0.08]';
  } else if (brandKey === 'nu') {
    surfaceClass = 'bg-gradient-to-br from-[#171324] via-[#1e1730] to-[#261c3d] text-white border-purple-400/15';
  } else if (brandKey === 'nequi') {
    surfaceClass = 'bg-gradient-to-br from-[#19121d] via-[#211626] to-[#2a192e] text-white border-pink-400/15';
  } else if (brandKey === 'daviplata' || brandKey === 'davivienda') {
    surfaceClass = 'bg-gradient-to-br from-[#1c1315] via-[#26171a] to-[#311b1f] text-white border-rose-400/15';
  } else if (brandKey === 'lulo' || brandKey === 'bre-b') {
    surfaceClass = 'bg-gradient-to-br from-[#111a17] via-[#15221e] to-[#192a25] text-white border-emerald-400/15';
  } else if (brandKey === 'apple-wallet') {
    surfaceClass = 'bg-gradient-to-br from-[#141417] via-[#1c1c21] to-[#242429] text-white border-white/[0.09]';
  } else if (brandKey === 'rappipay') {
    surfaceClass = 'bg-gradient-to-br from-[#1c1512] via-[#261c18] to-[#2f211c] text-white border-orange-400/15';
  } else if (brandKey === 'bogota' || brandKey === 'bbva') {
    surfaceClass = 'bg-gradient-to-br from-[#111722] via-[#161f2e] to-[#1b273a] text-white border-sky-400/15';
  } else if (type === 'pocket' || lower.includes('bolsillo')) {
    surfaceClass = 'bg-gradient-to-br from-[#121b18] via-[#16231f] to-[#1a2924] text-white border-emerald-400/15';
  } else if (type === 'credit_card') {
    surfaceClass = 'bg-gradient-to-br from-[#141417] via-[#1a1a1f] to-[#222228] text-white border-white/[0.08]';
  } else if (type === 'cash') {
    surfaceClass = 'bg-gradient-to-br from-[#181715] via-[#201f1c] to-[#282623] text-white border-stone-400/15';
  }

  return (
    <div
      onClick={onSelect}
      onKeyDown={(e) => {
        if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelect();
        }
      }}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-label={onSelect ? `Registrar un movimiento en ${name}` : undefined}
      className={`dock-press group relative overflow-hidden rounded-[24px] p-5 ${surfaceClass} border transition-colors duration-300 hover:border-white/20 flex flex-col justify-between min-h-[150px] ${
        onSelect ? 'cursor-pointer' : ''
      }`}
    >
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <BankBrandLogo
            bankNameOrId={name}
            accountType={type}
            customLogoUrl={customLogoUrl}
            size="md"
          />
          <div>
            <h3 className="text-[15px] font-semibold tracking-tight text-white leading-snug">{name}</h3>
            <p className="text-[12.5px] text-zinc-400">{badgeText}</p>
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-6 flex items-end justify-between gap-2">
        <div>
          <p className="text-[12.5px] text-zinc-400">{type === 'credit_card' ? 'Debes' : 'Saldo'}</p>
          <p className="text-[22px] font-semibold font-mono tracking-tight text-white mt-0.5">
            {formatCOP(type === 'credit_card' ? Math.abs(balanceMinor) : balanceMinor)}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1">
          {isGmfExempt && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-medium text-emerald-300 border border-white/[0.08]">
              Sin 4×1000
            </span>
          )}
          {isReserved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10px] font-medium text-zinc-300 border border-white/[0.08]">
              <Lock className="h-2.5 w-2.5" />
              Apartado
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export type DockTabId =
  | 'dashboard'
  | 'transactions'
  | 'accounts'
  | 'quick-entry'
  | 'goals'
  | 'payday'
  | 'notifications'
  | 'import'
  | 'admin'
  | 'settings';

// El dock y la barra superior viven en app-chrome.tsx

/**
 * Insignia minimalista para etiquetar funciones del Rol Premium (VIP Pro).
 */
export function PremiumVipBadge({ label = 'PRO' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-500/10 dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 border border-black/[0.06] dark:border-white/[0.1] text-[10px] font-bold">
      <Crown className="h-3 w-3 text-[#c81e43] dark:text-rose-400 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

/**
 * Guardia Visual Minimalista de Función Premium (`PremiumFeatureGate`).
 */
export function PremiumFeatureGate({
  title,
  subtitle,
  benefits,
  isAdminUser = false,
  onActivatePremium,
  onOpenAdminPanel,
}: {
  title: string;
  subtitle: string;
  benefits: string[];
  isAdminUser?: boolean;
  onActivatePremium: () => void;
  onOpenAdminPanel?: () => void;
}) {
  return (
    <div className="relative overflow-hidden rounded-3xl p-6 sm:p-7 bg-rose-card text-slate-900 dark:text-white border border-rose-subtle space-y-5 animate-apple-view">
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-brand-red shadow-brand-red flex items-center justify-center text-white shrink-0">
            <Crown className="h-5 w-5 text-amber-200" aria-hidden="true" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-[10px] font-bold">
              <Lock className="h-3 w-3" />
              Módulo Pro
            </div>
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight mt-0.5">{title}</h3>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-zinc-500/10 text-[10px] font-bold text-zinc-600 dark:text-zinc-300 border border-black/[0.06] dark:border-white/[0.08]">
          Rol Premium
        </span>
      </div>

      <p className="relative z-10 text-xs sm:text-sm text-slate-500 dark:text-zinc-400 leading-relaxed max-w-2xl">
        {subtitle}
      </p>

      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {benefits.map((benefit) => (
          <div
            key={benefit}
            className="p-3 rounded-xl bg-[#f6f6f8] dark:bg-[#131316] border border-black/[0.04] dark:border-white/[0.06] flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#c81e43] dark:text-rose-400 shrink-0" />
            <span>{benefit}</span>
          </div>
        ))}
      </div>

      <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={onActivatePremium}
          className="spring-interactive min-h-[40px] px-4 py-2 rounded-xl bg-brand-red text-white text-xs font-bold shadow-brand-red flex items-center gap-2"
        >
          <Crown className="h-3.5 w-3.5" />
          <span>
            {isAdminUser ? 'Activar Rol Premium (1 clic)' : 'Activar FinanceFlow Pro'}
          </span>
        </button>

        {isAdminUser && onOpenAdminPanel && (
          <button
            type="button"
            onClick={onOpenAdminPanel}
            className="spring-interactive min-h-[40px] px-4 py-2 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] text-xs font-bold text-slate-700 dark:text-zinc-200"
          >
            Gestionar Roles
          </button>
        )}
      </div>
    </div>
  );
}

