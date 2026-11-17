/**
 * Modelos de datos para el generador de horarios de TI.
 * Port directo de core/models.py del proyecto Python original
 * (Generador_Horarios_TI/app/core/models.py) — mismos nombres y valores
 * de las constantes, para que el motor portado sea un espejo fiel.
 */

// ---------------------------------------------------------------------------
// Tipos de turno
// ---------------------------------------------------------------------------
export const MANANA = 'Mañana';
export const INTERMEDIO = 'Intermedio';
export const TARDE = 'Tarde';
export const MADRUGADA = 'Madrugada';

export type Turno =
  | typeof MANANA
  | typeof INTERMEDIO
  | typeof TARDE
  | typeof MADRUGADA;

// Orden canónico exigido por el negocio para la rotación de ciclos.
// Nota: al ser un ciclo circular, quién comience la lista no cambia la
// secuencia de "a qué turno pasa cada quien" (Mañana->Intermedio->Tarde->
// Madrugada->Mañana es el mismo ciclo que Madrugada->Mañana->Intermedio->
// Tarde->Madrugada) — este orden también se usa como orden de
// visualización (tablas, Excel), que es donde sí se nota el cambio.
export const CANONICAL_ORDER: Turno[] = [MADRUGADA, MANANA, INTERMEDIO, TARDE];

// Horario (hora de inicio / fin) de cada turno, solo informativo.
export const SHIFT_HOURS: Record<Turno, string> = {
  [MANANA]: '8:00 am - 5:00 pm',
  [INTERMEDIO]: '11:00 am - 8:00 pm',
  [TARDE]: '4:00 pm - 12:00 am',
  [MADRUGADA]: '12:00 am - 8:00 am',
};

// Rango horario de cada turno, en minutos desde medianoche [inicio, fin).
// Debe mantenerse coherente con SHIFT_HOURS de arriba (confirmado 2026-11-17
// con el usuario: Madrugada 00:00-08:00, Mañana 08:00-17:00, Intermedio
// 11:00-20:00, Tarde 16:00-00:00). Los rangos se solapan a propósito
// (relevo entre turnos); eso es correcto, no un bug.
export const SHIFT_HOUR_RANGE: Record<Turno, [number, number]> = {
  [MADRUGADA]: [0, 8 * 60],
  [MANANA]: [8 * 60, 17 * 60],
  [INTERMEDIO]: [11 * 60, 20 * 60],
  [TARDE]: [16 * 60, 24 * 60],
};

/** True si `when` cae dentro del rango horario de `turno` (inicio inclusivo,
 * fin exclusivo). Pura función de reloj, no tiene relación con qué turno
 * tiene asignado alguien ese día — eso lo decide el motor aparte. */
export function isTurnoActiveAt(turno: Turno, when: Date): boolean {
  const range = SHIFT_HOUR_RANGE[turno];
  if (!range) return false;
  const minutes = when.getHours() * 60 + when.getMinutes();
  return minutes >= range[0] && minutes < range[1];
}

// Estados especiales que puede tener una persona en un día concreto
// (no son turnos, son el motivo por el que no está cubriendo un turno ese día).
export const DESCANSO = 'Descanso';
export const FERIADO = 'Feriado (Fape)';
export const VACACIONES = 'Vacaciones';
// Persona que, por tamaño de equipo, no tiene turno fijo este ciclo (banca).
export const SIN_ASIGNAR = 'Sin turno';

export type Estado = Turno | typeof DESCANSO | typeof FERIADO | typeof VACACIONES | typeof SIN_ASIGNAR;

export const WEEKEND_DAYS = new Set(['Viernes', 'Sábado', 'Domingo']);

export const WEEKDAY_NAMES_ES = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
] as const;

/** date.weekday() de Python: Lunes=0 ... Domingo=6. JS Date.getDay(): Domingo=0 ... Sábado=6. */
export function weekdayIndexMondayFirst(d: Date): number {
  return (d.getDay() + 6) % 7;
}

export function weekdayName(d: Date): string {
  return WEEKDAY_NAMES_ES[weekdayIndexMondayFirst(d)]!;
}

/** Rango de vacaciones [inicio, fin] en formato ISO (AAAA-MM-DD), ambos inclusive. */
export interface RangoVacaciones {
  inicio: string;
  fin: string;
}

/**
 * Colaborador. Espejo de la dataclass Employee de models.py.
 * `tipo` es "Fape" | "Devos" (se compara sin distinguir mayúsculas, ver `isFape`).
 */
export interface Employee {
  nombre: string;
  tipo: string;
  disponible: boolean;
  correo?: string;
  estado?: string;
  vacaciones?: RangoVacaciones[];
  /**
   * Nuevo ingreso (curva de aprendizaje, confirmado 2026-11-16): rango ISO
   * [inicio, fin] inclusive. Toda semana del horario que toque ese rango
   * (de Lunes a Sábado) la persona tiene SOLO Intermedio de Lunes a Sábado
   * y descansa Domingo. Al terminar vuelve al régimen normal. Solo aplica
   * con Intermedio activo (equipo disponible >= 6); ver engine.ts.
   */
  nuevo_ingreso?: RangoVacaciones | null;
  /**
   * Día de descanso de la SEMANA 1 (uno de "Viernes"/"Sábado"/"Domingo"):
   * punto de partida de la rotación Viernes -> Sábado -> Domingo, que
   * avanza una posición por semana. Si se deja vacío/null, se asigna
   * automáticamente de forma balanceada (ver engine.ts).
   */
  dia_descanso?: string | null;
}

export function isFape(e: Employee): boolean {
  return e.tipo.trim().toLowerCase() === 'fape';
}

export function enVacaciones(e: Employee, fechaIso: string): boolean {
  if (!e.vacaciones) return false;
  return e.vacaciones.some((v) => v.inicio <= fechaIso && fechaIso <= v.fin);
}

/** Lo que le ocurre a UNA persona en UN día concreto. */
export interface DayAssignment {
  fecha: string; // ISO AAAA-MM-DD
  estado: Estado;
}

export interface ScheduleAlert {
  fecha: string; // ISO AAAA-MM-DD
  turno: Turno;
  motivo: string;
}
