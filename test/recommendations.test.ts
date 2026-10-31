import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateSchedule, nextMondayOnOrAfter } from '../src/core/engine.js';
import { autoResolveSaturdayGaps, buildRecommendations, applyRecommendation } from '../src/core/recommendations.js';
import type { Employee } from '../src/core/models.js';
import type { ScheduleResult } from '../src/core/types.js';

/**
 * Verifica paridad 1:1 con `core/recommendations.py` (Python original):
 * este mismo equipo/feriados/fecha de inicio se corrió contra el motor
 * Python (auto_resolve_saturday_gaps + build_recommendations) y se
 * capturó la salida exacta para fijarla aquí como regresión. Ver
 * test/engine.test.ts para la misma alerta límite documentada
 * (2026-11-01, Madrugada).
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

function runSchedule(): ScheduleResult {
  const holidays = loadHolidays();
  let result: ScheduleResult | undefined;
  for (const event of generateSchedule(nextMondayOnOrAfter(TODAY), defaultEmployees(), holidays)) {
    if (event.type === 'result') result = event.data;
  }
  if (!result) throw new Error('generateSchedule no produjo un resultado');
  return result;
}

describe('recommendations (motor real, equipo por defecto)', () => {
  it('autoResolveSaturdayGaps no toca la alerta de domingo (solo resuelve alertas de sábado)', () => {
    const raw = runSchedule();
    const { data, logs } = autoResolveSaturdayGaps(raw);
    expect(logs).toEqual([]);
    expect(data.alerts).toHaveLength(1);
    expect(data.alerts[0]).toEqual({
      fecha: '2026-11-01',
      turno: 'Madrugada',
      motivo: 'Turno sin cobertura (fin de semana (cobertura reducida) + feriado (Día de Todos los Santos))',
    });
  });

  it('buildRecommendations explica el conflicto y ofrece reordenar (Junior/feriado) + respaldo externo', () => {
    const raw = runSchedule();
    const { data } = autoResolveSaturdayGaps(raw);
    const recommendations = buildRecommendations(data);

    expect(recommendations).toHaveLength(1);
    const rec = recommendations[0]!;
    expect(rec.fecha).toBe('2026-11-01');
    expect(rec.turno).toBe('Madrugada');
    expect(rec.conflicto).toBe(
      'Ese día nadie puede cubrir Madrugada: están fuera ese día: Junior (Feriado (Fape)), Marco (Descanso), Daniel (Descanso) y sin margen porque Angela ya cubren Mañana; Alfredo ya cubren Tarde.',
    );
    expect(rec.recomendaciones).toHaveLength(2);

    const [reorder, externo] = rec.recomendaciones;
    expect(reorder).toEqual({
      id: 'reordenar',
      titulo: 'Levantar la excepción del feriado ese día',
      descripcion: 'Junior cubre Madrugada el 2026-11-01, en vez de quedar en el feriado solo esa fecha puntual.',
      costo: 'Se excepciona la regla de "Feriado (Fape)" para Junior, solo ese día.',
      impacto_futuro:
        'Ninguno: no se le quita ni se le agrega ningún otro día de trabajo o descanso a nadie más; se revisó que no supere 6 días seguidos.',
      accion: {
        type: 'reorder',
        fecha: '2026-11-01',
        turno: 'Madrugada',
        persona: 'Junior',
        motivo_anterior: 'Feriado (Fape)',
      },
    });
    expect(externo).toEqual({
      id: 'externo',
      titulo: 'Cubrir con respaldo externo',
      descripcion:
        'Cubrir Madrugada el 2026-11-01 con alguien fuera de la rotación habitual (guardia, soporte de turno), sin modificar el horario del equipo.',
      costo: 'No resuelve el hueco con el equipo interno.',
      impacto_futuro: 'Ninguno: no se modifica ninguna asignación existente.',
      accion: { type: 'external', fecha: '2026-11-01', turno: 'Madrugada' },
    });
  });

  it('applyRecommendation (reorder) resuelve la alerta, marca a Junior cubriendo y registra el movimiento', () => {
    const raw = runSchedule();
    const { data } = autoResolveSaturdayGaps(raw);
    const reorder = buildRecommendations(data)[0]!.recomendaciones[0]!;

    const updated = applyRecommendation(data, reorder.accion);

    expect(updated.alerts).toHaveLength(0);
    expect(updated.grid['Junior']!['2026-11-01']).toBe('Madrugada');
    expect(updated.turnos_por_dia['2026-11-01']!['Madrugada']).toContain('Junior');
    const lastMove = updated.resolved_moves[updated.resolved_moves.length - 1]!;
    expect(lastMove).toEqual({
      fecha: '2026-11-01',
      dia: 'Domingo',
      persona: 'Junior',
      turno_cubierto: 'Madrugada',
      turno_origen: 'Feriado (Fape)',
    });
    expect(updated.recommendations).toEqual([]);
  });

  it('applyRecommendation (external) resuelve la alerta sin tocar el grid', () => {
    const raw = runSchedule();
    const { data } = autoResolveSaturdayGaps(raw);
    const externo = buildRecommendations(data)[0]!.recomendaciones[1]!;

    const updated = applyRecommendation(data, externo.accion);

    expect(updated.alerts).toHaveLength(0);
    expect(updated.grid['Junior']!['2026-11-01']).toBe('Feriado (Fape)'); // sin cambios
    const lastMove = updated.resolved_moves[updated.resolved_moves.length - 1]!;
    expect(lastMove).toEqual({
      fecha: '2026-11-01',
      dia: 'Domingo',
      persona: null,
      turno_cubierto: 'Madrugada',
      turno_origen: 'respaldo externo',
    });
  });

  it('no muta el resultado original (applyRecommendation trabaja sobre una copia)', () => {
    const raw = runSchedule();
    const { data } = autoResolveSaturdayGaps(raw);
    const before = JSON.parse(JSON.stringify(data.alerts));
    const externo = buildRecommendations(data)[0]!.recomendaciones[1]!;
    applyRecommendation(data, externo.accion);
    expect(data.alerts).toEqual(before);
  });
});
