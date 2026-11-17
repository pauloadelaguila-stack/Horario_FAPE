import { describe, expect, it } from 'vitest';
import { HorariosFape } from '../src/components/horarios-fape.js';
import { DESCANSO, FERIADO, SIN_ASIGNAR, VACACIONES } from '../src/core/models.js';
import type { ScheduleResult } from '../src/core/types.js';

/**
 * Validación del drag and drop: un swap no puede pisar el descanso, las
 * vacaciones o el feriado de quien llega a ese día. Ana (d1) se arrastra
 * sobre Beto (d2), así que Ana llega a d2 y Beto llega a d1.
 */
const D1 = '2026-11-02';
const D2 = '2026-11-03';
const ANA = { date: D1, shift: 'Mañana', index: 0 };
const BETO = { date: D2, shift: 'Tarde', index: 0 };

type SwapInternals = {
  _result: ScheduleResult;
  _dragWarning: string | null;
  _swapAssignments(a: typeof ANA, b: typeof BETO): void;
};

function setup(anaEnD2: string, betoEnD1: string): SwapInternals {
  const el = new HorariosFape() as unknown as SwapInternals;
  el._result = {
    active_shifts: ['Mañana', 'Tarde'],
    capacity: { Mañana: 2, Tarde: 1 },
    turnos_por_dia: {
      [D1]: { Mañana: ['Ana', 'Cris'], Tarde: ['Dani'] },
      [D2]: { Mañana: ['Cris'], Tarde: ['Beto'] },
    },
    grid: {
      Ana: { [D1]: 'Mañana', [D2]: anaEnD2 },
      Beto: { [D1]: betoEnD1, [D2]: 'Tarde' },
    },
  } as unknown as ScheduleResult;
  return el;
}

describe('_swapAssignments: no pisar descanso/vacaciones/feriado', () => {
  it.each([
    [DESCANSO, 'tiene descanso'],
    [VACACIONES, 'está de vacaciones'],
    [FERIADO, 'no labora por feriado'],
  ])('bloquea si quien arrastra tiene %s en el destino', (estado, frase) => {
    const el = setup(estado, SIN_ASIGNAR);
    el._swapAssignments(ANA, BETO);
    expect(el._dragWarning).toBe(`Ana ${frase} el ${D2}.`);
    expect(el._result.grid.Ana![D2]).toBe(estado);
    expect(el._result.turnos_por_dia[D2]!.Tarde).toEqual(['Beto']);
    expect(el._result.turnos_por_dia[D1]!.Mañana).toEqual(['Ana', 'Cris']);
  });

  it('bloquea si la persona reemplazada tiene un estado fijo en el origen', () => {
    const el = setup(SIN_ASIGNAR, DESCANSO);
    el._swapAssignments(ANA, BETO);
    expect(el._dragWarning).toBe(`Beto tiene descanso el ${D1}.`);
    expect(el._result.grid.Beto![D1]).toBe(DESCANSO);
    expect(el._result.turnos_por_dia[D1]!.Mañana).toEqual(['Ana', 'Cris']);
  });

  it('permite el swap si ninguno tiene un estado fijo', () => {
    const el = setup(SIN_ASIGNAR, SIN_ASIGNAR);
    el._swapAssignments(ANA, BETO);
    expect(el._dragWarning).toBeNull();
    expect(el._result.turnos_por_dia[D1]!.Mañana).toEqual(['Beto', 'Cris']);
    expect(el._result.turnos_por_dia[D2]!.Tarde).toEqual(['Ana']);
    expect(el._result.grid.Ana).toEqual({ [D1]: SIN_ASIGNAR, [D2]: 'Tarde' });
    expect(el._result.grid.Beto).toEqual({ [D1]: 'Mañana', [D2]: SIN_ASIGNAR });
  });
});

describe('_swapAssignments: turno que no existe ese día', () => {
  it('bloquea soltar sobre un turno inexistente y no modifica nada', () => {
    const el = setup(SIN_ASIGNAR, SIN_ASIGNAR);
    (el._result as ScheduleResult).day_shifts = { [D1]: ['Mañana', 'Tarde'], [D2]: ['Mañana'] };
    const turnosAntes = structuredClone(el._result.turnos_por_dia);
    const gridAntes = structuredClone(el._result.grid);
    el._swapAssignments(ANA, BETO);
    expect(el._dragWarning).toBe(`El ${D2} no hay turno Tarde.`);
    expect(el._result.turnos_por_dia).toEqual(turnosAntes);
    expect(el._result.grid).toEqual(gridAntes);
  });
});
