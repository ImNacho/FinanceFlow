'use client';

import React, { useState, useEffect } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  DollarSign,
  HelpCircle,
  Percent,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  calculateDefaultWorkIncomeProfile,
  formatCOP,
  minorToPesos,
  pesosToMinor,
  type CoreAccount,
  type WorkIncomeProfile,
} from '@financeflow/core';

interface WorkIncomeManagerProps {
  initialProfile?: WorkIncomeProfile;
  accounts: CoreAccount[];
  onSaveProfile: (profile: WorkIncomeProfile) => void;
  onNotify?: (message: string) => void;
}

export function WorkIncomeManager({
  initialProfile,
  accounts,
  onSaveProfile,
  onNotify,
}: WorkIncomeManagerProps) {
  const [profile, setProfile] = useState<WorkIncomeProfile>(() => {
    if (initialProfile) return initialProfile;
    const defaultAccId = accounts[0]?.id || '';
    return calculateDefaultWorkIncomeProfile(pesosToMinor(4_800_000), defaultAccId);
  });

  const [sameBiweekly, setSameBiweekly] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'payroll' | 'benefits' | 'automation'>('payroll');
  const [isSavedRecently, setIsSavedRecently] = useState<boolean>(false);

  // Estados de entrada de texto en Pesos COP (para permitir edición fluida)
  const [baseSalaryCOP, setBaseSalaryCOP] = useState<string>(() =>
    minorToPesos(profile.monthlyBaseSalaryMinor).toLocaleString('es-CO'),
  );
  const [q1COP, setQ1COP] = useState<string>(() =>
    minorToPesos(profile.biweeklyFirstAmountMinor).toLocaleString('es-CO'),
  );
  const [q2COP, setQ2COP] = useState<string>(() =>
    minorToPesos(profile.biweeklySecondAmountMinor).toLocaleString('es-CO'),
  );
  const [monthlyNetCOP, setMonthlyNetCOP] = useState<string>(() =>
    minorToPesos(profile.monthlyNetSalaryMinor).toLocaleString('es-CO'),
  );
  const [primaJunioCOP, setPrimaJunioCOP] = useState<string>(() =>
    minorToPesos(profile.primaJunioAmountMinor).toLocaleString('es-CO'),
  );
  const [primaDiciembreCOP, setPrimaDiciembreCOP] = useState<string>(() =>
    minorToPesos(profile.primaDiciembreAmountMinor).toLocaleString('es-CO'),
  );
  const [cesantiasCOP, setCesantiasCOP] = useState<string>(() =>
    minorToPesos(profile.cesantiasAmountMinor).toLocaleString('es-CO'),
  );
  const [interesesCesantiasCOP, setInteresesCesantiasCOP] = useState<string>(() =>
    minorToPesos(profile.interesesCesantiasAmountMinor).toLocaleString('es-CO'),
  );
  const [auxilioTranspCOP, setAuxilioTranspCOP] = useState<string>(() =>
    minorToPesos(profile.auxilioTransporteMinor).toLocaleString('es-CO'),
  );
  const [bonoCOP, setBonoCOP] = useState<string>(() =>
    minorToPesos(profile.bonoPromedioMinor).toLocaleString('es-CO'),
  );

  const parseCOPInput = (val: string): number => {
    const clean = val.replace(/[^\d]/g, '');
    const num = Number(clean);
    return Number.isFinite(num) ? num : 0;
  };

  const formatInputCOP = (num: number): string => {
    return num.toLocaleString('es-CO');
  };

  // Cálculo DIRECTO e instantáneo de primas y cesantías a partir del pago quincenal
  const handleUpdateBiweeklyDirect = (q1Val: string, q2Val?: string) => {
    const q1Pesos = parseCOPInput(q1Val);
    const q2Pesos =
      q2Val !== undefined
        ? parseCOPInput(q2Val)
        : sameBiweekly
          ? q1Pesos
          : parseCOPInput(q2COP);

    const totalMonthlyPesos = q1Pesos + q2Pesos;

    setQ1COP(q1Val);
    if (sameBiweekly || q2Val !== undefined) {
      setQ2COP(q2Val !== undefined ? q2Val : q1Val);
    }
    setMonthlyNetCOP(formatInputCOP(totalMonthlyPesos));

    // Estimar salario base contractual (revirtiendo el 8% de deducción de salud y pensión)
    const estimatedBasePesos = Math.round(totalMonthlyPesos / 0.92);
    setBaseSalaryCOP(formatInputCOP(estimatedBasePesos));

    // Primas de Servicios CO (Semestrales): Medio salario mensual neto por semestre (equivale exactamente a 1 quincena neta)
    const halfSalary = Math.round(totalMonthlyPesos / 2);
    setPrimaJunioCOP(formatInputCOP(halfSalary));
    setPrimaDiciembreCOP(formatInputCOP(halfSalary));

    // Cesantías: 1 salario mensual completo
    setCesantiasCOP(formatInputCOP(totalMonthlyPesos));

    // Intereses sobre cesantías: 12% anual
    const intereses = Math.round((totalMonthlyPesos * 12) / 100);
    setInteresesCesantiasCOP(formatInputCOP(intereses));
  };

  // Cálculo DIRECTO e instantáneo a partir del pago mensual neto
  const handleUpdateMonthlyNetDirect = (monthlyVal: string) => {
    const monthlyPesos = parseCOPInput(monthlyVal);
    setMonthlyNetCOP(monthlyVal);

    const half = Math.round(monthlyPesos / 2);
    setQ1COP(formatInputCOP(half));
    setQ2COP(formatInputCOP(half));

    const estimatedBasePesos = Math.round(monthlyPesos / 0.92);
    setBaseSalaryCOP(formatInputCOP(estimatedBasePesos));

    // Primas: Mitad de un salario mensual
    setPrimaJunioCOP(formatInputCOP(half));
    setPrimaDiciembreCOP(formatInputCOP(half));

    // Cesantías: 1 salario mensual
    setCesantiasCOP(formatInputCOP(monthlyPesos));

    // Intereses sobre cesantías: 12% anual
    const intereses = Math.round((monthlyPesos * 12) / 100);
    setInteresesCesantiasCOP(formatInputCOP(intereses));
  };

  // Cálculo DIRECTO e instantáneo a partir del salario base contractual
  const handleUpdateBaseSalaryDirect = (baseVal: string) => {
    const basePesos = parseCOPInput(baseVal);
    setBaseSalaryCOP(baseVal);
    if (basePesos <= 0) return;

    const netPesos = Math.round(basePesos * 0.92);
    const halfNet = Math.round(netPesos / 2);

    setMonthlyNetCOP(formatInputCOP(netPesos));
    setQ1COP(formatInputCOP(halfNet));
    setQ2COP(formatInputCOP(halfNet));

    const halfBase = Math.round(basePesos / 2);
    setPrimaJunioCOP(formatInputCOP(halfBase));
    setPrimaDiciembreCOP(formatInputCOP(halfBase));
    setCesantiasCOP(formatInputCOP(basePesos));
    const intereses = Math.round((basePesos * 12) / 100);
    setInteresesCesantiasCOP(formatInputCOP(intereses));
  };

  // Función para autocalcular valores sugeridos con base en el salario bruto
  const handleAutoCalculateLawCO = () => {
    const basePesos = parseCOPInput(baseSalaryCOP);
    if (basePesos <= 0) {
      onNotify?.('Ingresa un salario mensual base válido.');
      return;
    }
    const computed = calculateDefaultWorkIncomeProfile(
      pesosToMinor(basePesos),
      profile.targetAccountId || accounts[0]?.id || '',
    );
    computed.employerNameOrKeyword = profile.employerNameOrKeyword;
    computed.frequency = profile.frequency;
    computed.autoDetectWorkIncome = profile.autoDetectWorkIncome;
    computed.tolerancePercent = profile.tolerancePercent;

    setProfile(computed);
    setQ1COP(formatInputCOP(minorToPesos(computed.biweeklyFirstAmountMinor)));
    setQ2COP(formatInputCOP(minorToPesos(computed.biweeklySecondAmountMinor)));
    setMonthlyNetCOP(formatInputCOP(minorToPesos(computed.monthlyNetSalaryMinor)));
    setPrimaJunioCOP(formatInputCOP(minorToPesos(computed.primaJunioAmountMinor)));
    setPrimaDiciembreCOP(formatInputCOP(minorToPesos(computed.primaDiciembreAmountMinor)));
    setCesantiasCOP(formatInputCOP(minorToPesos(computed.cesantiasAmountMinor)));
    setInteresesCesantiasCOP(formatInputCOP(minorToPesos(computed.interesesCesantiasAmountMinor)));
    setAuxilioTranspCOP(formatInputCOP(minorToPesos(computed.auxilioTransporteMinor)));

    onNotify?.('Valores sugeridos según ley colombiana calculados (aportes del 8% deducidos).');
  };

  const handleSave = () => {
    const updatedProfile: WorkIncomeProfile = {
      ...profile,
      monthlyBaseSalaryMinor: pesosToMinor(parseCOPInput(baseSalaryCOP)),
      biweeklyFirstAmountMinor: pesosToMinor(parseCOPInput(q1COP)),
      biweeklySecondAmountMinor: pesosToMinor(parseCOPInput(q2COP)),
      monthlyNetSalaryMinor: pesosToMinor(parseCOPInput(monthlyNetCOP)),
      primaJunioAmountMinor: pesosToMinor(parseCOPInput(primaJunioCOP)),
      primaDiciembreAmountMinor: pesosToMinor(parseCOPInput(primaDiciembreCOP)),
      cesantiasAmountMinor: pesosToMinor(parseCOPInput(cesantiasCOP)),
      interesesCesantiasAmountMinor: pesosToMinor(parseCOPInput(interesesCesantiasCOP)),
      auxilioTransporteMinor: pesosToMinor(parseCOPInput(auxilioTranspCOP)),
      bonoPromedioMinor: pesosToMinor(parseCOPInput(bonoCOP)),
    };

    setProfile(updatedProfile);
    onSaveProfile(updatedProfile);
    setIsSavedRecently(true);
    setTimeout(() => setIsSavedRecently(false), 2800);
    onNotify?.('Configuración de ingresos laborales guardada exitosamente.');
  };

  // Cálculo de ingreso anual total neto proyectado
  const annualNetTotalMinor = React.useMemo(() => {
    const q1 = pesosToMinor(parseCOPInput(q1COP));
    const q2 = pesosToMinor(parseCOPInput(q2COP));
    const mNet = pesosToMinor(parseCOPInput(monthlyNetCOP));
    const pj = pesosToMinor(parseCOPInput(primaJunioCOP));
    const pd = pesosToMinor(parseCOPInput(primaDiciembreCOP));
    const ic = pesosToMinor(parseCOPInput(interesesCesantiasCOP));
    const aux = pesosToMinor(parseCOPInput(auxilioTranspCOP)) * 12;
    const bono = pesosToMinor(parseCOPInput(bonoCOP));

    const salaryAnnual = profile.frequency === 'biweekly' ? (q1 + q2) * 12 : mNet * 12;
    return salaryAnnual + pj + pd + ic + aux + bono;
  }, [
    profile.frequency,
    q1COP,
    q2COP,
    monthlyNetCOP,
    primaJunioCOP,
    primaDiciembreCOP,
    interesesCesantiasCOP,
    auxilioTranspCOP,
    bonoCOP,
  ]);

  return (
    <div className="rounded-2xl bg-rose-card border border-rose-subtle p-5 sm:p-7 space-y-6">
      <div>
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-zinc-950 dark:text-zinc-50">Tu salario</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
          Con esto calculamos tu próxima quincena y reconocemos tu pago cuando llega el aviso del banco.
        </p>
      </div>

      {/* Tarjeta de Resumen Proyectado en Cifras Monocromáticas Quiet Luxury */}
      <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.06]">
        <div>
          <span className="text-[10px] font-medium text-zinc-400">
            Recibes al año (aprox.)
          </span>
          <p className="text-sm sm:text-base font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {formatCOP(annualNetTotalMinor)}
          </p>
        </div>
        <div>
          <span className="text-[10px] font-medium text-zinc-400">
            Al mes, en promedio
          </span>
          <p className="text-sm sm:text-base font-mono font-bold text-zinc-900 dark:text-zinc-100 mt-0.5">
            {formatCOP(Math.round(annualNetTotalMinor / 12))}
          </p>
        </div>
      </div>

      {/* Navegación por pestañas internas */}
      <div className="flex border-b border-black/[0.06] dark:border-white/[0.08] gap-6 text-xs sm:text-sm font-medium">
        <button
          type="button"
          onClick={() => setActiveTab('payroll')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'payroll'
              ? 'border-[#b3163c] text-[#b3163c] dark:border-rose-400 dark:text-rose-400 font-bold'
              : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          Quincenas
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('benefits')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'benefits'
              ? 'border-[#b3163c] text-[#b3163c] dark:border-rose-400 dark:text-rose-400 font-bold'
              : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          Prima y cesantías
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('automation')}
          className={`pb-3 border-b-2 transition ${
            activeTab === 'automation'
              ? 'border-[#b3163c] text-[#b3163c] dark:border-rose-400 dark:text-rose-400 font-bold'
              : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          Reconocer mi pago
        </button>
      </div>

      {/* PESTAÑA 1: SALARIO Y QUINCENAS */}
      {activeTab === 'payroll' && (
        <div className="space-y-5 animate-apple-view">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-50/50 dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.06]">
            <div>
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                ¿No sabes cuánto te llega?
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Lo calculamos con tu salario, descontando salud y pensión.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAutoCalculateLawCO}
              className="spring-interactive px-3.5 py-2 rounded-xl bg-brand-red text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <Zap className="h-3.5 w-3.5 text-amber-400" />
              <span>Calcular por mí</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Salario del contrato
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                  $
                </span>
                <input
                  type="text"
                  value={baseSalaryCOP}
                  onChange={(e) => handleUpdateBaseSalaryDirect(e.target.value)}
                  placeholder="4.800.000"
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-zinc-950 dark:text-white focus:outline-none"
                />
              </div>
              <span className="text-[10px] text-zinc-400 mt-1 block">
                Antes de descuentos.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                ¿Cada cuánto te pagan?
              </label>
              <select
                value={profile.frequency}
                onChange={(e) =>
                  setProfile((prev) => ({
                    ...prev,
                    frequency: e.target.value as 'biweekly' | 'monthly',
                  }))
                }
                className="ff-select w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold"
              >
                <option value="biweekly">Cada quincena (15 y fin de mes)</option>
                <option value="monthly">Una vez al mes</option>
              </select>
            </div>
          </div>

          {/* Si es Quincenal */}
          {profile.frequency === 'biweekly' ? (
            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  Lo que te llega cada quincena
                </h4>
                <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sameBiweekly}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setSameBiweekly(checked);
                      if (checked) setQ2COP(q1COP);
                    }}
                    className="rounded text-rose-600 focus:ring-rose-500"
                  />
                  <span>Me pagan lo mismo en las dos quincenas</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Quincena del 15
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                      $
                    </span>
                    <input
                      type="text"
                      value={q1COP}
                      onChange={(e) => handleUpdateBiweeklyDirect(e.target.value)}
                      className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-emerald-600 dark:text-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Quincena de fin de mes
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                      $
                    </span>
                    <input
                      type="text"
                      value={q2COP}
                      disabled={sameBiweekly}
                      onChange={(e) => handleUpdateBiweeklyDirect(q1COP, e.target.value)}
                      className={`w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-emerald-600 dark:text-emerald-400 focus:outline-none ${
                        sameBiweekly
                          ? 'bg-zinc-100/70 dark:bg-white/[0.04] opacity-80 cursor-not-allowed'
                          : 'bg-white dark:bg-[#131316]'
                      }`}
                    />
                  </div>
                  {sameBiweekly && (
                    <span className="text-[10px] text-zinc-400 mt-1 block">
                      Igual a la quincena del 15.
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="pt-2">
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Lo que te llega a fin de mes
              </label>
              <div className="relative max-w-sm">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                  $
                </span>
                <input
                  type="text"
                  value={monthlyNetCOP}
                  onChange={(e) => handleUpdateMonthlyNetDirect(e.target.value)}
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-emerald-600 dark:text-emerald-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Auxilio de Transporte */}
          <div className="pt-2">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Auxilio de transporte (al mes)
            </label>
            <div className="relative max-w-sm">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                $
              </span>
              <input
                type="text"
                value={auxilioTranspCOP}
                onChange={(e) => setAuxilioTranspCOP(e.target.value)}
                placeholder="162.000"
                className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-zinc-950 dark:text-white focus:outline-none"
              />
            </div>
            <span className="text-[10px] text-zinc-400 mt-1 block">
              Déjalo en 0 si no lo recibes.
            </span>
          </div>
        </div>
      )}

      {/* PESTAÑA 2: PRIMAS Y PRESTACIONES DE LEY */}
      {activeTab === 'benefits' && (
        <div className="space-y-5 animate-apple-view">
          <div className="p-3.5 rounded-xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.06]">
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Pagos que te hace tu empleador además del salario. Ajusta los valores si sabes cuánto te llega.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Prima de junio
                </label>
                <span className="text-[10px] text-zinc-400 font-mono">Junio</span>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                  $
                </span>
                <input
                  type="text"
                  value={primaJunioCOP}
                  onChange={(e) => setPrimaJunioCOP(e.target.value)}
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-emerald-600 dark:text-emerald-400 focus:outline-none"
                />
              </div>
              <span className="text-[10px] text-zinc-400 mt-1 block">
                Suele ser medio salario.
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Prima de diciembre
                </label>
                <span className="text-[10px] text-zinc-400 font-mono">Diciembre</span>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                  $
                </span>
                <input
                  type="text"
                  value={primaDiciembreCOP}
                  onChange={(e) => setPrimaDiciembreCOP(e.target.value)}
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-emerald-600 dark:text-emerald-400 focus:outline-none"
                />
              </div>
              <span className="text-[10px] text-zinc-400 mt-1 block">
                Suele ser medio salario, antes del 20 de diciembre.
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Intereses de las cesantías
                </label>
                <span className="text-[10px] text-zinc-400 font-mono">Enero</span>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                  $
                </span>
                <input
                  type="text"
                  value={interesesCesantiasCOP}
                  onChange={(e) => setInteresesCesantiasCOP(e.target.value)}
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-emerald-600 dark:text-emerald-400 focus:outline-none"
                />
              </div>
              <span className="text-[10px] text-zinc-400 mt-1 block">
                Te llegan a tu cuenta en enero.
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Cesantías
                </label>
                <span className="text-[10px] text-zinc-400 font-mono">Febrero</span>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                  $
                </span>
                <input
                  type="text"
                  value={cesantiasCOP}
                  onChange={(e) => setCesantiasCOP(e.target.value)}
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none"
                />
              </div>
              <span className="text-[10px] text-zinc-400 mt-1 block">
                Van a tu fondo de cesantías en febrero.
              </span>
            </div>
          </div>

          {/* Bonos o Comisiones Adicionales */}
          <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            <h4 className="text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-3">
              Bonos o comisiones (opcional)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  ¿Cuánto, en promedio?
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                    $
                  </span>
                  <input
                    type="text"
                    value={bonoCOP}
                    onChange={(e) => setBonoCOP(e.target.value)}
                    placeholder="0"
                    className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-mono font-semibold text-zinc-950 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  ¿Cada cuánto?
                </label>
                <select
                  value={profile.bonoFrecuencia}
                  onChange={(e) =>
                    setProfile((prev) => ({
                      ...prev,
                      bonoFrecuencia: e.target.value as WorkIncomeProfile['bonoFrecuencia'],
                    }))
                  }
                  className="ff-select w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold"
                >
                  <option value="none">No recibo bonos</option>
                  <option value="monthly">Mensual</option>
                  <option value="quarterly">Trimestral</option>
                  <option value="semiannual">Semestral</option>
                  <option value="annual">Anual</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA 3: DETECCIÓN POR NOTIFICACIONES BANCARIAS */}
      {activeTab === 'automation' && (
        <div className="space-y-5 animate-apple-view">
          <div className="p-4 rounded-xl bg-rose-50/60 dark:bg-white/[0.02] border border-black/[0.06] dark:border-white/[0.07] space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#c81e43] dark:text-rose-400" />
              <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                Reconocer mi pago
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Cuando llegue el aviso de un abono, lo comparamos con tus quincenas, primas y cesantías para reconocerlo.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                ¿En qué cuenta te pagan?
              </label>
              <select
                value={profile.targetAccountId}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, targetAccountId: e.target.value }))
                }
                className="ff-select w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold"
              >
                <option value="">Selecciona una cuenta...</option>
                {accounts
                  .filter((a) => !a.deletedAt)
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.type})
                    </option>
                  ))}
              </select>
              <span className="text-[10px] text-zinc-400 mt-1 block">
                
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                ¿Cómo aparece tu empresa en el aviso del banco?
              </label>
              <input
                type="text"
                value={profile.employerNameOrKeyword}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, employerNameOrKeyword: e.target.value }))
                }
                placeholder="Ej: SURA S.A.S, ACME CORP o PAGO NOMINA"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131316] border border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm font-semibold text-zinc-950 dark:text-white focus:outline-none"
              />
              <span className="text-[10px] text-zinc-400 mt-1 block">
                Por ejemplo, el nombre de tu empresa tal como sale en el aviso.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/[0.07]">
              <div>
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Reconocer mi quincena automáticamente
                </p>
                <p className="text-[11px] text-zinc-500">
                  Cuando llegue el aviso, lo marcamos como tu quincena.
                </p>
              </div>
              <input
                type="checkbox"
                checked={profile.autoDetectWorkIncome}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, autoDetectWorkIncome: e.target.checked }))
                }
                className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Margen de Tolerancia de Monto ({profile.tolerancePercent}%)
              </label>
              <select
                value={profile.tolerancePercent}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, tolerancePercent: Number(e.target.value) }))
                }
                className="ff-select w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold"
              >
                <option value={2}>Solo si coincide casi exacto</option>
                <option value={5}>Aunque varíe un poco (recomendado)</option>
                <option value={10}>Aunque varíe bastante</option>
              </select>
              <span className="text-[10px] text-zinc-400 mt-1 block">
                Por si algún mes te descuentan un día o te pagan horas extra.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Pie de acción */}
      <div className="pt-2 flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          className="spring-interactive min-h-[42px] px-6 py-2.5 rounded-xl bg-brand-red text-white text-xs sm:text-sm font-semibold shadow-brand-red flex items-center gap-2"
        >
          {isSavedRecently ? (
            <>
              <Check className="h-4 w-4" />
              <span>Guardado</span>
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              <span>Guardar</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
