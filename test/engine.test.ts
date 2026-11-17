import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateSchedule, nextMondayOnOrAfter, REST_ROTATION } from '../src/core/engine.js';
import { MANANA, TARDE, MADRUGADA, INTERMEDIO, DESCANSO, SIN_ASIGNAR, WEEKDAY_NAMES_ES, weekdayIndexMondayFirst } from '../src/core/models.js';
import type { Employee } from '../src/core/models.js';
import type { ScheduleResult, PreviousState } from '../src/core/types.js';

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

  // Con la rotación hacia adelante (Vie->Sáb, Sáb->Dom) se dan 7 días seguidos: tope aceptado.
  it('1) nadie trabaja más de 7 días consecutivos', () => {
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
      expect(maxConsec, `${p} trabajó ${maxConsec} días consecutivos (> 7)`).toBeLessThanOrEqual(7);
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
    // El préstamo de cero huecos es reactivo pero no milagroso: si faltan
    // demasiadas personas el mismo día (feriado Fape + descansos), puede
    // quedar un caso límite sin nadie de quien pedir prestado.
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

  // Tope 7: la rotación Vie->Sáb / Sáb->Dom da 7 días seguidos (aceptado).
  it('nadie trabaja más de 7 días consecutivos (la banca tampoco rompe esta regla)', () => {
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
      expect(maxConsec, `${p} trabajó ${maxConsec} días consecutivos (> 7)`).toBeLessThanOrEqual(7);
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

/** Máximo de días seguidos trabajando de una persona. */
function maxConsecutive(result: ScheduleResult, p: string): number {
  let consec = 0;
  let maxConsec = 0;
  for (const d of result.dates) {
    if (WORK_SHIFTS.includes(result.grid[p]![d]!)) {
      consec += 1;
      maxConsec = Math.max(maxConsec, consec);
    } else {
      consec = 0;
    }
  }
  return maxConsec;
}


const ROTATION_ORDER = [MANANA, INTERMEDIO, TARDE, MADRUGADA];

describe.each([
  ['equipo de 5', defaultEmployees()],
] as [string, Employee[]][])('reglas de descanso rotativo y cobertura (%s, sin feriados)', (_label, team) => {
  const result = runSchedule(team, {});
  const weeks = result.weeks;
  const wdName = (iso: string) => WEEKDAY_NAMES_ES[weekdayIndexMondayFirst(new Date(`${iso}T00:00:00`))]!;

  it('R1) el descanso rota Vie->Sáb->Dom->Vie y la grilla tiene 1 DESCANSO por semana en ese día', () => {
    for (const p of result.employees) {
      const rest = result.rest_days_by_week[p]!;
      const shifts = result.shift_by_week[p]!;
      for (let c = 0; c + 1 < weeks.length; c++) {
        if (shifts[c + 1] === MADRUGADA || shifts[c + 1] === SIN_ASIGNAR) continue;
        const expected = REST_ROTATION[(REST_ROTATION.indexOf(rest[c]!) + 1) % 3];
        expect(rest[c + 1], `${p} semana ${c + 2}`).toBe(expected);
      }
      weeks.forEach((w, c) => {
        const restDates = w.dates.filter((d) => result.grid[p]![d] === DESCANSO);
        expect(restDates, `${p} semana ${c + 1}`).toHaveLength(1);
        expect(wdName(restDates[0]!)).toBe(rest[c]);
      });
    }
  });

  it('R2) ningún descanso cae de Lunes a Jueves', () => {
    for (const p of result.employees) {
      for (const d of result.dates) {
        if (result.grid[p]![d] === DESCANSO) expect(REST_ROTATION, `${p} ${d}`).toContain(wdName(d));
      }
    }
  });

  it('R3) quien tiene Madrugada descansa el Domingo de esa semana', () => {
    for (const p of result.employees) {
      weeks.forEach((w, c) => {
        if (result.shift_by_week[p]![c] !== MADRUGADA) return;
        expect(result.grid[p]![w.dates[6]!], `${p} semana ${c + 1}`).toBe(DESCANSO);
      });
    }
  });

  it('R4) entre semanas nadie repite turno y avanza 1 o 2 posiciones en la rotación', () => {
    const order = ROTATION_ORDER.filter((s) => result.active_shifts.includes(s));
    for (const p of result.employees) {
      const shifts = result.shift_by_week[p]!;
      for (let c = 0; c + 1 < shifts.length; c++) {
        const a = order.indexOf(shifts[c] as typeof MANANA);
        const b = order.indexOf(shifts[c + 1] as typeof MANANA);
        const d = (((b - a) % order.length) + order.length) % order.length;
        expect([1, 2], `${p}: ${shifts[c]} -> ${shifts[c + 1]}`).toContain(d);
      }
    }
  });

  it('R5/R7) Mañana y Tarde tienen 2 personas de Lunes a Jueves; R8) Madrugada 1 de Lunes a Sábado', () => {
    for (const w of weeks) {
      w.dates.slice(0, 4).forEach((d) => {
        for (const s of [MANANA, TARDE]) expect(result.turnos_por_dia[d]![s], `${d} ${s}`).toHaveLength(2);
      });
      w.dates.slice(0, 6).forEach((d) => {
        expect(result.turnos_por_dia[d]![MADRUGADA], `${d} Madrugada`).toHaveLength(1);
      });
    }
  });

  it('R6) Intermedio (si existe) tiene 1 persona de Lunes a Sábado', () => {
    if (!result.active_shifts.includes(INTERMEDIO)) return;
    for (const w of weeks) {
      w.dates.slice(0, 6).forEach((d) => {
        expect(result.turnos_por_dia[d]![INTERMEDIO], `${d} Intermedio`).toHaveLength(1);
      });
    }
  });

  it('nadie supera 7 días seguidos y no hay alertas', () => {
    for (const p of result.employees) expect(maxConsecutive(result, p), p).toBeLessThanOrEqual(7);
    expect(result.alerts).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Regla de domingo y estado previo
// ---------------------------------------------------------------------------
function runWithState(employees: Employee[], previousState?: PreviousState): { result: ScheduleResult; logs: string[] } {
  let result: ScheduleResult | undefined;
  const logs: string[] = [];
  const gen =
    previousState === undefined
      ? generateSchedule(nextMondayOnOrAfter(TODAY), employees, {})
      : generateSchedule(nextMondayOnOrAfter(TODAY), employees, {}, undefined, previousState);
  for (const event of gen) {
    if (event.type === 'result') result = event.data;
    if (event.type === 'log') logs.push(event.message);
  }
  if (!result) throw new Error('generateSchedule no produjo un resultado');
  return { result, logs };
}

describe.each([
  ['equipo de 5', defaultEmployees()],
  ['equipo de 6', [...defaultEmployees(), { nombre: 'Patricia', tipo: 'Devos', disponible: true }]],
] as [string, Employee[]][])('regla de domingo: quien descansa el Sábado cubre Madrugada el Domingo (%s)', (_label, team) => {
  const { result } = runWithState(team);

  it('en cada semana, quien cubre Madrugada el domingo descansó el Sábado de esa semana', () => {
    result.weeks.forEach((w, c) => {
      const cover = result.turnos_por_dia[w.dates[6]!]![MADRUGADA]!;
      expect(cover, `semana ${c + 1}`).toHaveLength(1);
      expect(result.rest_days_by_week[cover[0]!]![c], `semana ${c + 1}: ${cover[0]}`).toBe('Sábado');
    });
  });

  it('sigue sin alertas', () => {
    expect(result.alerts).toEqual([]);
  });
});

describe('estado previo (previousState, equipo de 5: descanso rotativo)', () => {
  const team5 = defaultEmployees();
  const team6: Employee[] = [...defaultEmployees(), { nombre: 'Patricia', tipo: 'Devos', disponible: true }];
  const previous: PreviousState = {
    Junior: { turno: MANANA, descanso: 'Domingo' },
    Angela: { turno: MANANA, descanso: 'Sábado' },
    Marco: { turno: TARDE, descanso: 'Viernes' },
    Daniel: { turno: MADRUGADA, descanso: 'Domingo' },
    Alfredo: { turno: TARDE, descanso: 'Sábado' },
  };

  const { result } = runWithState(team5, previous);

  it('nadie repite en la semana 1 su turno anterior', () => {
    for (const p of result.employees) {
      expect(result.shift_by_week[p]![0], p).not.toBe(previous[p]!.turno);
    }
  });

  it('el descanso de la semana 1 es el siguiente del anterior (salvo Madrugada = Domingo)', () => {
    for (const p of result.employees) {
      const got = result.rest_days_by_week[p]![0];
      if (result.shift_by_week[p]![0] === MADRUGADA) {
        expect(got, p).toBe('Domingo');
        expect(previous[p]!.descanso, `${p} venía de descanso en Viernes y entra a Madrugada`).not.toBe('Viernes');
      } else {
        expect(got, p).toBe(REST_ROTATION[(REST_ROTATION.indexOf(previous[p]!.descanso!) + 1) % 3]);
      }
    }
  });

  it('máximo 7 días seguidos, R5-R8 y cero alertas', () => {
    for (const p of result.employees) expect(maxConsecutive(result, p), p).toBeLessThanOrEqual(7);
    for (const w of result.weeks) {
      w.dates.slice(0, 4).forEach((d) => {
        for (const s of [MANANA, TARDE]) expect(result.turnos_por_dia[d]![s], `${d} ${s}`).toHaveLength(2);
      });
      w.dates.slice(0, 6).forEach((d) => {
        expect(result.turnos_por_dia[d]![MADRUGADA], `${d} Madrugada`).toHaveLength(1);
      });
    }
    expect(result.alerts).toEqual([]);
  });

  it('Madrugada le toca a quien venía de descansar Sábado, no Domingo (si no, 3 descansan el mismo domingo y hay alertas)', () => {
    // Con 5 personas: de Tarde (Alfredo desc. Domingo, Marco desc. Sábado)
    // sale Madrugada; debe ser Marco (Sábado), no Alfredo (Domingo).
    const prev: PreviousState = {
      Junior: { turno: MADRUGADA, descanso: 'Domingo' },
      Angela: { turno: MANANA, descanso: 'Sábado' },
      Daniel: { turno: MANANA, descanso: 'Viernes' },
      Alfredo: { turno: TARDE, descanso: 'Domingo' },
      Marco: { turno: TARDE, descanso: 'Sábado' },
    };
    const { result: r } = runWithState(team5, prev);
    const mad1 = r.employees.find((p) => r.shift_by_week[p]![0] === MADRUGADA)!;
    expect(prev[mad1]!.descanso, `${mad1} entra a Madrugada en la semana 1`).toBe('Sábado');
    r.weeks.forEach((_w, c) => {
      const sundayResters = r.employees.filter((p) => r.rest_days_by_week[p]![c] === 'Domingo');
      expect(sundayResters.length, `semana ${c + 1}: ${sundayResters.join(', ')}`).toBeLessThanOrEqual(2);
    });
    for (const p of r.employees) expect(maxConsecutive(r, p), p).toBeLessThanOrEqual(7);
    expect(r.alerts).toEqual([]);
  });

  it('previousState vacío produce exactamente el mismo resultado que no pasarlo', () => {
    const team = defaultEmployees();
    expect(runWithState(team, {}).result).toEqual(runWithState(team).result);
    expect(runWithState(team6, {}).result).toEqual(runWithState(team6).result);
  });

  it('valores inválidos no rompen y emiten un log con ⚠', () => {
    const { result: r, logs } = runWithState(team6, {
      Junior: { turno: 'Xyz' },
      Angela: { descanso: 'Lunes' },
    });
    expect(r.dates).toHaveLength(35);
    expect(logs.some((l) => l.includes('⚠') && l.includes('Xyz'))).toBe(true);
    expect(logs.some((l) => l.includes('⚠') && l.includes('Lunes'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Régimen "descanso por turno" (Intermedio activo, equipo de 6)
// ---------------------------------------------------------------------------
describe('descanso por turno (equipo de 6)', () => {
  const team6: Employee[] = [...defaultEmployees(), { nombre: 'Patricia', tipo: 'Devos', disponible: true }];
  const { result } = runWithState(team6);
  const wdName = (iso: string) => WEEKDAY_NAMES_ES[weekdayIndexMondayFirst(new Date(`${iso}T00:00:00`))]!;
  const n = (iso: string, s: string) => result.turnos_por_dia[iso]![s]!.length;
  const hasIntermedio = (iso: string) => result.day_shifts[iso]!.includes(INTERMEDIO);

  it('1) Mañana y Tarde tienen exactamente 2 de Lunes a Viernes; Madrugada 1 los 7 días', () => {
    for (const w of result.weeks) {
      w.dates.slice(0, 5).forEach((d) => {
        for (const s of [MANANA, TARDE]) expect(n(d, s), `${d} ${s}`).toBe(2);
      });
      w.dates.forEach((d) => expect(n(d, MADRUGADA), `${d} Madrugada`).toBe(1));
    }
  });

  it('2) Intermedio: 1 persona Lun-Jue y Sábado; Viernes y Domingo no existe, sin alertas', () => {
    for (const w of result.weeks) {
      w.dates.forEach((d) => {
        const wd = wdName(d);
        if (wd === 'Viernes' || wd === 'Domingo') {
          expect(result.turnos_por_dia[d]![INTERMEDIO], d).toEqual([]);
          expect(result.day_shifts[d], d).not.toContain(INTERMEDIO);
          expect(result.day_shifts[d]).toEqual(expect.arrayContaining([MADRUGADA, MANANA, TARDE]));
        } else {
          expect(hasIntermedio(d), d).toBe(true);
          expect(n(d, INTERMEDIO), `${d} Intermedio`).toBe(1);
        }
      });
    }
    expect(result.alerts).toEqual([]);
  });

  it('3) Sábado: Mañana 1 y Tarde 1. Domingo: Madrugada 1, Mañana 1, Tarde 1 (3 trabajan)', () => {
    for (const w of result.weeks) {
      const sab = w.dates[5]!;
      const dom = w.dates[6]!;
      expect(n(sab, MANANA), sab).toBe(1);
      expect(n(sab, TARDE), sab).toBe(1);
      for (const s of [MADRUGADA, MANANA, TARDE]) expect(n(dom, s), `${dom} ${s}`).toBe(1);
      const working = result.employees.filter((p) => WORK_SHIFTS.includes(result.grid[p]![dom]!));
      expect(working, dom).toHaveLength(3);
    }
  });

  it('4) descansos: Madrugada Dom, Intermedio Vie, Mañana y Tarde uno Sáb y otro Dom; nadie Lun-Jue', () => {
    result.weeks.forEach((w, c) => {
      const byShift: Record<string, string[]> = {};
      for (const p of result.employees) (byShift[result.shift_by_week[p]![c]!] ??= []).push(p);
      for (const p of byShift[MADRUGADA]!) expect(result.rest_days_by_week[p]![c], p).toBe('Domingo');
      for (const p of byShift[INTERMEDIO]!) expect(result.rest_days_by_week[p]![c], p).toBe('Viernes');
      for (const s of [MANANA, TARDE]) {
        const rests = byShift[s]!.map((p) => result.rest_days_by_week[p]![c]).sort();
        expect(rests, `semana ${c + 1} ${s}`).toEqual(['Domingo', 'Sábado']);
      }
      for (const p of result.employees) {
        const restDates = w.dates.filter((d) => result.grid[p]![d] === DESCANSO);
        expect(restDates, `${p} semana ${c + 1}`).toHaveLength(1);
        const wd = wdName(restDates[0]!);
        expect(['Viernes', 'Sábado', 'Domingo']).toContain(wd);
        if (wd === 'Viernes') expect(result.shift_by_week[p]![c], p).toBe(INTERMEDIO);
      }
    });
  });

  it('5) Intermedio trabaja el domingo en otro turno; todos 6 días por semana; máx 7 seguidos', () => {
    result.weeks.forEach((w, c) => {
      for (const p of result.employees) {
        const worked = w.dates.filter((d) => WORK_SHIFTS.includes(result.grid[p]![d]!));
        expect(worked, `${p} semana ${c + 1}`).toHaveLength(6);
        if (result.shift_by_week[p]![c] === INTERMEDIO) {
          const st = result.grid[p]![w.dates[6]!]!;
          expect(WORK_SHIFTS, `${p} domingo`).toContain(st);
          expect(st).not.toBe(INTERMEDIO);
        }
      }
    });
    for (const p of result.employees) expect(maxConsecutive(result, p), p).toBeLessThanOrEqual(7);
  });

  it('6) quien tuvo Intermedio en la semana c descansa Sábado en c+1 y no tiene Madrugada', () => {
    for (const p of result.employees) {
      const shifts = result.shift_by_week[p]!;
      for (let c = 0; c + 1 < shifts.length; c++) {
        if (shifts[c] !== INTERMEDIO) continue;
        expect(shifts[c + 1], `${p} semana ${c + 2}`).not.toBe(MADRUGADA);
        expect(result.rest_days_by_week[p]![c + 1], `${p} semana ${c + 2}`).toBe('Sábado');
      }
    }
  });

  it('regla de domingo: quien cubre Madrugada el domingo descansó el Sábado', () => {
    result.weeks.forEach((w, c) => {
      const cover = result.turnos_por_dia[w.dates[6]!]![MADRUGADA]!;
      expect(result.rest_days_by_week[cover[0]!]![c], `semana ${c + 1}`).toBe('Sábado');
    });
  });

  it('7) ejemplo del usuario: Daniel, Victor, Marco, Junior, Alfredo, Paulo', () => {
    const team: Employee[] = ['Daniel', 'Victor', 'Marco', 'Junior', 'Alfredo', 'Paulo'].map((nombre) => ({
      nombre,
      tipo: 'Devos',
      disponible: true,
    }));
    const prev: PreviousState = {
      Victor: { turno: MADRUGADA, descanso: 'Domingo' },
      Junior: { turno: MANANA, descanso: 'Sábado' },
      Paulo: { turno: MANANA, descanso: 'Domingo' },
      Alfredo: { turno: INTERMEDIO, descanso: 'Viernes' },
      Daniel: { turno: TARDE, descanso: 'Sábado' },
      Marco: { turno: TARDE, descanso: 'Domingo' },
    };
    const { result: r } = runWithState(team, prev);
    const sh = (p: string) => r.shift_by_week[p]![0];
    expect(sh('Daniel')).toBe(MADRUGADA);
    expect([sh('Victor'), sh('Marco')]).toEqual([MANANA, MANANA]);
    expect(sh('Junior')).toBe(INTERMEDIO);
    expect([sh('Alfredo'), sh('Paulo')]).toEqual([TARDE, TARDE]);

    const w = r.weeks[0]!;
    const [, , , , vie, sab, dom] = w.dates as [string, string, string, string, string, string, string];
    const g = (p: string, d: string) => r.grid[p]![d];
    expect(g('Junior', vie)).toBe(DESCANSO);
    expect(r.turnos_por_dia[vie]![INTERMEDIO]).toEqual([]);
    expect(r.turnos_por_dia[sab]![MANANA]).toHaveLength(1);
    expect(r.turnos_por_dia[sab]![TARDE]).toHaveLength(1);
    expect(r.turnos_por_dia[sab]![INTERMEDIO]).toEqual(['Junior']);
    // Alfredo venía de Intermedio/Viernes: descansa Sábado obligatoriamente.
    expect(g('Alfredo', sab)).toBe(DESCANSO);
    expect(g('Daniel', dom)).toBe(DESCANSO);
    const tardeSatRester = ['Alfredo', 'Paulo'].find((p) => g(p, sab) === DESCANSO)!;
    expect(r.turnos_por_dia[dom]![MADRUGADA]).toEqual([tardeSatRester]);
    expect(r.turnos_por_dia[dom]![TARDE]).toEqual(['Junior']);
    expect(r.turnos_por_dia[dom]![MANANA]).toHaveLength(1);
    expect(r.alerts).toEqual([]);
  });

  it('9) previousState: quien viene de Intermedio/Viernes no entra a Madrugada en la semana 1 y descansa Sábado', () => {
    const prev: PreviousState = {
      Junior: { turno: INTERMEDIO, descanso: 'Viernes' },
      Angela: { turno: MADRUGADA, descanso: 'Domingo' },
      Marco: { turno: MANANA, descanso: 'Sábado' },
      Daniel: { turno: MANANA, descanso: 'Domingo' },
      Alfredo: { turno: TARDE, descanso: 'Sábado' },
      Patricia: { turno: TARDE, descanso: 'Domingo' },
    };
    const { result: r } = runWithState(team6, prev);
    expect(r.shift_by_week['Junior']![0]).not.toBe(MADRUGADA);
    expect(r.rest_days_by_week['Junior']![0]).toBe('Sábado');
    // Intermedio sin descanso informado también cuenta como "vino de Viernes".
    const { result: r2 } = runWithState(team6, { Junior: { turno: INTERMEDIO } });
    expect(r2.shift_by_week['Junior']![0]).not.toBe(MADRUGADA);
    expect(r2.rest_days_by_week['Junior']![0]).toBe('Sábado');
    for (const p of r.employees) expect(maxConsecutive(r, p), p).toBeLessThanOrEqual(7);
    expect(r.alerts).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Nuevo ingreso (curva de aprendizaje): Intermedio fijo Lun-Sáb, descanso Domingo
// ---------------------------------------------------------------------------
describe('nuevo ingreso (curva de aprendizaje)', () => {
  const START = new Date(2026, 10, 16); // lunes 2026-11-16
  const NAMES6 = ['Junior', 'Angela', 'Marco', 'Daniel', 'Alfredo', 'Patricia'];
  const addDays = (iso: string, n: number): string => {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const team = (n: number, ingresos: Record<string, { inicio: string; fin: string }> = {}): Employee[] =>
    NAMES6.slice(0, n).map((nombre) => ({
      nombre,
      tipo: nombre === 'Junior' ? 'Fape' : 'Devos',
      disponible: true,
      ...(ingresos[nombre] ? { nuevo_ingreso: ingresos[nombre] } : {}),
    }));
  const run = (employees: Employee[]): { result: ScheduleResult; logs: string[] } => {
    let result: ScheduleResult | undefined;
    const logs: string[] = [];
    for (const ev of generateSchedule(START, employees, {})) {
      if (ev.type === 'result') result = ev.data;
      if (ev.type === 'log') logs.push(ev.message);
    }
    if (!result) throw new Error('sin resultado');
    return { result, logs };
  };
  const n = (r: ScheduleResult, iso: string, s: string) => r.turnos_por_dia[iso]![s]!.length;

  /** Verificaciones comunes: sin alertas, sin turnos vacíos, tope de 7, 6 trabajados + 1 descanso por semana. */
  function expectHealthy(r: ScheduleResult, label: string): void {
    expect(r.alerts, label).toEqual([]);
    for (const iso of r.dates) {
      for (const s of r.day_shifts[iso]!) expect(n(r, iso, s), `${label} ${iso} ${s}`).toBeGreaterThan(0);
    }
    for (const p of r.employees) {
      expect(maxConsecutive(r, p), `${label} ${p} seguidos`).toBeLessThanOrEqual(7);
      r.weeks.forEach((w, c) => {
        const st = w.dates.map((d) => r.grid[p]![d]!);
        expect(st.filter((s) => WORK_SHIFTS.includes(s)).length, `${label} ${p} sem ${c + 1} trabajados`).toBe(6);
        expect(st.filter((s) => s === DESCANSO).length, `${label} ${p} sem ${c + 1} descansos`).toBe(1);
      });
    }
  }

  /** La persona es Intermedio Lun-Sáb y descansa Domingo en la semana `c` (0-based). */
  function expectLearningWeek(r: ScheduleResult, p: string, c: number, label: string): void {
    const w = r.weeks[c]!;
    w.dates.slice(0, 6).forEach((d) => expect(r.grid[p]![d], `${label} ${p} ${d}`).toBe(INTERMEDIO));
    expect(r.grid[p]![w.dates[6]!], `${label} ${p} domingo`).toBe(DESCANSO);
  }

  describe('a/b) Patricia semanas 1-3', () => {
    const { result: r } = run(team(6, { Patricia: { inicio: '2026-11-16', fin: '2026-12-05' } }));

    it('a) Intermedio Lun-Sáb y descanso Domingo en semanas 1-3; Intermedio existe el Viernes solo en esas semanas', () => {
      for (let c = 0; c < 3; c++) expectLearningWeek(r, 'Patricia', c, `sem ${c + 1}`);
      r.weeks.forEach((w, c) => {
        const fri = w.dates[4]!;
        const sun = w.dates[6]!;
        expect(r.day_shifts[fri]!.includes(INTERMEDIO), `viernes sem ${c + 1}`).toBe(c < 3);
        expect(r.day_shifts[sun]!, `domingo sem ${c + 1}`).not.toContain(INTERMEDIO);
      });
    });

    it('b) sin alertas, sin turnos vacíos, tope de 7, 6+1 por semana, Viernes con Tarde 1 y Mañana 2', () => {
      expectHealthy(r, 'b');
      for (let c = 0; c < 3; c++) {
        const fri = r.weeks[c]!.dates[4]!;
        expect(n(r, fri, TARDE), `viernes sem ${c + 1} Tarde`).toBe(1);
        expect(n(r, fri, MANANA), `viernes sem ${c + 1} Mañana`).toBe(2);
      }
    });

    it('c) al terminar, Patricia vuelve al régimen normal', () => {
      for (const c of [3, 4]) {
        const shift = r.shift_by_week['Patricia']![c]!;
        const rest = r.rest_days_by_week['Patricia']![c]!;
        if (c === 3) expect(shift).not.toBe(INTERMEDIO);
        if (shift === MADRUGADA) expect(rest).toBe('Domingo');
        else if (shift === INTERMEDIO) expect(rest).toBe('Viernes');
        else expect(['Sábado', 'Domingo']).toContain(rest);
      }
    });
  });

  it('d) rango parcial a mitad de semana: semanas 1 y 2 completas son de aprendizaje', () => {
    const { result: r } = run(team(6, { Marco: { inicio: '2026-11-18', fin: '2026-11-25' } }));
    expectLearningWeek(r, 'Marco', 0, 'sem 1');
    expectLearningWeek(r, 'Marco', 1, 'sem 2');
    expectHealthy(r, 'd');
  });

  it('e) rango en el medio (semanas 3-4): sin Intermedio en la semana 2, sin alertas y tope de 7', () => {
    const { result: r } = run(team(6, { Daniel: { inicio: '2026-11-30', fin: '2026-12-12' } }));
    expect(r.shift_by_week['Daniel']![1]).not.toBe(INTERMEDIO);
    expectLearningWeek(r, 'Daniel', 2, 'sem 3');
    expectLearningWeek(r, 'Daniel', 3, 'sem 4');
    expectHealthy(r, 'e');
  });

  it('f) robustez: cada persona, cada ventana de 1/2/3/5 semanas desde cada semana posible', () => {
    for (const p of NAMES6) {
      for (const len of [1, 2, 3, 5]) {
        for (let s = 0; s + len <= 5; s++) {
          const inicio = addDays('2026-11-16', s * 7);
          const fin = addDays('2026-11-16', (s + len - 1) * 7 + 5);
          const label = `${p} ${inicio}->${fin}`;
          const { result: r } = run(team(6, { [p]: { inicio, fin } }));
          expect(r.alerts, `${label} alertas`).toEqual([]);
          expect(maxConsecutive(r, p), `${label} seguidos ${p}`).toBeLessThanOrEqual(7);
          for (const q of r.employees) expect(maxConsecutive(r, q), `${label} seguidos ${q}`).toBeLessThanOrEqual(7);
          for (let c = s; c < s + len; c++) expectLearningWeek(r, p, c, label);
        }
      }
    }
  });

  it('g) equipo de 5: nuevo ingreso se ignora y el grid no cambia', () => {
    const base = run(team(5));
    const withIngreso = run(team(5, { Marco: { inicio: '2026-11-16', fin: '2026-12-05' } }));
    expect(withIngreso.result.grid).toEqual(base.result.grid);
    expect(withIngreso.logs.some((l) => l.includes('nuevo ingreso se ignora'))).toBe(true);
  });

  it('h) dos rangos que se cruzan: gana el primero del equipo y hay log de advertencia', () => {
    const { result: r, logs } = run(
      team(6, {
        Angela: { inicio: '2026-11-16', fin: '2026-11-28' },
        Marco: { inicio: '2026-11-23', fin: '2026-12-05' },
      }),
    );
    expectLearningWeek(r, 'Angela', 0, 'sem 1');
    expectLearningWeek(r, 'Angela', 1, 'sem 2');
    expectLearningWeek(r, 'Marco', 2, 'sem 3');
    expect(r.grid['Marco']![r.weeks[1]!.dates[0]!]).not.toBe(INTERMEDIO);
    expect(logs.some((l) => l.startsWith('⚠') && l.includes('Marco') && l.includes('nuevos ingresos'))).toBe(true);
  });
});
