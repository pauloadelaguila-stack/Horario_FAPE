/**
 * Motor de generación de horarios.
 *
 * Port directo de `core/engine.py` del proyecto Python original
 * (Generador_Horarios_TI/app/core/engine.py) — mismas reglas de negocio,
 * mismo orden de prioridades, mismos nombres de función donde tiene
 * sentido en TS. Ver ese archivo (docstring completo) y
 * `Generador_Horarios_TI/app/CLAUDE.md` para el detalle y la historia de
 * cada regla: varias se intentaron simplificar y se revirtieron por
 * romper otras (no reinventar sin releer esas notas).
 *
 * Única diferencia deliberada de diseño frente al original: el motor NO
 * muta los objetos `Employee` recibidos (el componente es controlado —
 * toda la config entra por props, nunca se escribe de vuelta). Donde
 * Python asigna `emp.dia_descanso = ...` para el reparto automático de
 * descanso fijo, aquí se mantiene un mapa local `restDayByName` aparte y
 * se usa ese mapa en todo el resto de la función.
 *
 * Otra diferencia frente al original (regla actualizada 2026-10-23): el
 * horario cubre siempre **5 semanas completas** (`WEEK_COUNT * CYCLE_LENGTH`
 * = 35 días), no "30 días corridos" como en engine.py. El criterio ahora
 * se define en semanas, no en días sueltos — 30 días dejaba un último
 * ciclo parcial de solo 2 días (30 % 7 == 2); 35 días hace que los 5
 * ciclos sean siempre semanas completas de 7 días.
 */
import type { Employee, ScheduleAlert, Turno } from './models.js';
import {
  MANANA,
  INTERMEDIO,
  TARDE,
  MADRUGADA,
  CANONICAL_ORDER,
  DESCANSO,
  FERIADO,
  VACACIONES,
  SIN_ASIGNAR,
  WEEKEND_DAYS,
  weekdayName,
  isFape,
  enVacaciones,
} from './models.js';
import type { ScheduleResult, WeekBlock, ScheduleStats, EmployeeStats, ShiftStats, ResolvedMove } from './types.js';

export type ScheduleEvent =
  | { type: 'log'; message: string }
  | { type: 'progress'; pct: number }
  | { type: 'result'; data: ScheduleResult };

const CYCLE_LENGTH = 7;
// El horario cubre siempre 5 semanas completas (regla actualizada
// 2026-10-23) — ya no "30 días corridos" (ver nota al inicio del
// archivo).
const WEEK_COUNT = 5;
const SCHEDULE_LENGTH = WEEK_COUNT * CYCLE_LENGTH; // 35 días
// "Domingo" pesa doble en el reparto automático de descanso fijo: solo
// quienes descansan domingo son elegibles para Madrugada (regla especial),
// así que se necesita más de 1 persona con ese día para que Madrugada
// pueda rotar entre varias personas.
const WEEKEND_ORDER = ['Viernes', 'Sábado', 'Domingo', 'Domingo'];
const MONTH_ABBR_ES = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function has(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

// ---------------------------------------------------------------------------
// Utilidades de fecha
// ---------------------------------------------------------------------------
function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function nextMondayOnOrAfter(d: Date): Date {
  const weekday = (d.getDay() + 6) % 7; // Lunes=0
  if (weekday === 0) return d;
  const result = new Date(d);
  result.setDate(result.getDate() + (7 - weekday));
  return result;
}

function buildDateRange(start: Date, length = SCHEDULE_LENGTH): Date[] {
  return Array.from({ length }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return d;
  });
}

function splitIntoCycles(dates: Date[], cycleLength = CYCLE_LENGTH): Date[][] {
  const out: Date[][] = [];
  for (let i = 0; i < dates.length; i += cycleLength) out.push(dates.slice(i, i + cycleLength));
  return out;
}

