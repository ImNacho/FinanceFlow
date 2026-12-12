'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import NumberFlow from '@number-flow/react';
import {
  ArrowLeftRight,
  BellRing,
  Calendar,
  ChevronRight,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Home,
  LogOut,
  Moon,
  PiggyBank,
  Plus,
  Settings,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import { minorToPesos } from '@financeflow/core';
import { ROLE_CATALOG, type FinanceUser } from '@/lib/supabase/client';
import type { DockTabId } from '@/components/ui/visual-components';
import { useRealtimeStatus, type RealtimeStatus } from '@/lib/realtime/realtime-client';

const REALTIME_LABEL: Record<RealtimeStatus, string> = {
  idle: 'Conectando…',
  connecting: 'Conectando…',
  live: 'Sincronizado en vivo',
  reconnecting: 'Reconectando…',
  offline: 'Sin conexión',
};

/* -------------------------------------------------------------------------- */
/*  Compartido                                                                 */
/* -------------------------------------------------------------------------- */

export const TAB_LABELS: Record<DockTabId, string> = {
  dashboard: 'Resumen',
  transactions: 'Actividad',
  accounts: 'Cuentas',
  'quick-entry': 'Registrar',
  goals: 'Metas',
  payday: 'Quincena',
  notifications: 'Avisos',
  import: 'Importar extracto',
  admin: 'Administración',
  settings: 'Ajustes',
};

type DockItem = {
  id: DockTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

type HaloRect = { x: number; y: number; w: number; h: number; visible: boolean };
const HIDDEN_HALO: HaloRect = { x: 0, y: 0, w: 0, h: 0, visible: false };

const ACCENT_TEXT = 'text-[#c81e43] dark:text-[#ef5470]';

function UserAvatar({ user, size }: { user: FinanceUser; size: number }) {
  const style = { width: size, height: size };
  return user.avatarUrl ? (
    <img
      src={user.avatarUrl}
      alt=""
      referrerPolicy="no-referrer"
      style={style}
      className="rounded-full object-cover ring-1 ring-black/10 dark:ring-white/15"
    />
  ) : (
    <span
      style={{ ...style, fontSize: Math.round(size * 0.42) }}
      className="rounded-full bg-brand-red text-white font-semibold flex items-center justify-center"
      aria-hidden="true"
    >
      {user.fullName.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Saldo con dígitos que ruedan al cambiar (NumberFlow) y desenfoque al ocultarlo. */
function AnimatedBalance({ minor, hidden, className }: { minor: number; hidden: boolean; className?: string }) {
  return (
    <span className={`relative inline-flex items-center ${className ?? ''}`}>
      <span
        aria-hidden={hidden}
        className={`font-mono transition-[filter,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          hidden ? 'blur-[7px] opacity-60 select-none' : 'blur-0 opacity-100'
        }`}
      >
        <NumberFlow
          value={minorToPesos(minor)}
          locales="es-CO"
          format={{ style: 'currency', currency: 'COP', maximumFractionDigits: 0, signDisplay: 'exceptZero' }}
          transformTiming={{ duration: 650, easing: 'cubic-bezier(0.34, 1.3, 0.64, 1)' }}
          spinTiming={{ duration: 650, easing: 'cubic-bezier(0.34, 1.3, 0.64, 1)' }}
          willChange
        />
      </span>
      {hidden && <span className="sr-only">Saldo oculto</span>}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Barra superior                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Barra superior (`AppleFloatingHeader`):
 * - Arriba de la página es una barra abierta y transparente con la sección y la fecha.
 * - Al desplazarse se transforma en una cápsula de cristal flotante y compacta (como la isla dinámica).
 * - El nombre de la sección entra deslizándose al cambiar de pestaña.
 * - El saldo disponible rueda dígito a dígito cuando cambia; tocarlo lo oculta con desenfoque.
 * El perfil y las acciones de cuenta viven ahora en el dock.
 */
export function AppleFloatingHeader({
  currentUser,
  todayFormatted,
  availableToSpendMinor,
  activeTab,
  onSelectTab,
  onToggleHideBalances,
  showBalance = true,
}: {
  currentUser: FinanceUser;
  showBalance?: boolean;
  todayFormatted: string;
  availableToSpendMinor: number;
  activeTab: DockTabId;
  onSelectTab: (tab: DockTabId) => void;
  onToggleHideBalances: () => void;
}) {
  const [scrolled, setScrolled] = useState(false);
  const hidden = Boolean(currentUser.hideBalances);
  const realtime = useRealtimeStatus();

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        setScrolled(window.scrollY > 24);
        ticking = false;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className="topbar-drop fixed top-0 inset-x-0 z-40 px-3 sm:px-6 pt-[env(safe-area-inset-top)] pointer-events-none">
      <div
        className={`pointer-events-auto mx-auto flex items-center justify-between gap-3 rounded-full border topbar-morph ${
          scrolled
            ? 'mt-2 h-12 max-w-[440px] pl-1.5 pr-1.5 bg-rose-glass border-rose-subtle shadow-[0_12px_32px_-14px_rgba(0,0,0,0.6)]'
            : 'mt-0 h-16 max-w-5xl pl-0 pr-0 bg-transparent border-transparent shadow-none'
        }`}
      >
        {/* Marca + sección actual */}
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="dock-press group flex items-center gap-2.5 min-w-0 rounded-full pr-2 text-left"
          aria-label="Ir al resumen"
        >
          <span
            className={`relative shrink-0 rounded-full bg-brand-red flex items-center justify-center topbar-morph ${
              scrolled ? 'h-9 w-9' : 'h-10 w-10'
            }`}
            title={REALTIME_LABEL[realtime]}
          >
            {/* Estado de la conexión en tiempo real (SSE) */}
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-[var(--surface-0)] transition-colors duration-500 ${
                realtime === 'live'
                  ? 'bg-emerald-500'
                  : realtime === 'offline'
                    ? 'bg-[#c81e43]'
                    : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span className="sr-only">{REALTIME_LABEL[realtime]}</span>
            <svg viewBox="0 0 20 20" className="h-4 w-4 transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-rotate-6" fill="none">
              <path d="M7.5 15V5h6M7.5 10h5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="min-w-0 flex flex-col">
            <span
              key={activeTab}
              className={`topbar-label-in truncate font-semibold tracking-[-0.02em] text-zinc-950 dark:text-zinc-50 topbar-morph ${
                scrolled ? 'text-[15px]' : 'text-[17px]'
              }`}
            >
              {TAB_LABELS[activeTab]}
            </span>
            <span
              className={`truncate text-[12px] text-zinc-500 dark:text-zinc-400 overflow-hidden topbar-morph ${
                scrolled ? 'max-h-0 opacity-0' : 'max-h-5 opacity-100'
              }`}
            >
              {todayFormatted}
            </span>
          </span>
        </button>

        {/* Saldo disponible (en el Resumen ya se muestra en grande) */}
        {showBalance && (
        <button
          type="button"
          onClick={onToggleHideBalances}
          aria-label={hidden ? 'Mostrar saldo disponible' : 'Ocultar saldo disponible'}
          className={`dock-press shrink-0 flex items-center gap-2 rounded-full border topbar-morph ${
            scrolled
              ? 'h-9 px-3 border-transparent bg-black/[0.04] dark:bg-white/[0.06]'
              : 'h-11 px-4 border-rose-subtle bg-rose-glass'
          }`}
        >
          <span className="flex flex-col items-end leading-none">
            <span
              className={`text-[10.5px] font-medium text-zinc-500 dark:text-zinc-400 overflow-hidden topbar-morph ${
                scrolled ? 'max-h-0 opacity-0' : 'max-h-4 opacity-100 mb-0.5'
              }`}
            >
              Disponible hoy
            </span>
            <AnimatedBalance
              minor={availableToSpendMinor}
              hidden={hidden}
              className={`font-semibold text-zinc-950 dark:text-zinc-50 topbar-morph ${scrolled ? 'text-[13px]' : 'text-[15px]'}`}
            />
          </span>
          <span key={hidden ? 'off' : 'on'} className="dock-icon-pop text-zinc-400" aria-hidden="true">
            {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </span>
        </button>
        )}
      </div>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/*  Panel de cuenta (dentro del dock)                                          */
/* -------------------------------------------------------------------------- */

interface AccountActions {
  currentUser: FinanceUser;
  isDark: boolean;
  onToggleTheme: () => void;
  onToggleHideBalances: () => void;
  onExportCsv: () => void;
  onSignOut: () => void;
}

function AccountHeader({ currentUser }: { currentUser: FinanceUser }) {
  return (
    <div className="flex items-center gap-3 px-2 pt-1 pb-3">
      <UserAvatar user={currentUser} size={48} />
      <div className="min-w-0">
        <p className="text-[16px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-50 truncate">
          {currentUser.fullName}
        </p>
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400 truncate">{currentUser.email}</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {currentUser.roles.slice(0, 3).map((r) => (
            <span key={r} className="px-2 py-0.5 rounded-full bg-brand-red-soft text-[10.5px] font-medium text-[#c81e43] dark:text-[#ef5470]">
              {(ROLE_CATALOG[r] ?? ROLE_CATALOG.user!).shortLabel}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function AccountActionRows({
  currentUser,
  isDark,
  onToggleTheme,
  onToggleHideBalances,
  onExportCsv,
  onSignOut,
  close,
  delayStart,
}: AccountActions & { close: () => void; delayStart: number }) {
  const hidden = Boolean(currentUser.hideBalances);
  const rows: Array<{ key: string; label: string; icon: React.ReactNode; onClick: () => void; trailing?: React.ReactNode; danger?: boolean }> = [
    {
      key: 'hide',
      label: hidden ? 'Mostrar saldos' : 'Ocultar saldos',
      icon: hidden ? <Eye className="h-[19px] w-[19px]" /> : <EyeOff className="h-[19px] w-[19px]" />,
      onClick: onToggleHideBalances,
      trailing: (
        <span className={`relative h-6 w-10 rounded-full transition-colors ${hidden ? 'bg-brand-red' : 'bg-zinc-300 dark:bg-zinc-700'}`} aria-hidden="true">
          <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${hidden ? 'translate-x-4' : ''}`} />
        </span>
      ),
    },
    {
      key: 'theme',
      label: isDark ? 'Modo claro' : 'Modo oscuro',
      icon: isDark ? <Sun className="h-[19px] w-[19px]" /> : <Moon className="h-[19px] w-[19px]" />,
      onClick: onToggleTheme,
    },
    {
      key: 'export',
      label: 'Exportar mis datos',
      icon: <Download className="h-[19px] w-[19px]" />,
      onClick: () => {
        close();
        onExportCsv();
      },
    },
    {
      key: 'signout',
      label: 'Cerrar sesión',
      icon: <LogOut className="h-[19px] w-[19px]" />,
      onClick: () => {
        close();
        onSignOut();
      },
      danger: true,
    },
  ];

  return (
    <ul className="space-y-0.5">
      {rows.map((row, i) => (
        <li key={row.key} className="dock-item-in" style={{ animationDelay: `${delayStart + i * 35}ms` }}>
          <button
            type="button"
            onClick={row.onClick}
            aria-pressed={row.key === 'hide' ? hidden : undefined}
            className={`dock-press w-full min-h-[50px] px-3 rounded-2xl flex items-center gap-3 text-left text-[14.5px] font-medium hover:bg-black/[0.03] dark:hover:bg-white/[0.05] ${
              row.danger ? ACCENT_TEXT : 'text-zinc-800 dark:text-zinc-100'
            }`}
          >
            <span className={row.danger ? '' : 'text-zinc-500 dark:text-zinc-400'}>{row.icon}</span>
            <span className="flex-1">{row.label}</span>
            {row.trailing}
          </button>
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */
/*  Dock                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Dock inferior redondo con la cuenta del usuario (`AppleFloatingDock`):
 * - Indicador «líquido» que se desliza con resorte hasta la pestaña activa.
 * - El avatar abre el panel de cuenta: perfil, secciones secundarias y acciones.
 * - Móvil: el avatar reemplaza a «Más»; el dock se compacta al bajar y se expande al subir.
 * - Escritorio: el panel se abre hacia arriba desde el avatar.
 */
export function AppleFloatingDock({
  activeTab,
  onSelectTab,
  isDark,
  onToggleTheme,
  showAdminTab = false,
  isModalOpen = false,
  canAccessTab = () => true,
  permissionsKey = 0,
  currentUser,
  onToggleHideBalances,
  onExportCsv,
  onSignOut,
}: {
  activeTab: DockTabId;
  onSelectTab: (tab: DockTabId) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  showAdminTab?: boolean;
  isModalOpen?: boolean;
  /** Matriz de permisos por módulo: las secciones sin acceso no aparecen en el dock ni en el panel. */
  canAccessTab?: (tab: DockTabId) => boolean;
  /** Cambia cuando llegan permisos nuevos, para volver a medir el indicador. */
  permissionsKey?: number;
  currentUser: FinanceUser;
  onToggleHideBalances: () => void;
  onExportCsv: () => void;
  onSignOut: () => void;
}) {
  const [accountOpen, setAccountOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [mobileHalo, setMobileHalo] = useState<HaloRect>(HIDDEN_HALO);
  const [desktopHalo, setDesktopHalo] = useState<HaloRect>(HIDDEN_HALO);
  const [haloReady, setHaloReady] = useState(false);

  const mobileBarRef = useRef<HTMLDivElement>(null);
  const desktopBarRef = useRef<HTMLDivElement>(null);
  const targets = useRef<Record<string, HTMLElement | null>>({});

  const allowed = (item: DockItem) => canAccessTab(item.id);
  const primaryItems: DockItem[] = (
    [
      { id: 'dashboard', label: 'Resumen', icon: Home },
      { id: 'transactions', label: 'Actividad', icon: ArrowLeftRight },
    ] as DockItem[]
  ).filter(allowed);
  const trailingItems: DockItem[] = (
    [
      { id: 'accounts', label: 'Cuentas', icon: CreditCard },
      { id: 'notifications', label: 'Avisos', icon: BellRing },
    ] as DockItem[]
  ).filter(allowed);
  const desktopInlineItems: DockItem[] = (
    [
      { id: 'goals', label: 'Metas', icon: PiggyBank },
      { id: 'payday', label: 'Quincena', icon: Calendar },
    ] as DockItem[]
  ).filter(allowed);
  const panelSections: DockItem[] = (
    [
      { id: 'goals', label: 'Metas', icon: PiggyBank },
      { id: 'payday', label: 'Quincena', icon: Calendar },
      { id: 'import', label: 'Importar extracto', icon: FileSpreadsheet },
      ...(showAdminTab ? [{ id: 'admin' as DockTabId, label: 'Administración', icon: ShieldCheck }] : []),
      { id: 'settings', label: 'Ajustes', icon: Settings },
    ] as DockItem[]
  ).filter(allowed);
  const canRegister = canAccessTab('quick-entry');

  const mobilePanelActive = panelSections.some((i) => i.id === activeTab);
  const desktopPanelActive = ['import', 'admin', 'settings'].includes(activeTab);
  const mobileActiveKey =
    accountOpen || mobilePanelActive
      ? 'account'
      : [...primaryItems, ...trailingItems].some((i) => i.id === activeTab)
        ? activeTab
        : null;
  const desktopActiveKey =
    accountOpen || desktopPanelActive ? 'account' : activeTab === 'quick-entry' ? null : activeTab;

  // Posición del objetivo activo relativa a la cápsula (offset*: ignora transformaciones de presión/entrada)
  const measure = useCallback(() => {
    const place = (bar: HTMLDivElement | null, key: string | null, setter: (r: HaloRect) => void) => {
      const target = key ? targets.current[key] : null;
      if (!bar || !target || bar.offsetWidth === 0) {
        setter(HIDDEN_HALO);
        return;
      }
      let x = 0;
      let y = 0;
      let node: HTMLElement | null = target;
      while (node && node !== bar) {
        x += node.offsetLeft;
        y += node.offsetTop;
        node = node.offsetParent as HTMLElement | null;
      }
      if (node !== bar) {
        setter(HIDDEN_HALO);
        return;
      }
      setter({ x, y, w: target.offsetWidth, h: target.offsetHeight, visible: true });
    };
    place(mobileBarRef.current, mobileActiveKey ? `m:${mobileActiveKey}` : null, setMobileHalo);
    place(desktopBarRef.current, desktopActiveKey ? `d:${desktopActiveKey}` : null, setDesktopHalo);
  }, [mobileActiveKey, desktopActiveKey]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      measure();
      window.requestAnimationFrame(() => setHaloReady(true));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [measure, showAdminTab, permissionsKey]);

  useEffect(() => {
    let frame = 0;
    const until = performance.now() + 480;
    const loop = () => {
      measure();
      if (performance.now() < until) frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(frame);
  }, [compact, measure]);

  useEffect(() => {
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    void document.fonts?.ready.then(() => measure());
    return () => window.removeEventListener('resize', onResize);
  }, [measure]);

  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY;
        if (y < 40) setCompact(false);
        else if (delta > 8) setCompact(true);
        else if (delta < -8) setCompact(false);
        if (Math.abs(delta) > 8) lastY = y;
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!accountOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [accountOpen]);

  const handleDockKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
    );
    if (buttons.length === 0) return;
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIndex === -1) return;
    event.preventDefault();
    if (event.key === 'Home') {
      buttons[0]?.focus();
    } else if (event.key === 'End') {
      buttons[buttons.length - 1]?.focus();
    } else if (event.key === 'ArrowRight') {
      buttons[(currentIndex + 1) % buttons.length]?.focus();
    } else if (event.key === 'ArrowLeft') {
      buttons[(currentIndex - 1 + buttons.length) % buttons.length]?.focus();
    }
  };

  const select = (tab: DockTabId) => {
    setAccountOpen(false);
    setCompact(false);
    if (tab !== activeTab && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(8);
    }
    onSelectTab(tab);
  };

  const iconTone = (isActive: boolean) =>
    isActive
      ? ACCENT_TEXT
      : 'text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100';

  const haloEl = (rect: HaloRect) => (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute left-0 top-0 rounded-full bg-brand-red-soft ring-1 ring-[#c81e43]/15 ${
        haloReady ? 'dock-halo' : 'dock-halo-instant'
      }`}
      style={{ width: rect.w, height: rect.h, transform: `translate(${rect.x}px, ${rect.y}px)`, opacity: rect.visible ? 1 : 0 }}
    />
  );

  const firstName = currentUser.fullName.split(' ')[0] || 'Cuenta';
  const accountActions: AccountActions = { currentUser, isDark, onToggleTheme, onToggleHideBalances, onExportCsv, onSignOut };

  const renderMobileTab = (item: DockItem) => {
    const Icon = item.icon;
    const isActive = mobileActiveKey === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => select(item.id)}
        aria-current={isActive ? 'page' : undefined}
        aria-label={item.label}
        className="group dock-press relative flex-1 min-w-0 min-h-[48px] flex flex-col items-center justify-center rounded-full"
      >
        <span
          ref={(el) => {
            targets.current[`m:${item.id}`] = el;
          }}
          className={`dock-morph h-9 w-9 rounded-full flex items-center justify-center ${iconTone(isActive)}`}
        >
          <span key={isActive ? 'on' : 'off'} className={isActive ? 'dock-icon-pop' : undefined}>
            <Icon className={`h-[21px] w-[21px] ${isActive ? 'stroke-[2]' : 'stroke-[1.75]'}`} />
          </span>
        </span>
        <MobileLabel text={item.label} active={isActive} compact={compact} />
      </button>
    );
  };

  const renderDesktopTab = (item: DockItem) => {
    const Icon = item.icon;
    const isActive = desktopActiveKey === item.id;
    return (
      <button
        key={item.id}
        ref={(el) => {
          targets.current[`d:${item.id}`] = el;
        }}
        type="button"
        onClick={() => select(item.id)}
        aria-label={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={`group dock-press relative h-11 w-11 rounded-full flex items-center justify-center ${
          isActive ? '' : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
        } ${iconTone(isActive)}`}
      >
        <DesktopTooltip text={item.label} />
        <span key={isActive ? 'on' : 'off'} className={isActive ? 'dock-icon-pop' : undefined}>
          <Icon className={`h-[19px] w-[19px] ${isActive ? 'stroke-[2]' : 'stroke-[1.75]'}`} />
        </span>
      </button>
    );
  };

  const sealButton = (size: 'mobile' | 'desktop') => {
    const isActive = activeTab === 'quick-entry';
    const dims = size === 'mobile' ? (compact ? 'h-[44px] w-[44px]' : 'h-[52px] w-[52px]') : 'h-12 w-12';
    return (
      <button
        type="button"
        onClick={() => select('quick-entry')}
        aria-label="Registrar movimiento"
        aria-current={isActive ? 'page' : undefined}
        className={`group dock-press dock-morph relative shrink-0 mx-1 rounded-full bg-brand-red shadow-brand-red text-white flex items-center justify-center ${dims} ${
          isActive ? 'ring-2 ring-offset-2 ring-[#c81e43] ring-offset-[var(--surface-1)]' : ''
        }`}
      >
        <Plus
          className={`stroke-[2.2] transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:rotate-90 group-active:rotate-90 ${
            size === 'mobile' ? 'h-6 w-6' : 'h-5 w-5'
          }`}
        />
      </button>
    );
  };

  return (
    <>
      {/* Panel de cuenta — móvil: hoja flotante sobre el dock */}
      {accountOpen && (
        <div className="sm:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Tu cuenta">
          <button
            type="button"
            aria-label="Cerrar"
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-apple-view"
            onClick={() => setAccountOpen(false)}
          />
          <div className="dock-panel-in absolute inset-x-3 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+76px)] max-h-[calc(100dvh-140px)] overflow-y-auto rounded-[28px] bg-rose-card border border-rose-subtle p-2">
            <AccountHeader currentUser={currentUser} />
            <ul className="grid grid-cols-3 gap-1 border-y border-hairline py-2">
              {panelSections.map((item, index) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <li key={item.id} className="dock-item-in" style={{ animationDelay: `${60 + index * 35}ms` }}>
                    <button
                      type="button"
                      onClick={() => select(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className="group dock-press w-full min-h-[80px] rounded-3xl flex flex-col items-center justify-center gap-1.5 px-1 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                    >
                      <span
                        className={`h-11 w-11 rounded-full flex items-center justify-center transition-colors ${
                          isActive ? 'bg-brand-red-soft' : ''
                        } ${iconTone(isActive)}`}
                      >
                        <Icon className="h-[21px] w-[21px] stroke-[1.75]" />
                      </span>
                      <span
                        className={`text-[12px] leading-tight text-center ${
                          isActive ? `font-semibold ${ACCENT_TEXT}` : 'font-medium text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="pt-1">
              <AccountActionRows {...accountActions} close={() => setAccountOpen(false)} delayStart={60 + panelSections.length * 35} />
            </div>
          </div>
        </div>
      )}

      {/* Panel de cuenta — escritorio: menú que sube desde el avatar */}
      {accountOpen && (
        <div className="hidden sm:block fixed inset-0 z-[45]" onClick={() => setAccountOpen(false)} aria-hidden="true" />
      )}

      <nav
        aria-label="Navegación principal"
        className={`fixed z-50 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.34,1.3,0.64,1)] inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:bottom-5 ${
          isModalOpen ? 'translate-y-32 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
        }`}
      >
        {accountOpen && (
          <div
            role="dialog"
            aria-label="Tu cuenta"
            className="dock-panel-in hidden sm:block absolute right-0 bottom-[calc(100%+10px)] w-80 rounded-[28px] bg-rose-card border border-rose-subtle p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)]"
            style={{ transformOrigin: 'bottom right' }}
          >
            <AccountHeader currentUser={currentUser} />
            <ul className="space-y-0.5 border-y border-hairline py-1.5">
              {panelSections
                .filter((s) => !desktopInlineItems.some((d) => d.id === s.id))
                .map((item, index) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <li key={item.id} className="dock-item-in" style={{ animationDelay: `${50 + index * 35}ms` }}>
                      <button
                        type="button"
                        onClick={() => select(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`dock-press w-full min-h-[46px] px-3 rounded-2xl flex items-center gap-3 text-left text-[14px] font-medium hover:bg-black/[0.03] dark:hover:bg-white/[0.05] ${
                          isActive ? `bg-brand-red-soft ${ACCENT_TEXT}` : 'text-zinc-800 dark:text-zinc-100'
                        }`}
                      >
                        <Icon className={`h-[18px] w-[18px] ${isActive ? '' : 'text-zinc-500 dark:text-zinc-400'}`} />
                        <span className="flex-1">{item.label}</span>
                        <ChevronRight className="h-4 w-4 text-zinc-400" />
                      </button>
                    </li>
                  );
                })}
            </ul>
            <div className="pt-1">
              <AccountActionRows {...accountActions} close={() => setAccountOpen(false)} delayStart={160} />
            </div>
          </div>
        )}

        {/* Móvil */}
        <div className="sm:hidden flex justify-center">
          <div
            ref={mobileBarRef}
            className={`dock-rise dock-morph relative flex items-center rounded-full bg-rose-glass border border-rose-subtle shadow-[0_14px_36px_-14px_rgba(0,0,0,0.55)] ${
              compact ? 'h-[56px] w-[88%] px-1' : 'h-[68px] w-full px-1.5'
            }`}
          >
            {haloEl(mobileHalo)}
            {primaryItems.map(renderMobileTab)}
            {canRegister && sealButton('mobile')}
            {trailingItems.map(renderMobileTab)}
            <button
              type="button"
              onClick={() => setAccountOpen((prev) => !prev)}
              aria-haspopup="dialog"
              aria-expanded={accountOpen}
              aria-label={`Tu cuenta, ${currentUser.fullName}`}
              className="group dock-press relative flex-1 min-w-0 min-h-[48px] flex flex-col items-center justify-center rounded-full"
            >
              <span
                ref={(el) => {
                  targets.current['m:account'] = el;
                }}
                className="dock-morph h-9 w-9 rounded-full flex items-center justify-center"
              >
                <span className={`rounded-full transition-[box-shadow] duration-300 ${mobileActiveKey === 'account' ? 'ring-2 ring-[#c81e43] dark:ring-[#ef5470] ring-offset-1 ring-offset-transparent' : ''}`}>
                  <UserAvatar user={currentUser} size={26} />
                </span>
              </span>
              <MobileLabel text={firstName} active={mobileActiveKey === 'account'} compact={compact} />
            </button>
          </div>
        </div>

        {/* Escritorio */}
        <div
          ref={desktopBarRef}
          onKeyDown={handleDockKeyDown}
          className="dock-rise hidden sm:flex relative items-center gap-0.5 p-1.5 rounded-full bg-rose-glass border border-rose-subtle dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.8)] shadow-[0_12px_30px_-14px_rgba(20,20,23,0.25)]"
        >
          {haloEl(desktopHalo)}
          {primaryItems.map(renderDesktopTab)}
          {trailingItems.map(renderDesktopTab)}
          {canRegister && sealButton('desktop')}
          {desktopInlineItems.map(renderDesktopTab)}
          <div className="mx-1 h-5 w-px bg-black/[0.08] dark:bg-white/[0.08]" aria-hidden="true" />
          <button
            ref={(el) => {
              targets.current['d:account'] = el;
            }}
            type="button"
            onClick={() => setAccountOpen((prev) => !prev)}
            aria-haspopup="dialog"
            aria-expanded={accountOpen}
            aria-label={`Tu cuenta, ${currentUser.fullName}`}
            className="group dock-press relative h-11 w-11 rounded-full flex items-center justify-center"
          >
            <DesktopTooltip text={firstName} />
            <span className={`rounded-full ${desktopActiveKey === 'account' ? 'ring-2 ring-[#c81e43] dark:ring-[#ef5470]' : ''}`}>
              <UserAvatar user={currentUser} size={30} />
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}

function MobileLabel({ text, active, compact }: { text: string; active: boolean; compact: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`dock-morph overflow-hidden max-w-full truncate px-0.5 text-[10.5px] leading-none ${
        compact ? 'max-h-0 opacity-0 mt-0' : 'max-h-4 opacity-100 mt-0.5'
      } ${active ? `font-semibold ${ACCENT_TEXT}` : 'font-medium text-zinc-500 dark:text-zinc-400'}`}
    >
      {text}
    </span>
  );
}

function DesktopTooltip({ text }: { text: string }) {
  return (
    <span className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 translate-y-1 scale-95 opacity-0 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:scale-100 group-focus-visible:opacity-100 transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] px-2.5 py-1 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-[11px] font-medium whitespace-nowrap">
      {text}
    </span>
  );
}
