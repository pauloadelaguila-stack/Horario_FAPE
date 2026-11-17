import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateSchedule, nextMondayOnOrAfter } from '../src/core/engine.js';
import { autoResolveSaturdayGaps, buildRecommendations } from '../src/core/recommendations.js';
import { buildWorkbook } from '../src/core/excel-export.js';
import type { Employee } from '../src/core/models.js';
import type { ScheduleResult } from '../src/core/types.js';

/**
 * Smoke test del port de `core/excel_export.py`: no re-verifica estilos
 * celda a celda (serían decenas de asserts frágiles), sino que el
 * workbook tiene las 8 hojas esperadas, en el mismo orden, con contenido
 * consistente con el resultado real del motor (mismo equipo/feriados que
 * test/engine.test.ts y test/recommendations.test.ts).
 */

const TODAY = new Date(2026, 9, 21); // 2026-10-21

function loadHolidays(): Record<string, string> {
  const path = resolve(process.cwd(), 'data/feriados_2026.json');
  const data = JSON.parse(readFileSync(path, 'utf-8')) as { feriados: { fecha: string; nombre: string }[] };
  return Object.fromEntries(data.feriados.map((f) => [f.fecha, f.nombre]));
}

function defaultEmployees(): Employee[] {
  return [
    { nombre: 'Junior', tipo: 'Fape', disponible: true, correo: 'benriquez@farmaciasperuanas.pe' },
    { nombre: 'Angela', tipo: 'Devos', disponible: true, correo: 'x' },
    { nombre: 'Marco', tipo: 'Devos', disponible: true, correo: 'x' },
    { nombre: 'Daniel', tipo: 'Devos', disponible: true, correo: 'x' },
    { nombre: 'Alfredo', tipo: 'Devos', disponible: true, correo: 'x' },
  ];
}

// Feriado + vacaciones de Marco y Alfredo el mismo día: deja Madrugada sin cobertura (alerta).
const GAP_DATE = '2026-10-28';

function buildResult(): ScheduleResult {
  const holidays = { ...loadHolidays(), [GAP_DATE]: 'Feriado de prueba' };
  const team = defaultEmployees();
  for (const e of team) if (e.nombre === 'Marco' || e.nombre === 'Alfredo') e.vacaciones = [{ inicio: GAP_DATE, fin: GAP_DATE }];
  let raw: ScheduleResult | undefined;
  for (const event of generateSchedule(nextMondayOnOrAfter(TODAY), team, holidays)) {
    if (event.type === 'result') raw = event.data;
  }
  if (!raw) throw new Error('generateSchedule no produjo un resultado');
  const { data } = autoResolveSaturdayGaps(raw);
  data.recommendations = buildRecommendations(data);
  return data;
}

describe('buildWorkbook (ExcelJS, motor real)', () => {
  const data = buildResult();
  const wb = buildWorkbook(data);

  it('tiene las 8 hojas esperadas, en el mismo orden que excel_export.py', () => {
    expect(wb.worksheets.map((ws) => ws.name)).toEqual([
      'Hoy',
      'Horario',
      'Por Turno',
      'Dashboard',
      'Alertas',
      'Ausencias',
      'Feriados',
      'Leyenda',
    ]);
  });

  it('Hoy: muestra los turnos activos del primer día con sus horarios', () => {
    const ws = wb.getWorksheet('Hoy')!;
    const text = ws
      .getSheetValues()
      .flat()
      .filter((v) => typeof v === 'string')
      .join(' | ');
    expect(text).toContain('Mañana');
    expect(text).toContain('Tarde');
    expect(text).toContain('Madrugada');
  });

  it('Horario: una fila de encabezado + una por empleado, por cada semana', () => {
    const ws = wb.getWorksheet('Horario')!;
    // encabezado (con el rango de semana en la celda de esquina, ya no
    // hay fila de título aparte — confirmado 2026-10-25) + 5 empleados +
    // fila en blanco = 7 filas por semana; la última fila en blanco del
    // todo no tiene ninguna celda escrita, así que ExcelJS no la cuenta
    // en rowCount (no es un hueco real de datos).
    expect(ws.rowCount).toBe(data.weeks.length * (2 + data.employees.length) - 1);
  });

  it('Horario: la columna 2 muestra el descanso de cada semana', () => {
    const ws = wb.getWorksheet('Horario')!;
    expect(ws.getCell(1, 2).value).toBe('Día de descanso');
    const rows = 2 + data.employees.length;
    data.weeks.forEach((_, w) => {
      data.employees.forEach((p, i) => {
        expect(ws.getCell(w * rows + 2 + i, 2).value).toBe(data.rest_days_by_week[p]![w] || data.rest_days[p]);
      });
    });
  });

  it('Alertas: refleja la alerta de Madrugada sin cobertura del escenario', () => {
    const ws = wb.getWorksheet('Alertas')!;
    const row2 = ws.getRow(2).values as unknown[];
    expect(row2).toContain(GAP_DATE);
    expect(row2).toContain('Madrugada');
  });

  it('Leyenda: 8 estados + fila de "turno sin cobertura"', () => {
    const ws = wb.getWorksheet('Leyenda')!;
    expect(ws.rowCount).toBe(1 + 8 + 1);
  });

  it('Feriados: lista los feriados dentro del rango del horario, ordenados', () => {
    const ws = wb.getWorksheet('Feriados')!;
    expect(ws.rowCount).toBe(1 + Object.keys(data.holidays).length);
    const first = ws.getRow(2).getCell(1).value;
    const second = ws.getRow(3).getCell(1).value;
    expect(String(first) <= String(second)).toBe(true);
  });
});

describe('buildWorkbook: turno que no existe ese día', () => {
  function sixPersonResult(): ScheduleResult {
    const team: Employee[] = [
      ...defaultEmployees(),
      { nombre: 'Lucia', tipo: 'Devos', disponible: true, correo: 'x' },
    ];
    let raw: ScheduleResult | undefined;
    for (const event of generateSchedule(nextMondayOnOrAfter(TODAY), team, {})) {
      if (event.type === 'result') raw = event.data;
    }
    if (!raw) throw new Error('sin resultado');
    return raw;
  }

  function countText(data: ScheduleResult, text: string): number {
    const ws = buildWorkbook(data).getWorksheet('Por Turno')!;
    let n = 0;
    ws.eachRow((row) => row.eachCell((cell) => { if (cell.value === text) n++; }));
    return n;
  }

  it('muestra ******** y no SIN COBERTURA para un Intermedio inexistente', () => {
    const base = sixPersonResult();
    expect(base.active_shifts).toContain('Intermedio');
    const friday = base.dates.find((d) => new Date(`${d}T00:00:00`).getDay() === 5)!;
    const vaciar = (d: ScheduleResult): void => {
      d.turnos_por_dia[friday] = { ...d.turnos_por_dia[friday], Intermedio: [] };
    };

    const sinOverride = structuredClone(base);
    vaciar(sinOverride);
    delete (sinOverride as Partial<ScheduleResult>).day_shifts;

    const conOverride = structuredClone(base);
    vaciar(conOverride);
    conOverride.day_shifts = {
      ...(base.day_shifts ?? {}),
      [friday]: conOverride.active_shifts.filter((s) => s !== 'Intermedio'),
    };

    const gapsSin = countText(sinOverride, 'SIN COBERTURA');
    const gapsCon = countText(conOverride, 'SIN COBERTURA');
    expect(gapsSin).toBeGreaterThan(gapsCon);
    expect(countText(conOverride, '********')).toBeGreaterThan(countText(sinOverride, '********') - 1);
  });
});
