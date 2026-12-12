'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { formatCOP, pesosToMinor } from '@financeflow/core';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Crown,
  Database,
  Download,
  Edit3,
  Eye,
  Headphones,
  KeyRound,
  LayoutGrid,
  Lock,
  LogIn,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  APP_MODULES_CATALOG,
  getAllRoleDefinitions,
  getRoleDefinition,
  hasRole,
  isSupabaseConfigured,
  loadCustomRoles,
  loadRoleModuleMatrix,
  normalizeFinanceUser,
  publishRealtimeEvent,
  readDynamicSupabaseConfig,
  ROLE_CATALOG,
  saveActiveUserSession,
  saveCustomRoles,
  saveDynamicSupabaseConfig,
  saveRoleModuleMatrix,
  type AppModuleId,
  type FinanceUser,
  type RoleCode,
  type RoleDefinition,
} from '@/lib/supabase/client';
import { AppleActivityRings, AppleCardSpendingBars } from '@/components/ui/visual-components';
import { loadKnownAccounts, saveAllKnownAccounts } from '@/components/auth/auth-screen';
import { subscribeRealtime, useRealtimeStatus } from '@/lib/realtime/realtime-client';

export type AdminModuleTabId =
  | 'overview'
  | 'users'
  | 'roles'
  | 'modules'
  | 'realtime';

export interface RoleAuditEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  targetEmail: string;
  action:
    | 'role_added'
    | 'role_removed'
    | 'role_created'
    | 'module_toggled'
    | 'user_created'
    | 'user_edited'
    | 'user_deleted'
    | 'vault_wiped'
    | 'status_toggled'
    | 'system_action';
  roleCode?: RoleCode;
  summary: string;
}

interface UserVaultStats {
  hasVault: boolean;
  accountsCount: number;
  transactionsCount: number;
  goalsCount: number;
  totalBalanceMinor: number;
}

interface LiveSseLogItem {
  id: string;
  type: string;
  timestamp: string;
  summary: string;
}

const AUDIT_LOG_STORAGE_KEY = 'financeflow_v3_rbac_audit_log';
const USER_VAULT_PREFIX = 'financeflow_v3_v1_user_';
const CURRENT_USER_KEY = 'financeflow_v3_current_user';

const ROLE_COLOR_PRESETS: Array<{
  id: string;
  label: string;
  accentHex: string;
  badgeBgClass: string;
  badgeTextClass: string;
  badgeBorderClass: string;
}> = [
  {
    id: 'crimson',
    label: 'Rojo Carmesí',
    accentHex: '#dc2626',
    badgeBgClass: 'bg-red-500/15 dark:bg-red-500/20',
    badgeTextClass: 'text-red-600 dark:text-red-400',
    badgeBorderClass: 'border-red-500/30',
  },
  {
    id: 'purple',
    label: 'Morado VIP',
    accentHex: '#a855f7',
    badgeBgClass: 'bg-purple-500/15 dark:bg-purple-500/20',
    badgeTextClass: 'text-purple-600 dark:text-purple-400',
    badgeBorderClass: 'border-purple-500/30',
  },
  {
    id: 'emerald',
    label: 'Esmeralda Finanzas',
    accentHex: '#10b981',
    badgeBgClass: 'bg-emerald-500/15 dark:bg-emerald-500/20',
    badgeTextClass: 'text-emerald-600 dark:text-emerald-400',
    badgeBorderClass: 'border-emerald-500/30',
  },
  {
    id: 'sky',
    label: 'Azul Zafiro',
    accentHex: '#0ea5e9',
    badgeBgClass: 'bg-sky-500/15 dark:bg-sky-500/20',
    badgeTextClass: 'text-sky-600 dark:text-sky-400',
    badgeBorderClass: 'border-sky-500/30',
  },
  {
    id: 'amber',
    label: 'Ámbar Auditor',
    accentHex: '#f59e0b',
    badgeBgClass: 'bg-amber-500/15 dark:bg-amber-500/20',
    badgeTextClass: 'text-amber-600 dark:text-amber-400',
    badgeBorderClass: 'border-amber-500/30',
  },
];

function readUserVaultStats(userId: string): UserVaultStats {
  if (typeof window === 'undefined') {
    return {
      hasVault: false,
      accountsCount: 0,
      transactionsCount: 0,
      goalsCount: 0,
      totalBalanceMinor: 0,
    };
  }
  const raw = window.localStorage.getItem(`${USER_VAULT_PREFIX}${userId}`);
  if (!raw) {
    return {
      hasVault: false,
      accountsCount: 0,
      transactionsCount: 0,
      goalsCount: 0,
      totalBalanceMinor: 0,
    };
  }
  try {
    const parsed = JSON.parse(raw) as {
      accounts?: Array<{ openingBalanceMinor?: number; deletedAt?: string | null }>;
      transactions?: Array<{
        deletedAt?: string | null;
        entries?: Array<{ amountMinor?: number }>;
      }>;
      goals?: Array<unknown>;
    };
    const accounts = Array.isArray(parsed.accounts)
      ? parsed.accounts.filter((a) => !a.deletedAt)
      : [];
    const transactions = Array.isArray(parsed.transactions)
      ? parsed.transactions.filter((t) => !t.deletedAt)
      : [];
    const goals = Array.isArray(parsed.goals) ? parsed.goals : [];

    let totalBalanceMinor = accounts.reduce(
      (sum, acc) => sum + (Number(acc.openingBalanceMinor) || 0),
      0,
    );
    for (const t of transactions) {
      if (Array.isArray(t.entries)) {
        for (const e of t.entries) {
          totalBalanceMinor += Number(e.amountMinor) || 0;
        }
      }
    }

    return {
      hasVault: true,
      accountsCount: accounts.length,
      transactionsCount: transactions.length,
      goalsCount: goals.length,
      totalBalanceMinor,
    };
  } catch {
    return {
      hasVault: false,
      accountsCount: 0,
      transactionsCount: 0,
      goalsCount: 0,
      totalBalanceMinor: 0,
    };
  }
}

function loadAuditLog(): RoleAuditEntry[] {
  if (typeof window === 'undefined') return [];
  const raw = window.localStorage.getItem(AUDIT_LOG_STORAGE_KEY);
  if (!raw) {
    return [
      {
        id: 'audit-init-1',
        timestamp: 'Hoy · Sistema RBAC',
        actorEmail: 'system@financeflow.co',
        targetEmail: 'andromixm@gmail.com',
        action: 'role_added',
        roleCode: 'admin',
        summary:
          'Permisos de Super Administrador activos para andromixm@gmail.com y sebasmi085@gmail.com',
      },
    ];
  }
  try {
    return JSON.parse(raw) as RoleAuditEntry[];
  } catch {
    return [];
  }
}

