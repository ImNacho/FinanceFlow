import { describe, expect, it } from 'vitest';
import { detectColombianCity } from '../src';

describe('detectColombianCity', () => {
  it('detecta la ciudad pegada al comercio en avisos bancarios', () => {
    expect(detectColombianCity('Compra por $165.000 en D1 MEDELLIN con tu tarjeta')).toBe('Medellín');
    expect(detectColombianCity('Bancolombia: compraste en EXITO BOGOTA D.C.')).toBe('Bogotá');
    expect(detectColombianCity('Pago en OLIMPICA SANTA MARTA aprobado')).toBe('Santa Marta');
  });

  it('ignora mayúsculas y tildes', () => {
    expect(detectColombianCity('compra en Juan Valdez Itagüí')).toBe('Itagüí');
    expect(detectColombianCity('COMPRA EN JUAN VALDEZ ITAGUI')).toBe('Itagüí');
  });

  it('solo coincide por palabra completa', () => {
    expect(detectColombianCity('Compra en BELLOTA STORE')).toBeNull();
    expect(detectColombianCity('Pago CALIDAD TOTAL SAS')).toBeNull();
  });

  it('devuelve null si no hay ciudad', () => {
    expect(detectColombianCity('Nu: Compra aprobada por $85.900 en CREPES & WAFFLES')).toBeNull();
  });
});
