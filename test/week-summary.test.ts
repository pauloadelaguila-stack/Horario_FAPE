import { describe, expect, it } from 'vitest';
import { HorariosFape } from '../src/components/horarios-fape.js';
import { generateSchedule } from '../src/core/engine.js';
import type { Employee } from '../src/core/models.js';
import type { ScheduleResult } from '../src/core/types.js';

/**
 * Resumen por persona de cada semana (diseño "Tarjetas por persona",
 * 2026-11-15): se prueba la lógica pura `_personSummaryForWeek` sobre
 * resultados reales del motor (mismo patrón de instancia que
 * test/drag-swap.test.ts).
 */
type Summary = {
  nombre: string;
  iniciales: string;
  turnos: number;
  descansos: string[];
  vacaciones: string[];
  feriados: string[];
  sinTurno: boolean;
};
type Internals = {
  _personSummaryForWeek(data: ScheduleResult, week: ScheduleResult['weeks'][number], weekIndex: number): Summary[];
};

const START = new Date(2026, 10, 2); // lunes 2026-11-02

function team(n: number, extra: Partial<Record<string, Partial<Employee>>> = {}): Employee[] {
  const names = ['Junior', 'Angela', 'Marco', 'Daniel', 'Alfredo', 'Beatriz', 'Carlos'];
  return names.slice(0, n).map((nombre, i) => ({
    nombre,
    tipo: i === 0 ? 'Fape' : 'Devos',
    disponible: true,
    correo: `${nombre.toLowerCase()}@x.pe`,
    ...(extra[nombre] ?? {}),
  }));
}

function run(emps: Employee[], holidays: Record<string, string> = {}): ScheduleResult {
  let result: ScheduleResult | undefined;
  for (const ev of generateSchedule(START, emps, holidays)) {
    if (ev.type === 'result') result = ev.data;
  }
  return result!;
}

const el = new HorariosFape() as unknown as Internals;

describe('_personSummaryForWeek', () => {
  it('equipo de 6 sin feriados: 6 turnos y exactamente 1 descanso Vie/Sáb/Dom por persona', () => {
    const data = run(team(6));
    const week = data.weeks[0]!;
    const rows = el._personSummaryForWeek(data, week, 0);
    expect(rows).toHaveLength(6);
    for (const r of rows) {
      expect(r.turnos).toBe(6);
      expect(r.descansos).toHaveLength(1);
      expect(r.descansos[0]).toMatch(/^(Vie|Sáb|Dom) \d{1,2}$/);
      expect(r.vacaciones).toEqual([]);
      expect(r.feriados).toEqual([]);
      expect(r.sinTurno).toBe(false);
    }
    expect(rows[0]!.iniciales).toBe('JU');
  });

  it('vacación de 3 días seguidos: un tramo "(3 días)" y menos turnos', () => {
    const base = el._personSummaryForWeek(run(team(6)), run(team(6)).weeks[0]!, 0);
    const emps = team(6, { Marco: { vacaciones: [{ inicio: '2026-11-03', fin: '2026-11-05' }] } });
    const data = run(emps);
    const rows = el._personSummaryForWeek(data, data.weeks[0]!, 0);
    const marco = rows.find((r) => r.nombre === 'Marco')!;
    expect(marco.vacaciones).toHaveLength(1);
    expect(marco.vacaciones[0]).toContain('(3 días)');
    expect(marco.vacaciones[0]).toMatch(/^Mar 3 – Jue 5/);
    expect(marco.turnos).toBeLessThan(base.find((r) => r.nombre === 'Marco')!.turnos);
  });

  it('feriado en día de semana: una persona Fape lo ve en `feriados`', () => {
    const data = run(team(6), { '2026-11-04': 'Feriado de prueba' });
    const rows = el._personSummaryForWeek(data, data.weeks[0]!, 0);
    const junior = rows.find((r) => r.nombre === 'Junior')!;
    expect(junior.feriados).toContain('Mié 4');
    // Devos no tiene feriado
    expect(rows.find((r) => r.nombre === 'Angela')!.feriados).toEqual([]);
  });

  it('equipo de 7: alguien en banca una semana tiene sinTurno', () => {
    const data = run(team(7));
    const banca = data.weeks.some((week, wi) =>
      el._personSummaryForWeek(data, week, wi).some((r) => r.sinTurno),
    );
    expect(banca).toBe(true);
  });
});