function saveAuditLog(entries: RoleAuditEntry[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(AUDIT_LOG_STORAGE_KEY, JSON.stringify(entries.slice(0, 40)));
}

function getRoleIcon(code: RoleCode) {
  switch (code) {
    case 'admin':
      return ShieldAlert;
    case 'auditor':
      return Eye;
    case 'support':
      return Headphones;
    case 'premium':
      return Crown;
    case 'user':
      return UserCheck;
    default:
      return KeyRound;
  }
}

export function AdminPanelView({
  currentUser,
  onUpdateCurrentUser,
  onWipeCurrentUserVault,
  onExitAdminDashboard,
  onNotify,
}: {
  currentUser: FinanceUser;
  onUpdateCurrentUser: (updated: FinanceUser) => void;
  onWipeCurrentUserVault?: () => void;
  onExitAdminDashboard?: () => void;
  onNotify: (msg: string) => void;
}) {
  // Navegación modular por botones (Cada módulo es una vista limpia e independiente)
  const [activeAdminTab, setActiveAdminTab] = useState<AdminModuleTabId>('overview');

  const [users, setUsers] = useState<FinanceUser[]>(() => {
    const known = loadKnownAccounts();
    const existsCurrent = known.some(
      (u) => u.id === currentUser.id || u.email.toLowerCase() === currentUser.email.toLowerCase(),
    );
    if (!existsCurrent) {
      const merged = [normalizeFinanceUser(currentUser), ...known];
      saveAllKnownAccounts(merged);
      return merged;
    }
    return known;
  });

  // Estado de Roles (5 del sistema + personalizados creados por el Admin) y Matriz de Módulos
  const [customRoles, setCustomRoles] = useState<RoleDefinition[]>(() => loadCustomRoles());
  const [roleModuleMatrix, setRoleModuleMatrix] = useState<Record<string, AppModuleId[]>>(() =>
    loadRoleModuleMatrix(),
  );

  // Estado del Stream SSE en Tiempo Real + Conexión Supabase
  const [sseConnected, setSseConnected] = useState(false);
  const realtimeStatus = useRealtimeStatus();
  useEffect(() => {
    setSseConnected(realtimeStatus === 'live');
  }, [realtimeStatus]);
  const [activeSseClients, setActiveSseClients] = useState(1);
  const [sseEventsFeed, setSseEventsFeed] = useState<LiveSseLogItem[]>([]);
  const [supabaseUrlInput, setSupabaseUrlInput] = useState(
    () => readDynamicSupabaseConfig().url,
  );
  const [supabaseKeyInput, setSupabaseKeyInput] = useState(
    () => readDynamicSupabaseConfig().anonKey,
  );
  const [supabaseLiveStatus, setSupabaseLiveStatus] = useState<'connected' | 'local_sse'>(() =>
    isSupabaseConfigured() ? 'connected' : 'local_sse',
  );

  const [vaultRefreshTick, setVaultRefreshTick] = useState(0);
  const [auditEntries, setAuditEntries] = useState<RoleAuditEntry[]>(() => loadAuditLog());
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleCode | 'all'>('all');
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);

  // Estado para Crear un Nuevo Rol Personalizado y darle acceso a módulos
  const [newRoleCode, setNewRoleCode] = useState('');
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleShortLabel, setNewRoleShortLabel] = useState('');
  const [newRoleDescription, setNewRoleDescription] = useState('');
  const [newRoleColorId, setNewRoleColorId] = useState('purple');
  const [newRoleModules, setNewRoleModules] = useState<AppModuleId[]>([
    'dashboard',
    'quick-entry',
    'transactions',
    'accounts',
    'notifications',
    'wealth-pro',
    'goals',
  ]);

  // Estado para editar un usuario existente
  const [editingUser, setEditingUser] = useState<FinanceUser | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editBudgetCOP, setEditBudgetCOP] = useState('3200000');

  // Estado para confirmación de acciones destructivas
  const [confirmAction, setConfirmAction] = useState<{
    type: 'wipe_vault' | 'delete_user' | 'wipe_all_test_vaults';
    targetUser?: FinanceUser;
  } | null>(null);

  // Estado para crear un nuevo usuario con múltiples roles
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCity, setNewCity] = useState('Bogotá, CO');
  const [newRoles, setNewRoles] = useState<RoleCode[]>(['user']);

  const isSuperAdmin = hasRole(currentUser, 'admin');

  const allRoleDefinitions = useMemo(() => {
    // Re-computar todas las definiciones de roles cuando cambian customRoles o roleModuleMatrix
    void customRoles;
    void roleModuleMatrix;
    return getAllRoleDefinitions();
  }, [customRoles, roleModuleMatrix]);

  // Suscripción Real al Stream Server-Sent Events (`/api/realtime/stream`)
  useEffect(() => {
    // Conexión SSE compartida con la página (una sola por pestaña)
    const unsubs: Array<() => void> = [];

    const pushFeed = (type: string, summary: string) => {
      const hhmmss = new Date().toLocaleTimeString('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setSseEventsFeed((prev) =>
        [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type,
            timestamp: hhmmss,
            summary,
          },
          ...prev,
        ].slice(0, 25),
      );
    };

    unsubs.push(subscribeRealtime('connected', (evt) => {
      setSseConnected(true);
      try {
        const parsed = (evt as unknown) as {
          payload?: {
            activeClients?: number;
            store?: {
              users?: FinanceUser[];
              customRoles?: RoleDefinition[];
              roleModuleMatrix?: Record<string, AppModuleId[]>;
              auditLog?: RoleAuditEntry[];
            };
          };
        };
        if (parsed.payload?.activeClients) {
          setActiveSseClients(parsed.payload.activeClients);
        }
        if (
          Array.isArray(parsed.payload?.store?.users) &&
          parsed.payload.store.users.length > 0
        ) {
          setUsers(parsed.payload.store.users);
          saveAllKnownAccounts(parsed.payload.store.users);
        }
        if (
          Array.isArray(parsed.payload?.store?.customRoles) &&
          parsed.payload.store.customRoles.length > 0
        ) {
          setCustomRoles(parsed.payload.store.customRoles);
          saveCustomRoles(parsed.payload.store.customRoles);
        }
        if (
          parsed.payload?.store?.roleModuleMatrix &&
          Object.keys(parsed.payload.store.roleModuleMatrix).length > 0
        ) {
          setRoleModuleMatrix((prev) => {
            const merged = { ...prev, ...parsed.payload!.store!.roleModuleMatrix };
            saveRoleModuleMatrix(merged);
            return merged;
          });
        }
        pushFeed('connected', 'Canal SSE en Tiempo Real establecido con el servidor');
      } catch {
        // ignore
      }
    }));

    unsubs.push(subscribeRealtime('heartbeat', (evt) => {
      setSseConnected(true);
      try {
        const parsed = (evt as unknown) as {
          payload?: { activeClients?: number };
        };
        if (parsed.payload?.activeClients) {
          setActiveSseClients(parsed.payload.activeClients);
        }
      } catch {
        // ignore
      }
    }));

    unsubs.push(subscribeRealtime('users_updated', (evt) => {
      try {
        const parsed = (evt as unknown) as {
          summary?: string;
          payload?: { users?: FinanceUser[]; activeClients?: number };
        };
        if (Array.isArray(parsed.payload?.users)) {
          setUsers(parsed.payload.users);
          saveAllKnownAccounts(parsed.payload.users);
          const me = parsed.payload.users.find(
            (u) =>
              u.id === currentUser.id ||
              u.email.toLowerCase() === currentUser.email.toLowerCase(),
          );
          if (me) {
            saveActiveUserSession(me);
            onUpdateCurrentUser(me);
          }
        }
        pushFeed('users_updated', parsed.summary || 'Directorio de usuarios actualizado vía SSE');
      } catch {
        // ignore
      }
    }));

    unsubs.push(subscribeRealtime('roles_updated', (evt) => {
      try {
        const parsed = (evt as unknown) as {
          summary?: string;
          payload?: {
            customRoles?: RoleDefinition[];
            roleModuleMatrix?: Record<string, AppModuleId[]>;
          };
        };
        if (Array.isArray(parsed.payload?.customRoles)) {
          setCustomRoles(parsed.payload.customRoles);
          saveCustomRoles(parsed.payload.customRoles);
        }
        if (parsed.payload?.roleModuleMatrix) {
          setRoleModuleMatrix(parsed.payload.roleModuleMatrix);
          saveRoleModuleMatrix(parsed.payload.roleModuleMatrix);
        }
        pushFeed('roles_updated', parsed.summary || 'Catálogo de roles y módulos actualizado vía SSE');
      } catch {
        // ignore
      }
    }));

    unsubs.push(subscribeRealtime('audit_updated', (evt) => {
      try {
        const parsed = (evt as unknown) as {
          summary?: string;
          payload?: { auditLog?: RoleAuditEntry[] };
        };
        if (Array.isArray(parsed.payload?.auditLog)) {
          setAuditEntries(parsed.payload.auditLog);
          saveAuditLog(parsed.payload.auditLog);
        }
        pushFeed('audit_updated', parsed.summary || 'Bitácora RBAC sincronizada vía SSE');
      } catch {
        // ignore
      }
    }));

    unsubs.push(subscribeRealtime('vault_updated', (evt) => {
      try {
        const parsed = (evt as unknown) as {
          summary?: string;
        };
        setVaultRefreshTick((t) => t + 1);
        pushFeed('vault_updated', parsed.summary || 'Bóveda financiera sincronizada vía SSE');
      } catch {
        // ignore
      }
    }));

    return () => unsubs.forEach((unsubscribe) => unsubscribe());
  }, [currentUser.email, currentUser.id]);

  const appendAudit = (entry: Omit<RoleAuditEntry, 'id' | 'timestamp'>) => {
    const now = new Date();
    const hhmm = now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const fullEntry: RoleAuditEntry = {
      ...entry,
      id: crypto.randomUUID(),
      timestamp: `Hoy ${hhmm}`,
    };
    setAuditEntries((prev) => {
      const next = [fullEntry, ...prev].slice(0, 40);
      saveAuditLog(next);
      void publishRealtimeEvent({
        type: 'audit_updated',
        actorEmail: currentUser.email,
        summary: entry.summary,
        payload: { auditLog: next },
      });
      return next;
    });
  };

  const syncUsersRealtime = (nextUsers: FinanceUser[], summary: string) => {
    setUsers(nextUsers);
    saveAllKnownAccounts(nextUsers);
    void publishRealtimeEvent({
      type: 'users_updated',
      actorEmail: currentUser.email,
      summary,
      payload: { users: nextUsers },
    });
  };

  const syncRolesRealtime = (
    nextCustomRoles: RoleDefinition[],
    nextMatrix: Record<string, AppModuleId[]>,
    summary: string,
  ) => {
    setCustomRoles(nextCustomRoles);
    saveCustomRoles(nextCustomRoles);
    setRoleModuleMatrix(nextMatrix);
    saveRoleModuleMatrix(nextMatrix);
    void publishRealtimeEvent({
      type: 'roles_updated',
      actorEmail: currentUser.email,
      summary,
      payload: {
        customRoles: nextCustomRoles,
        roleModuleMatrix: nextMatrix,
      },
    });
  };

  const userVaultMap = useMemo(() => {
    const map = new Map<string, UserVaultStats>();
    for (const u of users) {
      map.set(u.id, readUserVaultStats(u.id));
    }
    return map;
  }, [users, vaultRefreshTick]);

  /**
   * Activa o desactiva un rol en un usuario (1 usuario -> Múltiples roles).
   */
  const handleToggleUserRole = (targetUser: FinanceUser, roleCode: RoleCode) => {
    if (!isSuperAdmin) {
      onNotify('Modo lectura: Solo un usuario con rol Admin puede modificar roles.');
      return;
    }

    const hasTargetRole = targetUser.roles.includes(roleCode);

    if (
      hasTargetRole &&
      roleCode === 'admin' &&
      targetUser.email.toLowerCase() === currentUser.email.toLowerCase()
    ) {
      onNotify('Protección de seguridad: No puedes revocar tu propio rol de Administrador activo.');
      return;
    }

    if (hasTargetRole && targetUser.roles.length <= 1) {
      onNotify('Cada usuario debe tener al menos un rol asignado (ej. Usuario).');
      return;
    }

    const updatedRoles: RoleCode[] = hasTargetRole
      ? targetUser.roles.filter((r) => r !== roleCode)
      : [...targetUser.roles, roleCode];

    const updatedUser: FinanceUser = {
      ...targetUser,
      roles: updatedRoles,
    };

    const nextUsers = users.map((u) =>
      u.id === targetUser.id || u.email.toLowerCase() === targetUser.email.toLowerCase()
        ? updatedUser
        : u,
    );

    const roleName = getRoleDefinition(roleCode).shortLabel;
    const summaryText = `${hasTargetRole ? 'Revocó' : 'Asignó'} el rol [${roleName}] ${
      hasTargetRole ? 'de' : 'a'
    } ${targetUser.fullName}`;

    syncUsersRealtime(nextUsers, summaryText);

    if (
      targetUser.id === currentUser.id ||
      targetUser.email.toLowerCase() === currentUser.email.toLowerCase()
    ) {
      saveActiveUserSession(updatedUser);
      onUpdateCurrentUser(updatedUser);
    }

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: targetUser.email,
      action: hasTargetRole ? 'role_removed' : 'role_added',
      roleCode,
      summary: summaryText,
    });

    onNotify(
      `Rol "${roleName}" ${hasTargetRole ? 'removido de' : 'asignado a'} ${targetUser.fullName} (sincronizado vía SSE).`,
    );
  };

  /**
   * Crea un nuevo Rol Personalizado y configura a qué módulos tiene acceso.
   */
  const handleCreateCustomRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;

    const cleanCode = (newRoleCode.trim() || newRoleName.trim())
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_');

    if (!cleanCode || !newRoleName.trim()) {
      onNotify('Ingresa el nombre y código para el nuevo rol.');
      return;
    }

    if (allRoleDefinitions.some((r) => r.code === cleanCode)) {
      onNotify(`Ya existe un rol con el código "${cleanCode}".`);
      return;
    }

    const colorPreset =
      ROLE_COLOR_PRESETS.find((c) => c.id === newRoleColorId) ?? ROLE_COLOR_PRESETS[0]!;
    const allowedModules: AppModuleId[] =
      newRoleModules.length > 0 ? newRoleModules : ['dashboard'];

    const createdRole: RoleDefinition = {
      code: cleanCode,
      name: newRoleName.trim(),
      shortLabel: newRoleShortLabel.trim() || newRoleName.trim().slice(0, 12),
      description:
        newRoleDescription.trim() ||
        `Rol personalizado con acceso a ${allowedModules.length} módulos del sistema.`,
      badgeBgClass: colorPreset.badgeBgClass,
      badgeTextClass: colorPreset.badgeTextClass,
      badgeBorderClass: colorPreset.badgeBorderClass,
      accentHex: colorPreset.accentHex,
      permissions: allowedModules.map((mId) => {
        const mod = APP_MODULES_CATALOG.find((m) => m.id === mId);
        return `Acceso habilitado a: ${mod?.name ?? mId}`;
      }),
      allowedModules,
      isCustom: true,
    };

    const nextCustom = [...customRoles, createdRole];
    const nextMatrix = {
      ...roleModuleMatrix,
      [cleanCode]: allowedModules,
    };

    const summary = `Creó el nuevo rol [${createdRole.name}] (${cleanCode}) con acceso a ${allowedModules.length} módulos`;
    syncRolesRealtime(nextCustom, nextMatrix, summary);

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: 'system@financeflow.co',
      action: 'role_created',
      roleCode: cleanCode,
      summary,
    });

    setNewRoleCode('');
    setNewRoleName('');
    setNewRoleShortLabel('');
    setNewRoleDescription('');
    onNotify(`¡Rol "${createdRole.name}" creado y transmitido en tiempo real vía SSE!`);
  };

  const handleDeleteCustomRole = (roleCode: string) => {
    if (!isSuperAdmin) return;
    const nextCustom = customRoles.filter((r) => r.code !== roleCode);
    const nextMatrix = { ...roleModuleMatrix };
    delete nextMatrix[roleCode];

    // Quitar ese rol de los usuarios que lo tuvieran
    const nextUsers = users.map((u) => {
      if (!u.roles.includes(roleCode)) return u;
      const filteredRoles = u.roles.filter((r) => r !== roleCode);
      return {
        ...u,
        roles: filteredRoles.length > 0 ? filteredRoles : ['user'],
      };
    });

    syncRolesRealtime(nextCustom, nextMatrix, `Eliminó el rol personalizado [${roleCode}]`);
    syncUsersRealtime(nextUsers, `Actualizó usuarios tras eliminar el rol [${roleCode}]`);
    onNotify(`Rol personalizado "${roleCode}" eliminado.`);
  };

  /**
   * Activa o desactiva el acceso de un Rol a un Módulo específico en tiempo real.
   */
  const handleToggleRoleModuleAccess = (roleCode: string, moduleId: AppModuleId) => {
    if (!isSuperAdmin) {
      onNotify('Solo un Administrador puede modificar la matriz de acceso a módulos.');
      return;
    }

    if (roleCode === 'admin' && moduleId === 'admin') {
      onNotify('El rol Admin siempre conserva acceso al módulo Panel Admin.');
      return;
    }

    const currentAllowed =
      roleModuleMatrix[roleCode] ?? getRoleDefinition(roleCode).allowedModules ?? ['dashboard'];
    const hasAccess = currentAllowed.includes(moduleId);

    const nextAllowed: AppModuleId[] = hasAccess
      ? currentAllowed.filter((m) => m !== moduleId)
      : [...currentAllowed, moduleId];

    const nextMatrix = {
      ...roleModuleMatrix,
      [roleCode]: nextAllowed,
    };

    const modName = APP_MODULES_CATALOG.find((m) => m.id === moduleId)?.shortLabel ?? moduleId;
    const roleLabel = getRoleDefinition(roleCode).shortLabel;
    const summary = `${hasAccess ? 'Revocó' : 'Otorgó'} acceso al módulo [${modName}] para el rol [${roleLabel}]`;

    syncRolesRealtime(customRoles, nextMatrix, summary);

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: `role:${roleCode}`,
      action: 'module_toggled',
      roleCode,
      summary,
    });

    onNotify(`${summary} (transmitido en tiempo real vía SSE).`);
  };

  const handleApplyRolePreset = (
    targetUser: FinanceUser,
    presetRoles: RoleCode[],
    label: string,
  ) => {
    if (!isSuperAdmin) return;
    const isSelf =
      targetUser.id === currentUser.id ||
      targetUser.email.toLowerCase() === currentUser.email.toLowerCase();

    const finalRoles: RoleCode[] =
      isSelf && !presetRoles.includes('admin') ? ['admin', ...presetRoles] : presetRoles;

    const updatedUser: FinanceUser = {
      ...targetUser,
      roles: Array.from(new Set(finalRoles)),
    };

    const nextUsers = users.map((u) =>
      u.id === targetUser.id || u.email.toLowerCase() === targetUser.email.toLowerCase()
        ? updatedUser
        : u,
    );

    const summary = `Aplicó preset "${label}" a ${targetUser.fullName}`;
    syncUsersRealtime(nextUsers, summary);

    if (isSelf) {
      saveActiveUserSession(updatedUser);
      onUpdateCurrentUser(updatedUser);
    }

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: targetUser.email,
      action: 'user_edited',
      summary,
    });

    onNotify(`Preset "${label}" aplicado a ${targetUser.fullName}.`);
  };

  const handleToggleUserStatus = (targetUser: FinanceUser) => {
    if (!isSuperAdmin) return;
    if (targetUser.email.toLowerCase() === currentUser.email.toLowerCase()) {
      onNotify('No puedes suspender tu propia cuenta de administrador.');
      return;
    }

    const nextStatus: 'active' | 'suspended' =
      targetUser.status === 'suspended' ? 'active' : 'suspended';
    const updatedUser: FinanceUser = { ...targetUser, status: nextStatus };

    const nextUsers = users.map((u) => (u.id === targetUser.id ? updatedUser : u));
    const summary = `Cambió el estado de ${targetUser.fullName} a ${
      nextStatus === 'active' ? 'ACTIVO' : 'SUSPENDIDO'
    }`;
    syncUsersRealtime(nextUsers, summary);

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: targetUser.email,
      action: 'status_toggled',
      summary,
    });

    onNotify(
      `Cuenta de ${targetUser.fullName} marcada como ${
        nextStatus === 'active' ? 'Activa' : 'Suspendida'
      }.`,
    );
  };

  const handleOpenEditUser = (targetUser: FinanceUser) => {
    if (!isSuperAdmin) return;
    setEditingUser(targetUser);
    setEditFullName(targetUser.fullName);
    setEditEmail(targetUser.email);
    setEditCity(targetUser.city ?? 'Medellín, CO');
    setEditBudgetCOP(String(targetUser.monthlyBudgetCOP ?? 3200000));
  };

  const handleSaveEditedUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || !editingUser) return;

    const cleanName = editFullName.trim();
    const cleanEmail = editEmail.trim().toLowerCase();
    if (!cleanName || !cleanEmail.includes('@')) {
      onNotify('Ingresa un nombre y correo electrónico válidos.');
      return;
    }

    const parsedBudget = Math.max(
      100000,
      Number(editBudgetCOP.replace(/[^0-9]/g, '')) || 3200000,
    );
    const updatedUser: FinanceUser = {
      ...editingUser,
      fullName: cleanName,
      email: cleanEmail,
      city: editCity.trim() || 'Colombia',
      monthlyBudgetCOP: parsedBudget,
    };

    const nextUsers = users.map((u) => (u.id === editingUser.id ? updatedUser : u));
    const summary = `Editó los datos maestros de ${updatedUser.fullName} (${updatedUser.city})`;
    syncUsersRealtime(nextUsers, summary);

    if (
      editingUser.id === currentUser.id ||
      editingUser.email.toLowerCase() === currentUser.email.toLowerCase()
    ) {
      saveActiveUserSession(updatedUser);
      onUpdateCurrentUser(updatedUser);
    }

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: updatedUser.email,
      action: 'user_edited',
      summary,
    });

    setEditingUser(null);
    onNotify(`Datos de ${updatedUser.fullName} actualizados en tiempo real.`);
  };

  const handleExecuteWipeUserVault = (targetUser: FinanceUser) => {
    if (!isSuperAdmin) return;
    window.localStorage.removeItem(`${USER_VAULT_PREFIX}${targetUser.id}`);

    const isSelf =
      targetUser.id === currentUser.id ||
      targetUser.email.toLowerCase() === currentUser.email.toLowerCase();

    if (isSelf && onWipeCurrentUserVault) {
      onWipeCurrentUserVault();
    }

    setVaultRefreshTick((t) => t + 1);
    setConfirmAction(null);

    const summary = `Purgó y eliminó los datos financieros de ${targetUser.fullName}`;
    void publishRealtimeEvent({
      type: 'vault_updated',
      actorEmail: currentUser.email,
      summary,
      payload: { userId: targetUser.id, vault: null },
    });

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: targetUser.email,
      action: 'vault_wiped',
      summary,
    });

    onNotify(`Datos financieros de ${targetUser.fullName} eliminados.`);
  };

  const handleExecuteDeleteUser = (targetUser: FinanceUser) => {
    if (!isSuperAdmin) return;
    const isSelf =
      targetUser.id === currentUser.id ||
      targetUser.email.toLowerCase() === currentUser.email.toLowerCase();

    if (isSelf) {
      onNotify('Protección: No puedes eliminar tu propia cuenta activa de administrador.');
      setConfirmAction(null);
      return;
    }

    window.localStorage.removeItem(`${USER_VAULT_PREFIX}${targetUser.id}`);

    const nextUsers = users.filter(
      (u) => u.id !== targetUser.id && u.email.toLowerCase() !== targetUser.email.toLowerCase(),
    );
    const summary = `Eliminó definitivamente la cuenta y bóveda de ${targetUser.fullName} (${targetUser.email})`;
    syncUsersRealtime(nextUsers, summary);
    setVaultRefreshTick((t) => t + 1);
    setConfirmAction(null);

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: targetUser.email,
      action: 'user_deleted',
      summary,
    });

    onNotify(`Usuario ${targetUser.fullName} eliminado en tiempo real.`);
  };

  const handleImpersonateUser = (targetUser: FinanceUser) => {
    if (!isSuperAdmin) return;
    if (targetUser.status === 'suspended') {
      onNotify('Reactiva primero la cuenta antes de iniciar sesión como este usuario.');
      return;
    }

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: targetUser.email,
      action: 'system_action',
      summary: `Inició inspección de sesión como ${targetUser.fullName}`,
    });

    saveActiveUserSession(targetUser);
    window.localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(targetUser));
    onUpdateCurrentUser(targetUser);
    onNotify(`Ahora estás viendo FinanceFlow como ${targetUser.fullName}.`);
  };

  const handleSaveSupabaseRealtimeConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    const cleanUrl = supabaseUrlInput.trim();
    const cleanKey = supabaseKeyInput.trim();

    saveDynamicSupabaseConfig({ url: cleanUrl, anonKey: cleanKey });
    setSupabaseLiveStatus(isSupabaseConfigured() ? 'connected' : 'local_sse');

    await publishRealtimeEvent({
      type: 'supabase_config_updated',
      actorEmail: currentUser.email,
      summary: `Actualizó conexión en tiempo real con Supabase (${cleanUrl})`,
      payload: {
        supabaseConfig: {
          url: cleanUrl,
          anonKey: cleanKey,
          connectedAt: new Date().toISOString(),
        },
      },
    });

    onNotify('Conexión Supabase + Stream SSE actualizada en tiempo real.');
  };

  const handleExportMasterBackup = () => {
    if (!isSuperAdmin) return;
    const vaults: Record<string, unknown> = {};
    for (const u of users) {
      const raw = window.localStorage.getItem(`${USER_VAULT_PREFIX}${u.id}`);
      if (raw) {
        try {
          vaults[u.id] = JSON.parse(raw);
        } catch {
          vaults[u.id] = null;
        }
      }
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      exportedBy: currentUser.email,
      systemVersion: 'FinanceFlow V3 Modular Admin + SSE',
      users,
      customRoles,
      roleModuleMatrix,
      auditLog: auditEntries,
      vaults,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `financeflow-admin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);

    onNotify('Respaldo Maestro JSON descargado correctamente.');
  };

  const handleWipeAllTestVaults = () => {
    if (!isSuperAdmin) return;
    let wipedCount = 0;
    for (const u of users) {
      if (u.id !== currentUser.id) {
        if (window.localStorage.getItem(`${USER_VAULT_PREFIX}${u.id}`)) {
          window.localStorage.removeItem(`${USER_VAULT_PREFIX}${u.id}`);
          wipedCount++;
        }
      }
    }
    setVaultRefreshTick((t) => t + 1);
    setConfirmAction(null);

    const summary = `Purgó bóvedas financieras de cuentas secundarias (${wipedCount} limpiadas)`;
    void publishRealtimeEvent({
      type: 'vault_updated',
      actorEmail: currentUser.email,
      summary,
      payload: { wipedCount },
    });

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: 'system@financeflow.co',
      action: 'vault_wiped',
      summary,
    });

    onNotify(`Bóvedas secundarias purgadas (${wipedCount} limpiadas).`);
  };

  const handleCreateUserWithRoles = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;

    const cleanName = newFullName.trim();
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
      onNotify('Ingresa un nombre y correo electrónico válidos.');
      return;
    }

    const rolesToAssign: RoleCode[] = newRoles.length > 0 ? newRoles : ['user'];
    const idSlug = cleanEmail.replace(/[^a-z0-9]/g, '-');

    const createdUser: FinanceUser = {
      id: `google-${idSlug}`,
      email: cleanEmail,
      fullName: cleanName,
      city: newCity.trim() || 'Bogotá, CO',
      provider: 'google',
      isCloudSynced: true,
      roles: rolesToAssign,
      status: 'active',
      createdAt: '2026-10-24',
    };

    const filtered = users.filter((u) => u.email.toLowerCase() !== cleanEmail);
    const nextUsers = [createdUser, ...filtered];
    const summary = `Registró a ${createdUser.fullName} con roles: ${rolesToAssign
      .map((r) => getRoleDefinition(r).shortLabel)
      .join(', ')}`;

    syncUsersRealtime(nextUsers, summary);

    appendAudit({
      actorEmail: currentUser.email,
      targetEmail: createdUser.email,
      action: 'user_created',
      summary,
    });

    setNewFullName('');
    setNewEmail('');
    setNewCity('Bogotá, CO');
    setNewRoles(['user']);
    setShowCreateUserModal(false);
    onNotify(`Usuario ${createdUser.fullName} creado y transmitido vía SSE.`);
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesRole = roleFilter === 'all' || u.roles.includes(roleFilter);
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roles.some((r) => r.toLowerCase().includes(q));
      return matchesRole && matchesQuery;
    });
  }, [users, roleFilter, searchQuery]);

  const totalUsers = users.length;
  const premiumUsersCount = users.filter((u) => u.roles.includes('premium')).length;
  const activeUsersCount = users.filter((u) => u.status !== 'suspended').length;
  const adminUsersCount = users.filter((u) => u.roles.includes('admin')).length;

  const roleDistributionBars = useMemo(() => {
    return allRoleDefinitions.map((def) => {
      const count = users.filter((u) => u.roles.includes(def.code)).length;
      return {
        label: `${def.shortLabel} (${count})`,
        amountMinor: Math.max(1, count * 100),
        colorHex: def.accentHex,
      };
    });
  }, [users, allRoleDefinitions]);

  const adminNavButtons: Array<{
    id: AdminModuleTabId;
    label: string;
    subtitle: string;
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'overview',
      label: 'Centro de Mando',
      subtitle: 'Resumen y lanzador de módulos',
      badge: 'Vista 1',
      icon: LayoutGrid,
    },
    {
      id: 'users',
      label: 'Gestión de Usuarios',
      subtitle: 'Crear, editar, bóvedas y borrar datos',
      badge: `${users.length} cuentas`,
      icon: Users,
    },
    {
      id: 'roles',
      label: 'Gestión y Crear Roles',
      subtitle: 'Crear nuevos roles personalizados',
      badge: `${allRoleDefinitions.length} roles`,
      icon: Shield,
    },
    {
      id: 'modules',
      label: 'Acceso a Módulos',
      subtitle: 'Permisos por rol en cada módulo',
      badge: `${APP_MODULES_CATALOG.length} módulos`,
      icon: Sliders,
    },
    {
      id: 'realtime',
      label: 'Supabase & Stream SSE',
      subtitle: 'Sincronización en tiempo real y auditoría',
      badge: sseConnected ? 'SSE Activo' : 'Reconectando',
      icon: Radio,
    },
  ];

  return (
    <div className="space-y-6 animate-apple-view">
      {/* =====================================================================
          CABECERA AURORA PRISM DEL DASHBOARD DE ADMINISTRACIÓN + ESTADO SSE/SUPABASE
      ====================================================================== */}
      <div className="rounded-3xl p-5 sm:p-6 ff-hero-admin space-y-5">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {onExitAdminDashboard && (
              <button
                type="button"
                onClick={onExitAdminDashboard}
                className="spring-interactive min-h-[44px] px-4 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-xs font-bold text-white flex items-center gap-1.5 border border-white/25"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Volver a Wallet</span>
              </button>
            )}
            <div className="h-11 w-11 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center text-white shadow-lg shrink-0">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-white/80">
                  Admin Dashboard · Supabase MCP
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                    sseConnected
                      ? 'bg-emerald-400/20 text-emerald-100 border-emerald-300/35'
                      : 'bg-amber-400/20 text-amber-100 border-amber-300/35'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      sseConnected ? 'bg-emerald-300 animate-pulse' : 'bg-amber-300'
                    }`}
                  />
                  {sseConnected
                    ? `SSE + Supabase Activo (${activeSseClients} sesión)`
                    : 'Conectando SSE...'}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white mt-0.5">
                Consola Modular de Administración
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/admin"
              className="spring-interactive min-h-[44px] px-4 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-xs font-bold text-white flex items-center gap-1.5"
            >
              <Server className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>Ruta /admin</span>
            </a>
          </div>
        </div>

        {/* BARRA DE BOTONES DE NAVEGACIÓN ENTRE MÓDULOS DEL ADMIN DASHBOARD */}
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-3 border-t border-white/15">
          {adminNavButtons.map((btn) => {
            const Icon = btn.icon;
            const active = activeAdminTab === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setActiveAdminTab(btn.id)}
                className={`spring-interactive p-3.5 rounded-2xl text-left transition-all border flex flex-col justify-between gap-2 ${
                  active
                    ? 'bg-white text-indigo-950 border-white shadow-lg'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/20 backdrop-blur-md'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`h-8 w-8 rounded-xl flex items-center justify-center ${
                      active
                        ? 'bg-brand-red text-white shadow-sm'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                      active
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-black/25 text-white/90'
                    }`}
                  >
                    {btn.badge}
                  </span>
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-bold leading-tight">{btn.label}</p>
                  <p
                    className={`text-[10px] mt-0.5 line-clamp-1 ${
                      active ? 'text-indigo-700/80' : 'text-white/75'
                    }`}
                  >
                    {btn.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          MÓDULO 1: CENTRO DE MANDO (TARJETAS DE NAVEGACIÓN + KPIS EN VIVO)
      ====================================================================== */}
      {activeAdminTab === 'overview' && (
        <div className="space-y-6 animate-apple-view">
          {/* 4 Tarjetas Bento Cromáticas de Módulos del Admin */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => setActiveAdminTab('users')}
              className="spring-interactive ff-tile-coral ff-bento-hover rounded-[28px] p-5 text-left flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between">
                <div className="h-11 w-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-md">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="text-3xl font-mono font-black text-rose-700 dark:text-rose-300">
                  {totalUsers}
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-slate-950 dark:text-white">
                  Gestión de Usuarios →
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Crear cuentas, editar perfiles, vaciar bóvedas, suspender o eliminar usuarios.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveAdminTab('roles')}
              className="spring-interactive ff-tile-violet ff-bento-hover rounded-[28px] p-5 text-left flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between">
                <div className="h-11 w-11 rounded-2xl bg-violet-600 text-white flex items-center justify-center shadow-md">
                  <Shield className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="text-3xl font-mono font-black text-violet-700 dark:text-violet-300">
                  {allRoleDefinitions.length}
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-slate-950 dark:text-white">
                  Roles y Perfiles →
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Crea roles personalizados (Contador, Tesorero, VIP) y define su color e insignias.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveAdminTab('modules')}
              className="spring-interactive ff-tile-amber ff-bento-hover rounded-[28px] p-5 text-left flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between">
                <div className="h-11 w-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-md">
                  <Sliders className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="text-3xl font-mono font-black text-amber-700 dark:text-amber-300">
                  {APP_MODULES_CATALOG.length}
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-slate-950 dark:text-white">
                  Permisos de Módulos →
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Matriz interactiva para activar o quitar el acceso de cada rol en vivo.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveAdminTab('realtime')}
              className="spring-interactive ff-tile-emerald ff-bento-hover rounded-[28px] p-5 text-left flex flex-col justify-between gap-4"
            >
              <div className="flex items-center justify-between">
                <div className="h-11 w-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md">
                  <Radio className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
                  En vivo
                </span>
              </div>
              <div>
                <h3 className="text-base font-black text-slate-950 dark:text-white">
                  Supabase &amp; SSE →
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Monitor SSE en tiempo real, conexión Supabase, bitácora RBAC y backups.
                </p>
              </div>
            </button>
          </section>

          {/* Resumen Ejecutivo Visual: Distribución de Roles + Anillos de Gobernanza */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-[32px] bg-rose-card p-6 shadow-sm border border-black/[0.05] dark:border-white/[0.08] space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-red-600 dark:text-red-400">
                    Métricas en Tiempo Real (SSE)
                  </span>
                  <h2 className="text-lg font-black text-slate-950 dark:text-white">
                    Distribución de Usuarios por Rol
                  </h2>
                </div>
                <span className="text-xs font-bold text-slate-400">
                  {allRoleDefinitions.length} roles configurados
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e]">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Usuarios</p>
                  <p className="text-2xl font-black text-slate-950 dark:text-white mt-0.5">
                    {totalUsers}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e]">
                  <p className="text-[10px] font-bold uppercase text-slate-400">VIP Premium</p>
                  <p className="text-2xl font-black text-zinc-600 dark:text-zinc-400 mt-0.5">
                    {premiumUsersCount}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e]">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Admins</p>
                  <p className="text-2xl font-black text-red-600 dark:text-red-400 mt-0.5">
                    {adminUsersCount}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e]">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Roles Creados</p>
                  <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {allRoleDefinitions.length}
                  </p>
                </div>
              </div>

              <AppleCardSpendingBars items={roleDistributionBars} />
            </div>

            <div className="lg:col-span-5 rounded-[32px] bg-rose-card p-6 shadow-sm border border-black/[0.05] dark:border-white/[0.08] flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-red-600 dark:text-red-400">
                    Salud del Sistema
                  </span>
                  <h3 className="text-lg font-black text-slate-950 dark:text-white">
                    Estado Tiempo Real
                  </h3>
                </div>
                <Wifi className="h-5 w-5 text-emerald-500" />
              </div>

              <div className="flex items-center gap-4">
                <AppleActivityRings
                  availableRatio={totalUsers > 0 ? activeUsersCount / totalUsers : 1}
                  expenseRatio={totalUsers > 0 ? premiumUsersCount / totalUsers : 0.7}
                  gmfRatio={sseConnected ? 1 : 0.5}
                />
                <div className="space-y-2.5 flex-1">
                  <div>
                    <p className="text-xs font-bold text-[#34c759]">Cuentas Activas</p>
                    <p className="text-xs font-black text-slate-900 dark:text-white">
                      {activeUsersCount} de {totalUsers} usuarios
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#ff2d55]">Miembros VIP Pro</p>
                    <p className="text-xs font-black text-slate-900 dark:text-white">
                      {premiumUsersCount} con acceso Pro
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#00c7be]">Canal SSE + Supabase</p>
                    <p className="text-xs font-black text-slate-900 dark:text-white">
                      {sseConnected ? 'Streaming en vivo (< 5ms)' : 'Reconectando...'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          MÓDULO 2: GESTIÓN DE USUARIOS (VISTA DEDICADA)
      ====================================================================== */}
      {activeAdminTab === 'users' && (
        <section className="rounded-[32px] bg-rose-card p-6 sm:p-7 shadow-sm border border-black/[0.05] dark:border-white/[0.08] space-y-5 animate-apple-view">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold text-red-600 dark:text-red-400">
                Módulo Independiente · Gestión de Usuarios y Bóvedas
              </span>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-950 dark:text-white flex items-center gap-2 mt-0.5">
                <Users className="h-5 w-5 text-red-500" />
                Directorio de Usuarios ({users.length})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Cada cambio de rol, edición de perfil, vaciado de datos o eliminación se sincroniza en tiempo real vía SSE.
              </p>
            </div>

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setShowCreateUserModal(true)}
                className="spring-interactive min-h-[42px] px-4 py-2 rounded-full bg-brand-red text-white text-xs font-extrabold shadow-brand-red flex items-center gap-1.5"
              >
                <UserPlus className="h-4 w-4" />
                <span>Crear Nuevo Usuario</span>
              </button>
            )}
          </div>

          {/* Buscador y Filtros por Rol (incluyendo Roles Personalizados) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar usuario por nombre, correo o rol..."
                className="w-full pl-9 pr-3.5 py-2 rounded-full bg-[#f6f6f8] dark:bg-[#1a1a1e] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setRoleFilter('all')}
                className={`spring-interactive px-3 py-1.5 rounded-full text-xs font-bold ${
                  roleFilter === 'all'
                    ? 'bg-brand-red text-white shadow-brand-red'
                    : 'bg-[#f6f6f8] dark:bg-[#1a1a1e] text-slate-600 dark:text-slate-300'
                }`}
              >
                Todos ({users.length})
              </button>
              {allRoleDefinitions.map((def) => {
                const isSelected = roleFilter === def.code;
                return (
                  <button
                    key={def.code}
                    type="button"
                    onClick={() => setRoleFilter(def.code)}
                    className={`spring-interactive px-3 py-1.5 rounded-full text-xs font-bold ${
                      isSelected
                        ? 'bg-brand-red text-white shadow-brand-red'
                        : 'bg-[#f6f6f8] dark:bg-[#1a1a1e] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {def.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tarjetas de Usuarios */}
          <div className="space-y-4">
            {filteredUsers.map((u) => {
              const isSelf =
                u.id === currentUser.id ||
                u.email.toLowerCase() === currentUser.email.toLowerCase();
              const isSuspended = u.status === 'suspended';
              const vaultStats = userVaultMap.get(u.id);
              const isUserPremium = u.roles.includes('premium');

              return (
                <div
                  key={u.id}
                  className={`rounded-[28px] p-5 bg-[#f7f7f9] dark:bg-[#232328]/90 border transition-all duration-300 space-y-4 ${
                    isSuspended
                      ? 'border-red-500/35 opacity-75'
                      : isSelf
                        ? 'border-red-500/40'
                        : 'border-black/[0.05] dark:border-white/[0.07]'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {u.avatarUrl ? (
                        <img
                          src={u.avatarUrl}
                          alt={u.fullName}
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 rounded-2xl object-cover shrink-0 shadow-sm"
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-2xl bg-brand-red text-white font-black text-base flex items-center justify-center shrink-0 shadow-brand-red">
                          {u.fullName.charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm sm:text-base font-black text-slate-950 dark:text-white truncate">
                            {u.fullName}
                          </p>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-full bg-brand-red text-white text-[10px] font-extrabold">
                              Tú (Sesión activa)
                            </span>
                          )}
                          {isUserPremium ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-500/15 text-zinc-600 dark:text-zinc-300 border border-zinc-500/30 text-[10px] font-extrabold">
                              <Crown className="h-3 w-3" />
                              VIP PRO
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-500/15 text-slate-600 dark:text-slate-400 text-[10px] font-bold">
                              Plan Básico
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                              isSuspended
                                ? 'bg-red-500/20 text-red-500'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {isSuspended ? 'Suspendido' : 'Activo'}
                          </span>
                        </div>

                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {u.email} · {u.city ?? 'Colombia'}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px]">
                          {vaultStats?.hasVault || isSelf ? (
                            <>
                              <span className="px-2 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] font-bold text-slate-700 dark:text-slate-300">
                                {vaultStats?.accountsCount ?? 4} cuentas
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] font-bold text-slate-700 dark:text-slate-300">
                                {vaultStats?.transactionsCount ?? 0} movs
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] font-bold text-slate-700 dark:text-slate-300">
                                {vaultStats?.goalsCount ?? 1} metas
                              </span>
                              {vaultStats?.hasVault && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold">
                                  Liquidez: {formatCOP(vaultStats.totalBalanceMinor)}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400 italic">
                              Bóveda limpia (sin movimientos registrados)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isSuperAdmin && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditUser(u)}
                          className="spring-interactive px-3 py-1.5 rounded-full bg-white dark:bg-black/30 hover:bg-red-500/10 text-slate-700 dark:text-slate-200 border border-black/[0.06] dark:border-white/[0.08] text-xs font-bold flex items-center gap-1.5"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-red-500" />
                          <span>Editar</span>
                        </button>

                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleImpersonateUser(u)}
                            className="spring-interactive px-3 py-1.5 rounded-full bg-white dark:bg-black/30 hover:bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25 text-xs font-bold flex items-center gap-1.5"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                            <span>Ver como usuario</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setConfirmAction({ type: 'wipe_vault', targetUser: u })}
                          className="spring-interactive px-3 py-1.5 rounded-full bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/25 text-xs font-extrabold flex items-center gap-1.5"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Vaciar Datos</span>
                        </button>

                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(u)}
                            className="spring-interactive px-3 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-red-500/15 hover:text-red-500 text-xs font-bold text-slate-600 dark:text-slate-300"
                          >
                            {isSuspended ? 'Reactivar' : 'Suspender'}
                          </button>
                        )}

                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: 'delete_user', targetUser: u })}
                            className="spring-interactive px-3 py-1.5 rounded-full bg-red-500/15 hover:bg-red-600 hover:text-white text-red-600 dark:text-red-400 border border-red-500/30 text-xs font-extrabold flex items-center gap-1.5"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>Eliminar</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Píldoras de todos los roles disponibles (5 base + roles personalizados creados) */}
                  <div className="pt-3 border-t border-black/[0.05] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-400 mr-1">
                        Roles asignados:
                      </span>
                      {allRoleDefinitions.map((def) => {
                        const active = u.roles.includes(def.code);
                        const RoleIcon = getRoleIcon(def.code);

                        return (
                          <button
                            key={def.code}
                            type="button"
                            onClick={() => handleToggleUserRole(u, def.code)}
                            title={`${active ? 'Quitar' : 'Asignar'} rol ${def.name}`}
                            className={`spring-interactive min-h-[34px] px-3 py-1 rounded-full text-xs font-extrabold border flex items-center gap-1.5 transition-all ${
                              active
                                ? `${def.badgeBgClass} ${def.badgeTextClass} ${def.badgeBorderClass} shadow-sm scale-[1.02]`
                                : 'bg-white/60 dark:bg-black/25 text-slate-400 dark:text-slate-500 border-black/[0.06] dark:border-white/[0.07] hover:text-slate-700 dark:hover:text-slate-300'
                            }`}
                          >
                            <RoleIcon className="h-3.5 w-3.5 shrink-0" />
                            <span>{def.shortLabel}</span>
                            {active ? (
                              <Check className="h-3 w-3 stroke-[3] shrink-0" />
                            ) : (
                              <Plus className="h-3 w-3 opacity-60 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {isSuperAdmin && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyRolePreset(u, ['user', 'premium'], 'Plan VIP Premium')
                          }
                          className="spring-interactive px-2.5 py-1 rounded-lg bg-zinc-500/10 hover:bg-zinc-500/20 text-zinc-600 dark:text-zinc-300 font-extrabold"
                        >
                          Dar VIP Pro
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyRolePreset(u, ['user'], 'Plan Básico (Sin Pro)')
                          }
                          className="spring-interactive px-2.5 py-1 rounded-lg bg-slate-500/10 hover:bg-slate-500/20 text-slate-600 dark:text-slate-300 font-bold"
                        >
                          Solo Básico
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyRolePreset(
                              u,
                              ['admin', 'auditor', 'premium', 'user'],
                              'Super Admin Total',
                            )
                          }
                          className="spring-interactive px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-extrabold"
                        >
                          Hacer Admin
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================================
          MÓDULO 3: GESTIÓN Y CREACIÓN DE ROLES PERSONALIZADOS (VISTA DEDICADA)
      ====================================================================== */}
      {activeAdminTab === 'roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-apple-view">
          {/* Columna Izquierda: Formulario para Crear un Nuevo Rol y elegir sus Módulos (5 cols) */}
          <section className="lg:col-span-5 rounded-[32px] bg-rose-card p-6 shadow-sm border border-black/[0.05] dark:border-white/[0.08] space-y-4 h-fit">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-brand-red text-white flex items-center justify-center shadow-brand-red">
                <Plus className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold text-red-600 dark:text-red-400">
                  Creador Dinámico de Roles RBAC
                </span>
                <h2 className="text-lg font-black text-slate-950 dark:text-white">
                  Crear Nuevo Rol Personalizado
                </h2>
              </div>
            </div>

            <form onSubmit={handleCreateCustomRole} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Nombre del Rol
                  </label>
                  <input
                    type="text"
                    required
                    value={newRoleName}
                    onChange={(e) => {
                      setNewRoleName(e.target.value);
                      if (!newRoleShortLabel) {
                        setNewRoleShortLabel(e.target.value.slice(0, 12));
                      }
                    }}
                    placeholder="Ej: Contador Externo"
                    className="w-full rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Código único (ID)
                  </label>
                  <input
                    type="text"
                    value={newRoleCode}
                    onChange={(e) => setNewRoleCode(e.target.value)}
                    placeholder="Ej: contador_pro"
                    className="w-full rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e] px-3.5 py-2.5 text-xs sm:text-sm font-mono font-bold text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                  Descripción y propósito del rol
                </label>
                <input
                  type="text"
                  value={newRoleDescription}
                  onChange={(e) => setNewRoleDescription(e.target.value)}
                  placeholder="Ej: Acceso a reportes tributarios 4x1000, importación CSV y metas."
                  className="w-full rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e] px-3.5 py-2.5 text-xs font-semibold text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  Color de insignia del rol
                </label>
                <div className="flex flex-wrap gap-2">
                  {ROLE_COLOR_PRESETS.map((c) => {
                    const selected = newRoleColorId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setNewRoleColorId(c.id)}
                        className={`spring-interactive px-3 py-1.5 rounded-full text-xs font-extrabold border flex items-center gap-1.5 ${
                          selected
                            ? `${c.badgeBgClass} ${c.badgeTextClass} ${c.badgeBorderClass} ring-2 ring-red-500/40`
                            : 'bg-[#f6f6f8] dark:bg-[#1a1a1e] text-slate-500 border-transparent'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: c.accentHex }}
                        />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  Módulos a los que tendrá acceso este rol ({newRoleModules.length} seleccionados)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                  {APP_MODULES_CATALOG.map((mod) => {
                    const checked = newRoleModules.includes(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => {
                          setNewRoleModules((prev) =>
                            prev.includes(mod.id)
                              ? prev.filter((m) => m !== mod.id)
                              : [...prev, mod.id],
                          );
                        }}
                        className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 text-xs font-bold transition ${
                          checked
                            ? 'bg-red-500/10 border-red-500/35 text-red-600 dark:text-red-400'
                            : 'bg-[#f6f6f8] dark:bg-[#1a1a1e] border-transparent text-slate-500'
                        }`}
                      >
                        <span className="truncate">{mod.shortLabel}</span>
                        {checked ? (
                          <Check className="h-3.5 w-3.5 shrink-0 stroke-[3]" />
                        ) : (
                          <Plus className="h-3.5 w-3.5 shrink-0 opacity-40" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={!isSuperAdmin}
                className="spring-interactive w-full min-h-[44px] rounded-2xl bg-brand-red text-white text-xs sm:text-sm font-black shadow-brand-red disabled:opacity-50"
              >
                Crear Rol y Publicar vía SSE
              </button>
            </form>
          </section>

          {/* Columna Derecha: Catálogo Completo de Roles (Base + Personalizados) (7 cols) */}
          <section className="lg:col-span-7 rounded-[32px] bg-rose-card p-6 shadow-sm border border-black/[0.05] dark:border-white/[0.08] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-950 dark:text-white">
                  Catálogo de Roles Activos ({allRoleDefinitions.length})
                </h3>
                <p className="text-xs text-slate-400">
                  Todos los roles pueden asignarse a cualquier usuario desde la pestaña Gestión de Usuarios.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveAdminTab('modules')}
                className="spring-interactive px-3.5 py-1.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-extrabold"
              >
                Editar Matriz de Módulos →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {allRoleDefinitions.map((def) => {
                const RoleIcon = getRoleIcon(def.code);
                const count = users.filter((u) => u.roles.includes(def.code)).length;
                const allowedMods =
                  roleModuleMatrix[def.code] ?? def.allowedModules ?? [];

                return (
                  <div
                    key={def.code}
                    className="p-4 rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e] border border-black/[0.04] dark:border-white/[0.06] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border ${def.badgeBgClass} ${def.badgeTextClass} ${def.badgeBorderClass}`}
                        >
                          <RoleIcon className="h-3.5 w-3.5" />
                          {def.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-black text-slate-500">
                            {count} {count === 1 ? 'usuario' : 'usuarios'}
                          </span>
                          {def.isCustom && isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomRole(def.code)}
                              className="p-1 rounded-lg hover:bg-red-500/20 text-red-500"
                              title="Eliminar rol personalizado"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {def.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
                      <p className="text-[10px] font-extrabold text-slate-400 mb-1.5">
                        Módulos habilitados ({allowedMods.length}):
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {allowedMods.map((mId) => {
                          const mod = APP_MODULES_CATALOG.find((m) => m.id === mId);
                          return (
                            <span
                              key={mId}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-black/30 text-[10px] font-bold text-slate-700 dark:text-slate-300"
                            >
                              {mod?.shortLabel ?? mId}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          MÓDULO 4: MATRIZ INTERACTIVA DE ACCESO A MÓDULOS POR ROL
      ====================================================================== */}
      {activeAdminTab === 'modules' && (
        <section className="rounded-[32px] bg-rose-card p-6 sm:p-7 shadow-sm border border-black/[0.05] dark:border-white/[0.08] space-y-5 animate-apple-view">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold text-red-600 dark:text-red-400">
                Control Granular de Permisos · Tiempo Real SSE
              </span>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-950 dark:text-white mt-0.5">
                Matriz de Acceso a Módulos por Rol (`Rol × Módulo`)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Haz clic en cualquier celda para otorgar o revocar el acceso de un rol a ese módulo de FinanceFlow. Los cambios se aplican al instante vía SSE.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-black/[0.06] dark:border-white/[0.08]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f6f6f8] dark:bg-[#1a1a1e] text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="p-3.5 font-black">Módulo de FinanceFlow</th>
                  <th className="p-3.5 font-bold">Categoría</th>
                  {allRoleDefinitions.map((role) => (
                    <th key={role.code} className="p-3.5 text-center font-black">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] border ${role.badgeBgClass} ${role.badgeTextClass} ${role.badgeBorderClass}`}
                      >
                        {role.shortLabel}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
                {APP_MODULES_CATALOG.map((mod) => (
                  <tr
                    key={mod.id}
                    className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                  >
                    <td className="p-3.5">
                      <p className="font-extrabold text-slate-900 dark:text-white">
                        {mod.name}
                      </p>
                      <p className="text-[11px] text-slate-400">{mod.description}</p>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          mod.category === 'pro'
                            ? 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300'
                            : mod.category === 'governance'
                              ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {mod.category}
                      </span>
                    </td>
                    {allRoleDefinitions.map((role) => {
                      const allowedList =
                        roleModuleMatrix[role.code] ?? role.allowedModules ?? [];
                      const enabled = allowedList.includes(mod.id);
                      return (
                        <td key={role.code} className="p-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleRoleModuleAccess(role.code, mod.id)}
                            aria-pressed={enabled}
                            aria-label={`${enabled ? 'Quitar' : 'Dar'} acceso a ${mod.shortLabel} para ${role.name}`}
                            className={`spring-interactive h-11 w-11 rounded-xl mx-auto flex items-center justify-center transition ${
                              enabled
                                ? 'bg-brand-red text-white shadow-brand-red'
                                : 'bg-[#f6f6f8] dark:bg-[#1a1a1e] text-slate-500 hover:text-slate-800 dark:text-slate-400'
                            }`}
                            title={`${enabled ? 'Quitar' : 'Dar'} acceso a ${mod.shortLabel} para ${role.name}`}
                          >
                            {enabled ? (
                              <Check className="h-4 w-4 stroke-[3]" />
                            ) : (
                              <Plus className="h-3.5 w-3.5 opacity-40" />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* =====================================================================
          MÓDULO 5: SUPABASE EN TIEMPO REAL, MONITOR SSE Y BITÁCORA RBAC
      ====================================================================== */}
      {activeAdminTab === 'realtime' && (
        <div className="space-y-6 animate-apple-view">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Columna Izquierda: Configuración de Conexión Real con Supabase (6 cols) */}
            <section className="lg:col-span-6 rounded-[32px] bg-rose-card p-6 shadow-sm border border-black/[0.05] dark:border-white/[0.08] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                    <Database className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
                      Persistencia &amp; Broadcast Realtime
                    </span>
                    <h2 className="text-lg font-black text-slate-950 dark:text-white">
                      Conexión con Proyecto Supabase Real
                    </h2>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                    supabaseLiveStatus === 'connected'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {supabaseLiveStatus === 'connected'
                    ? 'Supabase Cloud Conectado'
                    : 'SSE Servidor Activo'}
                </span>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Todas las actualizaciones se transmiten en tiempo real mediante{' '}
                <strong>Server-Sent Events (`/api/realtime/stream`)</strong> y se replican al canal{' '}
                <code>financeflow_realtime_bus</code> de tu instancia de Supabase.
              </p>

              <form onSubmit={handleSaveSupabaseRealtimeConfig} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Supabase Project URL (`NEXT_PUBLIC_SUPABASE_URL`)
                  </label>
                  <input
                    type="url"
                    required
                    value={supabaseUrlInput}
                    onChange={(e) => setSupabaseUrlInput(e.target.value)}
                    placeholder="https://tu-proyecto.supabase.co"
                    className="w-full rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e] px-4 py-2.5 text-xs font-mono font-bold text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                    Supabase Public Anon Key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
                  </label>
                  <input
                    type="text"
                    required
                    value={supabaseKeyInput}
                    onChange={(e) => setSupabaseKeyInput(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="w-full rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e] px-4 py-2.5 text-xs font-mono font-bold text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    className="spring-interactive px-4 py-2.5 rounded-2xl bg-brand-red text-white text-xs font-extrabold shadow-brand-red flex items-center gap-1.5"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Guardar y Sincronizar con Supabase</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void publishRealtimeEvent({
                        type: 'users_updated',
                        actorEmail: currentUser.email,
                        summary: `Ping de sincronización SSE en vivo disparado por ${currentUser.fullName}`,
                        payload: { users },
                      });
                      onNotify('Evento SSE en tiempo real transmitido a todos los clientes.');
                    }}
                    className="spring-interactive px-4 py-2.5 rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e] text-xs font-extrabold text-slate-800 dark:text-white"
                  >
                    Probar Push SSE en Vivo
                  </button>
                </div>
              </form>

              {/* Conexión MCP Server de Supabase */}
              <div className="p-3.5 rounded-2xl bg-[#f7f7f9] dark:bg-[#1a1a1e] border border-emerald-500/25 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Server className="h-3.5 w-3.5 text-emerald-500" />
                    Supabase MCP Server Activo (`mcp_config.json` &amp; `.mcp.json`)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[9px] font-extrabold">
                    MCP Conectado
                  </span>
                </div>
                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 break-all">
                  https://mcp.supabase.com/mcp?features=docs%2Caccount%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching
                </p>
                <div className="flex flex-wrap gap-1">
                  {[
                    'docs',
                    'account',
                    'database',
                    'debugging',
                    'development',
                    'functions',
                    'branching',
                  ].map((feat) => (
                    <span
                      key={feat}
                      className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold"
                    >
                      {feat}
                    </span>
                  ))}
                </div>
              </div>

              {/* Botones de Backup Maestro y Purgado de Bóvedas */}
              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={handleExportMasterBackup}
                  className="spring-interactive p-3 rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e] text-left flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-white"
                >
                  <Download className="h-4 w-4 text-red-500 shrink-0" />
                  <span>Exportar Backup JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction({ type: 'wipe_all_test_vaults' })}
                  className="spring-interactive p-3 rounded-2xl bg-red-500/10 text-left flex items-center gap-2 text-xs font-extrabold text-red-600 dark:text-red-400"
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                  <span>Purgar Bóvedas Secundarias</span>
                </button>
              </div>
            </section>

            {/* Columna Derecha: Consola de Eventos SSE en Tiempo Real + Bitácora RBAC (6 cols) */}
            <section className="lg:col-span-6 rounded-[32px] bg-rose-card p-6 shadow-sm border border-black/[0.05] dark:border-white/[0.08] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-black text-slate-950 dark:text-white flex items-center gap-2">
                    <Radio className="h-4 w-4 text-red-500 animate-pulse" />
                    Stream SSE en Vivo (`/api/realtime/stream`)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Eventos recibidos en tiempo real sin recargar la página
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold">
                  {sseEventsFeed.length} eventos
                </span>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto p-3 rounded-2xl bg-[#141417] text-emerald-300 font-mono text-[11px] border border-white/10">
                {sseEventsFeed.length === 0 ? (
                  <p className="text-zinc-500">Esperando eventos del stream SSE...</p>
                ) : (
                  sseEventsFeed.map((ev) => (
                    <div key={ev.id} className="flex items-start gap-2">
                      <span className="text-zinc-500 shrink-0">[{ev.timestamp}]</span>
                      <span className="text-red-400 font-bold shrink-0">{ev.type}:</span>
                      <span className="text-emerald-300">{ev.summary}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.07] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-red-500" />
                    Bitácora de Auditoría RBAC ({auditEntries.length})
                  </span>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {auditEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-2xl bg-[#f6f6f8] dark:bg-[#1a1a1e] text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                        <span>{entry.timestamp}</span>
                        <span className="text-red-500">{entry.actorEmail}</span>
                      </div>
                      <p className="font-bold text-slate-900 dark:text-white">{entry.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Modal para Editar Usuario Existente */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-edit-user-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingUser(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xl px-4 py-6"
        >
          <div className="animate-apple-view w-full max-w-md rounded-[32px] bg-rose-card border border-rose-subtle shadow-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-brand-red text-white flex items-center justify-center shadow-brand-red">
                <Edit3 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="admin-edit-user-title" className="text-lg font-black text-zinc-900 dark:text-white">
                  Editar Perfil de Usuario
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Modificando cuenta de {editingUser.fullName}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveEditedUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                    Ciudad
                  </label>
                  <input
                    type="text"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                    Presupuesto Mensual (COP)
                  </label>
                  <input
                    type="text"
                    value={editBudgetCOP}
                    onChange={(e) => setEditBudgetCOP(e.target.value)}
                    className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="flex-1 py-2.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold text-zinc-600 dark:text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="spring-interactive flex-1 py-2.5 rounded-2xl bg-brand-red text-white text-xs font-extrabold shadow-brand-red"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Confirmación para Eliminar Datos o Eliminar Usuario */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-confirm-action-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmAction(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xl px-4 py-6"
        >
          <div className="animate-apple-view w-full max-w-md rounded-[32px] bg-rose-card border border-rose-subtle shadow-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 id="admin-confirm-action-title" className="text-lg font-black text-zinc-900 dark:text-white">
                  {confirmAction.type === 'delete_user'
                    ? '¿Eliminar usuario definitivamente?'
                    : confirmAction.type === 'wipe_vault'
                      ? '¿Vaciar bóveda financiera del usuario?'
                      : '¿Purgar bóvedas de cuentas secundarias?'}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Acción administrativa en tiempo real con registro en bitácora RBAC.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-300 leading-relaxed">
              {confirmAction.type === 'delete_user' && confirmAction.targetUser && (
                <>
                  Se eliminará la cuenta de <strong>{confirmAction.targetUser.fullName}</strong> (
                  {confirmAction.targetUser.email}) junto con sus cuentas, transacciones y metas.
                </>
              )}
              {confirmAction.type === 'wipe_vault' && confirmAction.targetUser && (
                <>
                  Se borrarán todas las cuentas, transacciones y metas financieras de{' '}
                  <strong>{confirmAction.targetUser.fullName}</strong>, manteniendo su usuario activo.
                </>
              )}
              {confirmAction.type === 'wipe_all_test_vaults' && (
                <>
                  Se vaciarán los datos financieros almacenados en las cuentas secundarias del sistema.
                </>
              )}
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="flex-1 py-2.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold text-zinc-600 dark:text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction.type === 'delete_user' && confirmAction.targetUser) {
                    handleExecuteDeleteUser(confirmAction.targetUser);
                  } else if (confirmAction.type === 'wipe_vault' && confirmAction.targetUser) {
                    handleExecuteWipeUserVault(confirmAction.targetUser);
                  } else if (confirmAction.type === 'wipe_all_test_vaults') {
                    handleWipeAllTestVaults();
                  }
                }}
                className="spring-interactive flex-1 py-2.5 rounded-2xl bg-brand-red text-white text-xs font-extrabold shadow-brand-red"
              >
                Confirmar y Ejecutar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Crear Nuevo Usuario y Asignarle Múltiples Roles */}
      {showCreateUserModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-create-user-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateUserModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xl px-4 py-6"
        >
          <div className="animate-apple-view w-full max-w-md rounded-[32px] bg-rose-card border border-rose-subtle shadow-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-brand-red text-white flex items-center justify-center shadow-brand-red">
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="admin-create-user-title" className="text-lg font-black text-zinc-900 dark:text-white">
                  Nuevo Usuario Multi-Rol
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Selecciona todos los roles que tendrá asignados desde el inicio
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateUserWithRoles} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Ej: Camilo Restrepo"
                  className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                    Correo de Google
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="camilo@gmail.com"
                    className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-1">
                    Ciudad
                  </label>
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    placeholder="Bogotá, CO"
                    className="w-full rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-500 dark:text-zinc-400 mb-2">
                  Roles asignados (incluye roles personalizados creados)
                </label>
                <div className="flex flex-wrap gap-2">
                  {allRoleDefinitions.map((def) => {
                    const selected = newRoles.includes(def.code);
                    return (
                      <button
                        key={def.code}
                        type="button"
                        onClick={() => {
                          setNewRoles((prev) =>
                            prev.includes(def.code)
                              ? prev.length > 1
                                ? prev.filter((r) => r !== def.code)
                                : prev
                              : [...prev, def.code],
                          );
                        }}
                        className={`spring-interactive px-3 py-1.5 rounded-full text-xs font-extrabold border flex items-center gap-1.5 ${
                          selected
                            ? `${def.badgeBgClass} ${def.badgeTextClass} ${def.badgeBorderClass}`
                            : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400 border-transparent'
                        }`}
                      >
                        <span>{def.shortLabel}</span>
                        {selected && <Check className="h-3 w-3 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(false)}
                  className="flex-1 py-2.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold text-zinc-600 dark:text-zinc-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="spring-interactive flex-1 py-2.5 rounded-2xl bg-brand-red text-white text-xs font-extrabold shadow-brand-red"
                >
                  Crear Usuario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
