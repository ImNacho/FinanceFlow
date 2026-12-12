import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  assertSafeMinor,
  assignDedupeHashes,
  buildPrestacionesSocialesTemplates,
  buildTransferEntries,
  calculateAccountBalance,
  calculateAvailableToSpend,
  calculateGmfMinor,
  calculateMonthOverMonthVariation,
  calculateDefaultWorkIncomeProfile,
  matchNotificationWithWorkIncome,
  calculateNetWorth,
  calculatePeriodTotals,
  calculateTotalLiquidity,
  checkGmfExemptionStatus,
  classifyTransaction,
  ColombianHolidayProvider,
  computeDedupeHash,
  computeEasterSunday,
  createAccountSchema,
  createTransactionSchema,
  createTransferSchema,
  detectOwnTransferPairs,
  evaluateCanAfford,
  exportTransactionsToCsv,
  FINANCIAL_ESTIMATE_DISCLAIMER,
  findManualMergeCandidate,
  formatColombiaDate,
  formatCOP,
  GenericCsvAdapter,
  getColombiaToday,
  getGmfMonthlyExemptionLimitMinor,
  getMonthEnd,
  getMonthStart,
  getNextPayday,
  getSecondBusinessDayOfNextMonth,
  isBusinessDay,
  isColombianHoliday,
  isUnusualExpense,
  isZeroSum,
  lastDayOfMonth,
  minorToPesos,
  normalizeMerchant,
  parseCivilDate,
  parseCOPInput,
  pesosToMinor,
  resolvePaydayInMonth,
  sanitizeCsvCell,
  sumMinor,
  SYSTEM_CATEGORY_IDS,
  validateTransactionInvariant,
  type CoreAccount,
  type CoreTransaction,
} from '../src/index';

describe('FinanceFlow V3 — Pruebas de Propiedades (fast-check, Sección 12)', () => {
  it('Propiedad 1: Una transferencia siempre suma exactamente cero', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.uuid(),
        fc.uuid(),
        fc.integer({ min: 1, max: 500_000_000_00 }),
        (txnId, fromAcc, toAcc, amountMinor) => {
          fc.pre(fromAcc !== toAcc);
          const entries = buildTransferEntries({
            transactionId: txnId,
            fromAccountId: fromAcc,
            toAccountId: toAcc,
            amountMinor,
          });
          expect(entries).toHaveLength(2);
          expect(isZeroSum(entries.map((e) => e.amountMinor))).toBe(true);
          expect(
            validateTransactionInvariant({
              id: txnId,
              kind: 'transfer',
              bookedOn: '2026-10-24',
              description: 'Transferencia',
              entries,
            }),
          ).toBe(true);
        },
      ),
    );
  });

  it('Propiedad 2: Formatear y leer un monto en pesos enteros devuelve el mismo entero en unidades menores', () => {
    fc.assert(
      fc.property(fc.integer({ min: -900_000_000, max: 900_000_000 }), (pesos) => {
        const minor = pesosToMinor(pesos);
        const formatted = formatCOP(minor, { explicitSign: true });
        const parsedMinor = parseCOPInput(formatted);
        expect(parsedMinor).toBe(minor);
        expect(minorToPesos(parsedMinor)).toBe(pesos);
      }),
    );
  });

  it('Propiedad 3: El último día del mes siempre es una fecha civil válida (28, 29, 30 o 31)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1970, max: 2100 }),
        fc.integer({ min: 1, max: 12 }),
        (year, month) => {
          const endDay = lastDayOfMonth(year, month);
          expect([28, 29, 30, 31]).toContain(endDay);
          const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
          const parsed = parseCivilDate(dateStr);
          expect(parsed.day).toBe(endDay);
          expect(getMonthEnd( getMonthStart(dateStr) )).toBe(dateStr);
        },
      ),
    );
  });
});

