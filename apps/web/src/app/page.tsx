'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addCivilDays,
  applyDebtPayment,
  assignDedupeHashes,
  buildMonthlyNetWorthHistory,
  buildPrestacionesSocialesTemplates,
  buildTransferEntries,
  calculateAccountBalance,
  calculateAvailableToSpend,
  calculateDefaultWorkIncomeProfile,
  calculateMonthOverMonthVariation,
  calculateNetWorth,
  calculatePeriodTotals,
  calculateTotalLiquidity,
  checkGmfExemptionStatus,
  classifyTransaction,
  computeDedupeHash,
  computeUpcomingRecurringPayments,
  detectCategorySpendingSpikes,
  detectOwnTransferPairs,
  evaluateCanAfford,
  evaluateCategoryBudgets,
  exportTransactionsToCsv,
  findManualMergeCandidate,
  formatColombiaDate,
  formatCOP,
  GenericCsvAdapter,
  getColombiaToday,
  getMonthEnd,
  getMonthStart,
  getNextPayday,
  isUnusualExpense,
  minorToPesos,
  normalizeMerchant,
  parseCOPInput,
  pesosToMinor,
  sumPendingRecurringBeforeDate,
  SYSTEM_CATEGORY_IDS,
  type BusinessDayAdjustment,
  type CategoryBudget,
  type CoreAccount,
  type CoreTransaction,
  type DebtItem,
  type NormalizedTxn,
  type ParsedPdfStatementRow,
  type RecurringPayment,
  type WorkIncomeProfile,
} from '@financeflow/core';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Crown,
  Download,
  FileSpreadsheet,
  Info,
  LogOut,
  Moon,
  PiggyBank,
  Plus,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  AppleActivityRings,
  AppleCardSpendingBars,
  AppleWalletCard,
  ExpenseDonutChart,
  getCategoryVisuals,
  PremiumFeatureGate,
  PremiumVipBadge,
  type DockTabId,
} from '@/components/ui/visual-components';
import { AppleFloatingDock, AppleFloatingHeader } from '@/components/ui/app-chrome';
import { AccessibleModal } from '@/components/ui/accessible-modal';
import {
  AuthScreen,
  GoogleLogoSvg,
  loadKnownAccounts,
  PersonalOnboardingModal,
  saveAllKnownAccounts,
} from '@/components/auth/auth-screen';
import { AdminPanelView } from '@/components/admin/admin-panel';
import { UserSettingsPanel } from '@/components/settings/user-settings-panel';
import { WorkIncomeManager } from '@/components/work-income/work-income-manager';
import { IosShortcutModule } from '@/components/notifications/ios-shortcut-module';
import { LocationLine } from '@/components/location/location-line';
import { subscribeRealtime, type RealtimeEnvelope } from '@/lib/realtime/realtime-client';
import { canAccessAppTab } from '@/lib/permissions';
import {
  appendShortcutLog,
  formatColombiaTime,
  loadAutoRecord,
  loadNotificationSettings,
  markNotificationSeen,
  saveAutoRecord,
  saveInboundVerificationCode,
} from '@/lib/shortcut-inbox';
import { ProCheckoutModal } from '@/components/subscription/pro-checkout-modal';
import { ProUpsellBanner } from '@/components/subscription/pro-upsell-banner';
import { FinancialPlanningHub } from '@/components/planning/financial-planning-hub';
import { SmartAlertsStrip } from '@/components/planning/unusual-spending-alerts';
import { BalanceReconcileCard } from '@/components/planning/balance-reconcile-card';
import { NetWorthHistoryChart } from '@/components/insights/net-worth-history-chart';
import { FinanceAssistantCard } from '@/components/insights/finance-assistant-card';
import { PdfStatementImporter } from '@/components/imports/pdf-statement-importer';
import {
  loadUserCustomBanks,
  SmartNotificationsAndBanksHub,
} from '@/components/wallet/smart-notifications-and-banks';
import {
  canAccessAdminPanel,
  canAccessPremiumFeatures,
  clearActiveUserSession,
  getSupabaseBrowserClient,
  isSuperAdminUser,
  normalizeFinanceUser,
  publishRealtimeEvent,
  readActiveUserSession,
  ROLE_CATALOG,
  saveActiveUserSession,
  saveCustomRoles,
  saveRoleModuleMatrix,
  type AppModuleId,
  type FinanceUser,
} from '@/lib/supabase/client';

interface CategoryItem {
  id: string;
  name: string;
  parentId?: string | null;
  kind: 'income' | 'expense';
  color: string;
}

interface GoalItem {
  id: string;
  name: string;
  targetMinor: number;
  targetDate: string;
  pocketAccountId: string;
}

interface PaydayConfig {
  frequency: 'biweekly' | 'monthly';
  daysOfMonth: number[];
  amountMinor: number;
  accountId: string;
  adjustment: BusinessDayAdjustment;
  isEmployee: boolean;
}

const SYSTEM_CATEGORIES: CategoryItem[] = [
  { id: SYSTEM_CATEGORY_IDS.SALARIO, name: 'Salario y Nómina', kind: 'income', color: '#34c759' },
  {
    id: SYSTEM_CATEGORY_IDS.PRESTACIONES,
    name: 'Prima y Prestaciones',
    kind: 'income',
    color: '#30b0c7',
  },
  {
    id: SYSTEM_CATEGORY_IDS.HONORARIOS,
    name: 'Honorarios Independiente',
    kind: 'income',
    color: '#32ade6',
  },
  {
    id: SYSTEM_CATEGORY_IDS.SUPERMERCADO,
    name: 'Supermercado',
    parentId: SYSTEM_CATEGORY_IDS.ALIMENTACION,
    kind: 'expense',
    color: '#ff9500',
  },
  {
    id: SYSTEM_CATEGORY_IDS.RESTAURANTES,
    name: 'Restaurantes y Café',
    parentId: SYSTEM_CATEGORY_IDS.ALIMENTACION,
    kind: 'expense',
    color: '#ffcc00',
  },
  {
    id: SYSTEM_CATEGORY_IDS.DOMICILIOS,
    name: 'Domicilios',
    parentId: SYSTEM_CATEGORY_IDS.ALIMENTACION,
    kind: 'expense',
    color: '#ff2d55',
  },
  {
    id: SYSTEM_CATEGORY_IDS.ALIMENTACION,
    name: 'Alimentación General',
    kind: 'expense',
    color: '#ff6b22',
  },
  {
    id: SYSTEM_CATEGORY_IDS.VIVIENDA,
    name: 'Vivienda y Arriendo',
    kind: 'expense',
    color: '#007aff',
  },
  {
    id: SYSTEM_CATEGORY_IDS.SERVICIOS_PUBLICOS,
    name: 'Servicios Públicos',
    parentId: SYSTEM_CATEGORY_IDS.VIVIENDA,
    kind: 'expense',
    color: '#5ac8fa',
  },
  {
    id: SYSTEM_CATEGORY_IDS.TRANSPORTE,
    name: 'Transporte y Movilidad',
    kind: 'expense',
    color: '#af52de',
  },
  {
    id: SYSTEM_CATEGORY_IDS.ENTRETENIMIENTO,
    name: 'Suscripciones y Ocio',
    kind: 'expense',
    color: '#ff2d55',
  },
  { id: SYSTEM_CATEGORY_IDS.SALUD, name: 'Salud y Bienestar', kind: 'expense', color: '#ff3b30' },
  {
    id: SYSTEM_CATEGORY_IDS.GASTOS_FINANCIEROS,
    name: 'Gastos Financieros',
    kind: 'expense',
    color: '#8e8e93',
  },
  {
    id: SYSTEM_CATEGORY_IDS.IMPUESTOS_GMF,
    name: 'Impuestos y 4×1000',
    kind: 'expense',
    color: '#5856d6',
  },
  { id: SYSTEM_CATEGORY_IDS.OTROS_GASTOS, name: 'Otros Gastos', kind: 'expense', color: '#8e8e93' },
];

const SAMPLE_CSV_EXTRACT = `Fecha,Descripción,Valor,Saldo
2026-10-18,PAGO RAPPI 8841 MEDELLIN,-38900,3211100
2026-10-19,COMPRA EN JUAN VALDEZ BOGOTA,-11500,3199600
2026-10-19,COMPRA EN JUAN VALDEZ BOGOTA,-11500,3188100
2026-10-20,COMPRA EN EXITO ENVIGADO,-185000,3003100
2026-10-21,PAGO PSE EPM SERVICIOS,-210000,2793100
2026-10-22,GRAVAMEN 4X1000 GMF,-4200,2788900`;

const STORAGE_KEY = 'financeflow_v3_state';
const THEME_STORAGE_KEY = 'financeflow_v3_theme';
const CURRENT_USER_KEY = 'financeflow_v3_current_user';
const SAVED_PROFILES_KEY = 'financeflow_v3_saved_profiles';

const DEMO_ACCOUNTS: CoreAccount[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    name: 'Bancolombia Ahorros',
    type: 'bank',
    openingBalanceMinor: pesosToMinor(1_850_000),
    isGmfExempt: true,
    includeInNetWorth: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    name: 'Nequi',
    type: 'wallet',
    openingBalanceMinor: pesosToMinor(420_000),
    isGmfExempt: false,
    includeInNetWorth: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    name: 'Bolsillo Nuevo PC',
    type: 'pocket',
    parentAccountId: '11111111-1111-4111-8111-111111111101',
    openingBalanceMinor: pesosToMinor(600_000),
    isReserved: true,
    includeInNetWorth: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    name: 'Efectivo Billetera',
    type: 'cash',
    openingBalanceMinor: pesosToMinor(120_000),
    includeInNetWorth: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    name: 'Tarjeta Nu / Visa',
    type: 'credit_card',
    openingBalanceMinor: 0,
    includeInNetWorth: true,
  },
];

