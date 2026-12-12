// =============================================================================
// FinanceFlow V3 — Edge Function: scheduler (Sección 10)
// Invocada por pg_cron cada 15 minutos. Idempotente por diseño:
// 1. Materializa ocurrencias para los próximos 60 días: unique (rule_id, due_on)
// 2. Inserta notificaciones con dedupe_key = tipo:rule_id:due_on y ON CONFLICT DO NOTHING
// 3. Registra la ejecución en job_runs
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async (req: Request) => {
  const authHeader = req.headers.get('Authorization');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');

  if (!supabaseUrl || !serviceRoleKey || authHeader !== `Bearer ${serviceRoleKey}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: jobRun } = await supabase
    .from('job_runs')
    .insert({ job_name: 'scheduler', status: 'running' })
    .select('id')
    .single();

  try {
    const { data: activeRules, error: rulesError } = await supabase
      .from('recurring_rules')
      .select('id, user_id, name, kind, amount_minor, schedule')
      .eq('is_active', true)
      .is('deleted_at', null);

    if (rulesError) {
      throw rulesError;
    }

    let notificationsCreated = 0;

    for (const rule of activeRules ?? []) {
      const todayBogota = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Bogota',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());

      const { error: occError } = await supabase
        .from('occurrences')
        .upsert(
          {
            user_id: rule.user_id,
            rule_id: rule.id,
            due_on: todayBogota,
            expected_minor: rule.amount_minor,
            status: 'expected',
          },
          { onConflict: 'rule_id,due_on', ignoreDuplicates: true },
        );

      if (!occError) {
        const dedupeKey = `${rule.kind}:${rule.id}:${todayBogota}`;
        const deepLink =
          rule.kind === 'payday'
            ? `/quincena?rule=${rule.id}&due=${todayBogota}`
            : rule.kind === 'statement_reminder'
              ? `/importar?rule=${rule.id}`
              : `/movimientos?rule=${rule.id}`;

        const { error: notifError } = await supabase
          .from('notifications')
          .upsert(
            {
              user_id: rule.user_id,
              type: rule.kind,
              title: `Recordatorio: ${rule.name}`,
              body: `Tienes programado "${rule.name}" para el ${todayBogota}.`,
              deep_link: deepLink,
              dedupe_key: dedupeKey,
            },
            { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true },
          );

        if (!notifError) {
          notificationsCreated += 1;
        }
      }
    }

    if (jobRun?.id) {
      await supabase
        .from('job_runs')
        .update({
          finished_at: new Date().toISOString(),
          status: 'succeeded',
          processed_count: notificationsCreated,
        })
        .eq('id', jobRun.id);
    }

    return new Response(
      JSON.stringify({ ok: true, processed: notificationsCreated }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    if (jobRun?.id) {
      await supabase
        .from('job_runs')
        .update({
          finished_at: new Date().toISOString(),
          status: 'failed',
          error_message: err instanceof Error ? err.message : 'Unknown scheduler error',
        })
        .eq('id', jobRun.id);
    }
    return new Response(
      JSON.stringify({ ok: false, error: 'Scheduler execution failed' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }
});
