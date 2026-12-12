'use client';

import React, { useId } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatCOP, type MonthlyNetWorthPoint } from '@financeflow/core';

export interface NetWorthHistoryChartProps {
  points: MonthlyNetWorthPoint[];
  hideBalances?: boolean;
  embedded?: boolean;
}

/**
 * Gráfica SVG de evolución del patrimonio mes a mes (Roadmap #9):
 * - Área degradada Aurora Prism + puntos interactivos.
 * - Incluye tabla/lista `<dl>` accesible con cifras tabulares `font-mono`.
 */
export function NetWorthHistoryChart({
  points,
  hideBalances = false,
  embedded = false,
}: NetWorthHistoryChartProps) {
  const gradId = useId();
  if (points.length === 0) return null;

  const first = points[0]!.netWorthMinor;
  const last = points[points.length - 1]!.netWorthMinor;
  const delta = last - first;
  const isPositive = delta >= 0;

  const values = points.map((p) => p.netWorthMinor);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);

  const width = 520;
  const height = 160;
  const padX = 24;
  const padY = 20;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const ratio = (p.netWorthMinor - minVal) / span;
    const y = height - padY - ratio * (height - padY * 2);
    return { x, y, point: p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1]!.x.toFixed(1)} ${height - padY} L ${coords[0]!.x.toFixed(1)} ${height - padY} Z`;

  return (
    <section
      className={
        embedded
          ? 'space-y-4'
          : 'rounded-[32px] bg-rose-card border border-rose-subtle p-6 space-y-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!embedded ? (
          <div>
            <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Patrimonio en el tiempo
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Evolución de tus cuentas mes a mes (últimos {points.length} meses)
            </p>
          </div>
        ) : (
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Variación en los últimos {points.length} meses
          </p>
        )}

        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold border ${
            isPositive
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25'
          }`}
        >
          {isPositive ? (
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{hideBalances ? '••••' : formatCOP(delta, { explicitSign: true })}</span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Gráfica de evolución de patrimonio mes a mes"
          className="w-full h-40 block"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.38" />
              <stop offset="60%" stopColor="#9333ea" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke="#e11d48"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {coords.map((c) => (
            <g key={c.point.monthKey}>
              <circle
                cx={c.x}
                cy={c.y}
                r="5"
                className="fill-white dark:fill-zinc-950 stroke-[#e11d48]"
                strokeWidth="2.5"
              />
              <text
                x={c.x}
                y={height - 4}
                textAnchor="middle"
                className="fill-zinc-600 dark:fill-zinc-400 text-[10px] font-semibold"
              >
                {c.point.label}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Resumen textual accesible en cifras tabulares */}
      <dl className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 border-t border-hairline">
        {points.map((p) => (
          <div key={p.monthKey} className="rounded-xl surface-sunken px-2.5 py-2 text-center">
            <dt className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">{p.label}</dt>
            <dd className="text-[11px] font-mono font-bold text-zinc-950 dark:text-zinc-50 truncate mt-0.5">
              {hideBalances ? '••••' : formatCOP(p.netWorthMinor)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
