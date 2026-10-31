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
  rest_days: Record<string, string>;
  /** grid[persona][fechaIso] = estado (turno o Descanso/Feriado/Vacaciones/Sin turno) */
  grid: Record<string, Record<string, string>>;
  /** turnos_por_dia[fechaIso][turno] = personas trabajando ese turno ese día */
  turnos_por_dia: Record<string, Record<string, string[]>>;
  alerts: ScheduleAlert[];
  resolved_moves: ResolvedMove[];
  holidays: Record<string, string>;
  stats: ScheduleStats;
  recommendations: AlertRecommendations[];
}

/** Entrada pública del componente: lo que llega por la propiedad `team`. */
export type TeamInput = Employee[];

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