function buildWeekBlocks(dates: Date[]): WeekBlock[] {
  const blocks: WeekBlock[] = [];
  for (const chunk of splitIntoCycles(dates)) {
    const start = chunk[0]!;
    const end = chunk[chunk.length - 1]!;
    const startAbbr = MONTH_ABBR_ES[start.getMonth() + 1];
    const endAbbr = MONTH_ABBR_ES[end.getMonth() + 1];
    const label =
      start.getMonth() === end.getMonth()
        ? `Semana ${startAbbr} ${start.getDate()} - ${end.getDate()}`
        : `Semana ${startAbbr} ${start.getDate()} - ${endAbbr} ${end.getDate()}`;
    blocks.push({ label, start: toIso(start), end: toIso(end), dates: chunk.map(toIso) });
  }
  return blocks;
}

function buildStats(
  names: string[],
  activeShifts: Turno[],
  grid: Record<string, Record<string, string>>,
  weekBlocks: WeekBlock[],
): ScheduleStats {
  const statusKeys = [...activeShifts, DESCANSO, FERIADO, VACACIONES, SIN_ASIGNAR];

  const perEmployee: Record<string, EmployeeStats> = {};
  for (const p of names) {
    const counts: Record<string, number> = Object.fromEntries(statusKeys.map((k) => [k, 0]));
    const weeklyShifts: number[] = [];
    for (const block of weekBlocks) {
      let workedThisWeek = 0;
      for (const iso of block.dates) {
        const st = grid[p]?.[iso];
        if (st === undefined) continue;
        if (has(counts, st)) counts[st] = (counts[st] ?? 0) + 1;
        if ((activeShifts as string[]).includes(st)) workedThisWeek += 1;
      }
      weeklyShifts.push(workedThisWeek);
    }
    perEmployee[p] = {
      counts,
      weekly_shifts: weeklyShifts,
      total_trabajado: activeShifts.reduce((acc, s) => acc + (counts[s] ?? 0), 0),
    };
  }

  const perShift: Record<string, ShiftStats> = {};
  for (const s of activeShifts) {
    const byEmployee: Record<string, number> = {};
    for (const p of names) byEmployee[p] = perEmployee[p]!.counts[s] ?? 0;
    perShift[s] = { total: Object.values(byEmployee).reduce((a, b) => a + b, 0), by_employee: byEmployee };
  }

  return { per_employee: perEmployee, per_shift: perShift };
}

// ---------------------------------------------------------------------------
// Capacidades de turno según tamaño de equipo disponible
// ---------------------------------------------------------------------------
function activeShiftsAndCapacity(nPeople: number): [Turno[], Record<string, number>] {
  if (nPeople <= 5) {
    // Se omite Intermedio por falta de personal (regla confirmada).
    return [[MADRUGADA, MANANA, TARDE], { [MANANA]: 2, [TARDE]: 2, [MADRUGADA]: 1 }];
  }
  return [
    [MADRUGADA, MANANA, INTERMEDIO, TARDE],
    { [MANANA]: 2, [INTERMEDIO]: 1, [TARDE]: 2, [MADRUGADA]: 1 },
  ];
}

function combinations<T>(arr: T[], k: number): T[][] {
  const result: T[][] = [];
  const combo: T[] = [];
  function backtrack(start: number): void {
    if (combo.length === k) {
      result.push([...combo]);
      return;
    }
    for (let i = start; i < arr.length; i++) {
      combo.push(arr[i]!);
      backtrack(i + 1);
      combo.pop();
    }
  }
  backtrack(0);
  return result;
}

// ---------------------------------------------------------------------------
// Asignación de turno por ciclo (quién tiene Mañana/Tarde/Madrugada/Intermedio
// esta semana)
// ---------------------------------------------------------------------------
class CyclePlanner {
  private scarcePools: Record<string, string[]>;
  private history: Record<string, Record<string, number>> = {};
  private prevShift: Record<string, string | null> = {};
  private rrPointers: Record<string, number> = {};

  constructor(
    private people: string[],
    private activeShifts: Turno[],
    private capacity: Record<string, number>,
    private restDay: Record<string, string>,
    scarcePoolsInit: Record<string, string[]> = {},
  ) {
    this.scarcePools = { ...scarcePoolsInit };
    for (const p of people) {
      this.history[p] = Object.fromEntries(activeShifts.map((s) => [s, 0]));
      this.prevShift[p] = null;
    }
    const scarce = activeShifts.filter((s) => capacity[s] === 1);
    for (const s of scarce) {
      if (!has(this.scarcePools, s)) this.scarcePools[s] = [...people];
    }
    scarce.forEach((s, i) => {
      // separa los punteros para minimizar choques entre turnos escasos
      const nPool = Math.max(1, this.scarcePools[s]!.length);
      const step = Math.floor(nPool / Math.max(1, scarce.length));
      this.rrPointers[s] = (i * step) % nPool;
    });
  }

