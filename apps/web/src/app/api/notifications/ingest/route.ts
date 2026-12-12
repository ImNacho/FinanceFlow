import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  detectColombianCity,
  identifyBank,
  parseCopAmountText,
  splitCapturedNotifications,
  UNKNOWN_BANK,
  type ParsedBankNotification,
} from '@financeflow/core';
import { processNotifications, type IncomingItem, type IngestSource, type VoiceSettings } from '@/lib/notifications/process';
import { htmlToText, userPrefixFromToken } from '@/lib/notifications/text';
import { checkRateLimit } from '@/lib/api/rate-limit';
import { readRealtimeStore } from '@/lib/realtime/sse-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CoordValueSchema = z.union([z.number(), z.string().max(32)]).optional();

const IngestBodySchema = z
  .object({
    text: z.string().max(25_000).optional(),
    message: z.string().max(25_000).optional(),
    token: z.string().max(120).optional(),
    source: z.string().max(40).optional(),
    merchant: z.string().max(120).optional(),
    amount: z.union([z.string().max(40), z.number()]).optional(),
    card: z.string().max(120).optional(),
    subject: z.string().max(400).optional(),
    body: z.string().max(25_000).optional(),
    html: z.string().max(80_000).optional(),
    from: z.string().max(250).optional(),
    messageId: z.string().max(350).optional(),
    app: z.string().max(80).optional(),
    title: z.string().max(250).optional(),
    lat: CoordValueSchema,
    lon: CoordValueSchema,
    latitude: CoordValueSchema,
    longitude: CoordValueSchema,
    accuracy: CoordValueSchema,
    location: z
      .object({
        lat: CoordValueSchema,
        lon: CoordValueSchema,
        latitude: CoordValueSchema,
        longitude: CoordValueSchema,
      })
      .optional(),
    address: z.string().max(200).optional(),
    settings: z
      .object({
        siriVoiceStyle: z.enum(['minimal', 'detailed', 'financial', 'custom']).optional(),
        enableVoiceSpeech: z.boolean().optional(),
        customSpeechTemplate: z.string().max(300).optional(),
      })
      .optional(),
  })
  .passthrough();

type IngestRequestBody = z.infer<typeof IngestBodySchema>;

const SOURCE_ALIASES: Record<string, IngestSource> = {
  sms: 'ios_shortcut',
  ios_shortcut: 'ios_shortcut',
  ios_shortcut_direct: 'ios_shortcut',
  wallet: 'apple_wallet',
  apple_wallet: 'apple_wallet',
  applepay: 'apple_wallet',
  correo: 'email',
  email: 'email',
  captura: 'ocr_capture',
  ocr_capture: 'ocr_capture',
  android: 'android',
  ios_simulator_web: 'ios_simulator_web',
  ios_location_test: 'ios_location_test',
};

