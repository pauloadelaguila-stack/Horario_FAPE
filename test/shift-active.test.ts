import { describe, it, expect } from 'vitest';
import { isTurnoActiveAt, MADRUGADA, MANANA, INTERMEDIO, TARDE } from '../src/core/models';

describe('isTurnoActiveAt', () => {
  it('Madrugada: activo a las 00:00 y 07:59, no activo a las 08:00', () => {
    expect(isTurnoActiveAt(MADRUGADA, new Date(2026, 0, 1, 0, 0))).toBe(true);
    expect(isTurnoActiveAt(MADRUGADA, new Date(2026, 0, 1, 7, 59))).toBe(true);
    expect(isTurnoActiveAt(MADRUGADA, new Date(2026, 0, 1, 8, 0))).toBe(false);
  });

  it('Mañana: activo a las 08:00 y 16:59, no activo a las 17:00 ni a las 07:59', () => {
    expect(isTurnoActiveAt(MANANA, new Date(2026, 0, 1, 8, 0))).toBe(true);
    expect(isTurnoActiveAt(MANANA, new Date(2026, 0, 1, 16, 59))).toBe(true);
    expect(isTurnoActiveAt(MANANA, new Date(2026, 0, 1, 17, 0))).toBe(false);
    expect(isTurnoActiveAt(MANANA, new Date(2026, 0, 1, 7, 59))).toBe(false);
  });

  it('Intermedio: activo a las 11:00 y 19:59, no activo a las 20:00 ni a las 10:59', () => {
    expect(isTurnoActiveAt(INTERMEDIO, new Date(2026, 0, 1, 11, 0))).toBe(true);
    expect(isTurnoActiveAt(INTERMEDIO, new Date(2026, 0, 1, 19, 59))).toBe(true);
    expect(isTurnoActiveAt(INTERMEDIO, new Date(2026, 0, 1, 20, 0))).toBe(false);
    expect(isTurnoActiveAt(INTERMEDIO, new Date(2026, 0, 1, 10, 59))).toBe(false);
  });

  it('Tarde: activo a las 16:00 y 23:59, no activo a medianoche ni a las 15:59', () => {
    expect(isTurnoActiveAt(TARDE, new Date(2026, 0, 1, 16, 0))).toBe(true);
    expect(isTurnoActiveAt(TARDE, new Date(2026, 0, 1, 23, 59))).toBe(true);
    expect(isTurnoActiveAt(TARDE, new Date(2026, 0, 1, 0, 0))).toBe(false);
    expect(isTurnoActiveAt(TARDE, new Date(2026, 0, 1, 15, 59))).toBe(false);
  });

  it('no asume exclusividad: a las 12:00 Mañana e Intermedio están activos a la vez', () => {
    const noon = new Date(2026, 0, 1, 12, 0);
    expect(isTurnoActiveAt(MANANA, noon)).toBe(true);
    expect(isTurnoActiveAt(INTERMEDIO, noon)).toBe(true);
  });
});