describe('FinanceFlow V3 — Dinero en enteros (money.ts)', () => {
  it('parsea formatos colombianos con puntos de miles, signos y paréntesis contables', () => {
    expect(parseCOPInput('$ 1.250.000')).toBe(125_000_000);
    expect(parseCOPInput('42.500')).toBe(4_250_000);
    expect(parseCOPInput('- $ 15.000,50')).toBe(-1_500_050);
    expect(parseCOPInput('(850.000)')).toBe(-85_000_000);
    expect(parseCOPInput('+200.000')).toBe(20_000_000);
    expect(parseCOPInput('1250.50')).toBe(125_050);
  });

  it('rechaza valores no enteros o entradas malformadas', () => {
    expect(() => assertSafeMinor(12.34)).toThrow(TypeError);
    expect(() => pesosToMinor(10.5)).toThrow(TypeError);
    expect(() => parseCOPInput('')).toThrow();
    expect(() => parseCOPInput('abc')).toThrow();
  });

  it('suma montos verificando enteros seguros', () => {
    expect(sumMinor([pesosToMinor(100_000), pesosToMinor(-40_000)])).toBe(pesosToMinor(60_000));
  });
});

describe('FinanceFlow V3 — Casos obligatorios de Fechas, Festivos y Quincenas en Colombia (Sección 7 y 12)', () => {
  const provider = new ColombianHolidayProvider();

  it('maneja 31 de enero, 28 y 29 de febrero, 30 de abril, 31 de mayo y cambio de año', () => {
    expect(lastDayOfMonth(2026, 1)).toBe(31);
    expect(lastDayOfMonth(2026, 2)).toBe(28); // 2026 no es bisiesto
    expect(lastDayOfMonth(2028, 2)).toBe(29); // 2028 es bisiesto
    expect(lastDayOfMonth(2026, 4)).toBe(30);
    expect(lastDayOfMonth(2026, 5)).toBe(31);
    expect(getMonthEnd('2026-12-15')).toBe('2026-12-31');
    expect(getMonthStart('2027-01-01')).toBe('2027-01-01');
  });

  it('un gasto a las 11:30 p. m. del 31 en Colombia permanece en el día 31 aunque en UTC sea día 1 del mes siguiente', () => {
    // 2026-10-31 23:30:00 en Bogotá (UTC-5) equivale a 2026-11-01 04:30:00Z en el servidor UTC
    const utcInstant = new Date('2026-11-01T04:30:00.000Z');
    expect(utcInstant.getUTCMonth()).toBe(10); // Noviembre en UTC (0-indexed = 10)
    expect(utcInstant.getUTCDate()).toBe(1);
    expect(getColombiaToday(utcInstant)).toBe('2026-10-31');
  });

  it('calcula Semana Santa en marzo (2024) y en abril (2026) y los 18 festivos de 2026 a 2030', () => {
    // En 2024 Pascua fue el 31 de marzo -> Jueves y Viernes Santo en marzo (28 y 29 de marzo)
    expect(computeEasterSunday(2024)).toEqual({ year: 2024, month: 3, day: 31 });
    expect(isColombianHoliday('2024-03-28', provider)).toBe(true);
    expect(isColombianHoliday('2024-03-29', provider)).toBe(true);

    // En 2026 Pascua es el 5 de abril -> Jueves y Viernes Santo en abril (2 y 3 de abril)
    expect(computeEasterSunday(2026)).toEqual({ year: 2026, month: 4, day: 5 });
    expect(isColombianHoliday('2026-04-02', provider)).toBe(true);
    expect(isColombianHoliday('2026-04-03', provider)).toBe(true);

    // Ley Emiliani en 2026: Reyes Magos (6 de enero martes -> se traslada al lunes 12 de enero de 2026)
    expect(isColombianHoliday('2026-01-06', provider)).toBe(false);
    expect(isColombianHoliday('2026-01-12', provider)).toBe(true);
    expect(provider.getHolidayName('2026-01-12')).toBe('Día de los Reyes Magos');

    for (const yr of [2026, 2027, 2028, 2029, 2030]) {
      const holidays = provider.getHolidaysForYear(yr);
      expect(holidays.length).toBeGreaterThanOrEqual(17);
      expect(holidays.length).toBeLessThanOrEqual(18);
    }
  });

  it('ajusta quincena en día 30 y 31 en meses cortos (febrero) y cuando cae en sábado, domingo o festivo', () => {
    // Febrero 2026: el día 28 es sábado -> día hábil anterior es viernes 27 de febrero
    expect(resolvePaydayInMonth(2026, 2, 31, 'previous_business_day', provider)).toBe('2026-02-27');
    expect(resolvePaydayInMonth(2026, 2, 30, 'previous_business_day', provider)).toBe('2026-02-27');
    // Con next_business_day pasa al lunes 2 de marzo de 2026
    expect(resolvePaydayInMonth(2026, 2, 31, 'next_business_day', provider)).toBe('2026-03-02');

    // Quincena del 15 de noviembre de 2026 (domingo) y lunes 16 de noviembre es festivo (Independencia de Cartagena trasladado)
    // Con previous_business_day debe ser viernes 13 de noviembre; con next_business_day debe ser martes 17 de noviembre
    expect(isColombianHoliday('2026-11-16', provider)).toBe(true);
    expect(resolvePaydayInMonth(2026, 11, 15, 'previous_business_day', provider)).toBe('2026-11-13');
    expect(resolvePaydayInMonth(2026, 11, 15, 'next_business_day', provider)).toBe('2026-11-17');

    // Próxima quincena desde el 24 de octubre de 2026 -> 30 de octubre de 2026 (porque el 31 es sábado)
    expect(getNextPayday('2026-10-24', { frequency: 'biweekly' }, provider)).toBe('2026-10-30');
  });

  it('calcula el día 2 hábil del mes siguiente para el recordatorio de extracto (Sección 10)', () => {
    // Desde octubre de 2026 -> noviembre 2026:
    // 1 de nov es domingo, 2 de nov es lunes festivo (Todos los Santos trasladado),
    // 3 de nov es martes (1er día hábil), 4 de nov es miércoles (2do día hábil)
    expect(isBusinessDay('2026-11-02', provider)).toBe(false);
    expect(getSecondBusinessDayOfNextMonth('2026-10-24', provider)).toBe('2026-11-04');
    expect(formatColombiaDate('2026-11-04', 'short')).toBe('04/11/2026');
  });
});

