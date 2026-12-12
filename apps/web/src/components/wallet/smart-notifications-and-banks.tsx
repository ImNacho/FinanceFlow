'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  classifyTransaction,
  formatCOP,
  matchNotificationWithWorkIncome,
  normalizeMerchant,
  parseCOPInput,
  pesosToMinor,
  SYSTEM_CATEGORY_IDS,
  type AccountType,
  type CoreAccount,
  type WorkIncomeMatchResult,
  type WorkIncomeProfile,
} from '@financeflow/core';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Plus,
  Radio,
  Smartphone,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { BankBrandLogo } from '@/components/ui/visual-components';

export interface BankInstitution {
  id: string;
  name: string;
  shortName: string;
  defaultAccountType: AccountType;
  themeId: 'crimson' | 'purple' | 'titanium' | 'emerald' | 'sapphire' | 'amber';
  gradientClass: string;
  badgeText: string;
  keywords: string[];
  sampleNotification: string;
  logoUrl?: string;
  isCustom?: boolean;
}

export interface DetectedPaymentNotification {
  id: string;
  rawText: string;
  receivedAt: string;
  institution: BankInstitution;
  kind: 'expense' | 'income' | 'transfer';
  amountMinor: number;
  merchant: string;
  suggestedCategoryId: string;
  matchedAccountId: string;
  status: 'pending' | 'recorded';
  workIncomeMatch?: WorkIncomeMatchResult;
}

export const CARD_THEME_PRESETS: Record<
  BankInstitution['themeId'],
  { label: string; gradientClass: string; previewHex: string }
> = {
  crimson: {
    label: 'Rojo Carmesí Apple',
    gradientClass: 'from-[#18181b] via-[#7f1d1d] to-[#dc2626] text-white border-red-400/30',
    previewHex: '#dc2626',
  },
  purple: {
    label: 'Morado Nu / Nequi VIP',
    gradientClass: 'from-[#1e1b4b] via-[#581c87] to-[#9333ea] text-white border-purple-400/30',
    previewHex: '#9333ea',
  },
  titanium: {
    label: 'Titanio Negro Apple Card',
    gradientClass: 'from-[#09090b] via-[#18181b] to-[#3f3f46] text-white border-zinc-400/25',
    previewHex: '#27272a',
  },
  emerald: {
    label: 'Esmeralda Lulo / Bre-B',
    gradientClass: 'from-[#022c22] via-[#065f46] to-[#10b981] text-white border-emerald-400/30',
    previewHex: '#10b981',
  },
  sapphire: {
    label: 'Azul Zafiro Bancario',
    gradientClass: 'from-[#0f172a] via-[#1e3a8a] to-[#2563eb] text-white border-blue-400/30',
    previewHex: '#2563eb',
  },
  amber: {
    label: 'Oro Imperial / Cooperativa',
    gradientClass: 'from-[#1c1917] via-[#78350f] to-[#d97706] text-white border-amber-400/30',
    previewHex: '#d97706',
  },
};

