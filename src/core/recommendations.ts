/**
 * Recomendaciones y auto-resolución para alertas de "turno sin cobertura".
 *
 * Port directo de `core/recommendations.py` del proyecto Python original
 * (Generador_Horarios_TI/app/core/recommendations.py) — mismo diseño,
 * mismo orden de prioridades. Ver ese archivo (docstring completo) y
 * `Generador_Horarios_TI/app/CLAUDE.md` para el detalle de la regla de
 * sábado y de por qué `DESCANSO` nunca es una razón "excepcionable".
 *
 * Primero se aplica la regla automática de sábado
 * (`autoResolveSaturdayGaps`, sin confirmación manual, porque es una
 * regla de negocio y no una sugerencia): los sábados, Mañana mantiene
 * siempre a sus 2 asignados disponibles como respaldo; si otro turno
 * (Tarde, Intermedio o Madrugada) queda sin cobertura, se cubre
 * automáticamente con uno de los 2 de Mañana. Para lo que quede sin
 * resolver, `buildRecommendations` explica el conflicto y ofrece hasta 2
 * formas de resolverlo sin tocar ningún otro día del horario.
 */
import { MANANA, DESCANSO, FERIADO, VACACIONES, SIN_ASIGNAR, weekdayName, weekdayIndexMondayFirst } from './models.js';
import type {
  ScheduleResult,
  AlertRecommendations,
  Recommendation,
  RecommendationAction,
  EmployeeStats,
  ShiftStats,
} from './types.js';

const SABADO_WEEKDAY = 5; // weekdayIndexMondayFirst: Lunes=0 ... Sábado=5

// Motivos de ausencia que se pueden "excepcionar" por un día puntual sin
// riesgo estructural. DESCANSO nunca entra aquí: ahí vive la garantía de
// que nadie trabaje más de 6 días seguidos (ver core/engine.ts).
const BREAKABLE_REASONS: string[] = [FERIADO, VACACIONES];