describe('FinanceFlow V3 — GMF 4x1000 y Prestaciones Sociales Colombia (Sección 7)', () => {
  it('verifica tope mensual exento de 350 UVT en 2026 ($18.330.900 COP con UVT de $52.374)', () => {
    const limit2026 = getGmfMonthlyExemptionLimitMinor(2026);
    expect(minorToPesos(limit2026)).toBe(18_330_900);

    const statusWarning = checkGmfExemptionStatus(pesosToMinor(16_000_000), 2026);
    expect(statusWarning.alertLevel).toBe('warning');
    expect(statusWarning.estimatedGmfMinor).toBe(0);

    const statusExceeded = checkGmfExemptionStatus(pesosToMinor(19_330_900), 2026);
    expect(statusExceeded.alertLevel).toBe('exceeded');
    // Exceso de $1.000.000 -> 4x1000 = $4.000 COP
    expect(minorToPesos(statusExceeded.estimatedGmfMinor)).toBe(4_000);
    expect(minorToPesos(calculateGmfMinor(pesosToMinor(1_000_000)))).toBe(4_000);
  });

  it('genera plantillas de prima (junio y diciembre) e intereses de cesantías (enero)', () => {
    const templates = buildPrestacionesSocialesTemplates(pesosToMinor(4_000_000));
    expect(templates).toHaveLength(3);
    expect(minorToPesos(templates[0]!.expectedAmountMinor)).toBe(2_000_000);
    expect(minorToPesos(templates[2]!.expectedAmountMinor)).toBe(480_000);
  });

  it('calcula perfil de ingresos laborales colombianos y detecta notificaciones bancarias de nómina', () => {
    // Salario de $4.000.000 COP mensual
    const profile = calculateDefaultWorkIncomeProfile(pesosToMinor(4_000_000), 'acc-nomina-1');
    profile.employerNameOrKeyword = 'Acme Corp SAS';

    // Descuento seguridad social (8%): Neto mensual = 3.680.000, Quincena = 1.840.000
    expect(minorToPesos(profile.monthlyNetSalaryMinor)).toBe(3_680_000);
    expect(minorToPesos(profile.biweeklyFirstAmountMinor)).toBe(1_840_000);
    expect(minorToPesos(profile.primaJunioAmountMinor)).toBe(2_000_000);
    expect(minorToPesos(profile.interesesCesantiasAmountMinor)).toBe(480_000);

    // 1. Simular notificación Bancolombia con pago exacto de quincena
    const notifQuincena = matchNotificationWithWorkIncome(
      profile,
      'Bancolombia le informa abono por $1.840.000 de Acme Corp SAS.',
      pesosToMinor(1_840_000),
    );
    expect(notifQuincena.matched).toBe(true);
    expect(notifQuincena.type).toBe('quincena_1');
    expect(notifQuincena.confidence).toBe('exact');

    // 2. Simular notificación prima de mitad de año
    const notifPrima = matchNotificationWithWorkIncome(
      profile,
      'Davivienda: Abono por $2.000.000 en su cuenta de ahorros.',
      pesosToMinor(2_000_000),
    );
    expect(notifPrima.matched).toBe(true);
    expect(notifPrima.type).toBe('prima_junio');

    // 3. Simular notificación con variación pequeña por horas extras (dentro del 5% de tolerancia)
    // 1.840.000 + 40.000 = 1.880.000 (aprox 2.1% de variación)
    const notifTolerancia = matchNotificationWithWorkIncome(
      profile,
      'Abono nómina por $1.880.000',
      pesosToMinor(1_880_000),
    );
    expect(notifTolerancia.matched).toBe(true);
    expect(notifTolerancia.confidence).toBe('tolerance');
  });
});

