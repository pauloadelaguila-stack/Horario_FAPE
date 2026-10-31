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

function buildResult(): ScheduleResult {
  const holidays = loadHolidays();
  let raw: ScheduleResult | undefined;
  for (const event of generateSchedule(nextMondayOnOrAfter(TODAY), defaultEmployees(), holidays)) {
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

  it('Horario: turno x día (mismo formato que Por Turno), con filas de estado por semana', () => {
    const ws = wb.getWorksheet('Horario')!;
    // Reestructurada 2026-10-31 (pedido explícito del usuario): ya no es
    // colaborador x día, es turno x día como "Por Turno" — por semana: 1
    // fila de encabezado + 1 por turno activo (3, sin Intermedio con este
    // equipo de 5) + 4 filas de estado (Descanso/Feriado/Vacaciones/Sin
    // turno) + fila en blanco; la última fila en blanco del todo no tiene
    // ninguna celda escrita, así que ExcelJS no la cuenta en rowCount.
    expect(data.active_shifts).toEqual(['Madrugada', 'Mañana', 'Tarde']); // sin Intermedio, equipo <= 5
    const rowsPerWeek = 1 + data.active_shifts.length + 4 + 1;
    expect(ws.rowCount).toBe(data.weeks.length * rowsPerWeek - 1);

    // Primera semana: fila de encabezado con el rango en la esquina,
    // luego Madrugada primero (orden canónico), luego Mañana y Tarde.
    expect(ws.getCell(1, 1).value).toBe(data.weeks[0]!.label);
    expect(ws.getCell(2, 1).value).toContain('Madrugada');
    expect(ws.getCell(3, 1).value).toContain('Mañana');
    expect(ws.getCell(4, 1).value).toContain('Tarde');
    expect(ws.getCell(5, 1).value).toBe('Descanso');

    // El nombre de cada día aparece bajo el turno que de verdad le toca
    // ese día (cruzado contra `turnos_por_dia`, no inventado por el test).
    const firstDay = data.weeks[0]!.dates[0]!;
    const manana = (data.turnos_por_dia[firstDay]?.['Mañana'] ?? []).join(', ');
    expect(ws.getCell(3, 2).value).toBe(manana);

    // El descanso se lee día a día desde `grid` (no una columna fija):
    // quien descansa el primer día de la semana aparece en la fila
    // "Descanso" de esa columna.
    const descansando = data.employees.filter((p) => data.grid[p]?.[firstDay] === 'Descanso');
    expect(ws.getCell(5, 2).value).toBe(descansando.length > 0 ? descansando.join(', ') : '—');
  });

  it('Alertas: refleja la alerta límite conocida (2026-11-01, Madrugada)', () => {
    const ws = wb.getWorksheet('Alertas')!;
    const row2 = ws.getRow(2).values as unknown[];
    expect(row2).toContain('2026-11-01');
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
