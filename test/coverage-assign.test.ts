import { describe, expect, it } from 'vitest';
import { HorariosFape } from '../src/components/horarios-fape.js';
import { DESCANSO, SIN_ASIGNAR } from '../src/core/models.js';
import type { Employee } from '../src/core/models.js';
import type { ScheduleResult } from '../src/core/types.js';

const D1 = '2026-12-27';
const TARGET = { date: D1, shift: 'Madrugada', index: 0 };

type CoverageInternals = {
  _result: ScheduleResult;
  _team: Employee[];
  _coverageTarget: typeof TARGET | null;
  _coverageEmployee: string;
  _manualAssignedKeys: Set<string>;
  _manualCoveredKeys: Set<string>;
  _calendarWarning: string | null;
  _openCoverageModal(pos: typeof TARGET): void;
  _confirmCoverageAssign(): void;
  _toggleGapCovered(): void;
  _removeAssignment(): void;
  _removeAssignmentOnly(): void;
};

function setup(): CoverageInternals {
  const el = new HorariosFape() as unknown as CoverageInternals;
  el._team = [
    { nombre: 'Marco', tipo: 'Devos', disponible: true },
    { nombre: 'Jose', tipo: 'Devos', disponible: true },
    { nombre: 'Daniel', tipo: 'Devos', disponible: true },
  ] as Employee[];
  el._result = {
    active_shifts: ['Madrugada', 'Mañana'],
    capacity: { Madrugada: 1, Mañana: 2 },
    turnos_por_dia: {
      [D1]: { Madrugada: [], Mañana: ['Daniel'] },
    },
    grid: {
      Marco: { [D1]: DESCANSO },
      Jose: { [D1]: SIN_ASIGNAR },
      Daniel: { [D1]: 'Mañana' },
    },
  } as unknown as ScheduleResult;
  return el;
}

describe('_openCoverageModal', () => {
  it('preselecciona a quien no tiene conflicto ese día (ni ya trabaja, ni descansa/vacaciones/feriado)', () => {
    const el = setup();
    el._openCoverageModal(TARGET);
    // Marco descansa, Daniel ya trabaja Mañana ese día -> Jose es el libre.
    expect(el._coverageEmployee).toBe('Jose');
  });
});

describe('_confirmCoverageAssign', () => {
  it('asigna al colaborador elegido y lo marca como asignación manual', () => {
    const el = setup();
    el._coverageTarget = TARGET;
    el._coverageEmployee = 'Jose';
    el._confirmCoverageAssign();
    expect(el._result.turnos_por_dia[D1]!.Madrugada).toEqual(['Jose']);
    expect(el._result.grid.Jose![D1]).toBe('Madrugada');
    expect(el._manualAssignedKeys.has(`${D1}|Madrugada|0`)).toBe(true);
  });

  it('permite asignar a alguien con descanso ese día (override explícito, caso excepcional)', () => {
    const el = setup();
    el._coverageTarget = TARGET;
    el._coverageEmployee = 'Marco';
    el._confirmCoverageAssign();
    expect(el._result.turnos_por_dia[D1]!.Madrugada).toEqual(['Marco']);
    expect(el._result.grid.Marco![D1]).toBe('Madrugada');
  });

  it('bloquea asignar a alguien que ya tiene otro turno asignado ese mismo día', () => {
    const el = setup();
    el._coverageTarget = TARGET;
    el._coverageEmployee = 'Daniel';
    el._confirmCoverageAssign();
    expect(el._result.turnos_por_dia[D1]!.Madrugada).toEqual([]);
    expect(el._calendarWarning).toBe(`Daniel ya tiene un turno asignado el ${D1}.`);
  });
});

describe('_toggleGapCovered', () => {
  it('marca y desmarca un hueco como cubierto sin asignar a nadie', () => {
    const el = setup();
    el._coverageTarget = TARGET;
    el._toggleGapCovered();
    expect(el._manualCoveredKeys.has(`${D1}|Madrugada|0`)).toBe(true);
    el._coverageTarget = TARGET;
    el._toggleGapCovered();
    expect(el._manualCoveredKeys.has(`${D1}|Madrugada|0`)).toBe(false);
  });
});

describe('_removeAssignment', () => {
  it('quita a la persona del turno y ese día queda como su descanso', () => {
    const el = setup();
    const pos = { date: D1, shift: 'Mañana', index: 0 };
    el._coverageTarget = pos;
    el._removeAssignment();
    // Mañana tiene cap(2) === maxCap(2) en este fixture (active_shifts
    // Madrugada+Mañana, capacity 1/2): `_setSlot` usa la rama de
    // sub-columna propia (`list[pos.index] = value`), que preserva el
    // largo del arreglo en vez de recortarlo — por eso queda [''] y no [].
    expect(el._result.turnos_por_dia[D1]!.Mañana).toEqual(['']);
    expect(el._result.grid.Daniel![D1]).toBe(DESCANSO);
  });

  it('no hace nada si la celda ya está vacía', () => {
    const el = setup();
    const pos = { date: D1, shift: 'Madrugada', index: 0 };
    el._coverageTarget = pos;
    el._removeAssignment();
    expect(el._result.turnos_por_dia[D1]!.Madrugada).toEqual([]);
  });
});

describe('_removeAssignmentOnly', () => {
  it('quita a la persona sin marcar descanso (queda sin asignar)', () => {
    const el = setup();
    const pos = { date: D1, shift: 'Mañana', index: 0 };
    el._coverageTarget = pos;
    el._removeAssignmentOnly();
    expect(el._result.turnos_por_dia[D1]!.Mañana).toEqual(['']);
    expect(el._result.grid.Daniel![D1]).toBe(SIN_ASIGNAR);
  });
});
