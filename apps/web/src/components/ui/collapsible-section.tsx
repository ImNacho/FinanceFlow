'use client';

import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Sección desplegable nativa construida con `<details>` y `<summary>` (Modern Web Guidance):
 * - Mantiene el contenido oculto buscable con Ctrl+F en navegadores modernos.
 * - Sin etiquetas `<h1-h6>` dentro de `<summary>` para accesibilidad óptima en lectores de pantalla.
 * - Superficie `.bg-rose-card` con borde `.border-rose-subtle` y chevron animado en GPU.
 */
export function CollapsibleSection({
  title,
  subtitle,
  badge,
  icon,
  defaultOpen = false,
  className = '',
  children,
}: CollapsibleSectionProps) {
  return (
    <details
      open={defaultOpen}
      className={`ff-disclosure rounded-[28px] bg-rose-card border border-rose-subtle overflow-hidden ${className}`}
    >
      <summary className="ff-disclosure-summary list-none cursor-pointer select-none min-h-[60px] px-5 sm:px-6 py-4 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors">
        <span className="flex items-center gap-3 min-w-0">
          {icon && (
            <span className="h-10 w-10 rounded-2xl surface-sunken border border-hairline flex items-center justify-center shrink-0">
              {icon}
            </span>
          )}
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-sm sm:text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                {title}
              </span>
              {badge && (
                <span className="px-2.5 py-0.5 rounded-full bg-brand-red text-white text-[10px] font-extrabold">
                  {badge}
                </span>
              )}
            </span>
            {subtitle && (
              <span className="block text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 truncate">
                {subtitle}
              </span>
            )}
          </span>
        </span>

        <span
          aria-hidden="true"
          className="ff-disclosure-chevron h-9 w-9 rounded-full surface-sunken border border-hairline flex items-center justify-center text-zinc-600 dark:text-zinc-300 shrink-0"
        >
          <ChevronDown className="h-4 w-4" />
        </span>
      </summary>

      <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-1 border-t border-hairline">
        {children}
      </div>
    </details>
  );
}