describe('FinanceFlow V3 — Modelo Contable, Variación Mensual y "¿Puedo permitírmelo?" (Sección 5 y 9)', () => {
  const accounts: CoreAccount[] = [
    {
      id: 'acc-bancolombia',
      name: 'Bancolombia',
      type: 'bank',
      openingBalanceMinor: pesosToMinor(2_000_000),
      isGmfExempt: true,
    },
    {
      id: 'acc-nequi',
      name: 'Nequi',
      type: 'wallet',
      openingBalanceMinor: pesosToMinor(500_000),
    },
    {
      id: 'acc-pocket-pc',
      name: 'Bolsillo Nuevo PC',
      type: 'pocket',
      parentAccountId: 'acc-bancolombia',
      openingBalanceMinor: 0,
      isReserved: true,
    },
    {
      id: 'acc-tc',
      name: 'Tarjeta Visa',
      type: 'credit_card',
      openingBalanceMinor: 0,
    },
  ];

  const transactions: CoreTransaction[] = [
    // Ingreso quincena: +$3.000.000
    {
      id: 't-inc-1',
      kind: 'income',
      bookedOn: '2026-10-15',
      description: 'Pago Nómina',
      entries: [
        {
          id: 'e-1',
          transactionId: 't-inc-1',
          accountId: 'acc-bancolombia',
          amountMinor: pesosToMinor(3_000_000),
        },
      ],
    },
    // Gasto débito: -$42.500
    {
      id: 't-exp-1',
      kind: 'expense',
      bookedOn: '2026-10-16',
      description: 'Almuerzo',
      entries: [
        {
          id: 'e-2',
          transactionId: 't-exp-1',
          accountId: 'acc-bancolombia',
          amountMinor: -pesosToMinor(42_500),
        },
      ],
    },
    // Ahorrar en bolsillo reservado: transferencia $200.000 (NO cuenta como gasto)
    {
      id: 't-trf-1',
      kind: 'transfer',
      bookedOn: '2026-10-17',
      description: 'Ahorro Nuevo PC',
      entries: buildTransferEntries({
        transactionId: 't-trf-1',
        fromAccountId: 'acc-bancolombia',
        toAccountId: 'acc-pocket-pc',
        amountMinor: pesosToMinor(200_000),
      }),
    },
    // Compra con tarjeta de crédito: -$300.000 (sí cuenta como gasto una vez)
    {
      id: 't-tc-1',
      kind: 'expense',
      bookedOn: '2026-10-18',
      description: 'Audífonos',
      entries: [
        {
          id: 'e-3',
          transactionId: 't-tc-1',
          accountId: 'acc-tc',
          amountMinor: -pesosToMinor(300_000),
        },
      ],
    },
    // Pago de la tarjeta desde Bancolombia: transferencia $300.000 (NO vuelve a contar como gasto)
    {
      id: 't-tc-pay',
      kind: 'transfer',
      bookedOn: '2026-10-20',
      description: 'Pago Tarjeta Visa',
      entries: buildTransferEntries({
        transactionId: 't-tc-pay',
        fromAccountId: 'acc-bancolombia',
        toAccountId: 'acc-tc',
        amountMinor: pesosToMinor(300_000),
      }),
    },
    // Gasto del mes anterior (septiembre día 10) para comparar variación mensual días 1..24
    {
      id: 't-prev-month',
      kind: 'expense',
      bookedOn: '2026-09-10',
      description: 'Mercado septiembre',
      entries: [
        {
          id: 'e-prev',
          transactionId: 't-prev-month',
          accountId: 'acc-bancolombia',
          amountMinor: -pesosToMinor(500_000),
        },
      ],
    },
    // Gasto del día 28 de septiembre (NO debe incluirse al comparar días 1..24 de octubre vs 1..24 de septiembre)
    {
      id: 't-prev-late',
      kind: 'expense',
      bookedOn: '2026-09-28',
      description: 'Gasto fin de mes septiembre',
      entries: [
        {
          id: 'e-prev-late',
          transactionId: 't-prev-late',
          accountId: 'acc-bancolombia',
          amountMinor: -pesosToMinor(900_000),
        },
      ],
    },
  ];

  it('calcula liquidez total, disponible para gastar, gasto del mes sin duplicar transferencias ni pagos de TC y patrimonio neto', () => {
    const liquidity = calculateTotalLiquidity(accounts, transactions);
    const available = calculateAvailableToSpend(accounts, transactions);
    // Liquidez inicial: 2.000.000 + 500.000 = 2.500.000
    // +3.000.000 (nómina) - 42.500 (almuerzo) - 300.000 (pago TC) - 500.000 - 900.000 (sept) = 3.757.500
    expect(minorToPesos(liquidity)).toBe(3_757_500);
    // Disponible descuenta los $200.000 del bolsillo reservado "Nuevo PC"
    expect(minorToPesos(available)).toBe(3_557_500);

    const octTotals = calculatePeriodTotals(transactions, '2026-10-01', '2026-10-31');
    expect(minorToPesos(octTotals.incomeMinor)).toBe(3_000_000);
    // Solo $42.500 + $300.000 = $342.500 (el ahorro al bolsillo y el pago de TC son transferencias)
    expect(minorToPesos(octTotals.expenseMinor)).toBe(342_500);

    const nw = calculateNetWorth(accounts, transactions);
    expect(nw.liabilitiesMinor).toBe(0); // La tarjeta quedó pagada
    expect(minorToPesos(nw.netWorthMinor)).toBe(3_757_500);
  });

  it('compara días 1..N del mes actual contra días 1..N del mes anterior (Sección 5)', () => {
    const variation = calculateMonthOverMonthVariation(transactions, '2026-10-24');
    expect(minorToPesos(variation.currentPeriodExpenseMinor)).toBe(342_500);
    // Solo toma el gasto del 10 de septiembre ($500.000), ignorando el del 28 de septiembre ($900.000)
    expect(minorToPesos(variation.previousPeriodExpenseMinor)).toBe(500_000);
    expect(variation.variationPct).toBe(-31.5);
  });

  it('evalúa "¿Puedo permitírmelo?" con semáforo determinista y descargo legal', () => {
    const viable = evaluateCanAfford({
      availableToSpendMinor: pesosToMinor(1_500_000),
      purchaseAmountMinor: pesosToMinor(200_000),
      monthlyIncomeMinor: pesosToMinor(3_000_000), // colchón 10% = $300.000
      todayStr: '2026-10-24',
      nextPaydayStr: '2026-10-30',
      upcomingOccurrences: [
        { dueOn: '2026-10-26', expectedMinor: -pesosToMinor(400_000), description: 'Servicios' },
      ],
    });
    expect(viable.verdict).toBe('viable');
    expect(viable.disclaimer).toBe(FINANCIAL_ESTIMATE_DISCLAIMER);

    const caution = evaluateCanAfford({
      availableToSpendMinor: pesosToMinor(600_000),
      purchaseAmountMinor: pesosToMinor(450_000),
      monthlyIncomeMinor: pesosToMinor(3_000_000),
      todayStr: '2026-10-24',
      nextPaydayStr: '2026-10-30',
    });
    expect(caution.verdict).toBe('caution');

    const notRecommended = evaluateCanAfford({
      availableToSpendMinor: pesosToMinor(300_000),
      purchaseAmountMinor: pesosToMinor(450_000),
      monthlyIncomeMinor: pesosToMinor(3_000_000),
      todayStr: '2026-10-24',
      nextPaydayStr: '2026-10-30',
    });
    expect(notRecommended.verdict).toBe('not_recommended');
  });
});