  private canonicalNext(shift: string | null): string | null {
    if (shift === null) return null;
    const idx = CANONICAL_ORDER.indexOf(shift as Turno);
    for (let step = 1; step <= CANONICAL_ORDER.length; step++) {
      const candidate = CANONICAL_ORDER[(idx + step) % CANONICAL_ORDER.length]!;
      if (this.activeShifts.includes(candidate)) return candidate;
    }
    return null;
  }

  /** Devuelve {persona: turno} para el ciclo `cycleIndex` (0-based). */
  assignCycle(_cycleIndex: number): Record<string, string> {
    const assignment: Record<string, string> = {};
    const used = new Set<string>();

    // 1) Turnos escasos (capacidad 1): round-robin con punteros propios,
    //    cada uno dentro de su propio pool de personas elegibles.
    const scarceShifts = this.activeShifts.filter((s) => this.capacity[s] === 1);
    for (const s of scarceShifts) {
      const pool = this.scarcePools[s] && this.scarcePools[s]!.length > 0 ? this.scarcePools[s]! : this.people;
      const nPool = pool.length;
      if (nPool === 0) continue; // no hay nadie elegible (no debería pasar)
      let ptr = this.rrPointers[s]! % nPool;
      let tries = 0;
      let chosen: string | null = null;
      while (tries < nPool) {
        const candidate = pool[ptr % nPool]!;
        if (!used.has(candidate)) {
          chosen = candidate;
          break;
        }
        ptr += 1;
        tries += 1;
      }
      if (chosen === null) {
        // Todo el pool ya está ocupado en otro turno escaso: cae a
        // cualquier persona libre, aunque no sea del pool (caso extremo).
        chosen = this.people.find((p) => !used.has(p)) ?? null;
      }
      if (chosen === null) continue;
      assignment[chosen] = s;
      used.add(chosen);
      this.rrPointers[s] = (ptr + 1) % nPool;
    }

    // 2) Turnos grandes (capacidad > 1): backtracking que respeta
    //    "no repetir turno anterior" y prioriza orden canónico + fairness.
    const bigShifts: [string, number][] = this.activeShifts
      .filter((s) => this.capacity[s]! > 1)
      .map((s) => [s, this.capacity[s]!]);
    const remaining = this.people.filter((p) => !used.has(p));

    const best = this.searchBigShiftAssignment(remaining, bigShifts);
    Object.assign(assignment, best);

    // 3) Actualiza historial / turno-anterior para el próximo ciclo.
    for (const p of this.people) {
      const s = has(assignment, p) ? assignment[p]! : SIN_ASIGNAR;
      if (has(this.history[p]!, s)) this.history[p]![s] = (this.history[p]![s] ?? 0) + 1;
      this.prevShift[p] = s !== SIN_ASIGNAR ? s : this.prevShift[p]!;
    }

    return assignment;
  }

