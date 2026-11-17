import { describe, expect, it } from 'vitest';
import { HorariosFape } from '../src/components/horarios-fape.js';
import { activeShiftsAndCapacity } from '../src/core/engine.js';
import type { Employee } from '../src/core/models.js';

type SkeletonInternals = {
  _team: Employee[];
  _result: unknown;
  _skeletonShape(): { weeks: number; maxCap: number; shifts: { cap: number }[] };
};

function makeTeam(total: number, unavailable = 0): Employee[] {
  return Array.from({ length: total }, (_, i) => ({
    nombre: `P${i + 1}`,
    tipo: 'Fape',
    disponible: i >= total - unavailable,
  })) as unknown as Employee[];
}

function setup(available: number, unavailable = 0): SkeletonInternals {
  const el = new HorariosFape() as unknown as SkeletonInternals;
  const team = makeTeam(available + unavailable, 0).map((e, i) => ({ ...e, disponible: i < available }));
  el._team = team;
  return el;
}

describe('_skeletonShape', () => {
  it('con 6 disponibles: 4 turnos, capacidades del motor, maxCap 2, 5 semanas', () => {
    const shape = setup(6)._skeletonShape();
    const [active, cap] = activeShiftsAndCapacity(6);
    expect(shape.shifts).toHaveLength(4);
    expect(shape.shifts.map((s) => s.cap)).toEqual(active.map((s) => cap[s]));
    expect(shape.maxCap).toBe(2);
    expect(shape.weeks).toBe(5);
  });

  it('con 5 disponibles: 3 turnos (sin Intermedio)', () => {
    const shape = setup(5)._skeletonShape();
    expect(shape.shifts).toHaveLength(3);
    expect(shape.maxCap).toBe(2);
  });

  it('los no disponibles no cuentan', () => {
    const shape = setup(5, 2)._skeletonShape();
    expect(shape.shifts).toHaveLength(3);
  });

  it('usa la cantidad de semanas del resultado previo', () => {
    const el = setup(6);
    el._result = { weeks: [{}, {}, {}] };
    expect(el._skeletonShape().weeks).toBe(3);
  });
});
