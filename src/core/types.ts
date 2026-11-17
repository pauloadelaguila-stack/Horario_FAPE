import type { Employee, ScheduleAlert, Turno } from './models.js';

/** Un bloque semanal (mismo concepto que core/engine.py: build_week_blocks). */
export interface WeekBlock {
  label: string;
  start: string; // ISO
  end: string; // ISO
  dates: string[]; // ISO, Lunes..Domingo (o menos en el último ciclo parcial)
}

/** stats.per_employee[persona] */
export interface EmployeeStats {
  counts: Record<string, number>;
  weekly_shifts: number[];
  total_trabajado: number;
}

/** stats.per_shift[turno] */
export interface ShiftStats {
  total: number;
  by_employee: Record<string, number>;
}

export interface ScheduleStats {
  per_employee: Record<string, EmployeeStats>;
  per_shift: Record<string, ShiftStats>;
}

/** Movimiento de préstamo aplicado (automático o por una recomendación aceptada). */
export interface ResolvedMove {
  fecha: string;
  dia: string;
  persona: string | null;
  turno_cubierto: string;
  turno_origen: string;
}

export interface RecommendationAction {
  type: 'reorder' | 'external';
  fecha: string;
  turno: string;
  persona?: string;
  motivo_anterior?: string;
}

export interface Recommendation {
  id: string;
  titulo: string;
  descripcion: string;
  costo: string;
  impacto_futuro: string;
  accion: RecommendationAction;
}

export interface AlertRecommendations {
  fecha: string;
  turno: string;
  motivo: string;
  conflicto: string;
  recomendaciones: Recommendation[];
}

/**
 * Resultado completo de una generación de horario. Espejo del dict que
 * arma `generate_schedule` al final, en core/engine.py (Python), más
 * `recommendations` que agrega core/recommendations.py.
 */
export interface ScheduleResult {
  start_date: string;
  end_date: string;
  dates: string[];
  weeks: WeekBlock[];
  active_shifts: Turno[];
  capacity: Record<string, number>;
  employees: string[];
  employee_types: Record<string, string>;
  employee_emails: Record<string, string>;
  /** Descanso de la SEMANA 1 de cada persona (punto de partida de la rotación). */
  rest_days: Record<string, string>;
  /** Descanso efectivo de cada semana por persona ('' si esa semana está en banca). */
  rest_days_by_week: Record<string, string[]>;
  /** Turno de cada semana por persona (SIN_ASIGNAR si esa semana está en banca). */
  shift_by_week: Record<string, string[]>;
  /** grid[persona][fechaIso] = estado (turno o Descanso/Feriado/Vacaciones/Sin turno) */
  grid: Record<string, Record<string, string>>;
  /** turnos_por_dia[fechaIso][turno] = personas trabajando ese turno ese día */
  turnos_por_dia: Record<string, Record<string, string[]>>;
  /** day_shifts[fechaIso] = turnos que EXISTEN ese día (confirmado
   * 2026-11-14: con Intermedio activo, Viernes y Domingo no lo tienen).
   * Un turno ausente aquí no es un hueco: no genera alerta y se muestra
   * con el placeholder "********". Usar `shiftActiveOn` para consultarlo. */
  day_shifts: Record<string, string[]>;
  alerts: ScheduleAlert[];
  resolved_moves: ResolvedMove[];
  holidays: Record<string, string>;
  stats: ScheduleStats;
  recommendations: AlertRecommendations[];
}

/** ¿Existe el turno `shift` el día `iso`? Tolera resultados sin
 * `day_shifts` (los trata como "todos los turnos activos existen"). */
export function shiftActiveOn(data: Pick<ScheduleResult, 'active_shifts'> & { day_shifts?: Record<string, string[]> }, iso: string, shift: string): boolean {
  const list = data.day_shifts?.[iso];
  return list ? list.includes(shift) : (data.active_shifts as string[]).includes(shift);
}

/** Entrada pública del componente: lo que llega por la propiedad `team`. */
export type TeamInput = Employee[];

/** Estado de un colaborador en la semana ANTERIOR al horario que se va a
 * generar (confirmado 2026-11-14): su último turno y su último día de
 * descanso. Ambos opcionales — lo que falte lo decide el motor. */
export interface PreviousAssignment {
  /** Turno de la semana anterior (Madrugada/Mañana/Intermedio/Tarde). */
  turno?: string;
  /** Día de su último descanso: Viernes, Sábado o Domingo. */
  descanso?: string;
}

/** previousState[nombre] = estado de la semana anterior de esa persona. */
export type PreviousState = Record<string, PreviousAssignment>;

/** Entrada pública del componente: lo que llega por la propiedad `holidays`. */
export interface HolidayInput {
  fecha: string; // ISO AAAA-MM-DD
  nombre: string;
}

/**
 * Entrada pública del componente: lo que llega por la propiedad
 * `cyberDays`. Días promocionales (ej. CyberDay/Black Friday) que solo se
 * resaltan en la cabecera de la tabla — no afectan ninguna regla de
 * negocio del motor (a diferencia de `holidays`, que sí excluye a Fape).
 */
export interface CyberDayInput {
  fecha: string; // ISO AAAA-MM-DD
  nombre?: string;
}

/** Evento emitido con `detail: { data: ScheduleResult }` al terminar de generar. */
export const SCHEDULE_GENERATED_EVENT = 'schedule-generated';