describe('FinanceFlow V3 — Clasificación, Domicilios y Gastos Inusuales (Sección 9)', () => {
  it('normaliza "PAGO RAPPI 8841 MEDELLIN" a "rappi" y lo clasifica en Domicilios (subcategoría de Alimentación)', () => {
    expect(normalizeMerchant('PAGO RAPPI 8841 MEDELLIN')).toBe('rappi');
    const result = classifyTransaction({ description: 'PAGO RAPPI 8841 MEDELLIN' });
    expect(result.merchantNormalized).toBe('rappi');
    expect(result.categoryId).toBe(SYSTEM_CATEGORY_IDS.DOMICILIOS);
    expect(result.matchedBy).toBe('system_dictionary');
  });

  it('prioriza reglas del usuario e historial sobre el diccionario del sistema', () => {
    const resUserRule = classifyTransaction({
      description: 'COMPRA EN EXITO ENVIGADO',
      userRules: [
        {
          id: 'u-1',
          pattern: 'exito',
          matchType: 'contains',
          categoryId: 'custom-cat-1',
          priority: 200,
          origin: 'user',
        },
      ],
    });
    expect(resUserRule.categoryId).toBe('custom-cat-1');
    expect(resUserRule.matchedBy).toBe('user_rule');
  });

  it('detecta gastos inusuales usando Mediana + 3 * MAD y mínimo $50.000 COP', () => {
    const history = [20_000, 22_000, 25_000, 21_000, 24_000].map(pesosToMinor);
    // Un gasto de $35.000 no es inusual porque no alcanza el mínimo de $50.000
    expect(isUnusualExpense(pesosToMinor(35_000), history).isUnusual).toBe(false);
    // Un gasto de $180.000 sí supera la mediana + 3*MAD y es >= $50.000
    expect(isUnusualExpense(pesosToMinor(180_000), history).isUnusual).toBe(true);
  });
});

