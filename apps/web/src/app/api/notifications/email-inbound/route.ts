import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { broadcastSseEvent } from '@/lib/realtime/sse-hub';
import { processNotifications } from '@/lib/notifications/process';
import { htmlToText, tokenFromRecipients, userPrefixFromToken } from '@/lib/notifications/text';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Correo entrante: alertas bancarias reenviadas desde Gmail/Outlook a pagos+<token>@<dominio>.
 *
 * Acepta el JSON de Postmark Inbound y un formato genérico ({ from, to, subject, text, html, messageId }),
 * que es el que envía el worker de Cloudflare Email Routing incluido en infra/email-worker.
 * Seguridad: solo el proveedor conoce INBOUND_EMAIL_SECRET (encabezado x-ff-inbound-secret o ?secret=).
 */
interface InboundBody {
  // Genérico
  from?: string;
  to?: string | string[];
  subject?: string;
  text?: string;
  html?: string;
  messageId?: string;
  // Postmark
  From?: string;
  FromFull?: { Email?: string };
  To?: string;
  ToFull?: Array<{ Email?: string }>;
  OriginalRecipient?: string;
  Subject?: string;
  TextBody?: string;
  HtmlBody?: string;
  MessageID?: string;
  Headers?: Array<{ Name?: string; Value?: string }>;
}

function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function emailAddress(value: string | undefined): string {
  return (value ?? '').match(/[^\s<>"]+@[^\s<>"]+/)?.[0]?.toLowerCase() ?? '';
}

export async function POST(request: NextRequest) {
  const expected = process.env.INBOUND_EMAIL_SECRET;
  if (!expected) {
    return NextResponse.json({ ok: false, error: 'El correo entrante no está configurado.' }, { status: 503 });
  }
  const provided = request.headers.get('x-ff-inbound-secret') || request.nextUrl.searchParams.get('secret') || '';
  if (!secretMatches(provided, expected)) {
    return NextResponse.json({ ok: false, error: 'No autorizado.' }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as InboundBody;
  const headerValue = (name: string) => body.Headers?.find((h) => h.Name?.toLowerCase() === name)?.Value ?? '';
  const recipients = [
    ...(Array.isArray(body.to) ? body.to : [body.to ?? '']),
    body.To ?? '',
    body.OriginalRecipient ?? '',
    ...(body.ToFull ?? []).map((t) => t.Email ?? ''),
    headerValue('x-forwarded-to'),
    headerValue('delivered-to'),
  ];
  const token = tokenFromRecipients(recipients);
  const userPrefix = token ? userPrefixFromToken(token) : null;
  if (!userPrefix) {
    // Se responde 200 para que el proveedor no reintente un correo que nunca podrá asignarse
    return NextResponse.json({ ok: true, ignored: 'Destinatario sin enlace personal de FinanceFlow.' });
  }

  const from = emailAddress(body.FromFull?.Email ?? body.From ?? body.from);
  const subject = (body.Subject ?? body.subject ?? '').slice(0, 300);
  const text = body.TextBody || body.text || htmlToText(body.HtmlBody || body.html || '');

  // Gmail exige confirmar el reenvío: se le muestra el código al usuario dentro de FinanceFlow
  if (from === 'forwarding-noreply@google.com') {
    const code =
      text.match(/(?:c[oó]digo de confirmaci[oó]n|confirmation code)\D{0,20}(\d{6,12})/i)?.[1] ??
      subject.match(/\(#(\d{6,12})\)/)?.[1] ??
      null;
    const link = text.match(/https:\/\/mail(?:-settings)?\.google\.com\/mail\/[^\s<>"]+/)?.[0] ?? null;
    broadcastSseEvent({
      type: 'inbound_email_verification',
      summary: 'Código de confirmación de Gmail',
      payload: { code, link, tokenUserPrefix: userPrefix },
      audience: { userPrefix },
    });
    return NextResponse.json({ ok: true, verification: Boolean(code) });
  }

  const result = await processNotifications({
    userPrefix,
    source: 'email_forward',
    items: [{ text: `${subject}\n${text}`.slice(0, 5000) }],
    senderEmail: from,
    stableIds: true,
    idSeed: body.MessageID || body.messageId || undefined,
  });

  return NextResponse.json({ ok: true, detections: result.detections.length, duplicates: result.duplicates });
}