export const BUILTIN_INSTITUTIONS: BankInstitution[] = [
  {
    id: 'apple-wallet',
    name: 'Apple Wallet / Apple Pay',
    shortName: 'Apple Pay',
    defaultAccountType: 'credit_card',
    themeId: 'titanium',
    gradientClass: CARD_THEME_PRESETS.titanium.gradientClass,
    badgeText: 'Apple Pay · NFC Contactless',
    keywords: ['apple pay', 'apple wallet', 'apple card', 'wallet:'],
    sampleNotification:
      'Apple Pay: Compra aprobada por $48.900 en CREPES & WAFFLES con tu tarjeta terminada en 4821.',
  },
  {
    id: 'nequi',
    name: 'Nequi',
    shortName: 'Nequi',
    defaultAccountType: 'wallet',
    themeId: 'purple',
    gradientClass: CARD_THEME_PRESETS.purple.gradientClass,
    badgeText: 'Billetera Digital Nequi',
    keywords: ['nequi', 'pagaste con nequi', 'recibiste en nequi'],
    sampleNotification:
      'Nequi: ¡Listo! Pagaste $24.500 en UBER RIDES con tu Tarjeta Nequi Visa.',
  },
  {
    id: 'nu-colombia',
    name: 'Nu Colombia (La Moradita)',
    shortName: 'Nu',
    defaultAccountType: 'bank',
    themeId: 'purple',
    gradientClass: CARD_THEME_PRESETS.purple.gradientClass,
    badgeText: 'Cuenta Nu & Cajitas 11% E.A.',
    keywords: ['nu:', 'nu ', 'nubank', 'moradita', 'cajita nu', 'cuenta nu'],
    sampleNotification:
      'Nu: Compra aprobada por $89.900 en MERCADO LIBRE con tu Moradita.',
  },
  {
    id: 'bancolombia',
    name: 'Bancolombia',
    shortName: 'Bancolombia',
    defaultAccountType: 'bank',
    themeId: 'crimson',
    gradientClass: CARD_THEME_PRESETS.crimson.gradientClass,
    badgeText: 'Cuenta de Ahorros Bancolombia',
    keywords: ['bancolombia', 'a la mano'],
    sampleNotification:
      'Bancolombia le informa Compra por $142.000 en CARULLA OVIEDO el 24/10/2026.',
  },
  {
    id: 'daviplata',
    name: 'DaviPlata',
    shortName: 'DaviPlata',
    defaultAccountType: 'wallet',
    themeId: 'crimson',
    gradientClass: CARD_THEME_PRESETS.crimson.gradientClass,
    badgeText: 'Billetera DaviPlata',
    keywords: ['daviplata', 'paso de plata'],
    sampleNotification:
      'DaviPlata: Compra exitosa por $36.800 en TIENDAS D1 desde tu DaviPlata.',
  },
  {
    id: 'lulo-bank',
    name: 'Lulo Bank',
    shortName: 'Lulo Bank',
    defaultAccountType: 'bank',
    themeId: 'emerald',
    gradientClass: CARD_THEME_PRESETS.emerald.gradientClass,
    badgeText: 'Lulo Cuenta & Bolsillos',
    keywords: ['lulo', 'lulo bank'],
    sampleNotification:
      'Lulo Bank: Hiciste una compra por $54.000 en SPOTIFY con tu tarjeta débito Lulo (+cashback).',
  },
  {
    id: 'davivienda',
    name: 'Banco Davivienda',
    shortName: 'Davivienda',
    defaultAccountType: 'bank',
    themeId: 'crimson',
    gradientClass: CARD_THEME_PRESETS.crimson.gradientClass,
    badgeText: 'Banco Davivienda',
    keywords: ['davivienda'],
    sampleNotification:
      'Davivienda: Compra aprobada por $115.000 en ALMACENES EXITO con su cuenta.',
  },
  {
    id: 'rappipay',
    name: 'RappiPay / RappiCard',
    shortName: 'RappiPay',
    defaultAccountType: 'credit_card',
    themeId: 'amber',
    gradientClass: CARD_THEME_PRESETS.amber.gradientClass,
    badgeText: 'RappiCuenta & RappiCard',
    keywords: ['rappipay', 'rappicard', 'rappi'],
    sampleNotification:
      'RappiCard: Compra aprobada por $62.400 en RAPPI RESTAURANTES (1% cashback recibido).',
  },
  {
    id: 'bre-b',
    name: 'Bre-B / PSE / Transfiya',
    shortName: 'Bre-B',
    defaultAccountType: 'bank',
    themeId: 'emerald',
    gradientClass: CARD_THEME_PRESETS.emerald.gradientClass,
    badgeText: 'Pagos Inmediatos Bre-B CO',
    keywords: ['bre-b', 'breb', 'transfiya', 'pse'],
    sampleNotification:
      'Bre-B: Recibiste una transferencia inmediata por $250.000 de ANDRES GOMEZ en tu llave celular.',
  },
  {
    id: 'banco-bogota',
    name: 'Banco de Bogotá',
    shortName: 'B. Bogotá',
    defaultAccountType: 'bank',
    themeId: 'sapphire',
    gradientClass: CARD_THEME_PRESETS.sapphire.gradientClass,
    badgeText: 'Cuenta Banco de Bogotá',
    keywords: ['banco de bogota', 'banco de bogotá'],
    sampleNotification:
      'Banco de Bogota: Compra aprobada por $96.000 en HOMECENTER con tu Tarjeta Debito.',
  },
  {
    id: 'bbva-colombia',
    name: 'BBVA Colombia',
    shortName: 'BBVA',
    defaultAccountType: 'bank',
    themeId: 'sapphire',
    gradientClass: CARD_THEME_PRESETS.sapphire.gradientClass,
    badgeText: 'Cuenta & Tarjetas BBVA',
    keywords: ['bbva'],
    sampleNotification:
      'BBVA: Compra por $74.500 en FARMATODO aprobada con tu tarjeta BBVA.',
  },
  {
    id: 'scotiabank-colpatria',
    name: 'Scotiabank Colpatria',
    shortName: 'Colpatria',
    defaultAccountType: 'credit_card',
    themeId: 'crimson',
    gradientClass: CARD_THEME_PRESETS.crimson.gradientClass,
    badgeText: 'Cuenta Cero & One Rewards',
    keywords: ['scotiabank', 'colpatria'],
    sampleNotification:
      'Scotiabank Colpatria: Compra por $128.000 en CINECOLOMBIA con tu tarjeta de credito.',
  },
  {
    id: 'uala-colombia',
    name: 'Ualá Colombia',
    shortName: 'Ualá',
    defaultAccountType: 'wallet',
    themeId: 'sapphire',
    gradientClass: CARD_THEME_PRESETS.sapphire.gradientClass,
    badgeText: 'Depósito Ualá 13% E.A.',
    keywords: ['uala', 'ualá'],
    sampleNotification:
      'Ualá: ¡Pago aprobado! Compraste por $31.200 en STARBUCKS con tu tarjeta Ualá.',
  },
];

const CUSTOM_BANKS_KEY_PREFIX = 'financeflow_v3_custom_banks_';
const DETECTED_QUEUE_KEY_PREFIX = 'financeflow_v3_detected_notifs_';