  private searchBigShiftAssignment(remaining: string[], bigShifts: [string, number][]): Record<string, string> {
    let bestAssignment: Record<string, string> | null = null;
    let bestScore = -Infinity;

    const score = (assign: Record<string, string>): number => {
      let total = 0;
      for (const [person, shift] of Object.entries(assign)) {
        const prev = this.prevShift[person] ?? null;
        if (this.canonicalNext(prev) === shift) total += 10;
        // fairness: castiga repetir el turno que ya tuvo más veces
        total -= this.history[person]?.[shift] ?? 0;
      }
      // preferencia suave: evita juntar en la misma pareja a 2 personas
      // que comparten el mismo día de descanso fijo (eso dejaría ese día
      // el turno en 0 en vez de 1 persona).
      const byShift: Record<string, string[]> = {};
      for (const [person, shift] of Object.entries(assign)) {
        (byShift[shift] ??= []).push(person);
      }
      for (const [shift, members] of Object.entries(byShift)) {
        if ((this.capacity[shift] ?? 1) > 1 && members.length > 1) {
          const restDaysInPair = members.map((p) => this.restDay[p]);
          if (new Set(restDaysInPair).size < restDaysInPair.length) total -= 5;
        }
      }
      return total;
    };

    const backtrack = (
      peopleLeft: string[],
      shiftsLeft: [string, number][],
      current: Record<string, string>,
      relaxConstraint: boolean,
    ): void => {
      if (shiftsLeft.length === 0) {
        // Bug corregido (confirmado 2026-10-31): antes exigía
        // `peopleLeft.length === 0` para aceptar una combinación, lo que
        // solo funcionaba cuando el equipo medía EXACTAMENTE lo que suma
        // la capacidad de los turnos grandes (caso de todos los equipos
        // de prueba usados hasta ahora, 5 o 6 personas). En cuanto el
        // equipo supera esa suma, sobra gente (banca — ver nota de
        // generateSchedule sobre "equipo > capacidad total") y esa
        // condición rechazaba TODAS las combinaciones posibles, dejando
        // Mañana/Tarde sin nadie los 35 días. `peopleLeft` sobrante
        // simplemente queda sin asignar este ciclo (banca real, no un
        // hueco de cobertura) — el resto del motor ya lo maneja bien
        // (ver `SIN_ASIGNAR` en generateSchedule).
        const sc = score(current);
        if (sc > bestScore) {
          bestScore = sc;
          bestAssignment = { ...current };
        }
        return;
      }
      const [shift, cap] = shiftsLeft[0]!;
      const rest = shiftsLeft.slice(1);
      for (const combo of combinations(peopleLeft, cap)) {
        if (!relaxConstraint && combo.some((p) => this.prevShift[p] === shift)) continue;
        const next = { ...current };
        for (const p of combo) next[p] = shift;
        const newLeft = peopleLeft.filter((p) => !combo.includes(p));
        backtrack(newLeft, rest, next, relaxConstraint);
      }
    };

    backtrack(remaining, bigShifts, {}, false);
    if (bestAssignment === null) {
      // Relaja la restricción "no repetir" si no hubo combinación válida
      // (caso extremo, no debería pasar con el equipo actual).
      backtrack(remaining, bigShifts, {}, true);
    }
    return bestAssignment ?? {};
  }
}

// ---------------------------------------------------------------------------
// Regla especial de Madrugada: descansa domingo, corriéndose hacia atrás si
// el domingo (y los días previos, en cascada) no están disponibles.
// ---------------------------------------------------------------------------
function madrugadaRestDay(cycleDates: Date[], emp: Employee, holidays: Record<string, string>): string {
  // cycleDates va en orden Lunes..Domingo (7 días). Busca desde el domingo
  // hacia atrás el primer día en que la persona no esté excluida por
  // feriado (si es Fape) o por vacaciones.
  for (let i = cycleDates.length - 1; i >= 0; i--) {
    const d = cycleDates[i]!;
    const iso = toIso(d);
    if (isFape(emp) && has(holidays, iso)) continue;
    if (enVacaciones(emp, iso)) continue;
    return weekdayName(d);
  }
  return weekdayName(cycleDates[cycleDates.length - 1]!); // caso extremo: semana entera excluida
}

