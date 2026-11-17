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
 * Reglas de descanso (reemplazan a las del motor Python): descanso rotativo
 * Viernes -> Sábado -> Domingo (una posición por semana), nadie descansa de
 * Lunes a Jueves, y quien tiene Madrugada descansa siempre Domingo esa
 * semana. Con la rotación hacia adelante se pueden dar hasta 7 días
 * seguidos de trabajo (Vie -> Sáb y Sáb -> Dom), consecuencia aceptada.
 * Los turnos se planifican primero para todas las semanas y luego se
 * deriva el descanso de cada semana.
 *
 * El motor NO muta los objetos `Employee` recibidos (el componente es
 * controlado): el descanso por semana vive en mapas locales.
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
import type {
  ScheduleResult,
  WeekBlock,
  ScheduleStats,
  EmployeeStats,
  ShiftStats,
  ResolvedMove,
  PreviousState,
} from './types.js';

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
// Rotación del día de descanso: avanza una posición por semana.
export const REST_ROTATION = ['Viernes', 'Sábado', 'Domingo'];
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
export function activeShiftsAndCapacity(nPeople: number): [Turno[], Record<string, number>] {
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
// esta semana). Un solo backtracking sobre todos los turnos.
// ---------------------------------------------------------------------------
class CyclePlanner {
  private history: Record<string, Record<string, number>> = {};
  private prevShift: Record<string, string | null> = {};
  private lastMadrugadaCycle: Record<string, number | null> = {};
  private benchCount: Record<string, number> = {};
  // Orden de rotación (solo turnos activos); circular, se usan posiciones relativas.
  private rotation: Turno[];

  // Descanso CONOCIDO de la semana anterior (null = sin dato, no se rastrea).
  private lastRest: Record<string, string | null> = {};
  private shiftRest = false;
  // Turno de hace dos semanas (solo para el desempate "de rueda" del régimen por turno).
  private prevPrevShift: Record<string, string | null> = {};

  constructor(
    private people: string[],
    private activeShifts: Turno[],
    private capacity: Record<string, number>,
    initial?: {
      prevShift?: Record<string, string | undefined>;
      lastRest?: Record<string, string | null>;
      /** Régimen "descanso por turno" (Intermedio activo): lastRest solo distingue 'Viernes' / null. */
      shiftRest?: boolean;
    },
  ) {
    this.shiftRest = initial?.shiftRest ?? false;
    this.rotation = CANONICAL_ORDER.filter((s) => activeShifts.includes(s));
    for (const p of people) {
      this.history[p] = Object.fromEntries(activeShifts.map((s) => [s, 0]));
      this.prevShift[p] = null;
      this.prevPrevShift[p] = null;
      this.lastMadrugadaCycle[p] = null;
      this.benchCount[p] = 0;
      this.lastRest[p] = initial?.lastRest?.[p] ?? null;
      const ps = initial?.prevShift?.[p];
      if (ps !== undefined) {
        this.prevShift[p] = ps;
        this.history[p]![ps] = 1;
        if (ps === MADRUGADA) this.lastMadrugadaCycle[p] = -1;
      }
    }
  }

  /** Distancia circular hacia adelante de `prev` a `next` en el orden de rotación. */
  private forwardDistance(prev: string, next: string): number {
    const n = this.rotation.length;
    const i = this.rotation.indexOf(prev as Turno);
    const j = this.rotation.indexOf(next as Turno);
    return (((j - i) % n) + n) % n;
  }

  /** Devuelve {persona: turno} para el ciclo `cycleIndex` (0-based). */
  assignCycle(cycleIndex: number, pinned: string | null = null, pinnedNext: string | null = null): Record<string, string> {
    const best = this.searchAssignment(cycleIndex, pinned, pinnedNext === pinned ? null : pinnedNext);

    // Actualiza historial / turno-anterior / banca para el próximo ciclo.
    for (const p of this.people) {
      const s = has(best, p) ? best[p]! : SIN_ASIGNAR;
      const lr = this.lastRest[p];
      if (this.shiftRest) {
        this.lastRest[p] = s === INTERMEDIO && p !== pinned ? 'Viernes' : null;
      } else if (lr !== null && lr !== undefined) {
        this.lastRest[p] = s === MADRUGADA ? 'Domingo' : REST_ROTATION[(REST_ROTATION.indexOf(lr) + 1) % REST_ROTATION.length]!;
      }
      if (s === SIN_ASIGNAR) {
        this.benchCount[p] = (this.benchCount[p] ?? 0) + 1;
        continue; // prevShift sigue siendo el último turno real
      }
      this.history[p]![s] = (this.history[p]![s] ?? 0) + 1;
      this.prevPrevShift[p] = this.prevShift[p] ?? null;
      this.prevShift[p] = s;
      if (s === MADRUGADA) this.lastMadrugadaCycle[p] = cycleIndex;
    }
    return best;
  }

  private searchAssignment(cycleIndex: number, pinned: string | null, pinnedNext: string | null): Record<string, string> {
    let bestAssignment: Record<string, string> | null = null;
    let bestScore = -Infinity;

    const score = (assign: Record<string, string>): number => {
      let total = 0;
      for (const [person, shift] of Object.entries(assign)) {
        const prev = this.prevShift[person] ?? null;
        if (prev !== null) {
          const d = this.forwardDistance(prev, shift);
          if (d === 1) total += 10;
          else if (d === 2) total += 4;
        }
        // Madrugada descansa siempre Domingo, así que debe tocarle a quien
        // la rotación ya llevaba a Domingo (descansó Sábado la semana
        // anterior). Viniendo de Viernes serían 8 días seguidos; viniendo
        // de Domingo se suma un tercer descanso ese domingo y falta gente
        // para cubrir (alerta). Solo aplica a quien trae descanso conocido.
        if (shift === MADRUGADA) {
          const lr = this.lastRest[person];
          if (lr === 'Viernes') total -= 1000;
          else if (lr === 'Domingo') total -= 100;
        }
        // Régimen por turno: desempate "de rueda" (Mañana -> Intermedio ->
        // Tarde -> Madrugada -> Mañana -> Tarde -> Mañana...). De los 2 de
        // Tarde, a Madrugada pasa quien venía de Intermedio; de los 2 de
        // Mañana, a Intermedio pasa quien venía de Tarde. Así el descanso
        // de domingo no se concentra en la misma persona.
        if (this.shiftRest) {
          const pp = this.prevPrevShift[person];
          if (shift === MADRUGADA && prev === TARDE && pp === INTERMEDIO) total += 2;
          if (shift === INTERMEDIO && prev === MANANA && pp === TARDE) total += 2;
        }
        // equidad: castiga repetir el turno que ya tuvo más veces (x3 en
        // turnos de capacidad 1, para repartirlos entre personas distintas)
        const weight = this.capacity[shift] === 1 ? 3 : 1;
        total -= weight * (this.history[person]?.[shift] ?? 0);
        // alineación de Madrugada: preferir que se repita cada 3 ciclos
        if (shift === MADRUGADA) {
          const last = this.lastMadrugadaCycle[person];
          if (last !== null && last !== undefined && (cycleIndex - last) % 3 !== 0) total -= 2;
        }
      }
      // la banca debe rotar: castiga a quien ya estuvo más veces sin turno
      for (const p of this.people) {
        if (!has(assign, p)) total -= 15 * (this.benchCount[p] ?? 0);
      }
      return total;
    };

    const backtrack = (
      peopleLeft: string[],
      shiftsLeft: Turno[],
      current: Record<string, string>,
      relaxConstraint: boolean,
    ): void => {
      if (shiftsLeft.length === 0) {
        // La gente que sobra queda en banca (no se rechaza la combinación).
        const sc = score(current);
        if (sc > bestScore) {
          bestScore = sc;
          bestAssignment = { ...current };
        }
        return;
      }
      const shift = shiftsLeft[0]!;
      const cap = this.capacity[shift]!;
      const rest = shiftsLeft.slice(1);
      for (const combo of combinations(peopleLeft, cap)) {
        if (!relaxConstraint && combo.some((p) => this.prevShift[p] === shift)) continue;
        if (!relaxConstraint && shift === INTERMEDIO && pinnedNext !== null && combo.includes(pinnedNext)) continue;
        const next = { ...current };
        for (const p of combo) next[p] = shift;
        const newLeft = peopleLeft.filter((p) => !combo.includes(p));
        backtrack(newLeft, rest, next, relaxConstraint);
      }
    };

    const startPeople = pinned !== null ? this.people.filter((p) => p !== pinned) : this.people;
    const startShifts = pinned !== null ? this.activeShifts.filter((s) => s !== INTERMEDIO) : this.activeShifts;
    const startCurrent: Record<string, string> = pinned !== null ? { [pinned]: INTERMEDIO } : {};
    backtrack(startPeople, startShifts, startCurrent, false);
    if (bestAssignment === null) {
      // Relaja "no repetir turno" si no hubo ninguna combinación válida.
      backtrack(startPeople, startShifts, startCurrent, true);
    }
    return bestAssignment ?? {};
  }
}

// ---------------------------------------------------------------------------
// Generación completa del horario (día a día), con eventos de progreso
// ---------------------------------------------------------------------------
export function* generateSchedule(
  startDate: Date,
  employees: Employee[],
  holidays: Record<string, string>,
  scheduleLength: number = SCHEDULE_LENGTH,
  previousState: PreviousState = {},
): Generator<ScheduleEvent> {
  const available = employees.filter((e) => e.disponible);
  const names = available.map((e) => e.nombre);
  const byName: Record<string, Employee> = Object.fromEntries(available.map((e) => [e.nombre, e]));

  yield { type: 'log', message: `Equipo disponible: ${names.join(', ') || '(ninguno)'}` };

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

  // Normaliza el estado previo (semana anterior al horario).
  const prevShiftOf: Record<string, string | undefined> = {};
  const prevRestOf: Record<string, string | undefined> = {};
  for (const p of names) {
    const st = has(previousState, p) ? previousState[p] : undefined;
    if (!st) continue;
    if (st.turno !== undefined && st.turno !== '') {
      if ((activeShifts as string[]).includes(st.turno)) prevShiftOf[p] = st.turno;
      else {
        yield {
          type: 'log',
          message: `⚠ ${p}: turno anterior "${st.turno}" se ignora (no es un turno activo: ${activeShifts.join(', ')}).`,
        };
      }
    }
    if (prevShiftOf[p] === MADRUGADA) {
      prevRestOf[p] = 'Domingo';
      if (st.descanso && st.descanso !== 'Domingo') {
        yield {
          type: 'log',
          message: `⚠ ${p}: venía de Madrugada, su descanso anterior se toma como Domingo (se ignora "${st.descanso}").`,
        };
      }
    } else if (st.descanso !== undefined && st.descanso !== '') {
      if (REST_ROTATION.includes(st.descanso)) prevRestOf[p] = st.descanso;
      else {
        yield {
          type: 'log',
          message: `⚠ ${p}: descanso anterior "${st.descanso}" se ignora (solo Viernes, Sábado o Domingo).`,
        };
      }
    }
  }
  // Régimen "descanso por turno" (confirmado 2026-11-14): solo con Intermedio
  // activo. Madrugada descansa Domingo, Intermedio Viernes, y en Mañana/Tarde
  // uno Sábado y otro Domingo. Viernes y Domingo Intermedio no existe.
  const shiftRest = activeShifts.includes(INTERMEDIO);

  // Nuevo ingreso (curva de aprendizaje): una semana es "de aprendizaje" si el
  // rango intersecta su tramo Lunes-Sábado; esa persona queda fija en
  // Intermedio de Lunes a Sábado y descansa Domingo. La última posición es la
  // semana de lookahead.
  const onboardByWeek: (string | null)[] = Array.from({ length: cycles.length + 1 }, () => null);
  if (!shiftRest) {
    for (const e of available) {
      if (e.nuevo_ingreso) {
        yield {
          type: 'log',
          message: `⚠ ${e.nombre}: nuevo ingreso se ignora (el turno Intermedio no está activo con <= 5 personas disponibles).`,
        };
      }
    }
  } else {
    const onboardEmployees = available.filter((e) => e.nuevo_ingreso);
    for (let c = 0; c < onboardByWeek.length; c++) {
      const base = c < cycles.length ? cycles[c]! : cycles[cycles.length - 1]!.map((d) => {
        const nd = new Date(d);
        nd.setDate(nd.getDate() + 7);
        return nd;
      });
      const isoMon = toIso(base[0]!);
      const isoSat = toIso(base[5]!);
      const cands = onboardEmployees.filter((e) => e.nuevo_ingreso!.inicio <= isoSat && e.nuevo_ingreso!.fin >= isoMon);
      if (cands.length === 0) continue;
      onboardByWeek[c] = cands[0]!.nombre;
      if (cands.length > 1 && c < cycles.length) {
        yield {
          type: 'log',
          message: `⚠ Semana ${c + 1}: varios nuevos ingresos coinciden; queda fijado ${cands[0]!.nombre} y se ignoran ${cands
            .slice(1)
            .map((e) => e.nombre)
            .join(', ')}.`,
        };
      }
    }
  }
  const shiftsForDay = (wname: string, weekIdx: number): Turno[] => {
    if (!shiftRest) return activeShifts;
    if (wname === 'Domingo') return activeShifts.filter((s) => s !== INTERMEDIO);
    if (wname === 'Viernes' && onboardByWeek[weekIdx] === null) return activeShifts.filter((s) => s !== INTERMEDIO);
    return activeShifts;
  };

  const initialLastRest: Record<string, string | null> = {};
  for (const e of available) {
    if (shiftRest) {
      const fromFriday =
        prevRestOf[e.nombre] === 'Viernes' || (prevShiftOf[e.nombre] === INTERMEDIO && prevRestOf[e.nombre] === undefined);
      initialLastRest[e.nombre] = fromFriday ? 'Viernes' : null;
      continue;
    }
    const known = prevRestOf[e.nombre];
    if (known !== undefined) initialLastRest[e.nombre] = known;
    else {
      const fixedIdx = e.dia_descanso ? REST_ROTATION.indexOf(e.dia_descanso) : -1;
      initialLastRest[e.nombre] = fixedIdx >= 0 ? REST_ROTATION[(fixedIdx + 2) % 3]! : null;
    }
  }

  const planner = new CyclePlanner(names, activeShifts, capacity, {
    prevShift: prevShiftOf,
    lastRest: initialLastRest,
    shiftRest,
  });

  // Pasada 1: turno de cada persona en cada semana. En el régimen por turno
  // se planifica UNA semana extra de lookahead (no sale en el resultado).
  const cyclePlanFull: Record<string, string>[] = Array.from(
    { length: cycles.length + (shiftRest ? 1 : 0) },
    (_, c) => planner.assignCycle(c, onboardByWeek[c] ?? null, onboardByWeek[c + 1] ?? null),
  );
  const cyclePlan = cyclePlanFull.slice(0, cycles.length);

  const restByWeek: Record<string, string[]> = {};
  if (shiftRest) {
    for (const e of available) {
      if (e.dia_descanso) {
        yield {
          type: 'log',
          message: `⚠ ${e.nombre}: dia_descanso "${e.dia_descanso}" se ignora; con Intermedio activo el descanso lo define el turno.`,
        };
      }
    }
    for (const p of names) restByWeek[p] = [];
    const satCount: Record<string, number> = Object.fromEntries(names.map((p) => [p, 0]));
    const lastSat: Record<string, boolean> = Object.fromEntries(names.map((p) => [p, false]));
    for (let c = 0; c < cycles.length; c++) {
      const plan = cyclePlan[c]!;
      const next = cyclePlanFull[c + 1];
      const cameFromFriday = (p: string): boolean =>
        c === 0 ? initialLastRest[p] === 'Viernes' : restByWeek[p]![c - 1] === 'Viernes';
      const onboardWeek = onboardByWeek[c] ?? null;
      const weekRest: Record<string, string> = {};
      for (const p of names) {
        if (!has(plan, p)) weekRest[p] = '';
        else if (plan[p] === MADRUGADA) weekRest[p] = 'Domingo';
        else if (plan[p] === INTERMEDIO) weekRest[p] = p === onboardWeek ? 'Domingo' : 'Viernes';
      }
      for (const shift of [MANANA, TARDE]) {
        const members = names.filter((p) => plan[p] === shift);
        if (shift === TARDE && onboardWeek !== null && members.length === 2) {
          // Semana de aprendizaje: Intermedio existe el Viernes, así que en
          // Tarde uno descansa Sábado y el otro Viernes (no Domingo).
          const noFriday = (p: string): boolean => next?.[p] === MADRUGADA || p === (onboardByWeek[c + 1] ?? null);
          const sortedT = [...members].sort(
            (a, b) =>
              Number(noFriday(b)) - Number(noFriday(a)) ||
              Number(cameFromFriday(b)) - Number(cameFromFriday(a)) ||
              satCount[a]! - satCount[b]! ||
              Number(!lastSat[b]) - Number(!lastSat[a]) ||
              names.indexOf(a) - names.indexOf(b),
          );
          weekRest[sortedT[0]!] = 'Sábado';
          weekRest[sortedT[1]!] = 'Viernes';
          if (noFriday(sortedT[1]!)) {
            yield {
              type: 'log',
              message: `⚠ Semana ${c + 1} (aprendizaje): ${sortedT[1]} no debería descansar Viernes (tiene Madrugada o nuevo ingreso la semana siguiente) pero ambos de Tarde caen en ese caso.`,
            };
          }
          continue;
        }
        const nextFlag = (p: string): boolean => (shift === TARDE ? next?.[p] === MADRUGADA : next?.[p] === INTERMEDIO);
        const order = (p: string): number => names.indexOf(p);
        const sorted = [...members].sort(
          (a, b) =>
            Number(cameFromFriday(b)) - Number(cameFromFriday(a)) ||
            Number(nextFlag(b)) - Number(nextFlag(a)) ||
            satCount[a]! - satCount[b]! ||
            Number(!lastSat[b]) - Number(!lastSat[a]) ||
            order(a) - order(b),
        );
        sorted.forEach((p, i) => {
          if (i === 0 && (members.length > 1 || cameFromFriday(p))) weekRest[p] = 'Sábado';
          else weekRest[p] = 'Domingo';
        });
        if (members.length === 1 && !cameFromFriday(members[0]!)) weekRest[members[0]!] = 'Domingo';
      }
      for (const p of names) {
        if (has(plan, p) && cameFromFriday(p) && (plan[p] === MADRUGADA || weekRest[p] === 'Domingo')) {
          yield {
            type: 'log',
            message: `⚠ ${p} descansó el Viernes y en la semana ${c + 1} tiene ${plan[p]} y descansa ${weekRest[p]}: quedarían 8 días seguidos.`,
          };
        }
      }
      for (const p of names) {
        restByWeek[p]!.push(weekRest[p]!);
        const sat = weekRest[p] === 'Sábado';
        if (sat) satCount[p] = (satCount[p] ?? 0) + 1;
        lastSat[p] = sat;
      }
    }
  } else {
  // Pasada 2: descanso rotativo Viernes -> Sábado -> Domingo (avanza una
  // posición por semana, también en semanas de banca). Quien tiene
  // Madrugada descansa siempre Domingo esa semana.
  const startIdx: Record<string, number> = {};
  const toBalance: string[] = [];
  for (const e of available) {
    const prevRest = prevRestOf[e.nombre];
    if (prevRest !== undefined) {
      startIdx[e.nombre] = (REST_ROTATION.indexOf(prevRest) + 1) % REST_ROTATION.length;
      if (e.dia_descanso && e.dia_descanso !== REST_ROTATION[startIdx[e.nombre]!]) {
        yield {
          type: 'log',
          message: `⚠ ${e.nombre}: dia_descanso "${e.dia_descanso}" se ignora; el estado previo (descanso ${prevRest}) manda.`,
        };
      }
      continue;
    }
    const fixed = e.dia_descanso ? REST_ROTATION.indexOf(e.dia_descanso) : -1;
    if (fixed >= 0) {
      startIdx[e.nombre] = fixed;
      continue;
    }
    if (e.dia_descanso) {
      yield {
        type: 'log',
        message: `⚠ ${e.nombre}: dia_descanso "${e.dia_descanso}" se ignora (solo Viernes, Sábado o Domingo).`,
      };
    }
    const c1 = cyclePlan.findIndex((a) => a[e.nombre] === MADRUGADA);
    if (c1 >= 0) startIdx[e.nombre] = (((2 - c1) % 3) + 3) % 3; // rotación en Domingo justo esa semana
    else toBalance.push(e.nombre);
  }
  const startCounts = [0, 0, 0];
  for (const p of Object.keys(startIdx)) startCounts[startIdx[p]!]! += 1;
  for (const p of toBalance) {
    let idx = 0;
    for (let i = 1; i < REST_ROTATION.length; i++) if (startCounts[i]! < startCounts[idx]!) idx = i;
    startIdx[p] = idx;
    startCounts[idx]! += 1;
  }

  for (const p of names) {
    const days: string[] = [];
    for (let c = 0; c < cycles.length; c++) {
      const rotationDay =
        c === 0
          ? REST_ROTATION[startIdx[p]!]!
          : REST_ROTATION[(REST_ROTATION.indexOf(days[c - 1]!) + 1) % REST_ROTATION.length]!;
      if (cyclePlan[c]![p] === MADRUGADA) {
        days.push('Domingo');
        if (rotationDay !== 'Domingo') {
          yield {
            type: 'log',
            message: `↪ ${p} (Madrugada) descansa Domingo en la semana ${c + 1}; su rotación indicaba ${rotationDay}.`,
          };
        }
      } else {
        days.push(rotationDay);
      }
    }
    restByWeek[p] = days;
  }
  }
  yield {
    type: 'log',
    message:
      'Descanso por semana: ' +
      names.map((p) => `${p}=${restByWeek[p]!.map((d, c) => (has(cyclePlan[c]!, p) ? d.slice(0, 3) : '—')).join('>')}`).join(', '),
  };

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
  const dayShiftsMap: Record<string, string[]> = {};

  const totalDays = dates.length;
  let daysDone = 0;

  for (let cycleIdx = 0; cycleIdx < cycles.length; cycleIdx++) {
    const cycleDates = cycles[cycleIdx]!;
    const cycleAssignment = cyclePlan[cycleIdx]!;
    const resumen = Object.entries(cycleAssignment)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([p, s]) => `${p}->${s}`)
      .join(', ');
    yield {
      type: 'log',
      message: `[Ciclo ${cycleIdx + 1}] ${toIso(cycleDates[0]!)} a ${toIso(cycleDates[cycleDates.length - 1]!)}: ${resumen}`,
    };

    const effectiveRestDay: Record<string, string> = Object.fromEntries(names.map((p) => [p, restByWeek[p]![cycleIdx]!]));

    // Agrupa personas por turno este ciclo.
    const peopleByShift: Record<string, string[]> = Object.fromEntries(activeShifts.map((s) => [s, [] as string[]]));
    for (const [p, s] of Object.entries(cycleAssignment)) peopleByShift[s]!.push(p);

    for (const d of cycleDates) {
      const iso = toIso(d);
      const wname = weekdayName(d);
      const isWeekend = WEEKEND_DAYS.has(wname);
      const isHoliday = has(holidays, iso);

      // 1) Disponibilidad personal del día, independiente del turno:
      //    descanso de la semana, feriado para Fape, o vacaciones.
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

      const dayShifts = shiftsForDay(wname, cycleIdx);
      dayShiftsMap[iso] = [...dayShifts];

      const presentByShift: Record<string, string[]> = {};
      for (const shift of dayShifts) {
        presentByShift[shift] = (peopleByShift[shift] ?? []).filter((p) => !has(personalStatus, p));
      }

      // Floaters: con turno esta semana, presentes hoy, pero su turno no
      // existe hoy (Intermedio en Viernes/Domingo).
      const floaters = Object.keys(cycleAssignment).filter(
        (p) => !has(personalStatus, p) && !(dayShifts as string[]).includes(cycleAssignment[p]!),
      );

      // 2) Turnos grandes (capacidad > 1): por defecto trabajan TODOS los
      //    presentes (no se fuerza ninguna reducción preventiva: eso es lo
      //    que generaba un segundo descanso en la semana para quien no
      //    tenía realmente ese día libre). Solo se reduce un turno grande
      //    cuando, más abajo, haga falta prestar a alguien.
      const keptWorking: Record<string, string[]> = {};
      for (const shift of dayShifts) {
        if (capacity[shift]! > 1) keptWorking[shift] = [...presentByShift[shift]!];
      }

      // 3) Cualquier turno que hoy quede sin nadie presente se cubre
      //    prestando a quien menos días acumulados lleve de OTRO turno que
      //    hoy siga con más de 1 persona presente (nunca deja ningún turno
      //    en 0, y a quien presta no se le genera un segundo descanso:
      //    termina trabajando). REGLA DE SÁBADO: ese día se prefiere pedirle
      //    a Mañana antes que a cualquier otro turno. El préstamo es
      //    siempre reactivo, nunca preventivo.
      const shiftsNeedingCover = dayShifts.filter((shift) => presentByShift[shift]!.length === 0);
      const substitutions: Record<string, string> = {};
      const freeFloaters = (): string[] => floaters.filter((f) => !has(substitutions, f));

      const pending: Turno[] = [...shiftsNeedingCover];
      for (let pi = 0; pi < pending.length; pi++) {
        const shift = pending[pi]!;

        // REGLA DE DOMINGO: quien descansó el Sábado se considera primero
        // para cubrir Madrugada el Domingo de esa semana.
        if (wname === 'Domingo' && shift === MADRUGADA) {
          const satResters = Object.keys(cycleAssignment)
            .filter(
              (p) =>
                effectiveRestDay[p] === 'Sábado' &&
                !has(personalStatus, p) &&
                !has(substitutions, p) &&
                (capacity[cycleAssignment[p]!]! > 1
                  ? (keptWorking[cycleAssignment[p]!] ?? []).includes(p)
                  : (presentByShift[cycleAssignment[p]!] ?? []).includes(p)),
            )
            .map((p) => {
              const origin = cycleAssignment[p]!;
              const direct = capacity[origin]! > 1 && keptWorking[origin]!.length > 1;
              const nextMad = cyclePlanFull[cycleIdx + 1]?.[p] === MADRUGADA;
              return { p, origin, direct, nextMad };
            });
          satResters.sort(
            (a, b) =>
              Number(b.direct) - Number(a.direct) ||
              Number(b.nextMad) - Number(a.nextMad) ||
              Number(shiftRest && b.origin === TARDE) - Number(shiftRest && a.origin === TARDE) ||
              cumulativeWorkdays[a.p]! - cumulativeWorkdays[b.p]!,
          );
          const first = satResters[0];
          if (first) {
            const { p, origin, direct } = first;
            if (direct) {
              keptWorking[origin] = keptWorking[origin]!.filter((x) => x !== p);
              substitutions[p] = shift;
              resolvedMoves.push({ fecha: iso, dia: wname, persona: p, turno_cubierto: shift, turno_origen: origin });
              yield {
                type: 'log',
                message: `↪ ${p} (descansó el Sábado) cubre ${shift} el ${iso} (${wname}), bajando ${origin} a ${keptWorking[origin]!.length} persona(s) ese día, para que ${shift} no quede vacío.`,
              };
              continue;
            }
            let spare = 0;
            for (const t of dayShifts) {
              if (capacity[t]! > 1 && t !== origin) spare += Math.max(0, keptWorking[t]!.length - 1);
            }
            spare += freeFloaters().length;
            const gapsRestantes = pending.length - pi - 1;
            if (spare >= gapsRestantes + 1) {
              presentByShift[origin] = presentByShift[origin]!.filter((x) => x !== p);
              if (capacity[origin]! > 1) keptWorking[origin] = keptWorking[origin]!.filter((x) => x !== p);
              substitutions[p] = shift;
              resolvedMoves.push({ fecha: iso, dia: wname, persona: p, turno_cubierto: shift, turno_origen: origin });
              yield {
                type: 'log',
                message: `↪ ${p} (descansó el Sábado) cubre ${shift} el ${iso} (${wname}); ${origin} se cubre con un préstamo.`,
              };
              pending.push(origin as Turno);
              continue;
            }
          }
        }

        // Un floater (su turno no existe hoy) cubre el hueco antes que cualquier préstamo.
        const floater = freeFloaters()[0];
        if (floater !== undefined) {
          substitutions[floater] = shift;
          resolvedMoves.push({
            fecha: iso,
            dia: wname,
            persona: floater,
            turno_cubierto: shift,
            turno_origen: cycleAssignment[floater]!,
          });
          yield {
            type: 'log',
            message: `↪ ${floater} (${cycleAssignment[floater]}, sin turno este día) cubre ${shift} el ${iso}`,
          };
          continue;
        }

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

      // 3b) Floater que sigue sin usar: apoyo en el turno de capacidad > 1
      //     con menos gente; empate -> el turno de la semana siguiente si
      //     es uno de los empatados, si no Tarde.
      for (const f of freeFloaters()) {
        const load = (t: string): number =>
          (keptWorking[t]?.length ?? 0) + Object.values(substitutions).filter((s) => s === t).length;
        const options = dayShifts.filter((t) => capacity[t]! > 1 && load(t) < capacity[t]!);
        if (options.length === 0) {
          yield { type: 'log', message: `⚠ ${f} (${cycleAssignment[f]}) no encontró turno de apoyo el ${iso}.` };
          continue;
        }
        const minLoad = Math.min(...options.map(load));
        const tied = options.filter((t) => load(t) === minLoad);
        const nextShift = cyclePlanFull[cycleIdx + 1]?.[f];
        const target = (nextShift !== undefined && tied.includes(nextShift as Turno) ? nextShift : tied.includes(TARDE) ? TARDE : tied[0]!) as Turno;
        substitutions[f] = target;
        resolvedMoves.push({ fecha: iso, dia: wname, persona: f, turno_cubierto: target, turno_origen: cycleAssignment[f]! });
        yield {
          type: 'log',
          message: `↪ ${f} (${cycleAssignment[f]}, sin turno este día) apoya ${target} el ${iso}`,
        };
      }

      // 4) Vuelca el resultado del día a la grilla.
      for (const shift of dayShifts) {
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

      // Quien no quedó trabajando hoy: su motivo personal (descanso /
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
    rest_days: Object.fromEntries(names.map((p) => [p, restByWeek[p]![0] ?? ''])),
    rest_days_by_week: Object.fromEntries(
      names.map((p) => [p, restByWeek[p]!.map((d, c) => (has(cyclePlan[c]!, p) ? d : ''))]),
    ),
    shift_by_week: Object.fromEntries(names.map((p) => [p, cyclePlan.map((a) => a[p] ?? SIN_ASIGNAR)])),
    grid,
    turnos_por_dia: turnosPorDia,
    day_shifts: dayShiftsMap,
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
