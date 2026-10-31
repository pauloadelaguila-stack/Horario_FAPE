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

  it('Horario: una fila de encabezado + una por empleado, por cada semana', () => {
    const ws = wb.getWorksheet('Horario')!;
    // encabezado (con el rango de semana en la celda de esquina, ya no
    // hay fila de título aparte — confirmado 2026-10-25) + 5 empleados +
    // fila en blanco = 7 filas por semana; la última fila en blanco del
    // todo no tiene ninguna celda escrita, así que ExcelJS no la cuenta
    // en rowCount (no es un hueco real de datos).
    expect(ws.rowCount).toBe(data.weeks.length * (2 + data.employees.length) - 1);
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