function has(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** Devuelve, por cada alerta en `data.alerts`, la explicación del
 * conflicto y la lista de recomendaciones disponibles. */
export function buildRecommendations(data: ScheduleResult): AlertRecommendations[] {
  const out: AlertRecommendations[] = [];
  for (const alert of data.alerts) {
    const { fecha, turno, motivo } = alert;
    const recomendaciones: Recommendation[] = [];

    const reorder = findReorderRecommendation(data, fecha, turno);
    if (reorder) recomendaciones.push(reorder);
    recomendaciones.push(externalRecommendation(fecha, turno));

    out.push({
      fecha,
      turno,
      motivo,
      conflicto: explainConflict(data, fecha, turno),
      recomendaciones,
    });
  }
  return out;
}

function explainConflict(data: ScheduleResult, fecha: string, turno: string): string {
  const ausentes: string[] = [];
  for (const p of data.employees) {
    const st = data.grid[p]?.[fecha];
    if (st === DESCANSO || st === FERIADO || st === VACACIONES) ausentes.push(`${p} (${st})`);
  }
  const ocupados: string[] = [];
  for (const s of data.active_shifts) {
    if (s === turno) continue;
    const workers = data.turnos_por_dia[fecha]?.[s] ?? [];
    if (workers.length > 0) ocupados.push(`${workers.join(', ')} ya cubren ${s}`);
  }
  const partes: string[] = [];
  if (ausentes.length > 0) partes.push('están fuera ese día: ' + ausentes.join(', '));
  if (ocupados.length > 0) partes.push('sin margen porque ' + ocupados.join('; '));
  if (partes.length === 0) return `Ese día no queda nadie disponible para cubrir ${turno}.`;
  return `Ese día nadie puede cubrir ${turno}: ` + partes.join(' y ') + '.';
}

/** ¿Sumar `fecha` como día trabajado haría que `persona` supere 6 días de
 * trabajo seguidos, considerando todo el mes ya generado? */
function wouldExceedSix(data: ScheduleResult, persona: string, fecha: string): boolean {
  const dates = data.dates;
  const activeShifts = new Set<string>(data.active_shifts);
  const idx = dates.indexOf(fecha);
  let run = 1;
  let i = idx - 1;
  while (i >= 0 && activeShifts.has(data.grid[persona]?.[dates[i]!] ?? '')) {
    run += 1;
    i -= 1;
  }
  i = idx + 1;
  while (i < dates.length && activeShifts.has(data.grid[persona]?.[dates[i]!] ?? '')) {
    run += 1;
    i += 1;
  }
  return run > 6;
}

const REASON_PHRASES: Record<string, string> = {
  [FERIADO]: 'del feriado',
  [VACACIONES]: 'de las vacaciones',
};
const REASON_PHRASES_EN: Record<string, string> = {
  [FERIADO]: 'el feriado',
  [VACACIONES]: 'las vacaciones',
};

function findReorderRecommendation(data: ScheduleResult, fecha: string, turno: string): Recommendation | null {
  for (const reason of BREAKABLE_REASONS) {
    for (const p of data.employees) {
      if (data.grid[p]?.[fecha] !== reason) continue;
      if (wouldExceedSix(data, p, fecha)) continue;
      const fraseDe = REASON_PHRASES[reason] ?? reason;
      const fraseEn = REASON_PHRASES_EN[reason] ?? reason;
      return {
        id: 'reordenar',
        titulo: `Levantar la excepción ${fraseDe} ese día`,
        descripcion: `${p} cubre ${turno} el ${fecha}, en vez de quedar en ${fraseEn} solo esa fecha puntual.`,
        costo: `Se excepciona la regla de "${reason}" para ${p}, solo ese día.`,
        impacto_futuro:
          'Ninguno: no se le quita ni se le agrega ningún otro día de trabajo o descanso a nadie más; se revisó que no supere 6 días seguidos.',
        accion: { type: 'reorder', fecha, turno, persona: p, motivo_anterior: reason },
      };
    }
  }
  return null;
}

function externalRecommendation(fecha: string, turno: string): Recommendation {
  return {
    id: 'externo',
    titulo: 'Cubrir con respaldo externo',
    descripcion: `Cubrir ${turno} el ${fecha} con alguien fuera de la rotación habitual (guardia, soporte de turno), sin modificar el horario del equipo.`,
    costo: 'No resuelve el hueco con el equipo interno.',
    impacto_futuro: 'Ninguno: no se modifica ninguna asignación existente.',
    accion: { type: 'external', fecha, turno },
  };
}

/** Aplica una acción de recomendación sobre una copia de `data` y
 * devuelve el resultado actualizado (grid, turnos_por_dia, alerts,
 * resolved_moves y stats quedan consistentes). */
export function applyRecommendation(data: ScheduleResult, accion: RecommendationAction): ScheduleResult {
  const next = structuredClone(data);

  if (accion.type === 'reorder') {
    const { fecha, turno } = accion;
    const p = accion.persona!;
    const motivoAnterior = accion.motivo_anterior ?? '';
    next.grid[p] ??= {};
    next.grid[p]![fecha] = turno;
    next.turnos_por_dia[fecha] ??= {};
    next.turnos_por_dia[fecha]![turno] ??= [];
    if (!next.turnos_por_dia[fecha]![turno]!.includes(p)) {
      next.turnos_por_dia[fecha]![turno]!.push(p);
    }
    next.alerts = next.alerts.filter((a) => !(a.fecha === fecha && a.turno === turno));
    next.resolved_moves.push({
      fecha,
      dia: weekdayName(new Date(`${fecha}T00:00:00`)),
      persona: p,
      turno_cubierto: turno,
      turno_origen: motivoAnterior || 'excepción puntual',
    });
  } else if (accion.type === 'external') {
    const { fecha, turno } = accion;
    next.alerts = next.alerts.filter((a) => !(a.fecha === fecha && a.turno === turno));
    next.resolved_moves.push({
      fecha,
      dia: weekdayName(new Date(`${fecha}T00:00:00`)),
      persona: null,
      turno_cubierto: turno,
      turno_origen: 'respaldo externo',
    });
  }

  recomputeStats(next);
  next.recommendations = buildRecommendations(next);
  return next;
}

function recomputeStats(data: ScheduleResult): void {
  const activeShifts = data.active_shifts;
  const statusKeys = [...activeShifts, DESCANSO, FERIADO, VACACIONES, SIN_ASIGNAR];
  const weeks = data.weeks ?? [];

  const perEmployee: Record<string, EmployeeStats> = {};
  for (const p of data.employees) {
    const counts: Record<string, number> = Object.fromEntries(statusKeys.map((k) => [k, 0]));
    const weeklyShifts: number[] = [];
    for (const block of weeks) {
      let worked = 0;
      for (const d of block.dates) {
        const st = data.grid[p]?.[d];
        if (st === undefined) continue;
        if (has(counts, st)) counts[st] = (counts[st] ?? 0) + 1;
        if ((activeShifts as string[]).includes(st)) worked += 1;
      }
      weeklyShifts.push(worked);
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
    for (const p of data.employees) byEmployee[p] = perEmployee[p]!.counts[s] ?? 0;
    perShift[s] = { total: Object.values(byEmployee).reduce((a, b) => a + b, 0), by_employee: byEmployee };
  }

  data.stats = { per_employee: perEmployee, per_shift: perShift };
}

// ---------------------------------------------------------------------------
// Regla automática de sábado: Mañana siempre mantiene a sus 2 asignados
// disponibles como respaldo; Tarde/Intermedio/Madrugada solo necesitan 1.
// ---------------------------------------------------------------------------

/** Personas asignadas a Mañana ese ciclo, inferido de qué turno cubren
 * los demás días de esa misma semana (no se guarda la asignación de
 * ciclo en el resultado, así que se infiere de los otros días). */
function mananaMembersThisWeek(data: ScheduleResult, fecha: string): Set<string> {
  const week = data.weeks.find((w) => w.dates.includes(fecha));
  if (!week) return new Set();
  const members = new Set<string>();
  for (const d of week.dates) {
    if (d === fecha) continue;
    for (const p of data.turnos_por_dia[d]?.[MANANA] ?? []) members.add(p);
  }
  return members;
}

function findSaturdayMananaDonor(data: ScheduleResult, fecha: string): [string, string] | null {
  const mananaMembers = mananaMembersThisWeek(data, fecha);
  if (mananaMembers.size === 0) return null;
  const stats = data.stats.per_employee ?? {};
  for (const reason of BREAKABLE_REASONS) {
    const candidatos = [...mananaMembers].filter(
      (p) => data.grid[p]?.[fecha] === reason && !wouldExceedSix(data, p, fecha),
    );
    if (candidatos.length > 0) {
      candidatos.sort((a, b) => (stats[a]?.total_trabajado ?? 0) - (stats[b]?.total_trabajado ?? 0));
      return [candidatos[0]!, reason];
    }
  }
  return null;
}

/** Aplica la regla de sábado sobre una copia de `data`: mientras queden
 * alertas de sábado resolubles con alguien de Mañana (excluido ese día
 * por feriado o vacaciones, sin riesgo de superar 6 días seguidos), las
 * resuelve. Devuelve (data_actualizada, mensajes_de_log). */
export function autoResolveSaturdayGaps(data: ScheduleResult): { data: ScheduleResult; logs: string[] } {
  let current = structuredClone(data);
  const logs: string[] = [];

  for (;;) {
    const sabadoAlert = current.alerts.find(
      (a) => a.turno !== MANANA && weekdayIndexMondayFirst(new Date(`${a.fecha}T00:00:00`)) === SABADO_WEEKDAY,
    );
    if (!sabadoAlert) break;
    const { fecha, turno } = sabadoAlert;
    const found = findSaturdayMananaDonor(current, fecha);
    if (!found) break; // no se puede resolver automáticamente; queda para las recomendaciones manuales
    const [donor, reason] = found;
    current = applyRecommendation(current, { type: 'reorder', fecha, turno, persona: donor, motivo_anterior: reason });
    logs.push(`↪ Regla de sábado: ${donor} (Mañana) cubre ${turno} el ${fecha}, para que no quede sin cobertura.`);
  }

  return { data: current, logs };
}
