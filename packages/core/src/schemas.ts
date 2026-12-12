/**
 * FinanceFlow V3 — Esquemas de Validación Zod Compartidos (Sección 4 y 11)
 *
 * El mismo esquema Zod valida en el cliente, en el servidor y en Edge Functions.
 */

import { z } from 'zod';

export const civilDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD');

export const safeMinorSchema = z
  .number()
  .int('El monto debe ser un número entero en unidades menores')
  .refine((v) => Number.isSafeInteger(v), 'El monto debe ser un entero seguro');

export const positiveSafeMinorSchema = safeMinorSchema.refine(
  (v) => v > 0,
  'El monto debe ser mayor que cero',
);

export const accountTypeSchema = z.enum([
  'bank',
  'wallet',
  'cash',
  'pocket',
  'investment',
  'credit_card',
  'loan',
]);

export const createAccountSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
    type: accountTypeSchema,
    parentAccountId: z.string().uuid().nullable().optional(),
    institution: z.string().trim().max(80).optional(),
    openingBalanceMinor: safeMinorSchema,
    openingDate: civilDateSchema,
    isReserved: z.boolean().default(false),
    isGmfExempt: z.boolean().default(false),
    includeInNetWorth: z.boolean().default(true),
  })
  .refine((data) => (data.type === 'pocket' ? Boolean(data.parentAccountId) : true), {
    message: 'Un bolsillo debe estar asociado a una cuenta principal',
    path: ['parentAccountId'],
  });

export const createTransactionSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(['income', 'expense', 'adjustment', 'opening_balance']),
  accountId: z.string().uuid('Selecciona una cuenta válida'),
  amountMinor: positiveSafeMinorSchema,
  bookedOn: civilDateSchema,
  description: z.string().trim().min(1, 'Escribe una descripción').max(200),
  categoryId: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const createTransferSchema = z
  .object({
    id: z.string().uuid(),
    fromAccountId: z.string().uuid('Selecciona la cuenta de origen'),
    toAccountId: z.string().uuid('Selecciona la cuenta de destino'),
    amountMinor: positiveSafeMinorSchema,
    bookedOn: civilDateSchema,
    description: z.string().trim().min(1).max(200).default('Transferencia entre cuentas'),
  })
  .refine((data) => data.fromAccountId !== data.toAccountId, {
    message: 'La cuenta de origen y destino deben ser distintas',
    path: ['toAccountId'],
  });

export const createGoalSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1, 'El nombre de la meta es obligatorio').max(80),
  targetMinor: positiveSafeMinorSchema,
  targetDate: civilDateSchema.optional(),
  pocketAccountId: z.string().uuid('Selecciona el bolsillo vinculado a esta meta'),
});

export const configurePaydaySchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100).default('Pago de Nómina / Quincena'),
  frequency: z.enum(['biweekly', 'monthly']),
  daysOfMonth: z.array(z.number().int().min(1).max(31)).min(1).max(2),
  amountMinor: positiveSafeMinorSchema,
  accountId: z.string().uuid(),
  businessDayAdjustment: z
    .enum(['previous_business_day', 'next_business_day', 'none'])
    .default('previous_business_day'),
});
