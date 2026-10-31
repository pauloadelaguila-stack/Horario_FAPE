import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateSchedule, nextMondayOnOrAfter } from '../src/core/engine.js';
import { MANANA, TARDE, MADRUGADA, INTERMEDIO, DESCANSO, WEEKDAY_NAMES_ES, weekdayIndexMondayFirst } from '../src/core/models.js';
import type { Employee } from '../src/core/models.js';
import type { ScheduleResult } from '../src/core/types.js';

/**
 * Port de `test_engine.py` (Generador_Horarios_TI/app/test_engine.py):
 * las mismas 5 validaciones automáticas, sobre el motor real portado a
 * TypeScript (no sobre el placeholder del scaffold). Correr después de
 * cualquier cambio en `src/core/engine.ts`.
 */

const TODAY = new Date(2026, 9, 21); // 2026-10-21 (mes 0-indexado)

function loadHolidays(): Record<string, string> {
  const path = resolve(process.cwd(), 'data/feriados_2026.json');
  const data = JSON.parse(readFileSync(path, 'utf-8')) as { feriados: { fecha: string; nombre: string }[] };
  return Object.fromEntries(data.feriados.map((f) => [f.fecha, f.nombre]));
}

function defaultEmployees(): Employee[] {
  return [
    { nombre: 'Junior', tipo: 'Fape', disponible: true, correo: 'benriquez@farmaciasperuanas.pe' },
    { nombre: 'Angela', tipo: 'Devos', disponible: true, correo: 'Angela.Saldana-DEVOSINC@farmaciasperuanas.pe' },
    { nombre: 'Marco', tipo: 'Devos', disponible: true, correo: 'Marco.Rodriguez-DEVOSINC@farmaciasperuanas.pe' },
    { nombre: 'Daniel', tipo: 'Devos', disponible: true, correo: 'Daniel.Chavez-DEVOSINC@farmaciasperuanas.pe' },
    { nombre: 'Alfredo', tipo: 'Devos', disponible: true, correo: 'Alfredo.Ramirez-DEVOSINC@farmaciasperuanas.pe' }
  ];
}

function runSchedule(employees: Employee[], holidays: Record<string, string> = {}): ScheduleResult {
  let result: ScheduleResult | undefined;
  for (const event of generateSchedule(nextMondayOnOrAfter(TODAY), employees, holidays)) {
    if (event.type === 'result') result = event.data;
  }
  if (!result) throw new Error('generateSchedule no produjo un resultado');
  return result;
}

const WORK_SHIFTS: string[] = [MANANA, TARDE, MADRUGADA, INTERMEDIO];

describe('generateSchedule (motor real, equipo por defecto)', () => {
  const holidays = loadHolidays();
  const result = runSchedule(defaultEmployees(), holidays);

  it('1) nadie trabaja más de 6 días consecutivos', () => {
    for (const p of result.employees) {
      let consec = 0;
      let maxConsec = 0;
      for (const d of result.dates) {
        const st = result.grid[p]![d];
        if (WORK_SHIFTS.includes(st!)) {
          consec += 1;
          maxConsec = Math.max(maxConsec, consec);
        } else {
          consec = 0;
        }
      }
      expect(maxConsec, `${p} trabajó ${maxConsec} días consecutivos (> 6)`).toBeLessThanOrEqual(6);
    }
  });

  it('2) los descansos solo caen en Viernes, Sábado o Domingo', () => {
    for (const p of result.employees) {
      for (const d of result.dates) {
        if (result.grid[p]![d] !== DESCANSO) continue;
        const wd = WEEKDAY_NAMES_ES[weekdayIndexMondayFirst(new Date(`${d}T00:00:00`))];
        expect(['Viernes', 'Sábado', 'Domingo'], `${p} descansa un ${wd} (${d})`).toContain(wd);
      }
    }
  });

  it('2b) nadie tiene 2 descansos en la misma semana (ciclo de 7 días)', () => {
    const cyclesDates: string[][] = [];
    for (let i = 0; i < result.dates.length; i += 7) cyclesDates.push(result.dates.slice(i, i + 7));
    for (const p of result.employees) {
      cyclesDates.forEach((cyc, ci) => {
        const rests = cyc.filter((d) => result.grid[p]![d] === DESCANSO);
        expect(rests.length, `${p} tiene ${rests.length} descansos en la semana del ciclo ${ci + 1} (${rests})`).toBeLessThanOrEqual(1);
      });
    }
  });

  it('3) regla de cero huecos: todo hueco real queda registrado como alerta (y solo ocurre en el caso límite documentado)', () => {
    let gapCount = 0;
    for (const d of result.dates) {
      for (const s of result.active_shifts) {
        if ((result.turnos_por_dia[d]?.[s]?.length ?? 0) === 0) gapCount += 1;
      }
    }
    // Invariante siempre verdadera: todo hueco detectado está reportado.
    expect(gapCount).toBe(result.alerts.length);
    // El préstamo de cero huecos es reactivo pero no milagroso (punto 7 del
    // docstring de engine.py): si 3+ de las 5 personas faltan el mismo día
    // (aquí, 2026-11-01: feriado Fape + 2 personas con descanso fijo
    // Domingo ese mismo día), no queda nadie de quien pedir prestado sin
    // vaciar su propio turno. Verificado que el motor Python original
    // genera exactamente esta misma alerta (misma fecha/turno/equipo) —
    // no es una regresión del port, es el caso límite ya documentado.
    expect(result.alerts.length, `alertas inesperadas: ${JSON.stringify(result.alerts)}`).toBeLessThanOrEqual(1);
  });

  it('4) la capacidad de cada turno nunca se excede', () => {
    for (const d of result.dates) {
      for (const s of result.active_shifts) {
        const n = result.turnos_por_dia[d]?.[s]?.length ?? 0;
        expect(n, `${d} turno ${s} tiene ${n} personas (> capacidad ${result.capacity[s]})`).toBeLessThanOrEqual(
          result.capacity[s]!,
        );
      }
    }
  });

  it('5) Junior (Fape) nunca trabaja en feriado', () => {
    for (const d of result.dates) {
      if (!(d in result.holidays)) continue;
      const st = result.grid['Junior']![d];
      expect(WORK_SHIFTS, `Junior (Fape) aparece trabajando un feriado: ${d}`).not.toContain(st);
    }
  });

  it('genera 5 semanas (35 días) y arma un grid completo por persona', () => {
    expect(result.dates).toHaveLength(35);
    for (const p of result.employees) {
      expect(Object.keys(result.grid[p]!)).toHaveLength(35);
    }
  });

  it('ignora a quienes no están disponibles', () => {
    const withExtra = runSchedule([...defaultEmployees(), { nombre: 'TBD', tipo: 'Devos', disponible: false }], holidays);
    expect(withExtra.employees).not.toContain('TBD');
  });
});