export default function FinanceFlowApp() {
  const todayBogota = useMemo(() => getColombiaToday(), []);
  const monthStart = useMemo(() => getMonthStart(todayBogota), [todayBogota]);
  const monthEnd = useMemo(() => getMonthEnd(todayBogota), [todayBogota]);

  const [activeTab, setActiveTab] = useState<DockTabId>('dashboard');
  const [isDark, setIsDark] = useState<boolean>(true);
  const [currentUser, setCurrentUser] = useState<FinanceUser | null>(null);
  const [savedProfiles, setSavedProfiles] = useState<FinanceUser[]>([]);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [showProCheckoutModal, setShowProCheckoutModal] = useState<boolean>(false);
  const [recurringPayments, setRecurringPayments] = useState<RecurringPayment[]>([]);
  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudget[]>([]);
  const [debts, setDebts] = useState<DebtItem[]>([]);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string; durationMs?: number } | null>(
    null,
  );
  const [lastDeletedTxnId, setLastDeletedTxnId] = useState<string | null>(null);
  const [confirmDeleteTxn, setConfirmDeleteTxn] = useState<CoreTransaction | null>(null);

  const showBannerAndScrollTop = (newBanner: { type: 'success' | 'error' | 'info'; text: string }) => {
    setBanner(newBanner);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Auto-desvanecimiento inteligente de notificaciones flotantes en pantalla
  useEffect(() => {
    if (!banner) return;
    const duration = lastDeletedTxnId ? 7500 : (banner.durationMs ?? 4500);
    const timer = setTimeout(() => {
      setBanner(null);
    }, duration);
    return () => clearTimeout(timer);
  }, [banner, lastDeletedTxnId]);

  // Sincronizar tema oscuro / claro con <html> y localStorage
  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === 'light') {
        setIsDark(false);
        document.documentElement.classList.remove('dark');
      } else {
        setIsDark(true);
        document.documentElement.classList.add('dark');
      }
    } catch {
      document.documentElement.classList.add('dark');
    }
  }, []);

  const handleToggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const [accounts, setAccounts] = useState<CoreAccount[]>([
    {
      id: '11111111-1111-4111-8111-111111111101',
      name: 'Bancolombia Ahorros',
      type: 'bank',
      openingBalanceMinor: pesosToMinor(1_850_000),
      isGmfExempt: true,
      includeInNetWorth: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      name: 'Nequi',
      type: 'wallet',
      openingBalanceMinor: pesosToMinor(420_000),
      isGmfExempt: false,
      includeInNetWorth: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111103',
      name: 'Bolsillo Nuevo PC',
      type: 'pocket',
      parentAccountId: '11111111-1111-4111-8111-111111111101',
      openingBalanceMinor: pesosToMinor(600_000),
      isReserved: true,
      includeInNetWorth: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111104',
      name: 'Efectivo Billetera',
      type: 'cash',
      openingBalanceMinor: pesosToMinor(120_000),
      includeInNetWorth: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111105',
      name: 'Tarjeta Nu / Visa',
      type: 'credit_card',
      openingBalanceMinor: 0,
      includeInNetWorth: true,
    },
  ]);

  const [transactions, setTransactions] = useState<CoreTransaction[]>([
    {
      id: '22222222-2222-4222-8222-222222222201',
      kind: 'income',
      bookedOn: `${todayBogota.slice(0, 7)}-15`,
      description: 'Pago Quincena Nómina',
      merchantNormalized: 'nomina',
      categoryId: SYSTEM_CATEGORY_IDS.SALARIO,
      entries: [
        {
          id: 'e-init-1',
          transactionId: '22222222-2222-4222-8222-222222222201',
          accountId: '11111111-1111-4111-8111-111111111101',
          amountMinor: pesosToMinor(2_400_000),
        },
      ],
    },
    {
      id: '22222222-2222-4222-8222-222222222202',
      kind: 'expense',
      bookedOn: `${todayBogota.slice(0, 7)}-16`,
      description: 'COMPRA EN D1 MEDELLIN',
      merchantNormalized: 'd1',
      categoryId: SYSTEM_CATEGORY_IDS.SUPERMERCADO,
      entries: [
        {
          id: 'e-init-2',
          transactionId: '22222222-2222-4222-8222-222222222202',
          accountId: '11111111-1111-4111-8111-111111111101',
          amountMinor: -pesosToMinor(165_000),
        },
      ],
    },
    {
      id: '22222222-2222-4222-8222-222222222203',
      kind: 'expense',
      bookedOn: `${todayBogota.slice(0, 7)}-17`,
      description: 'PAGO RAPPI 8841 MEDELLIN',
      merchantNormalized: 'rappi',
      categoryId: SYSTEM_CATEGORY_IDS.DOMICILIOS,
      entries: [
        {
          id: 'e-init-3',
          transactionId: '22222222-2222-4222-8222-222222222203',
          accountId: '11111111-1111-4111-8111-111111111102',
          amountMinor: -pesosToMinor(42_500),
        },
      ],
    },
    {
      id: '22222222-2222-4222-8222-222222222204',
      kind: 'transfer',
      bookedOn: `${todayBogota.slice(0, 7)}-17`,
      description: 'Ahorro quincenal hacia Bolsillo Nuevo PC',
      entries: buildTransferEntries({
        transactionId: '22222222-2222-4222-8222-222222222204',
        fromAccountId: '11111111-1111-4111-8111-111111111101',
        toAccountId: '11111111-1111-4111-8111-111111111103',
        amountMinor: pesosToMinor(200_000),
      }),
    },
    {
      id: '22222222-2222-4222-8222-222222222205',
      kind: 'expense',
      bookedOn: `${todayBogota.slice(0, 7)}-18`,
      description: 'GRAVAMEN 4X1000 GMF',
      merchantNormalized: 'gravamen 4x1000 gmf',
      categoryId: SYSTEM_CATEGORY_IDS.IMPUESTOS_GMF,
      entries: [
        {
          id: 'e-init-5',
          transactionId: '22222222-2222-4222-8222-222222222205',
          accountId: '11111111-1111-4111-8111-111111111102',
          amountMinor: -pesosToMinor(3_800),
        },
      ],
    },
  ]);

  const [goals, setGoals] = useState<GoalItem[]>([
    {
      id: 'goal-pc',
      name: 'Comprar Nuevo PC Portátil',
      targetMinor: pesosToMinor(3_500_000),
      targetDate: '2027-03-31',
      pocketAccountId: '11111111-1111-4111-8111-111111111103',
    },
  ]);

  const [paydayConfig, setPaydayConfig] = useState<PaydayConfig>({
    frequency: 'biweekly',
    daysOfMonth: [15, 31],
    amountMinor: pesosToMinor(2_400_000),
    accountId: '11111111-1111-4111-8111-111111111101',
    adjustment: 'previous_business_day',
    isEmployee: true,
  });

  const [workIncomeProfile, setWorkIncomeProfile] = useState<WorkIncomeProfile>(() =>
    calculateDefaultWorkIncomeProfile(
      pesosToMinor(4_800_000),
      '11111111-1111-4111-8111-111111111101',
    ),
  );

  const [dataConsent, setDataConsent] = useState(true);
  const [aiConsent, setAiConsent] = useState(false);
  const [autoRecordNotifs, setAutoRecordNotifs] = useState(false);

  // Cargar sesión de usuario y perfiles guardados (incluyendo sesión OAuth de Supabase si existe)
  useEffect(() => {
    try {
      const rawProfiles = window.localStorage.getItem(SAVED_PROFILES_KEY);
      if (rawProfiles) {
        const parsedProfiles = JSON.parse(rawProfiles);
        if (Array.isArray(parsedProfiles)) setSavedProfiles(parsedProfiles);
      }

      const activeSessionUser = readActiveUserSession();
      if (activeSessionUser) {
        const normalized = normalizeFinanceUser(activeSessionUser);
        saveActiveUserSession(normalized);
        window.localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(normalized));
        setCurrentUser(normalized);
      } else {
        const rawUser = window.localStorage.getItem(CURRENT_USER_KEY);
        if (rawUser) {
          const parsedUser = JSON.parse(rawUser) as FinanceUser;
          if (parsedUser?.id) {
            const normalized = normalizeFinanceUser(parsedUser);
            saveActiveUserSession(normalized);
            setCurrentUser(normalized);
          }
        }
      }
    } catch {
      // ignore
    }

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      supabase.auth.getSession().then(({ data }) => {
        const sessionUser = data.session?.user;
        if (sessionUser?.email) {
          const allKnown = loadKnownAccounts();
          const existingKnown = allKnown.find(
            (u) =>
              u.email.toLowerCase() === sessionUser.email!.toLowerCase() ||
              u.id === sessionUser.id,
          );
          const currentSaved = readActiveUserSession();
          const rolesToUse =
            existingKnown?.roles ??
            (currentSaved?.email.toLowerCase() === sessionUser.email.toLowerCase()
              ? currentSaved.roles
              : undefined);

          const cloudUser = normalizeFinanceUser({
            id: sessionUser.id,
            email: sessionUser.email,
            fullName:
              (sessionUser.user_metadata?.full_name as string | undefined) ??
              existingKnown?.fullName ??
              sessionUser.email.split('@')[0]!,
            avatarUrl:
              (sessionUser.user_metadata?.avatar_url as string | undefined) ??
              existingKnown?.avatarUrl,
            provider: 'google',
            isCloudSynced: true,
            roles: rolesToUse,
          });
          setCurrentUser(cloudUser);
          saveActiveUserSession(cloudUser);
          window.localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(cloudUser));
        }
        setAuthReady(true);
      });
    } else {
      setAuthReady(true);
    }
  }, []);

  // Cargar el estado aislado de la persona autenticada (`localStorage` + respaldo en nube `/api/vault`)
  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    const userStorageKey = `${STORAGE_KEY}_user_${currentUser.id}`;

    const applyVault = (parsed: Record<string, unknown>) => {
      if (Array.isArray(parsed.accounts)) setAccounts(parsed.accounts as CoreAccount[]);
      if (Array.isArray(parsed.transactions)) setTransactions(parsed.transactions as CoreTransaction[]);
      if (Array.isArray(parsed.goals)) setGoals(parsed.goals as typeof goals);
      if (Array.isArray(parsed.recurringPayments)) setRecurringPayments(parsed.recurringPayments as RecurringPayment[]);
      if (Array.isArray(parsed.categoryBudgets)) setCategoryBudgets(parsed.categoryBudgets as CategoryBudget[]);
      if (Array.isArray(parsed.debts)) setDebts(parsed.debts as DebtItem[]);
      if (parsed.paydayConfig) setPaydayConfig(parsed.paydayConfig as PaydayConfig);
      if (parsed.workIncomeProfile) {
        setWorkIncomeProfile(parsed.workIncomeProfile as WorkIncomeProfile);
      } else if (
        parsed.paydayConfig &&
        typeof (parsed.paydayConfig as PaydayConfig).amountMinor === 'number'
      ) {
        const cfg = parsed.paydayConfig as PaydayConfig;
        const fallback = calculateDefaultWorkIncomeProfile(
          cfg.amountMinor * 2,
          cfg.accountId || '',
        );
        fallback.frequency = cfg.frequency;
        fallback.biweeklyFirstAmountMinor = cfg.amountMinor;
        fallback.biweeklySecondAmountMinor = cfg.amountMinor;
        setWorkIncomeProfile(fallback);
      }
      setNeedsOnboarding(false);
    };

    try {
      const saved = window.localStorage.getItem(userStorageKey);
      if (saved) {
        applyVault(JSON.parse(saved) as Record<string, unknown>);
        return;
      }
    } catch {
      // continuar a respaldo en nube
    }

    // Sin copia local (nuevo dispositivo o caché borrada): intentar hidratar desde Supabase / servidor
    fetch('/api/vault')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; vault?: Record<string, unknown> | null } | null) => {
        if (cancelled) return;
        if (data?.ok && data.vault && typeof data.vault === 'object') {
          try {
            window.localStorage.setItem(userStorageKey, JSON.stringify(data.vault));
          } catch {
            // ignore quota
          }
          applyVault(data.vault);
        } else {
          setNeedsOnboarding(true);
        }
      })
      .catch(() => {
        if (!cancelled) setNeedsOnboarding(true);
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  // Cambia cuando llegan nuevos roles o permisos por SSE (la matriz vive en localStorage y no re-renderiza sola)
  const [permissionsTick, setPermissionsTick] = useState(0);
  const [showNewAccount, setShowNewAccount] = useState(false);
  const [showNewGoal, setShowNewGoal] = useState(false);

  // Si un administrador retira el acceso a la sección abierta (en vivo), se vuelve al resumen
  useEffect(() => {
    if (!currentUser) return;
    if (!canAccessAppTab(currentUser, activeTab as AppModuleId)) {
      setActiveTab('dashboard');
      setBanner({
        type: 'info',
        text: 'Un administrador cambió tus permisos y ya no tienes acceso a esa sección.',
      });
    }
  }, [currentUser, activeTab, permissionsTick]);

  // Guardar automáticamente en el espacio aislado del usuario actual y emitir por SSE
  useEffect(() => {
    if (!currentUser || needsOnboarding) return;
    const userStorageKey = `${STORAGE_KEY}_user_${currentUser.id}`;
    const vaultPayload = {
      accounts,
      transactions,
      goals,
      paydayConfig,
      workIncomeProfile,
      recurringPayments,
      categoryBudgets,
      debts,
    };
    try {
      window.localStorage.setItem(userStorageKey, JSON.stringify(vaultPayload));
    } catch {
      // ignore
    }

    const timer = window.setTimeout(() => {
      void publishRealtimeEvent({
        type: 'vault_updated',
        actorEmail: currentUser.email,
        targetUserId: currentUser.id,
        summary: `Bóveda financiera sincronizada (${accounts.length} cuentas · ${transactions.length} movs)`,
        vaultData: vaultPayload,
      });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [currentUser, needsOnboarding, accounts, transactions, goals, paydayConfig, workIncomeProfile, recurringPayments, categoryBudgets, debts]);

  // Valores recientes para el manejador SSE sin reabrir la conexión en cada cambio
  const shortcutContextRef = useRef({ autoRecordNotifs, accounts, transactions });
  shortcutContextRef.current = { autoRecordNotifs, accounts, transactions };

  // Preferencia «Registrar sin preguntar» persistida por usuario
  useEffect(() => {
    if (currentUser?.id) setAutoRecordNotifs(loadAutoRecord(currentUser.id));
  }, [currentUser?.id]);

  // Suscripción en tiempo real mediante Server-Sent Events (SSE) para sincronizar roles, usuarios y bóvedas al instante
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser) return;
    const userId = currentUser.id;

    /**
     * Procesa un aviso del atajo de iPhone. Es idempotente: el id del aviso se usa como id de la
     * transacción y se marca como visto, así una reconexión o un reenvío no lo registra dos veces.
     * `live` = recibido ahora; `false` = recuperado del historial reciente del servidor al conectar.
     */
    const handleShortcutNotification = (item: Record<string, any>, live: boolean) => {
      if (!item || typeof item.id !== 'string') return;
      // Las pruebas del módulo «iPhone» no se registran como movimientos reales
      if (item.source === 'ios_simulator_web') return;
      // Prueba de ubicación con «Registrar en Actividad»: se guarda siempre, marcada como prueba
      const isLocationTest = item.source === 'ios_location_test';
      const belongsToMe = item.targetUserId
        ? item.targetUserId === userId
        : item.tokenUserPrefix === userId.slice(0, 8);
      if (!belongsToMe || !markNotificationSeen(userId, item.id)) return;

      const settings = loadNotificationSettings(userId);
      const { autoRecordNotifs: autoRecord, accounts: currentAccounts, transactions: currentTxns } =
        shortcutContextRef.current;
      const amountMinor = Number.isSafeInteger(item.amountMinor) ? Math.abs(item.amountMinor as number) : 0;
      const kind: 'expense' | 'income' | 'transfer' =
        item.kind === 'income' || item.kind === 'transfer' ? item.kind : 'expense';
      const passesFilters =
        amountMinor > 0 &&
        !(settings.notifyOnlyIncome && kind !== 'income') &&
        amountMinor >= pesosToMinor(settings.minAmountFilterCOP || 0);

      const activeAccounts = currentAccounts.filter((a) => !a.deletedAt);
      const targetAccId =
        activeAccounts.find((a) => a.id === settings.targetAccountId)?.id ?? activeAccounts[0]?.id ?? '';
      const willRecord = Boolean(targetAccId) && amountMinor > 0 && (isLocationTest || (autoRecord && passesFilters));

      appendShortcutLog(userId, {
        id: item.id,
        rawText: String(item.rawText ?? ''),
        receivedAt: formatColombiaTime(String(item.receivedAt ?? '')),
        institutionName: String(item.institution?.name ?? 'No disponible'),
        kind,
        amountFormatted: amountMinor > 0 ? formatCOP(amountMinor) : 'No disponible',
        merchant: String(item.merchant ?? 'Aviso bancario'),
        speech: '',
        source: isLocationTest ? 'Prueba' : `${item.sourceLabel ?? 'iPhone'}${live ? '' : ' (recuperado)'}`,
        outcome: willRecord ? 'recorded' : passesFilters ? 'received' : 'filtered',
        location: item.location ?? null,
      });

      if (willRecord) {
        const receivedInstant = new Date(String(item.receivedAt ?? ''));
        const bookedOn = Number.isNaN(receivedInstant.getTime()) ? todayBogota : getColombiaToday(receivedInstant);
        const newTxn: CoreTransaction = {
          id: item.id,
          kind: kind === 'income' ? 'income' : 'expense',
          bookedOn,
          description: isLocationTest ? `${item.merchant} (prueba)` : String(item.merchant ?? 'Movimiento'),
          merchantNormalized: normalizeMerchant(String(item.merchant ?? '')),
          categoryId: item.suggestedCategoryId,
          location: item.location ?? null,
          entries: [
            {
              id: crypto.randomUUID(),
              transactionId: item.id,
              accountId: targetAccId,
              amountMinor: kind === 'income' ? amountMinor : -amountMinor,
            },
          ],
        };
        setTransactions((prev) => (prev.some((t) => t.id === newTxn.id) ? prev : [newTxn, ...prev]));
      }

      if (!passesFilters) return;

      // Gasto atípico frente al historial de su categoría (regla 3 MAD de `core`)
      let unusual = false;
      if (settings.highlightUnusual && kind === 'expense' && item.suggestedCategoryId) {
        const history = currentTxns
          .filter((t) => !t.deletedAt && t.kind === 'expense' && t.categoryId === item.suggestedCategoryId)
          .map((t) => Math.abs(t.entries[0]?.amountMinor ?? 0));
        unusual = isUnusualExpense(amountMinor, history).isUnusual;
      }

      const action = willRecord ? 'Registrado' : 'Recibido';
      setBanner({
        type: unusual ? 'error' : 'success',
        text: unusual
          ? `Gasto fuera de lo habitual: ${item.merchant}, ${formatCOP(amountMinor)}. ${action}.`
          : `${action} desde tu iPhone: ${item.merchant}, ${formatCOP(amountMinor)}.`,
        durationMs: Math.max(3, Math.min(10, settings.bannerDurationSeconds || 5)) * 1000,
      });
    };

    const handleEnvelope = (parsed: RealtimeEnvelope<any>) => {
      try {
        const storeObj = parsed.payload?.store || parsed.payload || parsed;

        const customRoles = Array.isArray(parsed.payload?.customRoles)
          ? parsed.payload.customRoles
          : Array.isArray(storeObj?.customRoles)
            ? storeObj.customRoles
            : null;
        if (customRoles && customRoles.length > 0) {
          saveCustomRoles(customRoles);
        }

        const matrix =
          parsed.payload?.roleModuleMatrix || storeObj?.roleModuleMatrix;
        if (matrix && typeof matrix === 'object') {
          saveRoleModuleMatrix(matrix);
        }
        if ((customRoles && customRoles.length > 0) || (matrix && typeof matrix === 'object')) {
          setPermissionsTick((t) => t + 1);
        }

        const rawUsers = Array.isArray(parsed.payload?.users)
          ? parsed.payload.users
          : Array.isArray(storeObj?.users)
            ? storeObj.users
            : null;

        if (Array.isArray(rawUsers) && rawUsers.length > 0) {
          const normalizedUsers = (rawUsers as FinanceUser[]).map((u) =>
            normalizeFinanceUser(u),
          );
          const matchMe = normalizedUsers.find(
            (u) =>
              u.id === currentUser.id ||
              u.email.toLowerCase() === currentUser.email.toLowerCase(),
          );
          if (matchMe) {
            setCurrentUser((prev) => {
              if (!prev) return matchMe;
              if (
                JSON.stringify(prev.roles) === JSON.stringify(matchMe.roles) &&
                prev.fullName === matchMe.fullName
              ) {
                return prev;
              }
              saveActiveUserSession(matchMe);
              window.localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(matchMe));
              return matchMe;
            });
          }
        }
      } catch {
        // ignore
      }
    };

    // Una sola conexión SSE compartida (ver lib/realtime/realtime-client.ts)
    const unsubscribers = [
      subscribeRealtime('connected', (envelope) => {
        handleEnvelope(envelope);
        // Recupera los avisos que llegaron mientras la app estaba cerrada (si el servidor aún los conserva)
        const recent = (envelope.payload as { recentEvents?: Array<{ type?: string; payload?: unknown }> })?.recentEvents;
        if (Array.isArray(recent)) {
          [...recent]
            .reverse()
            .filter((e) => e?.type === 'notification_ingested')
            .forEach((e) => handleShortcutNotification(e.payload as Record<string, any>, false));
        }
      }),
      subscribeRealtime('users_updated', handleEnvelope),
      subscribeRealtime('roles_updated', handleEnvelope),
      subscribeRealtime('notification_ingested', (envelope) =>
        handleShortcutNotification(envelope.payload as Record<string, any>, true),
      ),
      // Gmail pide confirmar el reenvío de correos: el código llega aquí para que el usuario lo copie
      subscribeRealtime<{ code?: string | null }>('inbound_email_verification', (envelope) => {
        const code = envelope.payload?.code;
        if (!code) return;
        saveInboundVerificationCode(userId, code);
        setBanner({
          type: 'info',
          text: `Código de confirmación de Gmail: ${code}. Pégalo en Gmail › Configuración › Reenvío.`,
          durationMs: 30_000,
        });
      }),
    ];

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [currentUser?.id, currentUser?.email, todayBogota]);

  const handleLoginSuccess = (user: FinanceUser) => {
    setCurrentUser(user);
    saveActiveUserSession(user);
    try {
      window.localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
      setSavedProfiles((prev) => {
        const filtered = prev.filter((p) => p.id !== user.id);
        const updated = [user, ...filtered];
        window.localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify(updated));
        return updated;
      });
    } catch {
      // ignore
    }
  };

  const handleSignOut = async (globalScope = false) => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut({ scope: globalScope ? 'global' : 'local' });
    }
    try {
      clearActiveUserSession();
      window.localStorage.removeItem(CURRENT_USER_KEY);
    } catch {
      // ignore
    }
    setCurrentUser(null);
    setNeedsOnboarding(false);
    setBanner(null);
    window.location.href = '/login?switch=1';
  };

  const handleCompleteOnboarding = (options: {
    mode: 'blank' | 'demo';
    mainBankName: string;
    mainBankBalanceCOP: number;
    nequiBalanceCOP: number;
    cashBalanceCOP: number;
  }) => {
    if (options.mode === 'demo') {
      setAccounts(DEMO_ACCOUNTS);
      setNeedsOnboarding(false);
      setBanner({
        type: 'info',
        text: 'Listo: cargamos datos de ejemplo para que explores la app.',
      });
      return;
    }

    const bankId = crypto.randomUUID();
    const nequiId = crypto.randomUUID();
    const pocketId = crypto.randomUUID();
    const cashId = crypto.randomUUID();

    const initialAccounts: CoreAccount[] = [
      {
        id: bankId,
        name: options.mainBankName,
        type: 'bank',
        openingBalanceMinor: pesosToMinor(options.mainBankBalanceCOP),
        isGmfExempt: true,
        includeInNetWorth: true,
      },
      {
        id: nequiId,
        name: 'Nequi',
        type: 'wallet',
        openingBalanceMinor: pesosToMinor(options.nequiBalanceCOP),
        isGmfExempt: false,
        includeInNetWorth: true,
      },
      {
        id: pocketId,
        name: 'Bolsillo Reserva Personal',
        type: 'pocket',
        parentAccountId: bankId,
        openingBalanceMinor: 0,
        isReserved: true,
        includeInNetWorth: true,
      },
      {
        id: cashId,
        name: 'Efectivo Disponible',
        type: 'cash',
        openingBalanceMinor: pesosToMinor(options.cashBalanceCOP),
        includeInNetWorth: true,
      },
    ];

    setAccounts(initialAccounts);
    setTransactions([]);
    setGoals([
      {
        id: crypto.randomUUID(),
        name: 'Mi Primera Meta de Ahorro',
        targetMinor: pesosToMinor(2_000_000),
        targetDate: '2027-06-30',
        pocketAccountId: pocketId,
      },
    ]);
    setPaydayConfig({
      frequency: 'biweekly',
      daysOfMonth: [15, 31],
      amountMinor: pesosToMinor(2_400_000),
      accountId: bankId,
      adjustment: 'previous_business_day',
      isEmployee: true,
    });
    setEntryAccountId(bankId);
    setEntryToAccountId(nequiId);
    setImportAccountId(bankId);
    setNeedsOnboarding(false);
    setBanner({
      type: 'success',
      text: 'Listo, tu cuenta está configurada.',
    });
  };

  const userHistoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of transactions) {
      if (!t.deletedAt && t.merchantNormalized && t.categoryId) {
        map.set(t.merchantNormalized, t.categoryId);
      }
    }
    return map;
  }, [transactions]);

  const totalLiquidityMinor = useMemo(
    () => calculateTotalLiquidity(accounts, transactions),
    [accounts, transactions],
  );
  const availableToSpendMinor = useMemo(
    () => calculateAvailableToSpend(accounts, transactions),
    [accounts, transactions],
  );
  const periodTotals = useMemo(
    () => calculatePeriodTotals(transactions, monthStart, monthEnd),
    [transactions, monthStart, monthEnd],
  );
  const monthVariation = useMemo(
    () => calculateMonthOverMonthVariation(transactions, todayBogota),
    [transactions, todayBogota],
  );
  const netWorth = useMemo(
    () => calculateNetWorth(accounts, transactions),
    [accounts, transactions],
  );
  const nextPayday = useMemo(
    () =>
      getNextPayday(todayBogota, {
        frequency: paydayConfig.frequency,
        daysOfMonth: paydayConfig.daysOfMonth,
        adjustment: paydayConfig.adjustment,
      }),
    [todayBogota, paydayConfig],
  );

  const gmfPaidThisYearMinor = useMemo(() => {
    const yearPrefix = todayBogota.slice(0, 4);
    let sum = 0;
    for (const t of transactions) {
      if (
        !t.deletedAt &&
        t.kind === 'expense' &&
        t.bookedOn.startsWith(yearPrefix) &&
        t.categoryId === SYSTEM_CATEGORY_IDS.IMPUESTOS_GMF
      ) {
        for (const e of t.entries) sum += Math.abs(e.amountMinor);
      }
    }
    return sum;
  }, [transactions, todayBogota]);

  const gmfExemptAccountStatus = useMemo(() => {
    const exemptAcc = accounts.find((a) => a.isGmfExempt && !a.deletedAt);
    if (!exemptAcc) return null;
    let monthlyOutflows = 0;
    for (const t of transactions) {
      if (t.deletedAt || t.bookedOn < monthStart || t.bookedOn > monthEnd) continue;
      for (const e of t.entries) {
        if (e.accountId === exemptAcc.id && e.amountMinor < 0) {
          monthlyOutflows += Math.abs(e.amountMinor);
        }
      }
    }
    return {
      accountName: exemptAcc.name,
      ...checkGmfExemptionStatus(monthlyOutflows, Number(todayBogota.slice(0, 4))),
    };
  }, [accounts, transactions, monthStart, monthEnd, todayBogota]);

  const expensesByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      if (t.deletedAt || t.kind !== 'expense') continue;
      if (t.bookedOn < monthStart || t.bookedOn > monthEnd) continue;
      const catId = t.categoryId ?? SYSTEM_CATEGORY_IDS.OTROS_GASTOS;
      const amount = t.entries.reduce((acc, e) => acc + Math.abs(e.amountMinor), 0);
      map.set(catId, (map.get(catId) ?? 0) + amount);
    }
    return Array.from(map.entries())
      .map(([categoryId, amountMinor]) => {
        const cat = SYSTEM_CATEGORIES.find((c) => c.id === categoryId);
        return {
          categoryId,
          name: cat?.name ?? 'Sin categoría',
          color: cat?.color ?? '#8e8e93',
          amountMinor,
          pct:
            periodTotals.expenseMinor > 0
              ? Math.round((amountMinor / periodTotals.expenseMinor) * 100)
              : 0,
        };
      })
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }, [transactions, monthStart, monthEnd, periodTotals.expenseMinor]);

  // Datos para barras estilo Apple Card
  const appleCardBars = useMemo(() => {
    if (expensesByCategory.length === 0) {
      return [
        { label: 'Sem 1', amountMinor: 100, colorHex: '#34c759' },
        { label: 'Sem 2', amountMinor: 100, colorHex: '#007aff' },
        { label: 'Sem 3', amountMinor: 100, colorHex: '#ff9500' },
        { label: 'Sem 4', amountMinor: 100, colorHex: '#af52de' },
      ];
    }
    return expensesByCategory.slice(0, 6).map((item) => ({
      label: item.name.slice(0, 7),
      amountMinor: item.amountMinor,
      colorHex: getCategoryVisuals(item.categoryId).hex,
    }));
  }, [expensesByCategory]);

  const [entryMode, setEntryMode] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [entryAmountInput, setEntryAmountInput] = useState('');
  const [entryDescription, setEntryDescription] = useState('');
  const [entryAccountId, setEntryAccountId] = useState(accounts[0]?.id ?? '');
  const [entryToAccountId, setEntryToAccountId] = useState(accounts[1]?.id ?? '');
  const [entryCategoryId, setEntryCategoryId] = useState<string>(SYSTEM_CATEGORY_IDS.RESTAURANTES);
  const [entryDate, setEntryDate] = useState(todayBogota);

  useEffect(() => {
    if (!entryDescription.trim() || entryMode === 'transfer') return;
    const suggestion = classifyTransaction({
      description: entryDescription,
      userHistoryMap,
    });
    if (suggestion.categoryId) {
      setEntryCategoryId(suggestion.categoryId);
    }
  }, [entryDescription, entryMode, userHistoryMap]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const amountMinor = parseCOPInput(entryAmountInput);
      if (amountMinor <= 0) {
        setBanner({ type: 'error', text: 'Ingresa un monto mayor que $0 COP.' });
        return;
      }

      const txnId = crypto.randomUUID();

      if (entryMode === 'transfer') {
        if (entryAccountId === entryToAccountId) {
          setBanner({
            type: 'error',
            text: 'Elige dos cuentas distintas.',
          });
          return;
        }
        const entries = buildTransferEntries({
          transactionId: txnId,
          fromAccountId: entryAccountId,
          toAccountId: entryToAccountId,
          amountMinor,
        });
        const newTransfer: CoreTransaction = {
          id: txnId,
          kind: 'transfer',
          bookedOn: entryDate,
          description: entryDescription.trim() || 'Transferencia entre cuentas',
          entries,
        };
        setTransactions((prev) => [newTransfer, ...prev]);
        showBannerAndScrollTop({
          type: 'success',
          text: `Moviste ${formatCOP(amountMinor)} entre tus cuentas.`,
        });
      } else {
        const signedMinor = entryMode === 'expense' ? -Math.abs(amountMinor) : Math.abs(amountMinor);
        const desc =
          entryDescription.trim() || (entryMode === 'expense' ? 'Gasto rápido' : 'Ingreso rápido');
        const newTxn: CoreTransaction = {
          id: txnId,
          kind: entryMode,
          bookedOn: entryDate,
          description: desc,
          merchantNormalized: normalizeMerchant(desc),
          categoryId: entryCategoryId,
          entries: [
            {
              id: `${txnId}-e1`,
              transactionId: txnId,
              accountId: entryAccountId,
              amountMinor: signedMinor,
            },
          ],
        };
        setTransactions((prev) => [newTxn, ...prev]);
        showBannerAndScrollTop({
          type: 'success',
          text: `${entryMode === 'expense' ? 'Gasto' : 'Ingreso'} de ${formatCOP(amountMinor)} guardado.`,
        });
      }

      setEntryAmountInput('');
      setEntryDescription('');
      setActiveTab('dashboard');
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'No pudimos leer el monto ingresado.',
      });
    }
  };

  const currentMonthKey = todayBogota.slice(0, 7);
  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of SYSTEM_CATEGORIES) map[c.id] = c.name;
    return map;
  }, []);

  const upcomingRecurringPayments = useMemo(
    () => computeUpcomingRecurringPayments(recurringPayments, todayBogota),
    [recurringPayments, todayBogota],
  );

  const pendingRecurringBeforePaydayMinor = useMemo(
    () => sumPendingRecurringBeforeDate(recurringPayments, todayBogota, nextPayday),
    [recurringPayments, todayBogota, nextPayday],
  );

  const categoryBudgetEvaluations = useMemo(
    () => evaluateCategoryBudgets(categoryBudgets, transactions, currentMonthKey),
    [categoryBudgets, transactions, currentMonthKey],
  );

  const categorySpendingSpikes = useMemo(
    () => detectCategorySpendingSpikes(transactions, currentMonthKey, categoryNameMap),
    [transactions, currentMonthKey, categoryNameMap],
  );

  const monthlyNetWorthHistory = useMemo(
    () => buildMonthlyNetWorthHistory(accounts, transactions, todayBogota, 6),
    [accounts, transactions, todayBogota],
  );

  const handleReconcileAccount = (accountId: string, deltaMinor: number, accountName: string) => {
    if (deltaMinor === 0) return;
    const txnId = crypto.randomUUID();
    const isPositive = deltaMinor > 0;
    const txn: CoreTransaction = {
      id: txnId,
      bookedOn: todayBogota,
      kind: isPositive ? 'income' : 'expense',
      description: `Ajuste de saldo (${accountName})`,
      categoryId: isPositive ? SYSTEM_CATEGORY_IDS.OTROS_INGRESOS : SYSTEM_CATEGORY_IDS.OTROS_GASTOS,
      entries: [
        {
          id: crypto.randomUUID(),
          transactionId: txnId,
          accountId,
          amountMinor: deltaMinor,
        },
      ],
    };
    setTransactions((prev) => [txn, ...prev]);
    setBanner({
      type: 'success',
      text: `Saldo de ${accountName} cuadrado con el banco (${formatCOP(deltaMinor, { explicitSign: true })}).`,
    });
  };

  const handleImportPdfRows = (accountId: string, rows: ParsedPdfStatementRow[]) => {
    const imported: CoreTransaction[] = rows.map((r) => {
      const txnId = crypto.randomUUID();
      const isIncome = r.amountMinor > 0;
      const cls = classifyTransaction({
        description: r.description,
        userRules: [],
      });
      return {
        id: txnId,
        bookedOn: r.bookedOn,
        kind: isIncome ? 'income' : 'expense',
        description: r.description,
        categoryId:
          cls.categoryId ??
          (isIncome ? SYSTEM_CATEGORY_IDS.OTROS_INGRESOS : SYSTEM_CATEGORY_IDS.OTROS_GASTOS),
        entries: [
          {
            id: crypto.randomUUID(),
            transactionId: txnId,
            accountId,
            amountMinor: r.amountMinor,
          },
        ],
      };
    });
    setTransactions((prev) => [...imported, ...prev]);
    setBanner({
      type: 'success',
      text: `¡${imported.length} movimiento(s) importado(s) desde tu extracto PDF!`,
    });
  };

  const handleAddRecurring = (item: Omit<RecurringPayment, 'id' | 'lastPaidMonth' | 'active'>) => {
    setRecurringPayments((prev) => [
      ...prev,
      { ...item, id: crypto.randomUUID(), lastPaidMonth: null, active: true },
    ]);
    setBanner({ type: 'success', text: `Pago fijo «${item.name}» guardado.` });
  };

  const handlePayRecurring = (paymentId: string) => {
    const target = recurringPayments.find((p) => p.id === paymentId);
    if (!target) return;
    const accId = target.accountId || accounts.find((a) => !a.deletedAt)?.id || '';
    if (accId) {
      const txnId = crypto.randomUUID();
      const txn: CoreTransaction = {
        id: txnId,
        bookedOn: todayBogota,
        kind: 'expense',
        description: `Pago fijo: ${target.name}`,
        categoryId: target.categoryId || SYSTEM_CATEGORY_IDS.OTROS_GASTOS,
        entries: [
          {
            id: crypto.randomUUID(),
            transactionId: txnId,
            accountId: accId,
            amountMinor: -target.amountMinor,
          },
        ],
      };
      setTransactions((prev) => [txn, ...prev]);
    }
    setRecurringPayments((prev) =>
      prev.map((p) => (p.id === paymentId ? { ...p, lastPaidMonth: currentMonthKey } : p)),
    );
    setBanner({
      type: 'success',
      text: `«${target.name}» (${formatCOP(target.amountMinor)}) marcado como pagado y registrado.`,
    });
  };

  const handleDeleteRecurring = (paymentId: string) => {
    setRecurringPayments((prev) => prev.filter((p) => p.id !== paymentId));
    setBanner({ type: 'info', text: 'Pago fijo eliminado.' });
  };

  const handleSaveBudget = (budget: CategoryBudget) => {
    setCategoryBudgets((prev) => {
      const exists = prev.some((b) => b.categoryId === budget.categoryId);
      return exists
        ? prev.map((b) => (b.categoryId === budget.categoryId ? budget : b))
        : [...prev, budget];
    });
    setBanner({
      type: 'success',
      text: `Presupuesto de ${budget.categoryName} fijado en ${formatCOP(budget.monthlyLimitMinor)}/mes.`,
    });
  };

  const handleDeleteBudget = (categoryId: string) => {
    setCategoryBudgets((prev) => prev.filter((b) => b.categoryId !== categoryId));
  };

  const handleAddDebt = (
    debt: Omit<DebtItem, 'id' | 'paidAmountMinor' | 'installmentsPaid' | 'payments' | 'settled'>,
  ) => {
    setDebts((prev) => [
      {
        ...debt,
        id: crypto.randomUUID(),
        paidAmountMinor: 0,
        installmentsPaid: 0,
        payments: [],
        settled: false,
      },
      ...prev,
    ]);
    setBanner({ type: 'success', text: `Deuda con ${debt.counterparty} registrada.` });
  };

  const handleRecordDebtPayment = (debtId: string, amountMinor: number, recordInLedger: boolean) => {
    const target = debts.find((d) => d.id === debtId);
    if (!target || amountMinor <= 0) return;
    setDebts((prev) =>
      prev.map((d) =>
        d.id === debtId
          ? applyDebtPayment(d, {
              id: crypto.randomUUID(),
              date: todayBogota,
              amountMinor,
            })
          : d,
      ),
    );
    if (recordInLedger) {
      const accId = accounts.find((a) => !a.deletedAt && !a.isReserved)?.id || accounts[0]?.id || '';
      if (accId) {
        const isIOwe = target.direction === 'i_owe';
        const txnId = crypto.randomUUID();
        const txn: CoreTransaction = {
          id: txnId,
          bookedOn: todayBogota,
          kind: isIOwe ? 'expense' : 'income',
          description: isIOwe
            ? `Abono deuda a ${target.counterparty}`
            : `Abono recibido de ${target.counterparty}`,
          categoryId: isIOwe ? SYSTEM_CATEGORY_IDS.OTROS_GASTOS : SYSTEM_CATEGORY_IDS.HONORARIOS,
          entries: [
            {
              id: crypto.randomUUID(),
              transactionId: txnId,
              accountId: accId,
              amountMinor: isIOwe ? -amountMinor : amountMinor,
            },
          ],
        };
        setTransactions((prev) => [txn, ...prev]);
      }
    }
    setBanner({
      type: 'success',
      text: `Abono de ${formatCOP(amountMinor)} registrado para ${target.counterparty}.`,
    });
  };

  const handleDeleteDebt = (debtId: string) => {
    setDebts((prev) => prev.filter((d) => d.id !== debtId));
    setBanner({ type: 'info', text: 'Registro de deuda eliminado.' });
  };

  const [canAffordInput, setCanAffordInput] = useState('350.000');
  const canAffordEvaluation = useMemo(() => {
    try {
      const amount = parseCOPInput(canAffordInput || '0');
      const netAvailableAfterPending = Math.max(0, availableToSpendMinor - pendingRecurringBeforePaydayMinor);
      return evaluateCanAfford({
        availableToSpendMinor: netAvailableAfterPending,
        purchaseAmountMinor: amount,
        monthlyIncomeMinor: Math.max(periodTotals.incomeMinor, paydayConfig.amountMinor),
        todayStr: todayBogota,
        nextPaydayStr: nextPayday,
      });
    } catch {
      return null;
    }
  }, [
    canAffordInput,
    availableToSpendMinor,
    pendingRecurringBeforePaydayMinor,
    periodTotals.incomeMinor,
    paydayConfig.amountMinor,
    todayBogota,
    nextPayday,
  ]);

  const [csvText, setCsvText] = useState(SAMPLE_CSV_EXTRACT);
  const [importAccountId, setImportAccountId] = useState(accounts[0]?.id ?? '');
  const [previewRows, setPreviewRows] = useState<
    Array<
      NormalizedTxn & {
        dedupeHash: string;
        ordinal: number;
        categoryId: string | null;
        merchantNormalized: string;
        isExactDuplicate: boolean;
        manualMergeId: string | null;
        selected: boolean;
      }
    >
  >([]);

  const handleAnalyzeCsv = async () => {
    try {
      const adapter = new GenericCsvAdapter();
      const rawRows = await adapter.parse(csvText);
      const normalized = adapter.normalize(rawRows);
      const withHashes = assignDedupeHashes(importAccountId, normalized);

      const existingHashes = new Set(
        transactions
          .filter((t) => !t.deletedAt)
          .map((t) =>
            computeDedupeHash({
              accountId: t.entries[0]?.accountId ?? '',
              bookedOn: t.bookedOn,
              amountMinor: t.entries[0]?.amountMinor ?? 0,
              description: t.description,
              ordinal: 1,
            }),
          ),
      );

      const existingManuals = transactions
        .filter((t) => !t.deletedAt && t.entries.length === 1)
        .map((t) => ({
          id: t.id,
          accountId: t.entries[0]!.accountId,
          bookedOn: t.bookedOn,
          amountMinor: t.entries[0]!.amountMinor,
          description: t.description,
          source: 'manual' as const,
        }));

      const enriched = withHashes.map((row) => {
        const classification = classifyTransaction({
          description: row.description,
          userHistoryMap,
        });
        const isExactDuplicate = existingHashes.has(row.dedupeHash);
        const manualMerge = findManualMergeCandidate(importAccountId, row, existingManuals);

        return {
          ...row,
          categoryId: classification.categoryId ?? SYSTEM_CATEGORY_IDS.OTROS_GASTOS,
          merchantNormalized: classification.merchantNormalized,
          isExactDuplicate,
          manualMergeId: manualMerge?.id ?? null,
          selected: !isExactDuplicate && !manualMerge,
        };
      });

      setPreviewRows(enriched);
      setBanner({
        type: 'info',
        text: `Encontramos ${enriched.length} movimientos. Revísalos antes de guardarlos.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error al procesar el archivo CSV.',
      });
    }
  };

  const handleCommitImport = () => {
    const selectedRows = previewRows.filter((r) => r.selected);
    if (selectedRows.length === 0) {
      setBanner({ type: 'info', text: 'No hay filas nuevas seleccionadas para importar.' });
      return;
    }

    const created: CoreTransaction[] = selectedRows.map((r) => {
      const id = crypto.randomUUID();
      return {
        id,
        kind: r.amountMinor >= 0 ? 'income' : 'expense',
        bookedOn: r.bookedOn,
        description: r.description,
        merchantNormalized: r.merchantNormalized,
        categoryId: r.categoryId,
        entries: [
          {
            id: `${id}-e1`,
            transactionId: id,
            accountId: importAccountId,
            amountMinor: r.amountMinor,
          },
        ],
      };
    });

    setTransactions((prev) => [...created, ...prev]);
    setPreviewRows([]);
    showBannerAndScrollTop({
      type: 'success',
      text: `Guardamos ${created.length} movimientos.`,
    });
    setActiveTab('transactions');
  };

  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<CoreAccount['type']>('bank');
  const [newAccParentId, setNewAccParentId] = useState(accounts[0]?.id ?? '');
  const [newAccBalance, setNewAccBalance] = useState('0');
  const [newAccReserved, setNewAccReserved] = useState(true);

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!newAccName.trim()) {
        setBanner({ type: 'error', text: 'Escribe un nombre para la cuenta o bolsillo.' });
        return;
      }
      const openingMinor = parseCOPInput(newAccBalance || '0');
      const created: CoreAccount = {
        id: crypto.randomUUID(),
        name: newAccName.trim(),
        type: newAccType,
        parentAccountId: newAccType === 'pocket' ? newAccParentId : null,
        openingBalanceMinor: openingMinor,
        isReserved: newAccType === 'pocket' ? newAccReserved : false,
        includeInNetWorth: true,
      };
      setAccounts((prev) => [...prev, created]);
      setNewAccName('');
      setNewAccBalance('0');
      showBannerAndScrollTop({
        type: 'success',
        text: `Cuenta «${created.name}» creada.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Monto de saldo inicial inválido.',
      });
    }
  };

  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('1.500.000');
  const [newGoalDate, setNewGoalDate] = useState('2027-06-30');
  const pocketAccounts = useMemo(
    () => accounts.filter((a) => a.type === 'pocket' && !a.deletedAt),
    [accounts],
  );
  const [newGoalPocketId, setNewGoalPocketId] = useState(
    pocketAccounts[0]?.id ?? '11111111-1111-4111-8111-111111111103',
  );

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!newGoalName.trim()) {
        setBanner({ type: 'error', text: 'Ingresa el nombre de la meta de ahorro.' });
        return;
      }
      const targetMinor = parseCOPInput(newGoalTarget);
      const goal: GoalItem = {
        id: crypto.randomUUID(),
        name: newGoalName.trim(),
        targetMinor,
        targetDate: newGoalDate,
        pocketAccountId: newGoalPocketId,
      };
      setGoals((prev) => [...prev, goal]);
      setNewGoalName('');
      showBannerAndScrollTop({
        type: 'success',
        text: `Meta «${goal.name}» creada.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Monto objetivo inválido.',
      });
    }
  };

  const handleSoftDeleteTransaction = (id: string) => {
    setTransactions((prev) =>
      prev.map((t) => (t.id === id ? { ...t, deletedAt: new Date().toISOString() } : t)),
    );
    setLastDeletedTxnId(id);
    showBannerAndScrollTop({
      type: 'info',
      text: 'Movimiento eliminado.',
    });
  };

  const handleUndoDelete = () => {
    if (!lastDeletedTxnId) return;
    setTransactions((prev) =>
      prev.map((t) => (t.id === lastDeletedTxnId ? { ...t, deletedAt: null } : t)),
    );
    setLastDeletedTxnId(null);
    showBannerAndScrollTop({ type: 'success', text: 'Movimiento restaurado correctamente.' });
  };

  // Modo discreto: lo usan la barra superior (tocar el saldo) y el panel de cuenta del dock
  const handleToggleHideBalances = () => {
    if (!currentUser) return;
    const updatedUser: FinanceUser = { ...currentUser, hideBalances: !currentUser.hideBalances };
    setCurrentUser(updatedUser);
    saveActiveUserSession(updatedUser);
    window.localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(updatedUser));
    setBanner({
      type: 'info',
      text: updatedUser.hideBalances ? 'Saldos ocultos. Toca el saldo para verlo de nuevo.' : 'Saldos visibles.',
    });
  };

  const handleExportCsv = () => {
    const activeTxns = transactions.filter((t) => !t.deletedAt);
    const rows = activeTxns.map((t) => {
      const firstEntry = t.entries[0];
      const account = accounts.find((a) => a.id === firstEntry?.accountId);
      const category = SYSTEM_CATEGORIES.find((c) => c.id === t.categoryId);
      const signedMinor =
        t.kind === 'transfer'
          ? Math.abs(firstEntry?.amountMinor ?? 0)
          : (firstEntry?.amountMinor ?? 0);

      return {
        id: t.id,
        bookedOn: t.bookedOn,
        kind: t.kind,
        accountName: account?.name ?? 'Cuenta',
        categoryName: t.kind === 'transfer' ? 'Transferencia' : (category?.name ?? 'Sin categoría'),
        description: t.description,
        amountPesos: minorToPesos(signedMinor),
      };
    });

    const csvContent = exportTransactionsToCsv(rows);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `financeflow-export-${todayBogota}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setBanner({
      type: 'success',
      text: `Descargamos tus ${rows.length} movimientos en un archivo de Excel (CSV).`,
    });
  };

  const handleRegisterPaydayNow = () => {
    const txnId = crypto.randomUUID();
    const newIncome: CoreTransaction = {
      id: txnId,
      kind: 'income',
      bookedOn: todayBogota,
      description: 'Pago de Quincena / Nómina',
      merchantNormalized: 'nomina',
      categoryId: SYSTEM_CATEGORY_IDS.SALARIO,
      entries: [
        {
          id: `${txnId}-e1`,
          transactionId: txnId,
          accountId: paydayConfig.accountId,
          amountMinor: paydayConfig.amountMinor,
        },
      ],
    };
    setTransactions((prev) => [newIncome, ...prev]);
    setBanner({
      type: 'success',
      text: `Quincena de ${formatCOP(paydayConfig.amountMinor)} registrada.`,
    });
  };

  const handleSaveWorkIncomeProfile = (updated: WorkIncomeProfile) => {
    setWorkIncomeProfile(updated);
    const effectiveAmountMinor =
      updated.frequency === 'biweekly'
        ? updated.biweeklyFirstAmountMinor
        : updated.monthlyNetSalaryMinor;

    setPaydayConfig((prev) => ({
      ...prev,
      frequency: updated.frequency,
      daysOfMonth: updated.frequency === 'biweekly' ? [15, 31] : [30],
      amountMinor: effectiveAmountMinor,
      accountId: updated.targetAccountId || prev.accountId,
    }));
  };

  const prestacionesTemplates = useMemo(
    () => [
      {
        id: 'prima_junio',
        name: 'Prima de junio',
        month: 6,
        maxLegalDay: 30,
        expectedAmountMinor: workIncomeProfile.primaJunioAmountMinor,
        description: 'Medio salario, a más tardar el 30 de junio',
      },
      {
        id: 'prima_diciembre',
        name: 'Prima de diciembre',
        month: 12,
        maxLegalDay: 20,
        expectedAmountMinor: workIncomeProfile.primaDiciembreAmountMinor,
        description: 'Medio salario, a más tardar el 20 de diciembre',
      },
      {
        id: 'intereses_cesantias',
        name: 'Intereses de las cesantías',
        month: 1,
        maxLegalDay: 31,
        expectedAmountMinor: workIncomeProfile.interesesCesantiasAmountMinor,
        description: 'Te llegan a tu cuenta a más tardar el 31 de enero',
      },
      {
        id: 'cesantias_fondo',
        name: 'Cesantías',
        month: 2,
        maxLegalDay: 14,
        expectedAmountMinor: workIncomeProfile.cesantiasAmountMinor,
        description: 'Van a tu fondo de cesantías antes del 14 de febrero',
      },
    ],
    [workIncomeProfile],
  );

  const ownTransferSuggestions = useMemo(() => {
    const flat = transactions
      .filter((t) => !t.deletedAt && t.kind !== 'transfer' && t.entries.length === 1)
      .map((t) => ({
        txnId: t.id,
        accountId: t.entries[0]!.accountId,
        bookedOn: t.bookedOn,
        amountMinor: t.entries[0]!.amountMinor,
      }));
    return detectOwnTransferPairs(flat);
  }, [transactions]);

  const availableRatio =
    totalLiquidityMinor > 0 ? Math.max(0, availableToSpendMinor / totalLiquidityMinor) : 0.8;
  const expenseRatio =
    periodTotals.incomeMinor > 0
      ? Math.min(1, periodTotals.expenseMinor / periodTotals.incomeMinor)
      : 0.25;
  const gmfRatio = gmfExemptAccountStatus?.usageRatio ?? 0.12;

  if (!authReady) {
    return null;
  }

  if (!currentUser) {
    return (
      <AuthScreen
        onAuthenticated={handleLoginSuccess}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  const isPremiumUser = canAccessPremiumFeatures(currentUser);
  // permissionsTick fuerza el recálculo cuando llegan permisos nuevos por SSE
  const tabAllowed = permissionsTick >= 0 && canAccessAppTab(currentUser, activeTab as AppModuleId);
  const isAdminUser = isSuperAdminUser(currentUser);

  const handleSetPremiumRole = (enablePremium: boolean) => {
    const nextRoles = enablePremium
      ? Array.from(new Set([...currentUser.roles, 'premium' as const]))
      : currentUser.roles.filter((r) => r !== 'premium');

    const safeRoles = nextRoles.length > 0 ? nextRoles : (['user'] as const);
    const updatedUser: FinanceUser = {
      ...currentUser,
      roles: [...safeRoles],
    };

    setCurrentUser(updatedUser);
    saveActiveUserSession(updatedUser);
    window.localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(updatedUser));

    const known = loadKnownAccounts();
    const updatedKnown = known.map((u) =>
      u.id === updatedUser.id || u.email.toLowerCase() === updatedUser.email.toLowerCase()
        ? updatedUser
        : u,
    );
    saveAllKnownAccounts(updatedKnown);

    setBanner({
      type: 'success',
      text: enablePremium
        ? `¡Rol Premium (VIP Pro) activado para ${updatedUser.fullName}! Todas las herramientas Pro están desbloqueadas.`
        : `Rol Premium desactivado temporalmente para ${updatedUser.fullName} (vista de Usuario Básico).`,
    });
  };

  // Dinero apartado en bolsillos y meses que alcanzaría lo disponible al ritmo de gasto actual (estimación)
  const reservedPocketsBalanceMinor = accounts
    .filter((a) => !a.deletedAt && a.isReserved)
    .reduce((sum, a) => sum + Math.max(0, calculateAccountBalance(a, transactions)), 0);
  const monthlyExpenseBaseMinor = Math.max(
    periodTotals.expenseMinor,
    pesosToMinor(currentUser.monthlyBudgetCOP ?? 3200000),
  );
  const financialRunwayMonths =
    monthlyExpenseBaseMinor > 0
      ? (Math.max(0, totalLiquidityMinor) / monthlyExpenseBaseMinor).toFixed(1)
      : '12.0';

  return (
    <div className="min-h-screen pb-40 relative">
      {needsOnboarding && (
        <PersonalOnboardingModal
          user={currentUser}
          onCompleteOnboarding={handleCompleteOnboarding}
        />
      )}
      <ProCheckoutModal
        isOpen={showProCheckoutModal}
        onClose={() => setShowProCheckoutModal(false)}
        onCompletePurchase={(plan) => {
          handleSetPremiumRole(true);
          setShowProCheckoutModal(false);
          setBanner({
            type: 'success',
            text: `¡Ya tienes FinanceFlow Pro (${plan.name})!`,
          });
        }}
        userFullName={currentUser.fullName}
        userEmail={currentUser.email}
      />
      {/* Barra superior: barra abierta que se vuelve cápsula flotante al desplazarse */}
      <AppleFloatingHeader
        currentUser={currentUser}
        todayFormatted={formatColombiaDate(todayBogota, 'long')}
        availableToSpendMinor={availableToSpendMinor}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onToggleHideBalances={handleToggleHideBalances}
        showBalance={activeTab !== 'dashboard'}
      />

      {/* Espaciador para el Header Minimalista */}
      <div className="h-[calc(4.5rem+env(safe-area-inset-top))]" />

      {/* Pop-Out Centrado de Confirmación de Eliminación (Accesible WCAG 2.2 AA) */}
      <AccessibleModal
        isOpen={Boolean(confirmDeleteTxn)}
        onClose={() => setConfirmDeleteTxn(null)}
        title="¿Eliminar este movimiento?"
        hideHeader
        maxWidthClass="max-w-sm"
        panelClassName="p-5 sm:p-6 space-y-4 text-center"
      >
        {confirmDeleteTxn && (
          <>
            <div className="h-12 w-12 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <Trash2 className="h-6 w-6 stroke-[2]" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold tracking-tight">
                ¿Eliminar este movimiento?
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                &ldquo;{confirmDeleteTxn.description}&rdquo; por{' '}
                <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                  {formatCOP(Math.abs(confirmDeleteTxn.entries[0]?.amountMinor ?? 0))}
                </span>
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 pt-1">
                Podrás deshacerlo justo después.
              </p>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteTxn(null)}
                className="spring-interactive flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmDeleteTxn.id;
                  setConfirmDeleteTxn(null);
                  handleSoftDeleteTransaction(id);
                }}
                className="spring-interactive flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-brand-red text-white text-xs font-bold shadow-brand-red"
              >
                Sí, eliminar
              </button>
            </div>
          </>
        )}
      </AccessibleModal>

      {/* Notificación flotante fija en pantalla estilo Dynamic Island (centrada arriba con alta visibilidad y sin scroll forzado) */}
      {banner && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed top-3 sm:top-5 inset-x-0 z-[100] flex justify-center pointer-events-none px-4"
        >
          <div className="pointer-events-auto max-w-sm sm:max-w-lg w-full rounded-2xl bg-white/95 dark:bg-[#131316]/95 backdrop-blur-2xl p-3 sm:p-3.5 dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.85)] border border-rose-500/20 dark:border-rose-500/30 flex items-center justify-between gap-3 text-xs sm:text-sm animate-dynamic-island">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`h-8 w-8 rounded-xl shrink-0 flex items-center justify-center ${
                  banner.type === 'error'
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                    : banner.type === 'info'
                      ? 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border border-zinc-500/20'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                }`}
              >
                {banner.type === 'error' ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : banner.type === 'info' ? (
                  <Bell className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
              </div>
              <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2">
                {banner.text}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {lastDeletedTxnId && (
                <button
                  type="button"
                  onClick={handleUndoDelete}
                  className="spring-interactive px-2.5 py-1.5 rounded-xl bg-brand-red text-white text-xs font-semibold flex items-center gap-1 shadow-sm"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Deshacer</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Cerrar notificación"
                className="spring-interactive h-11 w-11 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Contenido Principal con transición suave al cambiar de pestaña */}
      <main id="main-content" tabIndex={-1} key={activeTab} className="animate-apple-view max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:pb-32 space-y-5 sm:space-y-6 focus:outline-none">
        {/* =================================================================
            VISTA 1: APPLE CARD / APPLE HEALTH BENTO DASHBOARD
        ================================================================== */}
        {!tabAllowed && (
          <section className="rounded-3xl bg-rose-card border border-rose-subtle p-8 text-center">
            <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-zinc-950 dark:text-zinc-50">
              No tienes acceso a esta sección
            </h1>
            <p className="mt-2 text-[14px] text-zinc-500 dark:text-zinc-400">
              Tu rol no incluye este módulo. Pídele a un administrador que lo active.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="spring-interactive mt-5 min-h-[44px] px-5 rounded-full bg-brand-red text-white text-[14px] font-semibold"
            >
              Ir al resumen
            </button>
          </section>
        )}

        {tabAllowed && (
        <>
        {activeTab === 'dashboard' && (
          <div className="space-y-5">
            {/* FILA 1 BENTO ASIMÉTRICO (12 cols): Cockpit de Saldo (7) + Anillos de Salud (5) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Cockpit Principal de Saldo */}
              <section className="lg:col-span-7 ff-hero-prism ff-grid-pattern ff-bento-card rounded-[32px] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="relative z-10 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-semibold text-white">
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      <span>Disponible hoy</span>
                    </span>
                    {paydayConfig.amountMinor > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/20 backdrop-blur-md border border-white/20 text-xs font-medium text-white/95">
                        <Calendar className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
                        <span>Quincena: {formatColombiaDate(nextPayday)}</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-[0.14em] font-semibold text-white/75">
                      Puedes gastar libremente
                    </p>
                    <p className="mt-1.5 text-[40px] sm:text-[52px] leading-none font-bold tracking-[-0.03em] font-mono text-white drop-shadow-sm">
                      {currentUser.hideBalances ? '••••••' : formatCOP(availableToSpendMinor)}
                    </p>
                  </div>

                  {/* Barra visual de distribución: Libre vs Bolsillos */}
                  <div className="rounded-2xl bg-black/20 backdrop-blur-md border border-white/15 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs text-white/90">
                      <span>
                        En cuentas: <strong className="font-mono font-semibold text-white">{currentUser.hideBalances ? '••••' : formatCOP(totalLiquidityMinor)}</strong>
                      </span>
                      {reservedPocketsBalanceMinor > 0 && (
                        <span>
                          En bolsillos: <strong className="font-mono font-semibold text-amber-200">{currentUser.hideBalances ? '••••' : formatCOP(reservedPocketsBalanceMinor)}</strong>
                        </span>
                      )}
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden flex" aria-hidden="true">
                      <div
                        className="h-full bg-white rounded-full transition-all duration-700"
                        style={{
                          width: `${totalLiquidityMinor > 0 ? Math.max(8, Math.min(100, Math.round((Math.max(0, availableToSpendMinor) / totalLiquidityMinor) * 100))) : 100}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Acciones rápidas tipo Cockpit */}
                <div className="relative z-10 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryMode('expense');
                      setActiveTab('quick-entry');
                    }}
                    className="spring-interactive min-h-[48px] px-5 rounded-full bg-white text-rose-700 hover:bg-rose-50 shadow-lg text-sm font-bold inline-flex items-center gap-2"
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                    Registrar gasto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEntryMode('income');
                      setActiveTab('quick-entry');
                    }}
                    className="spring-interactive min-h-[48px] px-4 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 backdrop-blur-md border border-emerald-200/40 text-sm font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <ArrowDownLeft className="h-4 w-4 text-emerald-200" aria-hidden="true" />
                    Ingreso
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEntryMode('transfer');
                      setActiveTab('quick-entry');
                    }}
                    className="spring-interactive min-h-[48px] px-4 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-sm font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                    Transferir
                  </button>
                </div>
              </section>

              {/* Tarjeta Bento de Salud Financiera con Anillos AppleActivityRings */}
              <section className="lg:col-span-5 bg-rose-card border border-rose-subtle ff-bento-card ff-bento-hover rounded-[32px] p-6 flex flex-col justify-between gap-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                      Pulso financiero
                    </h2>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      Balance de liquidez, gasto y reserva
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[11px] font-bold font-mono">
                    ~{financialRunwayMonths}m respaldo
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 my-auto">
                  <AppleActivityRings
                    availableRatio={totalLiquidityMinor > 0 ? Math.max(0.08, Math.min(1, availableToSpendMinor / totalLiquidityMinor)) : 0.5}
                    expenseRatio={monthlyExpenseBaseMinor > 0 ? Math.max(0.08, Math.min(1, periodTotals.expenseMinor / monthlyExpenseBaseMinor)) : 0.2}
                    gmfRatio={totalLiquidityMinor > 0 ? Math.max(0.08, Math.min(1, reservedPocketsBalanceMinor / totalLiquidityMinor)) : 0.15}
                  />
                  <div className="flex-1 space-y-3 min-w-0">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" />
                        <span>Libre disponible</span>
                      </div>
                      <p className="font-mono text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate mt-0.5">
                        {currentUser.hideBalances ? '••••' : formatCOP(availableToSpendMinor)}
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                        <span className="h-2.5 w-2.5 rounded-full bg-rose-600 shrink-0" />
                        <span>Gasto del mes</span>
                      </div>
                      <p className="font-mono text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate mt-0.5">
                        {formatCOP(periodTotals.expenseMinor)}
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <span className="h-2.5 w-2.5 rounded-full bg-slate-500 shrink-0" />
                        <span>Patrimonio neto</span>
                      </div>
                      <p className="font-mono text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate mt-0.5">
                        {currentUser.hideBalances ? '••••' : formatCOP(netWorth.netWorthMinor)}
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* FILA 1.5: Avisos Proactivos (Pagos fijos por vencer, Presupuestos ≥ 75% y Gastos inusuales) */}
            <SmartAlertsStrip
              upcomingPayments={upcomingRecurringPayments}
              budgetAlerts={categoryBudgetEvaluations}
              spendingSpikes={categorySpendingSpikes}
              onPayRecurring={handlePayRecurring}
              onOpenPlanning={() => setActiveTab('payday')}
            />

            {/* FILA 2: 3 Tarjetas KPI Cromáticas con Barras de Progreso */}
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="ff-tile-emerald ff-bento-hover rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <dt className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    Te entró este mes
                  </dt>
                  <span className="h-9 w-9 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                    <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <dd className="text-2xl sm:text-[26px] font-bold font-mono text-emerald-800 dark:text-emerald-200">
                  {formatCOP(periodTotals.incomeMinor)}
                </dd>
                <div className="h-1.5 rounded-full bg-emerald-500/15 overflow-hidden" aria-hidden="true">
                  <div className="h-full rounded-full bg-emerald-500 w-4/5" />
                </div>
              </div>

              <div className="ff-tile-coral ff-bento-hover rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <dt className="text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300">
                    Gastaste este mes
                  </dt>
                  <span className="h-9 w-9 rounded-2xl bg-rose-500/15 text-rose-700 dark:text-rose-300 flex items-center justify-center">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <dd className="text-2xl sm:text-[26px] font-bold font-mono text-rose-800 dark:text-rose-200">
                  {formatCOP(periodTotals.expenseMinor)}
                </dd>
                <div className="h-1.5 rounded-full bg-rose-500/15 overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-rose-500 transition-all duration-500"
                    style={{
                      width: `${monthlyExpenseBaseMinor > 0 ? Math.min(100, Math.max(8, Math.round((periodTotals.expenseMinor / monthlyExpenseBaseMinor) * 100))) : 10}%`,
                    }}
                  />
                </div>
              </div>

              <div className="ff-tile-violet ff-bento-hover rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <dt className="text-xs font-bold uppercase tracking-wider text-violet-800 dark:text-violet-300">
                    Tasa de ahorro
                  </dt>
                  <span className="h-9 w-9 rounded-2xl bg-violet-500/15 text-violet-700 dark:text-violet-300 flex items-center justify-center">
                    <PiggyBank className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <dd className="text-2xl sm:text-[26px] font-bold font-mono text-violet-800 dark:text-violet-200">
                  {periodTotals.savingsRatePct !== null ? `${periodTotals.savingsRatePct}%` : 'No disponible'}
                </dd>
                <div className="h-1.5 rounded-full bg-violet-500/15 overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-violet-500 transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(8, periodTotals.savingsRatePct ?? 12))}%` }}
                  />
                </div>
              </div>
            </dl>

            {/* FILA 3 BENTO (12 cols): Dona de Gastos (5) + Últimos Movimientos y Simulador (7) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Dona interactiva + Categorías */}
              <section className="lg:col-span-5 rounded-[32px] bg-rose-card border border-rose-subtle p-6 flex flex-col justify-between gap-5">
                <div>
                  <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                    En qué se fue tu plata
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Distribución visual de gastos del mes
                  </p>
                </div>

                {expensesByCategory.length > 0 ? (
                  <>
                    <div className="py-1">
                      <ExpenseDonutChart
                        items={expensesByCategory.slice(0, 5).map((item) => ({
                          ...item,
                          color: getCategoryVisuals(item.categoryId).hex,
                        }))}
                        totalExpenseMinor={periodTotals.expenseMinor}
                      />
                    </div>
                    <ul className="space-y-3">
                      {expensesByCategory.slice(0, 4).map((item) => {
                        const vis = getCategoryVisuals(item.categoryId);
                        const CatIcon = vis.icon;
                        return (
                          <li key={item.categoryId}>
                            <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                              <span className="flex items-center gap-2 min-w-0 text-zinc-800 dark:text-zinc-200 font-medium">
                                <span
                                  className="h-6 w-6 rounded-lg flex items-center justify-center shrink-0 text-white"
                                  style={{ backgroundColor: vis.hex }}
                                >
                                  <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                </span>
                                <span className="truncate">{item.name}</span>
                              </span>
                              <span className="font-mono font-bold text-zinc-950 dark:text-zinc-50 shrink-0">
                                {formatCOP(item.amountMinor)}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 rounded-full surface-sunken overflow-hidden" aria-hidden="true">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{ width: `${Math.max(4, item.pct)}%`, backgroundColor: vis.hex }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                ) : (
                  <div className="my-auto py-8 text-center space-y-2">
                    <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
                      Aún no tienes gastos este mes.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEntryMode('expense');
                        setActiveTab('quick-entry');
                      }}
                      className="spring-interactive min-h-[44px] px-4 rounded-full bg-brand-red text-white text-xs font-bold"
                    >
                      Registrar primer gasto
                    </button>
                  </div>
                )}
              </section>

              {/* Columna Derecha (7 cols): Últimos movimientos + ¿Me alcanza? */}
              <div className="lg:col-span-7 flex flex-col gap-5">
                {/* Últimos movimientos */}
                <section className="rounded-[32px] bg-rose-card border border-rose-subtle p-6 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                        Últimos movimientos
                      </h2>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        Actividad reciente en tus cuentas
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('transactions')}
                      className="shrink-0 whitespace-nowrap min-h-[44px] px-3 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1"
                    >
                      Ver todos
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {transactions.filter((t) => !t.deletedAt).length === 0 ? (
                    <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
                      Todavía no has registrado movimientos. Toca «Registrar gasto» para empezar.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[var(--hairline)]">
                      {transactions
                        .filter((t) => !t.deletedAt)
                        .slice(0, 5)
                        .map((t) => {
                          const firstEntry = t.entries[0];
                          const acc1 = accounts.find((a) => a.id === firstEntry?.accountId);
                          const category = SYSTEM_CATEGORIES.find((c) => c.id === t.categoryId);
                          const vis = getCategoryVisuals(t.categoryId);
                          const CatIcon = t.kind === 'transfer' ? ArrowLeftRight : vis.icon;
                          return (
                            <li key={t.id} className="py-3 flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-sm"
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
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 line-clamp-1 break-words">
                                    {t.description}
                                  </p>
                                  <p className="text-xs text-zinc-600 dark:text-zinc-400 truncate">
                                    {t.kind === 'transfer' ? 'Entre tus cuentas' : (category?.name ?? 'Sin categoría')} · {acc1?.name ?? 'Cuenta'}
                                  </p>
                                  {t.location && <LocationLine location={t.location} compact />}
                                </div>
                              </div>
                              <span
                                className={`text-sm font-mono font-bold shrink-0 ${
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
                            </li>
                          );
                        })}
                    </ul>
                  )}
                </section>

                {/* Simulador ¿Me alcanza? integrado en el Bento */}
                <section className="rounded-[28px] bg-rose-card border border-rose-subtle p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                      <Target className="h-4 w-4 text-rose-500" aria-hidden="true" />
                      <span>¿Me alcanza?</span>
                    </h2>
                    {!isPremiumUser && (
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-red text-white text-[10px] font-bold">
                        Pro
                      </span>
                    )}
                  </div>
                  {isPremiumUser ? (
                    <>
                      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                        Descontamos tus pagos fijos pendientes antes de tu quincena (
                        <span className="font-mono font-semibold">{formatCOP(pendingRecurringBeforePaydayMinor)}</span>
                        ) para darte una respuesta real.
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <label className="relative flex-1 min-w-[180px]">
                          <span className="sr-only">Precio</span>
                          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-zinc-500">$</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={canAffordInput}
                            onChange={(e) => setCanAffordInput(e.target.value)}
                            className="w-full min-h-[46px] pl-8 pr-4 rounded-2xl surface-sunken border border-hairline text-sm font-mono font-bold text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-rose-500"
                          />
                        </label>
                        {canAffordEvaluation && (
                          <p
                            role="status"
                            className={`px-3.5 py-2 rounded-2xl text-xs font-bold ${
                              canAffordEvaluation.verdict === 'viable'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : canAffordEvaluation.verdict === 'caution'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {canAffordEvaluation.verdict === 'viable'
                              ? 'Sí, te alcanza'
                              : canAffordEvaluation.verdict === 'caution'
                                ? 'Te alcanza, pero quedas justo'
                                : 'Mejor espera a tu quincena'}
                          </p>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="mt-3">
                      <ProUpsellBanner
                        compact
                        title="Descubre si te alcanza antes de comprar"
                        description="Simula cualquier compra contra tu próxima quincena y calcula cuántos meses de respaldo tienes."
                        highlights={['Simulador ¿Me alcanza?', 'Cálculo de respaldo', 'Metas ilimitadas']}
                        ctaLabel="Desbloquear Pro"
                        onOpenCheckout={() => setShowProCheckoutModal(true)}
                      />
                    </div>
                  )}
                </section>
              </div>
            </div>

            {/* FILA 4: Deck de Tarjetas Bancarias */}
            <section className="space-y-3">
              <div className="flex items-end justify-between gap-3 px-1">
                <div>
                  <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">Tus cuentas</h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Toca cualquier tarjeta para registrar un movimiento ahí al instante
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('accounts')}
                  className="shrink-0 whitespace-nowrap min-h-[44px] px-3 rounded-full bg-violet-500/10 text-violet-700 dark:text-violet-300 text-xs font-bold inline-flex items-center gap-1"
                >
                  Ver todas
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {accounts
                  .filter((a) => !a.deletedAt)
                  .slice(0, 3)
                  .map((acc) => {
                    const customMatch = loadUserCustomBanks(currentUser.id).find(
                      (b) => b.name.toLowerCase() === acc.name.toLowerCase(),
                    );
                    return (
                      <AppleWalletCard
                        key={acc.id}
                        name={acc.name}
                        type={acc.type}
                        balanceMinor={calculateAccountBalance(acc, transactions)}
                        isGmfExempt={acc.isGmfExempt}
                        isReserved={acc.isReserved}
                        customGradientClass={customMatch?.gradientClass}
                        customLogoUrl={customMatch?.logoUrl}
                        onSelect={() => {
                          setEntryAccountId(acc.id);
                          setActiveTab('quick-entry');
                        }}
                      />
                    );
                  })}
              </div>
            </section>
            {/* FILA 5 BENTO (12 cols): Patrimonio mes a mes (6) + Asistente conversacional & IA privada (6) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6">
                <NetWorthHistoryChart
                  points={monthlyNetWorthHistory}
                  hideBalances={Boolean(currentUser.hideBalances)}
                />
              </div>
              <div className="lg:col-span-6">
                <FinanceAssistantCard
                  context={{
                    todayIso: todayBogota,
                    availableToSpendMinor,
                    netWorthMinor: netWorth.netWorthMinor,
                    nextPaydayIso: nextPayday,
                    transactions,
                    categories: SYSTEM_CATEGORIES,
                    recurringPayments,
                    debts,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* =================================================================
            VISTA 2: REGISTRO RÁPIDO EN 3 TOQUES (MODO CLARO Y OSCURO)
        ================================================================== */}
        {activeTab === 'quick-entry' && (
          <section className="max-w-2xl mx-auto rounded-[32px] bg-rose-card border border-rose-subtle p-5 sm:p-8 space-y-6">
            <div role="radiogroup" aria-label="Tipo de movimiento" className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl surface-sunken border border-hairline">
              {[
                { id: 'expense', label: 'Gasto', activeClass: 'bg-brand-red text-white shadow-brand-red' },
                { id: 'income', label: 'Ingreso', activeClass: 'bg-emerald-600 text-white shadow-md' },
                { id: 'transfer', label: 'Entre cuentas', activeClass: 'bg-violet-600 text-white shadow-md' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="radio"
                  aria-checked={entryMode === tab.id}
                  onClick={() => setEntryMode(tab.id as 'expense' | 'income' | 'transfer')}
                  className={`dock-press min-h-[44px] rounded-xl text-sm transition-all ${
                    entryMode === tab.id
                      ? `${tab.activeClass} font-bold`
                      : 'text-zinc-600 dark:text-zinc-300 font-medium hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleQuickSubmit} className="space-y-6">
              <div className="rounded-3xl surface-sunken border border-hairline p-5 text-center space-y-3">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    ¿Cuánto?
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    autoFocus
                    value={entryAmountInput}
                    onChange={(e) => setEntryAmountInput(e.target.value)}
                    placeholder="$ 0"
                    className="mt-1 w-full bg-transparent text-center text-[44px] sm:text-[52px] leading-tight font-mono font-bold tracking-[-0.03em] text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-300 dark:placeholder:text-zinc-700 focus:outline-none"
                  />
                </label>

                {/* Fichas rápidas de monto */}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {[10_000, 20_000, 50_000, 100_000].map((addPesos) => (
                    <button
                      key={addPesos}
                      type="button"
                      onClick={() => {
                        const current = Number(entryAmountInput.replace(/[^\d]/g, '')) || 0;
                        setEntryAmountInput((current + addPesos).toLocaleString('es-CO'));
                      }}
                      className="spring-interactive min-h-[36px] px-3 rounded-full bg-white/80 dark:bg-white/[0.07] border border-rose-subtle text-xs font-mono font-bold text-zinc-800 dark:text-zinc-100 hover:border-rose-400"
                    >
                      +${(addPesos / 1000).toFixed(0)}k
                    </button>
                  ))}
                  {entryAmountInput && (
                    <button
                      type="button"
                      onClick={() => setEntryAmountInput('')}
                      className="spring-interactive min-h-[36px] px-3 rounded-full text-xs font-semibold text-zinc-500 hover:text-rose-600"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              </div>

              <fieldset>
                <legend className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">
                  {entryMode === 'transfer' ? 'Sale de' : entryMode === 'income' ? 'Entra a' : 'Pagaste con'}
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {accounts
                    .filter((a) => !a.deletedAt)
                    .map((acc) => {
                      const selected = entryAccountId === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setEntryAccountId(acc.id)}
                          className={`dock-press min-h-[44px] px-4 rounded-full border text-[14px] transition-colors ${
                            selected
                              ? 'bg-brand-red text-white border-transparent font-semibold'
                              : 'border-hairline text-zinc-800 dark:text-zinc-200 font-medium'
                          }`}
                        >
                          {acc.name}
                        </button>
                      );
                    })}
                </div>
              </fieldset>

              {entryMode === 'transfer' ? (
                <fieldset>
                  <legend className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">Llega a</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {accounts
                      .filter((a) => !a.deletedAt && a.id !== entryAccountId)
                      .map((acc) => {
                        const selected = entryToAccountId === acc.id;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setEntryToAccountId(acc.id)}
                            className={`dock-press min-h-[44px] px-4 rounded-full border text-[14px] transition-colors ${
                              selected
                                ? 'bg-brand-red text-white border-transparent font-semibold'
                                : 'border-hairline text-zinc-800 dark:text-zinc-200 font-medium'
                            }`}
                          >
                            {acc.name}
                          </button>
                        );
                      })}
                  </div>
                </fieldset>
              ) : (
                <fieldset>
                  <legend className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">¿En qué?</legend>
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {SYSTEM_CATEGORIES.filter((c) => c.kind === entryMode).map((cat) => {
                      const CatIcon = getCategoryVisuals(cat.id).icon;
                      const selected = entryCategoryId === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setEntryCategoryId(cat.id)}
                          className={`dock-press min-h-[48px] px-3 rounded-2xl border flex items-center gap-2 text-left text-[13.5px] transition-colors ${
                            selected
                              ? 'bg-brand-red text-white border-transparent font-semibold'
                              : 'border-hairline text-zinc-700 dark:text-zinc-300 font-medium'
                          }`}
                        >
                          <CatIcon className="h-4 w-4 shrink-0" />
                          <span className="leading-tight">{cat.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
                <label className="block">
                  <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">Nota (opcional)</span>
                  <input
                    type="text"
                    value={entryDescription}
                    onChange={(e) => setEntryDescription(e.target.value)}
                    placeholder={entryMode === 'income' ? 'Ej. Quincena' : entryMode === 'transfer' ? 'Ej. Ahorro del mes' : 'Ej. Almuerzo'}
                    className="mt-1.5 w-full min-h-[48px] px-4 rounded-2xl surface-sunken border border-hairline text-[15px] text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
                  />
                </label>
                <label className="block">
                  <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">Fecha</span>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="mt-1.5 w-full min-h-[48px] px-4 rounded-2xl surface-sunken border border-hairline text-[15px] text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="spring-interactive w-full min-h-[52px] rounded-full bg-brand-red shadow-brand-red text-white text-[16px] font-semibold"
              >
                {entryMode === 'transfer' ? 'Mover dinero' : entryMode === 'income' ? 'Guardar ingreso' : 'Guardar gasto'}
              </button>
            </form>
          </section>
        )}

        {/* =================================================================
            VISTA 3: ACTIVIDAD Y ASIENTOS (MODO CLARO Y OSCURO)
        ================================================================== */}
        {activeTab === 'transactions' && (
          <section className="rounded-3xl bg-rose-card border border-rose-subtle p-5 sm:p-7">
            {ownTransferSuggestions.length > 0 && (
              <p className="mb-4 rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] p-3 text-[13.5px] text-amber-800 dark:text-amber-200">
                {ownTransferSuggestions.length === 1
                  ? 'Hay un movimiento que parece ser entre tus propias cuentas.'
                  : `Hay ${ownTransferSuggestions.length} movimientos que parecen ser entre tus propias cuentas.`}{' '}
                No cuentan como gasto si los registras como «Entre cuentas».
              </p>
            )}

            {transactions.filter((t) => !t.deletedAt).length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-[15px] text-zinc-600 dark:text-zinc-300">Aún no tienes movimientos.</p>
                <button
                  type="button"
                  onClick={() => {
                    setEntryMode('expense');
                    setActiveTab('quick-entry');
                  }}
                  className="spring-interactive mt-4 min-h-[48px] px-5 rounded-full bg-brand-red text-white text-[15px] font-semibold"
                >
                  Registrar el primero
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {Array.from(
                  transactions
                    .filter((t) => !t.deletedAt)
                    .reduce((groups, t) => {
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
                          const CatIcon = t.kind === 'transfer' ? ArrowLeftRight : getCategoryVisuals(t.categoryId).icon;
                          const categoryHistory = transactions
                            .filter(
                              (other) =>
                                !other.deletedAt &&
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
                                <span className="mt-0.5 h-10 w-10 rounded-full surface-sunken text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
                                  <CatIcon className="h-4 w-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[14.5px] font-medium text-zinc-950 dark:text-zinc-50 line-clamp-2 break-words">{t.description}</p>
                                  <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400 truncate">
                                    {t.kind === 'transfer'
                                      ? `De ${acc1?.name ?? 'una cuenta'} a ${acc2?.name ?? 'otra cuenta'}`
                                      : `${category?.name ?? 'Sin categoría'}, ${acc1?.name ?? 'Cuenta'}`}
                                  </p>
                                  {isUnusual && (
                                    <p className="mt-0.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-amber-700 dark:text-amber-400">
                                      <AlertTriangle className="h-3.5 w-3.5" />
                                      Más alto de lo que sueles gastar aquí
                                    </p>
                                  )}
                                  {t.location && <LocationLine location={t.location} showMap />}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className={`text-[14.5px] font-mono font-semibold ${
                                    t.kind === 'income'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : t.kind === 'transfer'
                                        ? 'text-zinc-500 dark:text-zinc-400'
                                        : 'text-zinc-950 dark:text-zinc-50'
                                  }`}
                                >
                                  {t.kind === 'transfer'
                                    ? formatCOP(Math.abs(firstEntry?.amountMinor ?? 0))
                                    : formatCOP(firstEntry?.amountMinor ?? 0, { explicitSign: true })}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTxn(t)}
                                  className="h-11 w-11 rounded-full text-zinc-400 hover:text-[#c81e43] hover:bg-brand-red-soft flex items-center justify-center transition-colors"
                                  aria-label={`Eliminar ${t.description}`}
                                >
                                  <Trash2 className="h-4 w-4" />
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
        )}

        {/* =================================================================
            VISTA 4: CUENTAS, DETECTOR DE PAGOS (APPLE WALLET / NEQUI / NU) Y BANCOS PERSONALIZADOS
        ================================================================== */}
        {activeTab === 'accounts' && (
          <div className="space-y-5">
            {/* Conciliación rápida de saldo con el banco */}
            <BalanceReconcileCard
              accounts={accounts
                .filter((a) => !a.deletedAt)
                .map((account) => ({
                  account,
                  currentBalanceMinor: calculateAccountBalance(account, transactions),
                }))}
              onReconcile={handleReconcileAccount}
            />

            <div className="flex flex-wrap items-end justify-between gap-3 px-1">
              <p className="text-[14px] text-zinc-500 dark:text-zinc-400">
                Toca una cuenta para registrar un movimiento en ella.
              </p>
              <button
                type="button"
                onClick={() => setShowNewAccount((v) => !v)}
                aria-expanded={showNewAccount}
                className="spring-interactive min-h-[44px] px-4 rounded-full bg-brand-red text-white text-[14px] font-semibold inline-flex items-center gap-2"
              >
                {showNewAccount ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4 stroke-[2.2]" />}
                {showNewAccount ? 'Cancelar' : 'Agregar cuenta'}
              </button>
            </div>

            {showNewAccount && (
              <section className="dock-panel-in rounded-3xl bg-rose-card border border-rose-subtle p-5 sm:p-7">
                <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-50">Nueva cuenta</h2>
                <form
                  onSubmit={(e) => {
                    handleCreateAccount(e);
                    setShowNewAccount(false);
                  }}
                  className="mt-4 grid gap-4 sm:grid-cols-2"
                >
                  <label className="block">
                    <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">Nombre</span>
                    <input
                      type="text"
                      required
                      value={newAccName}
                      onChange={(e) => setNewAccName(e.target.value)}
                      placeholder="Ej. Nequi, Bancolombia, Efectivo"
                      className="mt-1.5 w-full min-h-[48px] px-4 rounded-2xl surface-sunken border border-hairline text-[15px] text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">Tipo</span>
                    <select
                      value={newAccType}
                      onChange={(e) => setNewAccType(e.target.value as CoreAccount['type'])}
                      className="ff-select mt-1.5 w-full min-h-[48px] px-4 text-[15px]"
                    >
                      <option value="bank">Cuenta de banco</option>
                      <option value="wallet">Billetera (Nequi, Daviplata, Nu…)</option>
                      <option value="pocket">Bolsillo de ahorro</option>
                      <option value="cash">Efectivo</option>
                      <option value="credit_card">Tarjeta de crédito</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">
                      {newAccType === 'credit_card' ? '¿Cuánto debes hoy?' : '¿Cuánto tienes hoy?'}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={newAccBalance}
                      onChange={(e) => setNewAccBalance(e.target.value)}
                      placeholder="$ 0"
                      className="mt-1.5 w-full min-h-[48px] px-4 rounded-2xl surface-sunken border border-hairline text-[15px] font-mono font-semibold text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
                    />
                  </label>
                  {newAccType === 'pocket' && (
                    <label className="block">
                      <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">Dentro de</span>
                      <select
                        value={newAccParentId}
                        onChange={(e) => setNewAccParentId(e.target.value)}
                        className="ff-select mt-1.5 w-full min-h-[48px] px-4 text-[15px]"
                      >
                        {accounts
                          .filter((a) => !a.deletedAt && (a.type === 'bank' || a.type === 'wallet'))
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  {newAccType === 'pocket' && (
                    <label className="sm:col-span-2 flex items-start gap-3 min-h-[44px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newAccReserved}
                        onChange={(e) => setNewAccReserved(e.target.checked)}
                        className="mt-0.5 h-5 w-5 rounded accent-[#b3163c]"
                      />
                      <span className="text-[14px] text-zinc-700 dark:text-zinc-300">
                        Apartar este dinero: no lo cuentes en «Puedes gastar».
                      </span>
                    </label>
                  )}
                  <button
                    type="submit"
                    className="sm:col-span-2 spring-interactive min-h-[52px] rounded-full bg-brand-red shadow-brand-red text-white text-[15px] font-semibold"
                  >
                    Crear cuenta
                  </button>
                </form>
              </section>
            )}

            {accounts.filter((a) => !a.deletedAt).length === 0 ? (
              <p className="px-1 text-[15px] text-zinc-600 dark:text-zinc-300">
                Aún no tienes cuentas. Agrega la primera para empezar a registrar tus movimientos.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {accounts
                  .filter((a) => !a.deletedAt)
                  .map((acc) => {
                    const customMatch = loadUserCustomBanks(currentUser.id).find(
                      (b) => b.name.toLowerCase() === acc.name.toLowerCase(),
                    );
                    return (
                      <AppleWalletCard
                        key={acc.id}
                        name={acc.name}
                        type={acc.type}
                        balanceMinor={calculateAccountBalance(acc, transactions)}
                        isGmfExempt={acc.isGmfExempt}
                        isReserved={acc.isReserved}
                        customGradientClass={customMatch?.gradientClass}
                        customLogoUrl={customMatch?.logoUrl}
                        onSelect={() => {
                          setEntryAccountId(acc.id);
                          setActiveTab('quick-entry');
                        }}
                      />
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* =================================================================
            VISTA 5: METAS DE AHORRO VINCULADAS A BOLSILLOS
        ================================================================== */}
        {activeTab === 'goals' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3 px-1">
              <p className="text-[14px] text-zinc-500 dark:text-zinc-400">Lo que ahorras en cada bolsillo cuenta para su meta.</p>
              {(isPremiumUser || goals.length < 1) && (
                <button
                  type="button"
                  onClick={() => setShowNewGoal((v) => !v)}
                  aria-expanded={showNewGoal}
                  className="spring-interactive min-h-[44px] px-4 rounded-full bg-brand-red text-white text-[14px] font-semibold inline-flex items-center gap-2"
                >
                  {showNewGoal ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4 stroke-[2.2]" />}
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
                      onClick={() => {
                        setNewAccType('pocket');
                        setShowNewAccount(true);
                        setActiveTab('accounts');
                      }}
                      className="spring-interactive mt-4 min-h-[44px] px-4 rounded-full border border-hairline-strong text-[14px] font-semibold text-zinc-800 dark:text-zinc-100"
                    >
                      Crear un bolsillo
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      handleCreateGoal(e);
                      setShowNewGoal(false);
                    }}
                    className="mt-4 grid gap-4 sm:grid-cols-3"
                  >
                    <label className="block">
                      <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">¿Para qué ahorras?</span>
                      <input
                        type="text"
                        required
                        value={newGoalName}
                        onChange={(e) => setNewGoalName(e.target.value)}
                        placeholder="Ej. Viaje a Santa Marta"
                        className="mt-1.5 w-full min-h-[48px] px-4 rounded-2xl surface-sunken border border-hairline text-[15px] text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">¿Cuánto necesitas?</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={newGoalTarget}
                        onChange={(e) => setNewGoalTarget(e.target.value)}
                        placeholder="$ 0"
                        className="mt-1.5 w-full min-h-[48px] px-4 rounded-2xl surface-sunken border border-hairline text-[15px] font-mono font-semibold text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#c81e43]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">¿En qué bolsillo?</span>
                      <select
                        value={newGoalPocketId}
                        onChange={(e) => setNewGoalPocketId(e.target.value)}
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
              <div className="grid gap-3 sm:grid-cols-2">
                {goals.map((goal) => {
                  const pocket = accounts.find((a) => a.id === goal.pocketAccountId);
                  const currentMinor = pocket ? calculateAccountBalance(pocket, transactions) : 0;
                  const pct =
                    goal.targetMinor > 0
                      ? Math.min(100, Math.max(0, Math.round((currentMinor / goal.targetMinor) * 100)))
                      : 0;
                  const missingMinor = Math.max(0, goal.targetMinor - currentMinor);
                  return (
                    <section key={goal.id} className="rounded-3xl bg-rose-card border border-rose-subtle p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-[16px] font-semibold text-zinc-950 dark:text-zinc-50 truncate">{goal.name}</h3>
                          <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                            En {pocket?.name ?? 'tu bolsillo'}, para el {formatColombiaDate(goal.targetDate)}
                          </p>
                        </div>
                        <span className="text-[16px] font-mono font-semibold text-zinc-950 dark:text-zinc-50">{pct}%</span>
                      </div>
                      <div className="mt-4 h-2 rounded-full surface-sunken overflow-hidden" aria-hidden="true">
                        <div className="h-full rounded-full bg-brand-red transition-all duration-500" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <p className="text-[13.5px] text-zinc-600 dark:text-zinc-300">
                          {missingMinor > 0 ? (
                            <>
                              Te faltan <span className="font-mono font-semibold">{formatCOP(missingMinor)}</span>
                            </>
                          ) : (
                            '¡Lo lograste!'
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setEntryMode('transfer');
                            setEntryToAccountId(goal.pocketAccountId);
                            setEntryDescription(`Ahorro para ${goal.name}`);
                            setActiveTab('quick-entry');
                          }}
                          className="spring-interactive min-h-[44px] px-4 rounded-full bg-brand-red text-white text-[14px] font-semibold"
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
                onOpenCheckout={() => setShowProCheckoutModal(true)}
              />
            )}
          </div>
        )}

        {/* =================================================================
            VISTA 6: QUINCENA, FESTIVOS COLOMBIA Y PRESTACIONES SOCIALES
        ================================================================== */}
        {activeTab === 'payday' && (
          <div className="space-y-5">
            {/* 1. Próxima quincena */}
            <section className="rounded-3xl bg-rose-card border border-rose-subtle p-5 sm:p-7">
              <p className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">Tu próxima quincena</p>
              <p className="mt-1 text-[28px] sm:text-[32px] leading-tight font-semibold tracking-[-0.025em] text-zinc-950 dark:text-zinc-50">
                {formatColombiaDate(nextPayday, 'long')}
              </p>
              <p className="mt-1 text-[17px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {paydayConfig.amountMinor > 0 ? formatCOP(paydayConfig.amountMinor) : 'Configura tu salario abajo'}
              </p>
              <p className="mt-2 text-[13px] text-zinc-500 dark:text-zinc-400">
                Si cae en fin de semana o festivo, ya movimos la fecha.
              </p>
              {paydayConfig.amountMinor > 0 && (
                <button
                  type="button"
                  onClick={handleRegisterPaydayNow}
                  className="spring-interactive mt-5 min-h-[48px] px-5 rounded-full bg-brand-red shadow-brand-red text-white text-[15px] font-semibold"
                >
                  Ya me pagaron: registrarla
                </button>
              )}
              <details className="mt-5 border-t border-hairline pt-4">
                <summary className="cursor-pointer min-h-[44px] flex items-center text-[14px] font-medium text-zinc-600 dark:text-zinc-300">
                  Más opciones
                </summary>
                <label className="mt-2 block max-w-sm">
                  <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">
                    Si el día de pago cae en fin de semana o festivo, te pagan…
                  </span>
                  <select
                    value={paydayConfig.adjustment}
                    onChange={(e) =>
                      setPaydayConfig((prev) => ({
                        ...prev,
                        adjustment: e.target.value as BusinessDayAdjustment,
                      }))
                    }
                    className="ff-select mt-1.5 w-full min-h-[48px] px-4 text-[15px]"
                  >
                    <option value="previous_business_day">El día hábil anterior (lo más común)</option>
                    <option value="next_business_day">El día hábil siguiente</option>
                    <option value="none">Ese mismo día</option>
                  </select>
                </label>
              </details>
            </section>

            {/* 2. Prima y cesantías */}
            <section className="rounded-3xl bg-rose-card border border-rose-subtle p-5 sm:p-7">
              <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-50">Prima y cesantías</h2>
              {isPremiumUser ? (
                <ul className="mt-3 divide-y divide-[var(--hairline)]">
                  {prestacionesTemplates.map((tpl) => (
                    <li key={tpl.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[14.5px] font-medium text-zinc-950 dark:text-zinc-50">{tpl.name}</p>
                        <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">{tpl.description}</p>
                      </div>
                      <span className="text-[14.5px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {formatCOP(tpl.expectedAmountMinor)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-3">
                  <ProUpsellBanner
                    compact
                    title="Calcula tu prima y cesantías al peso exacto"
                    description="Proyecta cuánto te llega en junio y diciembre y tus intereses de cesantías en Colombia."
                    highlights={['Prima de junio y diciembre', 'Cesantías 12% E.A.', 'Festivos y quincenas CO']}
                    ctaLabel="Desbloquear Prestaciones Pro"
                    onOpenCheckout={() => setShowProCheckoutModal(true)}
                  />
                </div>
              )}
            </section>

            {/* 3. Planificación Mensual: Pagos Fijos, Presupuestos por Categoría y Deudas */}
            <FinancialPlanningHub
              accounts={accounts.filter((a) => !a.deletedAt)}
              categories={SYSTEM_CATEGORIES}
              upcomingRecurring={upcomingRecurringPayments}
              budgetEvaluations={categoryBudgetEvaluations}
              debts={debts}
              onAddRecurring={handleAddRecurring}
              onPayRecurring={handlePayRecurring}
              onDeleteRecurring={handleDeleteRecurring}
              onSaveBudget={handleSaveBudget}
              onDeleteBudget={handleDeleteBudget}
              onAddDebt={handleAddDebt}
              onRecordDebtPayment={handleRecordDebtPayment}
              onDeleteDebt={handleDeleteDebt}
            />

            {/* 4. Configuración del salario */}
            <WorkIncomeManager
              initialProfile={workIncomeProfile}
              accounts={accounts}
              onSaveProfile={handleSaveWorkIncomeProfile}
              onNotify={(msg) => setBanner({ type: 'success', text: msg })}
            />
          </div>
        )}

        {/* =================================================================
            VISTA 6.5: NOTIFICACIONES AUTOMÁTICAS & ATAJO IPHONE (APPLE SHORTCUTS)
        ================================================================== */}
        {activeTab === 'notifications' && (
          <IosShortcutModule
            userId={currentUser.id}
            userEmail={currentUser.email}
            accounts={accounts}
            workIncomeProfile={workIncomeProfile}
            autoRecordEnabled={autoRecordNotifs}
            onToggleAutoRecord={(next) => {
              setAutoRecordNotifs(next);
              saveAutoRecord(currentUser.id, next);
              setBanner({
                type: 'info',
                text: next
                  ? 'Auto-registro activado: tus notificaciones de iPhone se asentarán de inmediato.'
                  : 'Modo confirmación: podrás revisar cada notificación antes de guardarla.',
              });
            }}
            onNotify={(msg) => setBanner({ type: 'info', text: msg })}
          />
        )}

        {/* =================================================================
            VISTA 7: IMPORTADOR CSV CON DEDUPLICACIÓN Y ORDINAL (EXCLUSIVO PREMIUM)
        ================================================================== */}
        {activeTab === 'import' && (
          <>
            {isPremiumUser ? (
            <div className="space-y-5">
              <section className="rounded-3xl bg-rose-card border border-rose-subtle p-5 sm:p-7 space-y-5">
                <div>
                  <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-50">
                    Trae tus movimientos desde el banco
                  </h2>
                  <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
                    Descarga el extracto en formato CSV desde la página de tu banco y súbelo aquí. Los movimientos que ya
                    tienes no se repiten.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">¿De qué cuenta es?</span>
                    <select
                      value={importAccountId}
                      onChange={(e) => setImportAccountId(e.target.value)}
                      className="ff-select mt-1.5 w-full min-h-[48px] px-4 text-[15px]"
                    >
                      {accounts
                        .filter((a) => !a.deletedAt)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <div>
                    <span className="text-[14px] font-medium text-zinc-500 dark:text-zinc-400">Archivo del extracto</span>
                    <label className="dock-press mt-1.5 flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-full border border-hairline-strong px-4 text-[15px] font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
                      <FileSpreadsheet className="h-4 w-4" />
                      Elegir archivo (.csv)
                      <input
                        type="file"
                        accept=".csv,text/csv,text/plain"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setCsvText(await file.text());
                          setPreviewRows([]);
                          setBanner({ type: 'info', text: `Cargamos «${file.name}». Toca «Revisar movimientos».` });
                        }}
                      />
                    </label>
                  </div>
                </div>

                <details>
                  <summary className="cursor-pointer min-h-[44px] flex items-center text-[14px] font-medium text-zinc-600 dark:text-zinc-300">
                    O pega el contenido del extracto
                  </summary>
                  <textarea
                    rows={5}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    aria-label="Contenido del extracto"
                    className="mt-2 w-full p-3.5 rounded-2xl surface-sunken border border-hairline font-code text-[12.5px] text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-[#c81e43]"
                  />
                </details>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleAnalyzeCsv}
                    disabled={!csvText.trim()}
                    className="spring-interactive min-h-[48px] px-5 rounded-full bg-brand-red text-white text-[15px] font-semibold disabled:opacity-50"
                  >
                    Revisar movimientos
                  </button>
                  {previewRows.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCommitImport}
                      className="spring-interactive min-h-[48px] px-5 rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[15px] font-semibold"
                    >
                      Guardar {previewRows.filter((r) => r.selected).length} movimientos
                    </button>
                  )}
                </div>

                {previewRows.length > 0 && (
                  <ul className="divide-y divide-[var(--hairline)] border-t border-hairline">
                    {previewRows.map((row, idx) => (
                      <li key={row.dedupeHash}>
                        <label className="py-3 flex items-center gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setPreviewRows((prev) => prev.map((item, i) => (i === idx ? { ...item, selected: checked } : item)));
                            }}
                            className="h-5 w-5 rounded accent-[#b3163c] shrink-0"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[14.5px] font-medium text-zinc-950 dark:text-zinc-50 truncate">
                              {row.description}
                            </span>
                            <span className="block text-[12.5px] text-zinc-500 dark:text-zinc-400">
                              {formatColombiaDate(row.bookedOn)}
                              {row.isExactDuplicate && ', ya lo tienes registrado'}
                            </span>
                          </span>
                          <span className="text-[14.5px] font-mono font-semibold text-zinc-950 dark:text-zinc-50 shrink-0">
                            {formatCOP(row.amountMinor, { explicitSign: true })}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <div className="mt-5">
                <PdfStatementImporter
                  accounts={accounts.filter((a) => !a.deletedAt)}
                  fallbackYear={Number(todayBogota.slice(0, 4)) || 2026}
                  onImportRows={handleImportPdfRows}
                />
              </div>
            </div>
            ) : (
              <ProUpsellBanner
                title="Trae tus movimientos desde el banco en segundos"
                description="Sube el extracto de tu banco y registramos todos tus movimientos automáticamente sin repetir los que ya tienes. Descargar tus datos sigue siendo gratis desde Ajustes."
                highlights={['Sin duplicados', 'Bancolombia, Nequi, Nu y más', 'Clasificación automática']}
                ctaLabel="Desbloquear Importador Pro"
                onOpenCheckout={() => setShowProCheckoutModal(true)}
              />
            )}
          </>
        )}

        {/* =================================================================
            VISTA 8: PANEL DE CONFIGURACIÓN DE USUARIO Y LEY 1581 DE 2012
        ================================================================== */}
        {activeTab === 'settings' && (
          <UserSettingsPanel
            currentUser={currentUser}
            accounts={accounts}
            currentMonthExpenseMinor={periodTotals.expenseMinor}
            gmfUsageRatio={gmfRatio}
            isDark={isDark}
            dataConsent={dataConsent}
            aiConsent={aiConsent}
            onToggleTheme={handleToggleTheme}
            onChangeDataConsent={setDataConsent}
            onChangeAiConsent={setAiConsent}
            onUpdateUser={(updated) => {
              setCurrentUser(updated);
              window.localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(updated));
            }}
            onSelectExemptAccount={(accountId) => {
              setAccounts((prev) =>
                prev.map((acc) => ({
                  ...acc,
                  isGmfExempt: acc.id === accountId,
                })),
              );
              const target = accounts.find((a) => a.id === accountId);
              setBanner({
                type: 'success',
                text: `Marcamos «${target?.name ?? 'la cuenta'}» como tu cuenta sin 4×1000.`,
              });
            }}
            onExportCsv={handleExportCsv}
            onOpenOnboarding={() => setNeedsOnboarding(true)}
            onResetAccountData={() => {
              window.localStorage.removeItem(`${STORAGE_KEY}_user_${currentUser.id}`);
              setNeedsOnboarding(true);
            }}
            onSignOut={() => handleSignOut(true)}
            onOpenAdminPanel={
              canAccessAdminPanel(currentUser) ? () => setActiveTab('admin') : undefined
            }
            onNotify={(msg) => setBanner({ type: 'success', text: msg })}
          />
        )}
        {/* =================================================================
            VISTA 9: PANEL DE ADMINISTRACIÓN Y ROLES MÚLTIPLES (RBAC)
        ================================================================== */}
        {activeTab === 'admin' && canAccessAdminPanel(currentUser) && (
          <AdminPanelView
            currentUser={currentUser}
            onUpdateCurrentUser={(updated) => {
              setCurrentUser(updated);
              window.localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(updated));
            }}
            onWipeCurrentUserVault={() => {
              window.localStorage.removeItem(`${STORAGE_KEY}_user_${currentUser.id}`);
              setTransactions([]);
              setNeedsOnboarding(true);
            }}
            onExitAdminDashboard={() => setActiveTab('dashboard')}
            onNotify={(msg) => setBanner({ type: 'info', text: msg })}
          />
        )}
        </>
        )}
      </main>

      {/* Dock Inferior Flotante estilo macOS / iPadOS con soporte Claro/Oscuro */}
      <AppleFloatingDock
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        showAdminTab={canAccessAdminPanel(currentUser)}
        isModalOpen={Boolean(showProCheckoutModal || confirmDeleteTxn || needsOnboarding)}
        canAccessTab={(tab) => canAccessAppTab(currentUser, tab as AppModuleId)}
        permissionsKey={permissionsTick}
        currentUser={currentUser}
        onToggleHideBalances={handleToggleHideBalances}
        onExportCsv={handleExportCsv}
        onSignOut={() => handleSignOut(false)}
      />
    </div>
  );
}