export function loadUserCustomBanks(userId: string): BankInstitution[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(`${CUSTOM_BANKS_KEY_PREFIX}${userId}`);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as BankInstitution[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserCustomBanks(userId: string, banks: BankInstitution[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(`${CUSTOM_BANKS_KEY_PREFIX}${userId}`, JSON.stringify(banks));
}

/**
 * Busca la mejor cuenta del usuario para asociar a la institución detectada.
 */
function findMatchingAccountForInstitution(
  institution: BankInstitution,
  accounts: CoreAccount[],
): string {
  const activeAccounts = accounts.filter((a) => !a.deletedAt);
  if (activeAccounts.length === 0) return '';

  // 1. Buscar coincidencia por nombre o palabras clave de la institución
  const byName = activeAccounts.find((acc) => {
    const lowerAcc = acc.name.toLowerCase();
    if (lowerAcc.includes(institution.shortName.toLowerCase())) return true;
    if (lowerAcc.includes(institution.name.toLowerCase())) return true;
    return institution.keywords.some((kw) => lowerAcc.includes(kw.toLowerCase().trim()));
  });
  if (byName) return byName.id;

  // 2. Si es Apple Pay / tarjeta, buscar tarjeta o cuenta principal
  if (institution.id === 'apple-wallet') {
    const cardOrBank =
      activeAccounts.find((a) => a.type === 'credit_card') ??
      activeAccounts.find((a) => a.type === 'bank');
    if (cardOrBank) return cardOrBank.id;
  }

  // 3. Buscar por mismo tipo de cuenta
  const byType = activeAccounts.find((a) => a.type === institution.defaultAccountType);
  return byType?.id ?? activeAccounts[0]!.id;
}

/**
 * Motor NLP para extraer entidad bancaria, monto en COP, comercio, tipo (gasto/ingreso/transferencia)
 * y categoría sugerida a partir de una notificación tipo Apple Wallet, Nequi, Nu, Bancolombia o banco personalizado.
 */
export function parseFinancialNotificationText({
  rawText,
  allInstitutions,
  accounts,
  userHistoryMap,
  workIncomeProfile,
}: {
  rawText: string;
  allInstitutions: BankInstitution[];
  accounts: CoreAccount[];
  userHistoryMap: Map<string, string>;
  workIncomeProfile?: WorkIncomeProfile;
}): Omit<DetectedPaymentNotification, 'id' | 'receivedAt' | 'status'> | null {
  const clean = rawText.trim();
  if (!clean) return null;

  const lower = clean.toLowerCase();

  // 1. Identificar la institución bancaria o billetera (priorizando bancos personalizados primero)
  const customFirst = [
    ...allInstitutions.filter((b) => b.isCustom),
    ...allInstitutions.filter((b) => !b.isCustom),
  ];

  const matchedInstitution =
    customFirst.find((inst) =>
      inst.keywords.some((kw) => lower.includes(kw.toLowerCase())),
    ) ?? BUILTIN_INSTITUTIONS[0]!;

  // 2. Extraer el monto en pesos colombianos ($ 42.500, $142,000, COP 250.000, etc.)
  const moneyRegex =
    /(?:\$\s*|cop\s*|por\s+\$?\s*|de\s+\$?\s*)(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{4,10})/i;
  const matchMoney = clean.match(moneyRegex) ?? clean.match(/(\d{1,3}(?:\.\d{3})+|\d{4,9})/);
  if (!matchMoney || !matchMoney[1]) {
    return null;
  }

  // Limpiar decimales .00 si vienen en formato anglosajón y convertir a unidades menores
  const rawNumberStr = matchMoney[1].replace(/[.,]\d{2}$/, '').replace(/[^\d]/g, '');
  const pesos = Number(rawNumberStr);
  if (!Number.isFinite(pesos) || pesos <= 0) return null;
  const amountMinor = pesosToMinor(pesos);

  // 3. Evaluar primero si coincide con el perfil exacto de nómina o prestaciones laborales
  let workIncomeMatch: WorkIncomeMatchResult | undefined;
  if (workIncomeProfile && workIncomeProfile.autoDetectWorkIncome) {
    const laborMatch = matchNotificationWithWorkIncome(workIncomeProfile, clean, amountMinor);
    if (laborMatch.matched) {
      workIncomeMatch = laborMatch;
    }
  }

  // 4. Detectar si es Ingreso, Transferencia o Gasto
  let kind: 'expense' | 'income' | 'transfer' = 'expense';
  if (workIncomeMatch) {
    kind = 'income';
  } else if (
    /\b(recibiste|abono|te enviaron|transferencia recibida|nomina|nómina|reembolso|cashback recibido|consignacion|consignación)\b/i.test(
      lower,
    )
  ) {
    kind = 'income';
  } else if (/\b(entre tus cuentas|a tu bolsillo|recarga nequi desde)\b/i.test(lower)) {
    kind = 'transfer';
  }

  // 5. Extraer el comercio o remitente ("en CREPES & WAFFLES", "de CAMILO", "a D1")
  let merchant = '';
  const enMatch = clean.match(
    /\b(?:en|comercio|establecimiento)\s+([A-ZÁÉÍÓÚÑ0-9&.\-\s]{2,35}?)(?:\s+(?:con|el|por|desde|tarjeta|tu|saldo|fecha)|\.$|$)/i,
  );
  const deMatch = clean.match(
    /\b(?:de|remitente)\s+([A-ZÁÉÍÓÚÑ0-9&.\-\s]{3,32}?)(?:\s+(?:en|por|con|a\s+tu)|\.$|$)/i,
  );

  if (workIncomeMatch) {
    merchant = workIncomeMatch.suggestedDescription || workIncomeMatch.label || 'Pago Nómina';
  } else if (kind === 'income' && deMatch?.[1]) {
    merchant = `Abono de ${deMatch[1].trim()}`;
  } else if (enMatch?.[1]) {
    merchant = enMatch[1].trim();
  } else {
    merchant = `${
      kind === 'income' ? 'Ingreso' : 'Pago'
    } ${matchedInstitution.shortName}`;
  }

  // 6. Clasificar automáticamente la categoría contable
  const classification = classifyTransaction({
    description: `${merchant} ${clean}`,
    userHistoryMap,
  });

  const suggestedCategoryId = workIncomeMatch?.categoryId
    ? workIncomeMatch.categoryId
    : kind === 'income'
      ? (classification.categoryId ?? SYSTEM_CATEGORY_IDS.HONORARIOS)
      : (classification.categoryId ?? SYSTEM_CATEGORY_IDS.OTROS_GASTOS);

  let matchedAccountId = findMatchingAccountForInstitution(matchedInstitution, accounts);
  if (workIncomeMatch?.targetAccountId && accounts.some((a) => a.id === workIncomeMatch!.targetAccountId)) {
    matchedAccountId = workIncomeMatch.targetAccountId;
  }

  return {
    rawText: clean,
    institution: matchedInstitution,
    kind,
    amountMinor,
    merchant,
    suggestedCategoryId,
    matchedAccountId,
    workIncomeMatch,
  };
}

export function SmartNotificationsAndBanksHub({
  userId,
  accounts,
  userHistoryMap,
  workIncomeProfile,
  autoRecordEnabled,
  onToggleAutoRecord,
  onRecordDetectedPayment,
  onCreateBankAccount,
  onNotify,
}: {
  userId: string;
  accounts: CoreAccount[];
  userHistoryMap: Map<string, string>;
  workIncomeProfile?: WorkIncomeProfile;
  autoRecordEnabled: boolean;
  onToggleAutoRecord: (next: boolean) => void;
  onRecordDetectedPayment: (payment: {
    kind: 'expense' | 'income' | 'transfer';
    amountMinor: number;
    description: string;
    accountId: string;
    categoryId: string;
    sourceInstitutionName: string;
  }) => void;
  onCreateBankAccount: (bankAccount: {
    name: string;
    type: AccountType;
    openingBalanceMinor: number;
    isGmfExempt: boolean;
    isReserved: boolean;
    institution: BankInstitution;
  }) => void;
  onNotify: (msg: string) => void;
}) {
  const [customBanks, setCustomBanks] = useState<BankInstitution[]>(() =>
    loadUserCustomBanks(userId),
  );
  const [detectedQueue, setDetectedQueue] = useState<DetectedPaymentNotification[]>([]);
  const [liveToastNotif, setLiveToastNotif] = useState<DetectedPaymentNotification | null>(null);
  const [manualNotifInput, setManualNotifInput] = useState('');

  // Auto-cierre suave de notificaciones flotantes en vivo (5.5s)
  useEffect(() => {
    if (!liveToastNotif) return;
    const timer = setTimeout(() => {
      setLiveToastNotif(null);
    }, 5500);
    return () => clearTimeout(timer);
  }, [liveToastNotif]);

  // Estado para el formulario de "Añadir Banco / Entidad que no esté en la App"
  const [showAddCustomBankModal, setShowAddCustomBankModal] = useState(false);
  const [customBankName, setCustomBankName] = useState('');
  const [customBankType, setCustomBankType] = useState<AccountType>('bank');
  const [customBankTheme, setCustomBankTheme] =
    useState<BankInstitution['themeId']>('crimson');
  const [customBankKeyword, setCustomBankKeyword] = useState('');
  const [customBankLogoInput, setCustomBankLogoInput] = useState('');
  const [customBankInitialCOP, setCustomBankInitialCOP] = useState('500.000');
  const [customBankGmfExempt, setCustomBankGmfExempt] = useState(false);

  useEffect(() => {
    setCustomBanks(loadUserCustomBanks(userId));
    const rawQueue = window.localStorage.getItem(`${DETECTED_QUEUE_KEY_PREFIX}${userId}`);
    if (rawQueue) {
      try {
        setDetectedQueue(JSON.parse(rawQueue) as DetectedPaymentNotification[]);
      } catch {
        // ignore
      }
    }
  }, [userId]);

  const saveQueue = (next: DetectedPaymentNotification[]) => {
    setDetectedQueue(next);
    window.localStorage.setItem(
      `${DETECTED_QUEUE_KEY_PREFIX}${userId}`,
      JSON.stringify(next.slice(0, 20)),
    );
  };

  const allInstitutions = useMemo(
    () => [...customBanks, ...BUILTIN_INSTITUTIONS],
    [customBanks],
  );

  /**
   * Procesa una notificación entrante (simulada o pegada por el usuario).
   */
  const handleIngestNotification = (text: string, showFloatingToast = true) => {
    const parsed = parseFinancialNotificationText({
      rawText: text,
      allInstitutions,
      accounts,
      userHistoryMap,
      workIncomeProfile,
    });

    if (!parsed) {
      onNotify(
        'No se detectó un monto en pesos (ej. $45.000) en la notificación. Incluye el valor en COP.',
      );
      return;
    }

    const now = new Date();
    const hhmm = now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

    const item: DetectedPaymentNotification = {
      ...parsed,
      id: crypto.randomUUID(),
      receivedAt: `Hoy ${hhmm}`,
      status: autoRecordEnabled ? 'recorded' : 'pending',
    };

    if (autoRecordEnabled) {
      onRecordDetectedPayment({
        kind: item.kind,
        amountMinor: item.amountMinor,
        description: `${item.merchant} (${item.institution.shortName})`,
        accountId: item.matchedAccountId,
        categoryId: item.suggestedCategoryId,
        sourceInstitutionName: item.institution.name,
      });
    }

    saveQueue([item, ...detectedQueue]);
    if (showFloatingToast) {
      setLiveToastNotif(item);
    }
    setManualNotifInput('');
  };

  const handleConfirmQueueItem = (item: DetectedPaymentNotification) => {
    if (item.status === 'recorded') return;
    onRecordDetectedPayment({
      kind: item.kind,
      amountMinor: item.amountMinor,
      description: `${item.merchant} (${item.institution.shortName})`,
      accountId: item.matchedAccountId,
      categoryId: item.suggestedCategoryId,
      sourceInstitutionName: item.institution.name,
    });

    const updated = detectedQueue.map((q) =>
      q.id === item.id ? { ...q, status: 'recorded' as const } : q,
    );
    saveQueue(updated);
    if (liveToastNotif?.id === item.id) {
      setLiveToastNotif(null);
    }
  };

  const handleCreateCustomBankAndAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customBankName.trim();
    if (!cleanName) {
      onNotify('Escribe el nombre del banco, billetera o cooperativa.');
      return;
    }

    let openingMinor = 0;
    try {
      openingMinor = parseCOPInput(customBankInitialCOP || '0');
    } catch {
      openingMinor = 0;
    }

    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const keyword = (customBankKeyword.trim() || cleanName).toLowerCase();
    const themePreset = CARD_THEME_PRESETS[customBankTheme];

    let resolvedLogoUrl: string | undefined;
    const rawLogo = customBankLogoInput.trim();
    if (rawLogo) {
      if (rawLogo.startsWith('http://') || rawLogo.startsWith('https://')) {
        resolvedLogoUrl = rawLogo;
      } else {
        const cleanDomain = rawLogo.replace(/^www\./i, '').split('/')[0];
        if (cleanDomain && cleanDomain.includes('.')) {
          resolvedLogoUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDomain)}&sz=128`;
        }
      }
    }

    const newInstitution: BankInstitution = {
      id: `custom-${slug}-${Date.now().toString().slice(-4)}`,
      name: cleanName,
      shortName: cleanName.split(' ')[0] || cleanName,
      defaultAccountType: customBankType,
      themeId: customBankTheme,
      gradientClass: themePreset.gradientClass,
      badgeText: 'Entidad Personalizada · Wallet',
      keywords: [keyword, cleanName.toLowerCase()],
      sampleNotification: `${cleanName}: Compra aprobada por $52.000 en SUPERMERCADO con tu cuenta ${cleanName}.`,
      logoUrl: resolvedLogoUrl,
      isCustom: true,
    };

    const nextCustomBanks = [newInstitution, ...customBanks];
    setCustomBanks(nextCustomBanks);
    saveUserCustomBanks(userId, nextCustomBanks);

    // Crear inmediatamente la cuenta en el Wallet del usuario para que meta sus finanzas ahí
    onCreateBankAccount({
      name: cleanName,
      type: customBankType,
      openingBalanceMinor: openingMinor,
      isGmfExempt: customBankGmfExempt,
      isReserved: customBankType === 'pocket',
      institution: newInstitution,
    });

    setCustomBankName('');
    setCustomBankKeyword('');
    setCustomBankLogoInput('');
    setCustomBankInitialCOP('500.000');
    setCustomBankGmfExempt(false);
    setShowAddCustomBankModal(false);
  };

  const handleQuickAddBuiltinBankToWallet = (inst: BankInstitution) => {
    const alreadyExists = accounts.some(
      (a) =>
        !a.deletedAt &&
        (a.name.toLowerCase().includes(inst.shortName.toLowerCase()) ||
          a.name.toLowerCase() === inst.name.toLowerCase()),
    );
    if (alreadyExists) {
      onNotify(`Ya tienes una cuenta de ${inst.name} activa en tu Wallet.`);
      return;
    }

    onCreateBankAccount({
      name: inst.name,
      type: inst.defaultAccountType,
      openingBalanceMinor: 0,
      isGmfExempt: false,
      isReserved: false,
      institution: inst,
    });
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setManualNotifInput(text.trim());
        handleIngestNotification(text.trim(), true);
      } else {
        onNotify('Tu portapapeles está vacío. Copia primero un SMS o notificación bancaria.');
      }
    } catch {
      onNotify('Pega el texto manualmente en el campo de detección.');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Notificación Push Flotante en Vivo estilo Apple Wallet / iOS Dynamic Island */}
      {liveToastNotif && (
        <div className="fixed top-3 sm:top-5 inset-x-0 z-[100] flex justify-center pointer-events-none px-4">
          <div className="pointer-events-auto rounded-2xl bg-white/95 dark:bg-[#131316]/95 backdrop-blur-2xl text-zinc-900 dark:text-white p-3.5 sm:p-4 dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.85)] border border-rose-500/20 dark:border-rose-500/30 space-y-2.5 max-w-md w-full animate-dynamic-island">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <BankBrandLogo
                  bankNameOrId={liveToastNotif.institution.name}
                  accountType={liveToastNotif.institution.defaultAccountType}
                  customLogoUrl={liveToastNotif.institution.logoUrl}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                      Notificación · {liveToastNotif.institution.shortName}
                    </span>
                    {liveToastNotif.workIncomeMatch && (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[9px] tracking-wide border border-emerald-500/30">
                        💼 {liveToastNotif.workIncomeMatch.label}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-white mt-0.5 truncate">
                    {liveToastNotif.merchant} ·{' '}
                    <span
                      className={`font-mono font-bold ${
                        liveToastNotif.kind === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {formatCOP(
                        liveToastNotif.kind === 'expense'
                          ? -liveToastNotif.amountMinor
                          : liveToastNotif.amountMinor,
                        { explicitSign: true },
                      )}
                    </span>
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                    {liveToastNotif.rawText}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveToastNotif(null)}
                className="spring-interactive h-6 w-6 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1 border-t border-black/[0.06] dark:border-white/10">
              {liveToastNotif.status === 'recorded' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Guardado en tu Wallet
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setLiveToastNotif(null)}
                    className="px-3 py-1 rounded-lg bg-black/[0.04] dark:bg-white/10 hover:bg-black/[0.08] dark:hover:bg-white/15 text-xs font-medium text-zinc-600 dark:text-zinc-300"
                  >
                    Después
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmQueueItem(liveToastNotif)}
                    className="spring-interactive px-3.5 py-1 rounded-lg bg-brand-red text-white text-xs font-semibold shadow-sm flex items-center gap-1.5"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>Registrar</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tarjeta Principal: Detector Inteligente de Notificaciones con Degradado Rojo Claro */}
      <section className="rounded-2xl bg-rose-card p-4 sm:p-5 border border-rose-subtle space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-brand-red-soft text-[#c81e43] dark:text-[#ef5470] flex items-center justify-center shrink-0">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                <Sparkles className="h-3 w-3" />
                Radar Bancario
              </div>
              <h2 className="text-sm sm:text-base font-semibold text-zinc-950 dark:text-zinc-100">
                Detector Apple Wallet, Nequi, Nu &amp; Bancos
              </h2>
              <p className="text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
                Detecta compras, pagos y transferencias desde notificaciones push/SMS y los asocia a tu cuenta.
              </p>
            </div>
          </div>

          {/* Switch de Registro Automático */}
          <button
            type="button"
            onClick={() => onToggleAutoRecord(!autoRecordEnabled)}
            className={`spring-interactive px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
              autoRecordEnabled
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                : 'bg-black/[0.03] dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-400 border-black/[0.06] dark:border-white/[0.07]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                autoRecordEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-400'
              }`}
            />
            <span>
              {autoRecordEnabled
                ? 'Auto-Registro: Activo'
                : 'Modo Confirmación (1 toque)'}
            </span>
          </button>
        </div>

        {/* Botones de Simulación Rápida de Notificaciones */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5 text-zinc-400" />
            Simular llegada de notificación en vivo:
          </p>

          {/* Simuladores específicos de Nómina / Prestaciones si hay perfil configurado */}
          {workIncomeProfile && (
            <div className="flex flex-wrap gap-1.5 pb-1">
              <button
                type="button"
                onClick={() => {
                  const valMinor =
                    workIncomeProfile.frequency === 'biweekly'
                      ? workIncomeProfile.biweeklyFirstAmountMinor
                      : workIncomeProfile.monthlyNetSalaryMinor;
                  const pesos = Math.round(valMinor / 100);
                  const employer = workIncomeProfile.employerNameOrKeyword || 'EMPRESA NOMINA SAS';
                  const text = `Bancolombia le informa abono por $${pesos.toLocaleString('es-CO')} de ${employer}.`;
                  handleIngestNotification(text, true);
                }}
                className="spring-interactive px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
              >
                <Zap className="h-3.5 w-3.5 text-emerald-500" />
                <span>
                  Simular {workIncomeProfile.frequency === 'biweekly' ? 'Quincena' : 'Nómina'} (
                  {formatCOP(
                    workIncomeProfile.frequency === 'biweekly'
                      ? workIncomeProfile.biweeklyFirstAmountMinor
                      : workIncomeProfile.monthlyNetSalaryMinor,
                  )}
                  )
                </span>
              </button>

              {workIncomeProfile.primaJunioAmountMinor > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const pesos = Math.round(workIncomeProfile.primaJunioAmountMinor / 100);
                    const text = `Davivienda: Abono por $${pesos.toLocaleString('es-CO')} por concepto de Prima de Servicios.`;
                    handleIngestNotification(text, true);
                  }}
                  className="spring-interactive px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#c81e43] dark:text-rose-400" />
                  <span>
                    Simular Prima Junio ({formatCOP(workIncomeProfile.primaJunioAmountMinor)})
                  </span>
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {allInstitutions.map((inst) => (
              <button
                key={inst.id}
                type="button"
                onClick={() => handleIngestNotification(inst.sampleNotification, true)}
                className="spring-interactive pl-1.5 pr-2.5 py-1 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.07] text-xs font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5"
              >
                <BankBrandLogo
                  bankNameOrId={inst.name}
                  accountType={inst.defaultAccountType}
                  customLogoUrl={inst.logoUrl}
                  size="xs"
                />
                <span>{inst.shortName}</span>
                {inst.isCustom && (
                  <span className="px-1 py-0.2 rounded bg-zinc-500/15 text-zinc-600 dark:text-zinc-300 text-[9px]">
                    Tuyo
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Campo para Pegar Notificación / SMS Real */}
        <div className="p-3.5 rounded-xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.07] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Pega aquí cualquier notificación de Apple Wallet, Nequi, Nu, Bancolombia o SMS bancario:
            </label>
            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="spring-interactive px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 text-[11px] font-semibold flex items-center gap-1.5 border border-black/[0.05] dark:border-white/[0.06]"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>Pegar portapapeles</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={manualNotifInput}
              onChange={(e) => setManualNotifInput(e.target.value)}
              placeholder='Ej: "Nu: Compra aprobada por $65.000 en NETFLIX" o "Nequi: Pagaste $18.000 en OXXO"'
              className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#18181b] text-xs sm:text-sm font-medium text-zinc-900 dark:text-white border border-black/[0.08] dark:border-white/[0.09] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleIngestNotification(manualNotifInput, true)}
              className="spring-interactive min-h-[40px] px-4 py-2 rounded-xl bg-brand-red text-white text-xs sm:text-sm font-semibold shadow-sm flex items-center justify-center gap-1.5 shrink-0"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Detectar Pago</span>
            </button>
          </div>
        </div>

        {/* Cola de Notificaciones Detectadas Recientemente */}
        {detectedQueue.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Últimas notificaciones detectadas ({detectedQueue.length})
              </span>
              <button
                type="button"
                onClick={() => saveQueue([])}
                className="text-[11px] font-medium text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 flex items-center gap-1"
              >
                <Trash2 className="h-3 w-3" />
                Limpiar historial
              </button>
            </div>

            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {detectedQueue.slice(0, 6).map((item) => {
                const matchedAcc = accounts.find((a) => a.id === item.matchedAccountId);
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <BankBrandLogo
                          bankNameOrId={item.institution.name}
                          accountType={item.institution.defaultAccountType}
                          customLogoUrl={item.institution.logoUrl}
                          size="md"
                        />
                        <span
                          className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full flex items-center justify-center text-white border border-black/30 ${
                            item.kind === 'income'
                              ? 'bg-emerald-500'
                              : item.kind === 'transfer'
                                ? 'bg-sky-500'
                                : 'bg-zinc-800'
                          }`}
                        >
                          {item.kind === 'income' ? (
                            <ArrowDownLeft className="h-2 w-2" />
                          ) : item.kind === 'transfer' ? (
                            <ArrowLeftRight className="h-2 w-2" />
                          ) : (
                            <ArrowUpRight className="h-2 w-2" />
                          )}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                            {item.merchant}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-black/[0.04] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 text-[10px] font-medium">
                            {item.institution.shortName}
                          </span>
                          {item.workIncomeMatch && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                              💼 {item.workIncomeMatch.label}
                            </span>
                          )}
                          <span className="text-[10px] text-zinc-400">
                            → Cuenta: {matchedAcc?.name ?? 'Principal'}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {item.rawText}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`text-xs sm:text-sm font-mono font-semibold ${
                          item.kind === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-950 dark:text-zinc-100'
                        }`}
                      >
                        {formatCOP(
                          item.kind === 'expense' ? -item.amountMinor : item.amountMinor,
                          { explicitSign: true },
                        )}
                      </span>

                      {item.status === 'recorded' ? (
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-medium flex items-center gap-1">
                          <Check className="h-3 w-3 stroke-[2.5]" />
                          Registrado
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConfirmQueueItem(item)}
                          className="spring-interactive px-2.5 py-1 rounded-lg bg-brand-red text-white text-xs font-semibold shadow-sm"
                        >
                          Confirmar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Sección 2: Directorio de Bancos + Añadir Cualquier Banco que no esté en la App */}
      <section className="rounded-2xl bg-rose-card p-4 sm:p-5 border border-rose-subtle space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
              <Building2 className="h-3 w-3" />
              Ecosistema Financiero Abierto
            </div>
            <h3 className="text-sm sm:text-base font-semibold text-zinc-950 dark:text-zinc-100">
              Bancos Integrados &amp; Tus Bancos Personalizados
            </h3>
            <p className="text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
              ¿Tu banco, cooperativa o billetera no aparece en la lista? Añádelo directamente para crear su tarjeta en tu Wallet y meter tus finanzas ahí.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddCustomBankModal(true)}
            className="spring-interactive min-h-[38px] px-3.5 py-2 rounded-xl bg-brand-red text-white text-xs font-semibold shadow-sm flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>Añadir Banco</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
          {allInstitutions.map((inst) => {
            const linkedAccount = accounts.find(
              (a) =>
                !a.deletedAt &&
                (a.name.toLowerCase().includes(inst.shortName.toLowerCase()) ||
                  a.name.toLowerCase() === inst.name.toLowerCase()),
            );

            return (
              <div
                key={inst.id}
                className="rounded-xl p-3.5 bg-black/[0.02] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.07] flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <BankBrandLogo
                      bankNameOrId={inst.name}
                      accountType={inst.defaultAccountType}
                      customLogoUrl={inst.logoUrl}
                      size="md"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs sm:text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                          {inst.name}
                        </h4>
                        {inst.isCustom && (
                          <span className="px-1.5 py-0.2 rounded bg-zinc-500/15 text-zinc-600 dark:text-zinc-300 text-[9px] font-medium">
                            Personalizado
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-zinc-400">{inst.badgeText}</p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
                  {linkedAccount ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      En tu Wallet ({linkedAccount.name})
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleQuickAddBuiltinBankToWallet(inst)}
                      className="spring-interactive w-full py-1.5 px-3 rounded-lg bg-black/[0.03] hover:bg-zinc-900 hover:text-white dark:bg-white/[0.05] dark:hover:bg-white dark:hover:text-zinc-950 text-zinc-800 dark:text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 border border-black/[0.05] dark:border-white/[0.06] transition"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Activar en mi Wallet</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Modal para Añadir un Banco, Cooperativa o Billetera que no esté en la App */}
      {showAddCustomBankModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-bank-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddCustomBankModal(false);
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md px-4 py-6 overflow-y-auto"
        >
          <div className="animate-apple-view w-full max-w-md rounded-2xl bg-rose-card border border-rose-subtle shadow-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-brand-red-soft text-[#c81e43] dark:text-[#ef5470] flex items-center justify-center shadow-sm">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 id="custom-bank-modal-title" className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-white">
                  Añadir Nuevo Banco o Entidad
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Crea cualquier banco, cooperativa o billetera y empieza a meter tus finanzas ahí directamente.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateCustomBankAndAccount} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Nombre del Banco / Cooperativa / Billetera
                </label>
                <input
                  type="text"
                  required
                  value={customBankName}
                  onChange={(e) => setCustomBankName(e.target.value)}
                  placeholder="Ej: Cooperativa Confiar, Finandina, Littio, Scotiabank..."
                  className="w-full rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-900 dark:text-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    Tipo de Producto
                  </label>
                  <select
                    value={customBankType}
                    onChange={(e) => setCustomBankType(e.target.value as AccountType)}
                    className="ff-select w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold"
                  >
                    <option value="bank">Banco / Cooperativa</option>
                    <option value="wallet">Billetera Digital</option>
                    <option value="credit_card">Tarjeta de Crédito</option>
                    <option value="pocket">Bolsillo / Cajita Rentable</option>
                    <option value="cash">Efectivo / Divisas</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    Saldo Inicial (COP)
                  </label>
                  <input
                    type="text"
                    value={customBankInitialCOP}
                    onChange={(e) => setCustomBankInitialCOP(e.target.value)}
                    placeholder="500.000"
                    className="w-full rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] px-3.5 py-2 text-xs sm:text-sm font-mono font-medium text-zinc-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Dominio web o URL del Logo Oficial (opcional)
                </label>
                <div className="flex items-center gap-2">
                  <BankBrandLogo
                    bankNameOrId={customBankName || 'Nuevo Banco'}
                    accountType={customBankType}
                    customLogoUrl={
                      customBankLogoInput.trim()
                        ? customBankLogoInput.trim().startsWith('http')
                          ? customBankLogoInput.trim()
                          : `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
                              customBankLogoInput.trim().replace(/^www\./i, '').split('/')[0] || '',
                            )}&sz=128`
                        : undefined
                    }
                    size="md"
                  />
                  <input
                    type="text"
                    value={customBankLogoInput}
                    onChange={(e) => setCustomBankLogoInput(e.target.value)}
                    placeholder="Ej: littio.co, finandina.com o URL .png/.svg"
                    className="flex-1 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] px-3 py-1.5 text-xs text-zinc-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Palabra clave en notificaciones SMS/Push (opcional)
                </label>
                <input
                  type="text"
                  value={customBankKeyword}
                  onChange={(e) => setCustomBankKeyword(e.target.value)}
                  placeholder="Ej: confiar, finandina, littio"
                  className="w-full rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.08] px-3 py-1.5 text-xs text-zinc-900 dark:text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  Color de Tarjeta en tu Apple Wallet
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    Object.keys(CARD_THEME_PRESETS) as Array<BankInstitution['themeId']>
                  ).map((themeKey) => {
                    const preset = CARD_THEME_PRESETS[themeKey];
                    const selected = customBankTheme === themeKey;
                    return (
                      <button
                        key={themeKey}
                        type="button"
                        onClick={() => setCustomBankTheme(themeKey)}
                        className={`spring-interactive p-2 rounded-xl border text-left flex items-center gap-2 text-[11px] font-medium ${
                          selected
                            ? 'border-zinc-900 bg-zinc-900/5 text-zinc-900 dark:border-white dark:bg-white/10 dark:text-white'
                            : 'border-black/5 dark:border-white/5 text-zinc-500'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: preset.previewHex }}
                        />
                        <span className="truncate">{preset.label.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={customBankGmfExempt}
                  onChange={(e) => setCustomBankGmfExempt(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-zinc-900 dark:accent-white"
                />
                Marcar esta cuenta como Exenta de 4×1000 (tope 350 UVT)
              </label>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddCustomBankModal(false)}
                  className="flex-1 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] text-xs font-medium text-zinc-600 dark:text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="spring-interactive flex-1 py-2 rounded-xl bg-brand-red text-white text-xs font-semibold shadow-sm"
                >
                  Crear Banco y Cuenta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