describe('FinanceFlow V3 — Importación CSV, Dos Cafés Idénticos, Bre-B y Seguridad CSV (Sección 8 y 11)', () => {
  it('distingue dos cafés idénticos el mismo día mediante ordinal y detecta el extracto importado dos veces', async () => {
    const csvSample = [
      'Fecha,Descripción,Valor,Saldo',
      '2026-10-20,COMPRA EN JUAN VALDEZ BOGOTA,-12500,987500',
      '2026-10-20,COMPRA EN JUAN VALDEZ BOGOTA,-12500,975000',
    ].join('\n');

    const adapter = new GenericCsvAdapter();
    expect(
      adapter.detect({ fileName: 'bancolombia.csv', sizeBytes: csvSample.length }, csvSample),
    ).toBeGreaterThan(0.8);

    const rawRows = await adapter.parse(csvSample);
    const normalized = adapter.normalize(rawRows);
    expect(normalized).toHaveLength(2);

    const firstImport = assignDedupeHashes('acc-1', normalized);
    expect(firstImport[0]!.ordinal).toBe(1);
    expect(firstImport[1]!.ordinal).toBe(2);
    // Los dos cafés del mismo día tienen hashes distintos entre sí
    expect(firstImport[0]!.dedupeHash).not.toBe(firstImport[1]!.dedupeHash);

    // Si el mismo extracto se importa una segunda vez, genera exactamente los mismos hashes
    const secondImport = assignDedupeHashes('acc-1', normalized);
    expect(secondImport[0]!.dedupeHash).toBe(firstImport[0]!.dedupeHash);
    expect(secondImport[1]!.dedupeHash).toBe(firstImport[1]!.dedupeHash);
  });

  it('sugiere fusionar contra registros manuales a ±2 días y detecta transferencias propias (Bre-B / PSE)', () => {
    const match = findManualMergeCandidate(
      'acc-1',
      { bookedOn: '2026-10-21', amountMinor: -pesosToMinor(42_500), description: 'RESTAURANTE' },
      [
        {
          id: 'man-1',
          accountId: 'acc-1',
          bookedOn: '2026-10-20',
          amountMinor: -pesosToMinor(42_500),
          description: 'Almuerzo registrado a mano',
          source: 'manual',
        },
      ],
    );
    expect(match?.id).toBe('man-1');

    const ownTransfers = detectOwnTransferPairs([
      { accountId: 'acc-bancolombia', bookedOn: '2026-10-22', amountMinor: -pesosToMinor(500_000) },
      { accountId: 'acc-nequi', bookedOn: '2026-10-23', amountMinor: pesosToMinor(500_000) },
    ]);
    expect(ownTransfers).toHaveLength(1);
    expect(ownTransfers[0]!.outflowAccountId).toBe('acc-bancolombia');
    expect(ownTransfers[0]!.inflowAccountId).toBe('acc-nequi');
  });

  it('escapa celdas con fórmulas (=, +, -, @) al exportar CSV y valida esquemas Zod', () => {
    expect(sanitizeCsvCell('=cmd|"/c calc"!A0')).toBe('\'=cmd|"/c calc"!A0');
    expect(sanitizeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(sanitizeCsvCell('-100')).toBe("'-100");
    expect(sanitizeCsvCell('@HYPERLINK')).toBe("'@HYPERLINK");

    const csv = exportTransactionsToCsv([
      {
        id: '1',
        bookedOn: '2026-10-24',
        kind: 'expense',
        accountName: 'Bancolombia',
        categoryName: 'Alimentación',
        description: '=MALICIOUS()',
        amountPesos: -42500,
      },
    ]);
    expect(csv).toContain("'=MALICIOUS()");

    expect(
      createAccountSchema.safeParse({
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Bolsillo sin padre',
        type: 'pocket',
        openingBalanceMinor: 0,
        openingDate: '2026-10-24',
      }).success,
    ).toBe(false);

    expect(
      createTransactionSchema.safeParse({
        id: '11111111-1111-4111-8111-111111111111',
        kind: 'expense',
        accountId: '22222222-2222-4222-8222-222222222222',
        amountMinor: 4250000,
        bookedOn: '2026-10-24',
        description: 'Almuerzo',
      }).success,
    ).toBe(true);

    expect(
      createTransferSchema.safeParse({
        id: '11111111-1111-4111-8111-111111111111',
        fromAccountId: '22222222-2222-4222-8222-222222222222',
        toAccountId: '22222222-2222-4222-8222-222222222222',
        amountMinor: 100000,
        bookedOn: '2026-10-24',
      }).success,
    ).toBe(false);
  });
});