/** Acepta números o texto con coma decimal («6,2088»), como los envía Atajos en español. */
function toCoordinate(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const parsed = Number(value.trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function str(value: unknown, max = 4000): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Apple Pay entrega comercio, importe y tarjeta por separado: no hace falta adivinar desde un texto. */
function walletItem(body: IngestRequestBody): IncomingItem | null {
  const merchant = str(body.merchant, 80);
  const card = str(body.card, 80);
  const amountRaw = typeof body.amount === 'number' ? body.amount : str(body.amount, 40);
  const isRefund = typeof amountRaw === 'string' ? /^-|reembolso|devoluci/i.test(amountRaw) : amountRaw < 0;
  const amountMinor = parseCopAmountText(typeof amountRaw === 'number' ? Math.abs(amountRaw) : amountRaw);
  if (!amountMinor) return null;
  const bank = identifyBank(card);
  const parsed: ParsedBankNotification = {
    amountMinor,
    kind: isRefund ? 'income' : 'expense',
    bank: bank === UNKNOWN_BANK ? { name: card ? `${card} (Apple Pay)` : 'Apple Pay', shortName: card || 'Apple Pay' } : bank,
    merchant: merchant || 'Compra con Apple Pay',
    city: detectColombianCity(merchant),
  };
  return { text: `Apple Pay: ${isRefund ? 'reembolso' : 'compra'} de ${amountRaw} en ${merchant} con ${card}`, parsed };
}

/** GET: estado del servicio y formatos aceptados (sin datos de usuarios). */
export async function GET() {
  return NextResponse.json({
    service: 'FinanceFlow — recepción de avisos bancarios',
    status: 'online',
    sources: ['sms', 'wallet', 'correo', 'captura', 'android'],
    expectedMethod: 'POST',
  });
}

export async function POST(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const contentType = request.headers.get('content-type') || '';
    let rawBody: unknown = {};
    if (contentType.includes('application/json')) {
      rawBody = await request.json().catch(() => ({}));
    } else {
      rawBody = { text: await request.text() };
    }

    const parsedBody = IngestBodySchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          ok: false,
          error: 'El formato del aviso enviado no es válido.',
          speech: 'FinanceFlow no pudo leer el formato del aviso.',
        },
        { status: 400 },
      );
    }
    const body = parsedBody.data;

    const token =
      params.get('token') ||
      request.headers.get('x-ff-token') ||
      (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') ||
      str(body.token, 80);
    const userPrefix = userPrefixFromToken(token);
    if (!userPrefix) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Falta tu enlace personal. Copia de nuevo el enlace desde FinanceFlow y pégalo en el atajo.',
          speech: 'FinanceFlow no reconoció tu enlace personal.',
        },
        { status: 401 },
      );
    }

    // Si el usuario tiene un hash de token registrado/revocado en servidor, se verifica en tiempo constante
    const registeredHash = readRealtimeStore().ingestTokenHashes?.[userPrefix];
    if (registeredHash) {
      const providedHash = createHash('sha256').update(token.trim(), 'utf-8').digest('hex');
      const a = Buffer.from(providedHash, 'utf-8');
      const b = Buffer.from(registeredHash, 'utf-8');
      if (registeredHash === 'REVOKED' || a.length !== b.length || !timingSafeEqual(a, b)) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Este enlace personal fue reemplazado o revocado. Copia tu enlace actual desde FinanceFlow.',
            speech: 'Este enlace de FinanceFlow ya no está activo.',
          },
          { status: 401 },
        );
      }
    }

    // Límite de tasa: máx. 60 avisos por minuto por usuario/IP para evitar abuso del endpoint público
    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'local';
    const rate = checkRateLimit(`ingest:${userPrefix}:${clientIp}`, {
      limit: 60,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Demasiados avisos seguidos. Espera unos segundos e inténtalo de nuevo.',
          speech: 'Demasiados avisos seguidos. Intenta en unos segundos.',
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rate.retryAfterSeconds) },
        },
      );
    }

    const source: IngestSource =
      SOURCE_ALIASES[str(body.source, 40).toLowerCase()] ?? SOURCE_ALIASES[(params.get('fuente') ?? '').toLowerCase()] ?? 'ios_shortcut';

    // La voz puede venir en el enlace (?voz=minimal|financial|off) cuando no hay ajustes en el cuerpo
    let settings: VoiceSettings | undefined = body.settings;
    if (!settings) {
      const voz = params.get('voz');
      if (voz === 'off') settings = { enableVoiceSpeech: false };
      else if (voz === 'minimal' || voz === 'financial') settings = { siriVoiceStyle: voz };
    }

    let items: IncomingItem[] = [];
    let senderEmail: string | undefined;
    let bankHint: string | undefined;
    let stableIds = false;
    let idSeed: string | undefined;

    switch (source) {
      case 'apple_wallet': {
        const item = walletItem(body);
        items = item ? [item] : str(body.text) ? [{ text: str(body.text) }] : [];
        break;
      }
      case 'email': {
        const subject = str(body.subject, 300);
        const content = body.html ? htmlToText(str(body.html, 60_000)) : str(body.body ?? body.text, 20_000);
        items = subject || content ? [{ text: `${subject}\n${content}`.slice(0, 5000) }] : [];
        senderEmail = str(body.from, 200) || undefined;
        stableIds = true;
        idSeed = str(body.messageId, 300) || undefined;
        break;
      }
      case 'ocr_capture': {
        // Una captura puede traer varias notificaciones; el mismo aviso en otra captura no se duplica
        items = splitCapturedNotifications(str(body.text, 20_000)).map((text) => ({ text }));
        stableIds = true;
        break;
      }
      case 'android': {
        const app = str(body.app, 60);
        const title = str(body.title, 200);
        const text = str(body.text ?? body.message, 2000);
        items = text || title ? [{ text: `${app}: ${title}. ${text}` }] : [];
        bankHint = app || undefined;
        break;
      }
      default: {
        const text = str(body.text ?? body.message, 4000);
        items = text ? [{ text }] : [];
      }
    }

    if (items.length === 0) {
      return NextResponse.json({
        ok: true,
        detected: null,
        detections: [],
        speech: source === 'ocr_capture' ? 'No vi ningún pago en la captura.' : 'No encontré ningún pago en ese aviso.',
        message: 'No se encontró ningún movimiento con monto.',
      });
    }

    const result = await processNotifications({
      userPrefix,
      source,
      items,
      settings,
      senderEmail,
      bankHint,
      stableIds,
      idSeed,
      device: {
        lat: toCoordinate(body.lat ?? body.latitude ?? body.location?.lat ?? body.location?.latitude),
        lon: toCoordinate(body.lon ?? body.longitude ?? body.location?.lon ?? body.location?.longitude),
        accuracy: toCoordinate(body.accuracy),
        address: str(body.address, 160),
      },
    });

    return NextResponse.json({
      ok: true,
      status: 'success',
      speech: result.speech,
      message:
        result.detections.length > 0
          ? `${result.detections.length} movimiento(s) recibido(s).`
          : result.duplicates > 0
            ? 'El aviso ya estaba registrado.'
            : 'No se encontró ningún movimiento con monto.',
      detected: result.detections[0] ?? null,
      detections: result.detections,
      duplicates: result.duplicates,
      skipped: result.skipped,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'No se pudo procesar el aviso. Inténtalo de nuevo en unos segundos.',
        speech: 'FinanceFlow no pudo procesar el aviso.',
      },
      { status: 500 },
    );
  }
}
