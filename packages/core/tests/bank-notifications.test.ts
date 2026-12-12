import { describe, expect, it } from 'vitest';
import {
  identifyBank,
  notificationFingerprint,
  parseBankNotification,
  parseCopAmountText,
  splitCapturedNotifications,
} from '../src';

describe('parseCopAmountText', () => {
  it('lee formatos colombianos y de Apple Pay en centavos', () => {
    expect(parseCopAmountText('$18.500')).toBe(1_850_000);
    expect(parseCopAmountText('$ 18.500,50')).toBe(1_850_050);
    expect(parseCopAmountText('COP 18.500,00')).toBe(1_850_000);
    expect(parseCopAmountText('18,500.00')).toBe(1_850_000);
    expect(parseCopAmountText('$1.234.567')).toBe(123_456_700);
    expect(parseCopAmountText('18500')).toBe(1_850_000);
    expect(parseCopAmountText(18500.5)).toBe(1_850_050);
  });

  it('rechaza textos sin monto', () => {
    expect(parseCopAmountText('sin monto')).toBeNull();
    expect(parseCopAmountText('$0')).toBeNull();
  });
});

describe('parseBankNotification', () => {
  it('lee un pago de Nequi enviado como notificación de la app', () => {
    const r = parseBankNotification('Nequi: Pagaste $18.500 en TIENDAS D1 MEDELLIN. Tu saldo disponible es $250.000');
    expect(r?.amountMinor).toBe(1_850_000);
    expect(r?.kind).toBe('expense');
    expect(r?.bank.shortName).toBe('Nequi');
    expect(r?.merchant).toBe('TIENDAS D1 MEDELLIN');
    expect(r?.city).toBe('Medellín');
  });

  it('ignora el saldo y toma el monto del movimiento', () => {
    const r = parseBankNotification('Saldo disponible $900.000. Compraste $42.500 en JUAN VALDEZ con tu tarjeta');
    expect(r?.amountMinor).toBe(4_250_000);
  });

  it('detecta ingresos y remitente', () => {
    const r = parseBankNotification('Bancolombia le informa abono por $2.400.000 de SURA S.A.S.');
    expect(r?.kind).toBe('income');
    expect(r?.merchant).toBe('Abono de SURA S.A.S');
  });

  it('usa el dominio del correo para identificar el banco', () => {
    expect(identifyBank('Alerta de compra', 'alertas@bancolombia.com.co').shortName).toBe('Bancolombia');
  });

  it('descarta códigos de verificación', () => {
    expect(parseBankNotification('Tu código de verificación es 482913')).toBeNull();
  });
});

describe('splitCapturedNotifications', () => {
  it('separa varias notificaciones de una captura', () => {
    const ocr = ['NEQUI', 'ahora', 'Pagaste $18.500 en TIENDAS D1.', 'Nu', 'hace 5 min', 'Compra aprobada por $85.900 en CREPES & WAFFLES', 'WhatsApp', 'Mamá: ¿vienes a almorzar?'].join('\n');
    const blocks = splitCapturedNotifications(ocr);
    expect(blocks).toHaveLength(2);
    expect(parseBankNotification(blocks[0]!)?.amountMinor).toBe(1_850_000);
    expect(parseBankNotification(blocks[1]!)?.amountMinor).toBe(8_590_000);
  });

  it('reconoce el banco por el encabezado y no mezcla avisos de otras apps', () => {
    const ocr = ['Nu', 'hace 5 min', 'Compra aprobada por $85.900 en CREPES & WAFFLES', 'WhatsApp', 'Mamá: ¿vienes a almorzar?'].join('\n');
    const [block] = splitCapturedNotifications(ocr);
    const parsed = parseBankNotification(block!);
    expect(parsed?.bank.shortName).toBe('Nu');
    expect(parsed?.merchant).toBe('CREPES & WAFFLES');
  });

  it('mantiene en el mismo aviso el comercio que viene en la línea siguiente', () => {
    const ocr = ['Bancolombia', 'ahora', 'Compraste $42.500', 'en JUAN VALDEZ', 'Nequi', 'Recibiste $50.000 de Ana'].join('\n');
    const blocks = splitCapturedNotifications(ocr);
    expect(blocks).toHaveLength(2);
    expect(parseBankNotification(blocks[0]!)?.merchant).toBe('JUAN VALDEZ');
    expect(parseBankNotification(blocks[1]!)?.kind).toBe('income');
  });

  it('da la misma huella aunque cambie la hora relativa', () => {
    expect(notificationFingerprint('Nu hace 5 min Compra por $85.900 en CREPES')).toBe(
      notificationFingerprint('Nu hace 12 min Compra por $85.900 en CREPES'),
    );
  });
});