/**
 * Bug corregido (confirmado 2026-10-31): con un equipo de más de 6
 * personas disponibles sobra gente respecto a la capacidad total de los
 * turnos grandes (banca, ver nota de `generateSchedule` sobre "equipo >
 * capacidad total") — `searchBigShiftAssignment` exigía que no sobrara
 * NADIE para aceptar una combinación, lo que nunca fallaba con 5 o 6
 * personas (coincide exacto con la capacidad total) pero dejaba Mañana y
 * Tarde sin NADIE los 35 días en cuanto el equipo creció a 7. Reproducido
 * generando directo con el motor, sin pasar por la UI — no era un bug del
 * componente, era del motor. Este describe cubre ese caso con las mismas
 * validaciones de arriba, para que no vuelva a pasar inadvertido.
 */
describe('generateSchedule (motor real, equipo de 7 — banca)', () => {
  const holidays = loadHolidays();
  const equipoDe7: Employee[] = [...defaultEmployees(), { nombre: 'Patricia', tipo: 'Devos', disponible: true }, { nombre: 'Roberto', tipo: 'Devos', disponible: true }];
  const result = runSchedule(equipoDe7, holidays);

  it('activa Intermedio y reparte la capacidad total (6) entre las 7 personas disponibles (1 en banca por ciclo)', () => {
    expect(result.active_shifts).toContain(INTERMEDIO);
    const capacidadTotal = result.active_shifts.reduce((acc, s) => acc + (result.capacity[s] ?? 0), 0);
    expect(capacidadTotal).toBe(6); // 1 Madrugada + 1 Intermedio + 2 Mañana + 2 Tarde
  });

  it('Mañana y Tarde (capacidad > 1) tienen gente asignada todos los días — no quedan en 0 por "sobrar" personas', () => {
    for (const d of result.dates) {
      for (const s of [MANANA, TARDE]) {
        const n = result.turnos_por_dia[d]?.[s]?.length ?? 0;
        expect(n, `${d} turno ${s} quedó con ${n} personas`).toBeGreaterThan(0);
      }
    }
  });

  it('nadie trabaja más de 6 días consecutivos (la banca tampoco rompe esta regla)', () => {
    for (const p of result.employees) {
      let consec = 0;
      let maxConsec = 0;
      for (const d of result.dates) {
        const st = result.grid[p]![d];
        if (WORK_SHIFTS.includes(st!)) {
          consec += 1;
          maxConsec = Math.max(maxConsec, consec);
        } else {
          consec = 0;
        }
      }
      expect(maxConsec, `${p} trabajó ${maxConsec} días consecutivos (> 6)`).toBeLessThanOrEqual(6);
    }
  });

  it('la capacidad de cada turno nunca se excede', () => {
    for (const d of result.dates) {
      for (const s of result.active_shifts) {
        const n = result.turnos_por_dia[d]?.[s]?.length ?? 0;
        expect(n, `${d} turno ${s} tiene ${n} personas (> capacidad ${result.capacity[s]})`).toBeLessThanOrEqual(
          result.capacity[s]!,
        );
      }
    }
  });
});
