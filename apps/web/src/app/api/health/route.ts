import { NextResponse } from 'next/server';
import { getColombiaNow, getGmfMonthlyExemptionLimitMinor, minorToPesos } from '@financeflow/core';

export async function GET() {
  const nowBogota = getColombiaNow();
  const hasSupabaseEnv = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

  return NextResponse.json({
    status: 'ok',
    service: 'financeflow-web',
    version: '3.0.0-mvp',
    region: 'CO',
    timezone: 'America/Bogota',
    colombiaCivilDate: nowBogota.date,
    gmfMonthlyExemptionPesos2026: minorToPesos(getGmfMonthlyExemptionLimitMinor(2026)),
    supabaseConfigured: hasSupabaseEnv,
  });
}