// ---------------------------------------------------------------------------
// Generación completa del horario (día a día), con eventos de progreso
// ---------------------------------------------------------------------------
export function* generateSchedule(
  startDate: Date,
  employees: Employee[],
  holidays: Record<string, string>,
  scheduleLength: number = SCHEDULE_LENGTH,
): Generator<ScheduleEvent> {
  const available = employees.filter((e) => e.disponible);
  const names = available.map((e) => e.nombre);
  const byName: Record<string, Employee> = Object.fromEntries(available.map((e) => [e.nombre, e]));

  // Día de descanso fijo balanceado para quien no tenga uno ya definido (el
  // host puede fijarlo manualmente por props). No se muta el Employee
  // recibido: se mantiene un mapa local aparte (ver nota al inicio del
  // archivo).
  const userSetRestDay = new Set(available.filter((e) => e.dia_descanso).map((e) => e.nombre));
  const restDayByName: Record<string, string> = {};
  available.forEach((e, i) => {
    restDayByName[e.nombre] = e.dia_descanso ?? WEEKEND_ORDER[i % WEEKEND_ORDER.length]!;
  });

  // Madrugada (regla especial) solo rota entre quienes descansan domingo.
  // Si nadie quedó así, se fuerza a alguien -de preferencia a quien no haya
  // elegido su día a mano- porque Madrugada siempre necesita a alguien
  // elegible.
  if (available.length > 0 && !available.some((e) => restDayByName[e.nombre] === 'Domingo')) {
    const autoAssigned = available.filter((e) => !userSetRestDay.has(e.nombre));
    const target = autoAssigned[0] ?? available[0]!;
    restDayByName[target.nombre] = 'Domingo';
    yield {
      type: 'log',
      message: `⚠ Nadie tenía descanso fijo en Domingo; se ajustó a ${target.nombre} (Madrugada solo puede asignarse a quien descanse domingo).`,
    };
  }

  const madrugadaPool = available.filter((e) => restDayByName[e.nombre] === 'Domingo').map((e) => e.nombre);

  yield { type: 'log', message: `Equipo disponible: ${names.join(', ') || '(ninguno)'}` };
  yield {
    type: 'log',
    message: 'Día de descanso fijo asignado: ' + names.map((n) => `${n}=${restDayByName[n]}`).join(', '),
  };
  yield {
    type: 'log',
    message: `Elegibles para Madrugada (descansan domingo): ${madrugadaPool.join(', ')}`,
  };

  const dates = buildDateRange(startDate, scheduleLength);
  const isoDates = dates.map(toIso);
  yield {
    type: 'log',
    message: `Rango del horario: ${isoDates[0]} -> ${isoDates[isoDates.length - 1]} (${isoDates.length} días)`,
  };

  const cycles = splitIntoCycles(dates);
  yield { type: 'log', message: `Se generarán ${cycles.length} ciclos de turno (6 laborales + 1 descanso)` };

  const [activeShifts, capacity] = activeShiftsAndCapacity(names.length);
  yield {
    type: 'log',
    message: `Turnos activos este mes: ${activeShifts.join(', ')} (equipo de ${names.length} personas)`,
  };
  if (!activeShifts.includes(INTERMEDIO)) {
    yield { type: 'log', message: '⚠ Turno Intermedio omitido: equipo disponible <= 5 personas.' };
  }

  const planner = new CyclePlanner(names, activeShifts, capacity, restDayByName, { [MADRUGADA]: madrugadaPool });

  // grid[persona][fechaIso] = estado (turno / descanso / feriado / vacaciones)
  const grid: Record<string, Record<string, string>> = Object.fromEntries(names.map((n) => [n, {}]));
  const alerts: ScheduleAlert[] = [];
  // Movimientos de préstamo que SÍ se resolvieron automáticamente (quién
  // cubrió qué turno, prestado de dónde). Se muestran en la pestaña
  // Alertas (no solo en el log de generación) para que quede trazable.
  const resolvedMoves: ResolvedMove[] = [];
  // turnosPorDia[fechaIso][turno] = lista de personas trabajando ese turno ese día
  const turnosPorDia: Record<string, Record<string, string[]>> = Object.fromEntries(
    isoDates.map((iso) => [iso, Object.fromEntries(activeShifts.map((s) => [s, [] as string[]]))]),
  );

  const cumulativeWorkdays: Record<string, number> = Object.fromEntries(names.map((n) => [n, 0]));

  const totalDays = dates.length;
  let daysDone = 0;

  for (let cycleIdx = 0; cycleIdx < cycles.length; cycleIdx++) {
    const cycleDates = cycles[cycleIdx]!;
    const cycleAssignment = planner.assignCycle(cycleIdx);
    const resumen = Object.entries(cycleAssignment)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([p, s]) => `${p}->${s}`)
      .join(', ');
    yield {
      type: 'log',
      message: `[Ciclo ${cycleIdx + 1}] ${toIso(cycleDates[0]!)} a ${toIso(cycleDates[cycleDates.length - 1]!)}: ${resumen}`,
    };

    // Regla especial de Madrugada (ver docstring de engine.py, punto 10):
    // quien tiene Madrugada este ciclo completo descansa domingo (corrido
    // hacia atrás si hace falta).
    const effectiveRestDay: Record<string, string> = Object.fromEntries(names.map((p) => [p, restDayByName[p]!]));
    const isFullWeek = cycleDates.length === CYCLE_LENGTH;
    if (isFullWeek) {
      const madrugadaNow = Object.entries(cycleAssignment).find(([, s]) => s === MADRUGADA)?.[0];
      if (madrugadaNow !== undefined) {
        const restDay = madrugadaRestDay(cycleDates, byName[madrugadaNow]!, holidays);
        effectiveRestDay[madrugadaNow] = restDay;
        if (restDay !== 'Domingo') {
          yield {
            type: 'log',
            message: `↪ ${madrugadaNow} (Madrugada) descansa ${restDay} en vez de Domingo este ciclo (feriado/vacaciones el domingo).`,
          };
        }
      }
    }

    // Agrupa personas por turno este ciclo.
    const peopleByShift: Record<string, string[]> = Object.fromEntries(activeShifts.map((s) => [s, [] as string[]]));
    for (const [p, s] of Object.entries(cycleAssignment)) peopleByShift[s]!.push(p);

    for (const d of cycleDates) {
      const iso = toIso(d);
      const wname = weekdayName(d);
      const isWeekend = WEEKEND_DAYS.has(wname);
      const isHoliday = has(holidays, iso);

      // 1) Disponibilidad personal del día, independiente del turno:
      //    descanso (fijo, o el efectivo de la regla especial de
      //    Madrugada/transición), feriado para Fape, o vacaciones.
      const personalStatus: Record<string, string> = {};
      for (const p of Object.keys(cycleAssignment)) {
        const emp = byName[p]!;
        if (wname === effectiveRestDay[p]) {
          personalStatus[p] = DESCANSO;
        } else if (isHoliday && isFape(emp)) {
          personalStatus[p] = FERIADO;
        } else if (enVacaciones(emp, iso)) {
          personalStatus[p] = VACACIONES;
        }
      }

      const presentByShift: Record<string, string[]> = {};
      for (const shift of activeShifts) {
        presentByShift[shift] = (peopleByShift[shift] ?? []).filter((p) => !has(personalStatus, p));
      }

      // 2) Turnos grandes (capacidad > 1): por defecto trabajan TODOS los
      //    presentes (no se fuerza ninguna reducción preventiva: eso es lo
      //    que generaba un segundo descanso en la semana para quien no
      //    tenía realmente ese día libre). Solo se reduce un turno grande
      //    cuando, más abajo, haga falta prestar a alguien.
      const keptWorking: Record<string, string[]> = {};
      for (const shift of activeShifts) {
        if (capacity[shift]! > 1) keptWorking[shift] = [...presentByShift[shift]!];
      }

      // 3) Cualquier turno que hoy quede sin nadie presente se cubre
      //    prestando a quien menos días acumulados lleve de OTRO turno que
      //    hoy siga con más de 1 persona presente (nunca deja ningún turno
      //    en 0, y a quien presta no se le genera un segundo descanso:
      //    termina trabajando). REGLA DE SÁBADO: ese día se prefiere pedirle
      //    a Mañana antes que a cualquier otro turno. El préstamo es
      //    siempre reactivo, nunca preventivo.
      const shiftsNeedingCover = activeShifts.filter((shift) => presentByShift[shift]!.length === 0);
      const substitutions: Record<string, string> = {};

      for (const shift of shiftsNeedingCover) {
        const priority = (origin: string): number => (wname === 'Sábado' && origin === MANANA ? 0 : 1);

        const candidates: [number, number, string, string][] = [];
        for (const [origin, members] of Object.entries(keptWorking)) {
          if (members.length <= 1) continue;
          for (const p of members) candidates.push([priority(origin), cumulativeWorkdays[p]!, p, origin]);
        }
        if (candidates.length === 0) continue; // caso límite: nadie disponible para prestar (ver alerta más abajo)
        candidates.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const [, , donor, origin] = candidates[0]!;
        keptWorking[origin] = keptWorking[origin]!.filter((p) => p !== donor);
        substitutions[donor] = shift;
        resolvedMoves.push({ fecha: iso, dia: wname, persona: donor, turno_cubierto: shift, turno_origen: origin });
        yield {
          type: 'log',
          message: `↪ ${donor} cubre ${shift} el ${iso} (${wname}), bajando ${origin} a ${keptWorking[origin]!.length} persona(s) ese día, para que ${shift} no quede vacío.`,
        };
      }

      // 4) Vuelca el resultado del día a la grilla.
      for (const shift of activeShifts) {
        const cap = capacity[shift]!;
        const workers: string[] = cap > 1 ? [...keptWorking[shift]!] : [...presentByShift[shift]!];
        for (const [p, s] of Object.entries(substitutions)) if (s === shift) workers.push(p);

        const finalWorkers: string[] = [];
        for (const p of workers) {
          finalWorkers.push(p);
          grid[p]![iso] = shift;
          cumulativeWorkdays[p] = (cumulativeWorkdays[p] ?? 0) + 1;
        }

        turnosPorDia[iso]![shift] = finalWorkers;
        if (finalWorkers.length === 0) {
          const motivoParts: string[] = [];
          if (isWeekend) motivoParts.push('fin de semana (cobertura reducida)');
          if (isHoliday) motivoParts.push(`feriado (${holidays[iso] ?? ''})`);
          const motivo = motivoParts.length > 0 ? motivoParts.join(' + ') : 'sin personal disponible para cubrirlo';
          alerts.push({ fecha: iso, turno: shift, motivo: `Turno sin cobertura (${motivo})` });
        }
      }

      // Quien no quedó trabajando hoy: su motivo personal (descanso fijo /
      // feriado / vacaciones), o descanso "de sobra" si no terminó
      // prestado a un turno escaso.
      for (const p of Object.keys(cycleAssignment)) {
        if (has(grid[p]!, iso)) continue; // ya quedó marcado trabajando arriba
        grid[p]![iso] = personalStatus[p] ?? DESCANSO;
      }

      // Personas que este ciclo no tienen turno (banca, solo si equipo >
      // capacidad total).
      for (const p of names) {
        if (!has(cycleAssignment, p) && !has(grid[p]!, iso)) {
          grid[p]![iso] = SIN_ASIGNAR;
        }
      }

      daysDone += 1;
      const pct = Math.round((daysDone / totalDays) * 100);
      yield { type: 'progress', pct };
    }

    yield { type: 'log', message: `[Ciclo ${cycleIdx + 1}] completado ✓` };
  }

  if (alerts.length > 0) {
    yield {
      type: 'log',
      message: `⚠ Se detectaron ${alerts.length} turno(s) sin cobertura. Revisa la pestaña de alertas.`,
    };
  } else {
    yield { type: 'log', message: `✓ Todos los turnos quedaron cubiertos en las ${WEEK_COUNT} semanas.` };
  }

  const weeks = buildWeekBlocks(dates);
  const stats = buildStats(names, activeShifts, grid, weeks);

  const data: ScheduleResult = {
    start_date: isoDates[0]!,
    end_date: isoDates[isoDates.length - 1]!,
    dates: isoDates,
    weeks,
    active_shifts: activeShifts,
    capacity,
    employees: names,
    employee_types: Object.fromEntries(available.map((e) => [e.nombre, e.tipo])),
    employee_emails: Object.fromEntries(available.map((e) => [e.nombre, e.correo ?? ''])),
    rest_days: restDayByName,
    grid,
    turnos_por_dia: turnosPorDia,
    alerts,
    resolved_moves: resolvedMoves,
    holidays: Object.fromEntries(
      Object.entries(holidays).filter(([iso]) => isoDates[0]! <= iso && iso <= isoDates[isoDates.length - 1]!),
    ),
    stats,
    recommendations: [],
  };

  yield { type: 'result', data };
}
