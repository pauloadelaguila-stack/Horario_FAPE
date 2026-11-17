import { describe, expect, it } from 'vitest';
import { HorariosFape } from '../src/components/horarios-fape.js';
import type { ScheduleResult } from '../src/core/types.js';

type Internals = {
  _currentWeekIndex(data: ScheduleResult, todayIso: string): number;
  _weekMonthLabel(dates: string[]): string;
};

function setup(): Internals {
  return new HorariosFape() as unknown as Internals;
}

function week(start: string): { label: string; dates: string[] } {
  const [y, m, d] = start.split('-').map(Number) as [number, number, number];
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(y, m - 1, d + i);
    dates.push(
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`,
    );
  }
  return { label: `Semana ${start}`, dates };
}

describe('_currentWeekIndex', () => {
  const data = {
    weeks: [week('2026-11-16'), week('2026-11-23'), week('2026-11-30')],
  } as unknown as ScheduleResult;

  it('hoy en la semana 1 -> 0', () => {
    expect(setup()._currentWeekIndex(data, '2026-11-18')).toBe(0);
  });
  it('hoy en la semana 3 -> 2', () => {
    expect(setup()._currentWeekIndex(data, '2026-12-04')).toBe(2);
  });
  it('un día antes del inicio -> -1', () => {
    expect(setup()._currentWeekIndex(data, '2026-11-15')).toBe(-1);
  });
  it('un día después del final -> -1', () => {
    expect(setup()._currentWeekIndex(data, '2026-12-07')).toBe(-1);
  });
});

describe('_weekMonthLabel', () => {
  it('semana toda en noviembre', () => {
    expect(setup()._weekMonthLabel(week('2026-11-16').dates)).toBe('Noviembre 2026');
  });
  it('2026-11-30..2026-12-06 -> Diciembre 2026', () => {
    expect(setup()._weekMonthLabel(week('2026-11-30').dates)).toBe('Diciembre 2026');
  });
  it('2026-12-28..2027-01-03 -> Diciembre 2026', () => {
    expect(setup()._weekMonthLabel(week('2026-12-28').dates)).toBe('Diciembre 2026');
  });
  it('2026-10-26..2026-11-01 -> Octubre 2026', () => {
    expect(setup()._weekMonthLabel(week('2026-10-26').dates)).toBe('Octubre 2026');
  });
});
