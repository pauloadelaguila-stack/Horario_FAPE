/**
 * Exportación del horario generado a un archivo .xlsx, en el navegador
 * (sin backend), usando ExcelJS.
 *
 * Port directo de `core/excel_export.py` del proyecto Python original
 * (Generador_Horarios_TI/app/core/excel_export.py) — mismas 8 hojas,
 * mismo criterio de semanas en bloques apilados hacia abajo. Los colores
 * se rediseñaron 2026-10-25 para igualar la paleta clara de
 * `shared-styles.ts` (ver esa nota ahí): fondo blanco, cabecera de días
 * en #CFE2F3, feriado en rojo y negrita, sin color de fondo en las
 * celdas de datos de Horario/Por Turno (solo texto coloreado) — igual
 * que la tabla "Por turno" de la web. El patrón "fondo solo en
 * cabeceras/insignias, texto coloreado en celdas de datos" se aplicó a
 * TODAS las hojas, no solo a las que la web muestra hoy.
 *
 * "Horario" reestructurada 2026-10-31 (pedido explícito del usuario):
 * dejó de ser colaborador x día (1 fila fija por persona + una columna
 * de "día de descanso fijo") para pasar a turno x día, igual formato que
 * "Por Turno" (filas por turno en orden canónico, Madrugada primero, los
 * nombres de cada día agrupados bajo el turno que de verdad les toca ese
 * día) — más unas filas de estado (Descanso/Feriado/Vacaciones/Sin
 * turno) calculadas día a día desde `grid`, así que reflejan a quién le
 * toca cada una ESA semana, no un dato fijo del mes completo. Ver nota
 * en `sheetHorario`.
 */
import ExcelJS from 'exceljs';
import {
  MANANA,
  INTERMEDIO,
  TARDE,
  MADRUGADA,
  DESCANSO,
  FERIADO,
  VACACIONES,
  SIN_ASIGNAR,
  SHIFT_HOURS,
  weekdayName,
} from './models.js';
import type { ScheduleResult, WeekBlock } from './types.js';

function has(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function toIsoLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function wd(iso: string): string {
  return weekdayName(new Date(`${iso}T00:00:00`));
}

// ---------------------------------------------------------------------------
// Estilos — mismos tokens de color que shared-styles.ts (confirmado 2026-10-25)
// ---------------------------------------------------------------------------
function solid(hex: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${hex}` } };
}
const NONE_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'none' };

/** Texto por turno/estado en celdas de datos (Horario, Por Turno,
 * Ausencias) — SIN fondo, solo color de letra, igual que
 * `.schedule-table td.cell-<turno>` en la web. */
const TEXT_COLOR: Record<string, string> = {
  [MANANA]: 'FF8A6D14',
  [INTERMEDIO]: 'FF1F7A52',
  [TARDE]: 'FFA6501B',
  [MADRUGADA]: 'FF2F4EA3',
  [DESCANSO]: 'FF5C6878',
  [FERIADO]: 'FF7A3FAE',
  [VACACIONES]: 'FFA8386A',
  [SIN_ASIGNAR]: 'FF99A3B0',
};
function fontColorFor(key: string): Partial<ExcelJS.Font> {
  const argb = TEXT_COLOR[key];
  return argb ? { color: { argb } } : {};
}

/** Fondo suave por turno/estado — reservado para usos tipo "insignia"
 * fuera de las celdas de datos (banner de turno y etiquetas de "no
 * trabajan hoy" en la hoja Hoy, swatches de la Leyenda), igual que
 * `.cell-<turno>` se usa en la web fuera de `.schedule-table` (tarjetas
 * "Hoy", leyenda). */
const BG_FILL: Record<string, ExcelJS.Fill> = {
  [MANANA]: solid('FDF3DA'),
  [INTERMEDIO]: solid('E2F5EC'),
  [TARDE]: solid('FDEBE0'),
  [MADRUGADA]: solid('E6ECFA'),
  [DESCANSO]: solid('EEF1F4'),
  [FERIADO]: solid('F1E8FA'),
  [VACACIONES]: solid('FBE7EF'),
  [SIN_ASIGNAR]: solid('FFFFFF'),
};
function bgFor(key: string): ExcelJS.Fill {
  return BG_FILL[key] ?? NONE_FILL;
}

const GAP_FONT: Partial<ExcelJS.Font> = { color: { argb: 'FFD64530' }, bold: true }; // var(--danger)
const DIM_FONT: Partial<ExcelJS.Font> = { color: { argb: 'FF99A3B0' } }; // var(--text-dim), para "********"

/** Las alertas SÍ mantienen fondo (tarjeta), igual que `.alert-item` en
 * la web (no es una celda de "Horario"/"Por Turno", es un aviso). */
const ALERT_FILL = solid('FBE4E1'); // var(--danger-bg)
const ALERT_FONT: Partial<ExcelJS.Font> = { color: { argb: 'FFD64530' } }; // var(--danger)

const HEADER_FILL = solid('CFE2F3'); // cabecera de días, igual que la web
const HEADER_FONT: Partial<ExcelJS.Font> = { color: { argb: 'FF5B6676' }, bold: true }; // var(--text-muted)
/** Cabecera de un día feriado: rojo y negrita (confirmado 2026-10-23,
 * aplicado también en Excel 2026-10-25 — mismo criterio que
 * `.schedule-table th.holiday-col` en la web). */
const HOLIDAY_HEADER_FONT: Partial<ExcelJS.Font> = { color: { argb: 'FFD32F2F' }, bold: true };
/** Columna/fila "header-like" sin color por turno (ej. nombre+tipo en
 * Horario, nombre de turno en Por Turno) — igual que `tbody th` en la
 * web, que usa un fondo neutro, no el color del turno. */
const ROW_HEADER_FILL = solid('F4F6F9'); // var(--surface)
const ROW_HEADER_FONT: Partial<ExcelJS.Font> = { color: { argb: 'FF1F2733' }, bold: true }; // var(--text)

const TOTAL_FILL = solid('FDEAC6'); // var(--accent-dim)
const TOTAL_FONT: Partial<ExcelJS.Font> = { color: { argb: 'FF8A6D14' }, bold: true };

const THIN: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FFD7DDE6' } }; // var(--border)
const BORDER: Partial<ExcelJS.Borders> = { top: THIN, bottom: THIN, left: THIN, right: THIN };
const CENTER: Partial<ExcelJS.Alignment> = { horizontal: 'center', vertical: 'middle', wrapText: true };
const LEFT: Partial<ExcelJS.Alignment> = { horizontal: 'left', vertical: 'middle', wrapText: true };

function styleHeaderRow(ws: ExcelJS.Worksheet, row: number, nCols: number, startCol = 1): void {
  for (let c = startCol; c < startCol + nCols; c++) {
    const cell = ws.getCell(row, c);
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = CENTER;
    cell.border = BORDER;
  }
}

function fallbackWeeks(data: ScheduleResult): WeekBlock[] {
  return data.weeks.length > 0
    ? data.weeks
    : [{ label: 'Horario', start: data.start_date, end: data.end_date, dates: data.dates }];
}

export function buildWorkbook(data: ScheduleResult): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  sheetHoy(wb.addWorksheet('Hoy'), data);
  sheetHorario(wb.addWorksheet('Horario'), data);
  sheetPorTurno(wb.addWorksheet('Por Turno'), data);
  sheetDashboard(wb.addWorksheet('Dashboard'), data);
  sheetAlertas(wb.addWorksheet('Alertas'), data);
  sheetAusencias(wb.addWorksheet('Ausencias'), data);
  sheetFeriados(wb.addWorksheet('Feriados'), data);
  sheetLeyenda(wb.addWorksheet('Leyenda'));
  return wb;
}

// ---------------------------------------------------------------------------
// Hoy
// ---------------------------------------------------------------------------
function sheetHoy(ws: ExcelJS.Worksheet, data: ScheduleResult): void {
  const dates = data.dates;
  if (dates.length === 0) {
    ws.getCell(1, 1).value = 'Sin horario generado.';
    return;
  }

  const todayIso = toIsoLocal(new Date());
  const d = dates.includes(todayIso) ? todayIso : dates[0]!;
  const isToday = d === todayIso;
  const activeShifts = data.active_shifts;
  const emails = data.employee_emails;
  const types = data.employee_types;

  let r = 1;
  const title = ws.getCell(r, 1);
  title.value = `${wd(d)} · ${d}` + (isToday ? '  —  HOY' : '');
  title.font = { bold: true, size: 14 };
  ws.mergeCells(r, 1, r, 4);
  r += 2;

  if (has(data.holidays, d)) {
    const hcell = ws.getCell(r, 1);
    hcell.value = `Feriado: ${data.holidays[d]}`;
    hcell.font = { bold: true, color: { argb: 'FF7A3FAE' } };
    hcell.fill = bgFor(FERIADO);
    ws.mergeCells(r, 1, r, 4);
    for (let c = 1; c <= 4; c++) ws.getCell(r, c).border = BORDER;
    r += 2;
  }

  for (const s of activeShifts) {
    const scell = ws.getCell(r, 1);
    scell.value = `${s}  ·  ${SHIFT_HOURS[s] ?? ''}`;
    scell.font = { bold: true, size: 12, ...fontColorFor(s) };
    ws.mergeCells(r, 1, r, 4);
    for (let c = 1; c <= 4; c++) {
      ws.getCell(r, c).fill = bgFor(s);
      ws.getCell(r, c).border = BORDER;
    }
    r += 1;

    ws.getCell(r, 1).value = 'Colaborador';
    ws.getCell(r, 2).value = 'Correo';
    ws.getCell(r, 3).value = 'Tipo';
    styleHeaderRow(ws, r, 3);
    r += 1;

    const people = data.turnos_por_dia[d]?.[s] ?? [];
    if (people.length === 0) {
      const gcell = ws.getCell(r, 1);
      gcell.value = 'SIN COBERTURA';
      gcell.font = GAP_FONT;
      ws.mergeCells(r, 1, r, 3);
      for (let c = 1; c <= 3; c++) {
        const cell = ws.getCell(r, c);
        cell.border = BORDER;
      }
      r += 1;
    } else {
      for (const p of people) {
        ws.getCell(r, 1).value = p;
        ws.getCell(r, 1).border = BORDER;
        ws.getCell(r, 2).value = emails[p] ?? '';
        ws.getCell(r, 2).border = BORDER;
        const tcell = ws.getCell(r, 3);
        tcell.value = types[p] ?? '';
        tcell.border = BORDER;
        tcell.alignment = CENTER;
        r += 1;
      }
    }
    r += 1; // separador
  }

  const offGroups: Record<string, string[]> = {};
  for (const p of data.employees) {
    const st = data.grid[p]?.[d] ?? '';
    if (!(activeShifts as string[]).includes(st)) (offGroups[st] ??= []).push(p);
  }

  if (Object.keys(offGroups).length > 0) {
    const tcell = ws.getCell(r, 1);
    tcell.value = 'No trabajan hoy';
    tcell.font = { bold: true, size: 12 };
    ws.mergeCells(r, 1, r, 4);
    r += 1;
    ws.getCell(r, 1).value = 'Motivo';
    ws.getCell(r, 2).value = 'Colaboradores';
    styleHeaderRow(ws, r, 2);
    r += 1;
    for (const [status, names] of Object.entries(offGroups)) {
      const mcell = ws.getCell(r, 1);
      mcell.value = status;
      mcell.fill = bgFor(status);
      mcell.border = BORDER;
      const ncell = ws.getCell(r, 2);
      ncell.value = names.join(', ');
      ncell.border = BORDER;
      ncell.alignment = LEFT;
      r += 1;
    }
  }

  ws.getColumn(1).width = 26;
  ws.getColumn(2).width = 42;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 14;
}

// ---------------------------------------------------------------------------
// Horario (turno x día, agrupado por semana — mismo formato que "Por Turno",
// confirmado 2026-10-31: filas por turno en orden canónico, Madrugada
// primero, Intermedio omitido si el equipo no lo tiene activo ese mes; los
// nombres de cada día aparecen bajo el turno que de verdad les toca ese
// día, no en una fila fija por persona. Antes esta hoja era colaborador x
// día con una columna "Día de descanso fijo" estática; ahora, igual que se
// pidió, el descanso (y feriado/vacaciones) se calcula día a día — son
// filas de estado adicionales debajo de los turnos que muestran a quién le
// toca cada una ESA semana en concreto, no el día fijo del mes completo.
// No duplicar el detalle de sub-columnas por capacidad de "Por Turno" aquí
// a propósito: esta hoja es el resumen "quién trabaja/descansa cada día",
// no la vista de edición por slot — los nombres de un turno/estado van
// juntos en una sola celda, separados por coma.
// ---------------------------------------------------------------------------
const STATUS_ROWS: readonly string[] = [DESCANSO, FERIADO, VACACIONES, SIN_ASIGNAR];

function sheetHorario(ws: ExcelJS.Worksheet, data: ScheduleResult): void {
  const shifts = data.active_shifts;
  const weeks = fallbackWeeks(data);

  let row = 1;
  for (const week of weeks) {
    const weekDates = week.dates;
    const nCols = 1 + weekDates.length;

    // El rango de la semana va en la celda de esquina del encabezado
    // (igual que "Por Turno"/la web: no hay una barra de título de semana
    // aparte, confirmado 2026-10-25).
    const headerRow = row;
    ws.getCell(headerRow, 1).value = week.label;
    const holidayCols: number[] = [];
    weekDates.forEach((d, j) => {
      const isHoliday = has(data.holidays, d);
      ws.getCell(headerRow, 2 + j).value = `${d}\n${wd(d)}` + (isHoliday ? ' ★' : '');
      if (isHoliday) holidayCols.push(2 + j);
    });
    styleHeaderRow(ws, headerRow, nCols);
    // El feriado se marca en rojo y negrita por encima del estilo de
    // cabecera general (mismo criterio que la web: th.holiday-col).
    for (const c of holidayCols) ws.getCell(headerRow, c).font = HOLIDAY_HEADER_FONT;
    ws.getRow(headerRow).height = 30;
    row += 1;

    // Filas de turno, en el orden canónico (Madrugada, Mañana, Intermedio
    // si aplica, Tarde) — mismo criterio y mismo estilo "header-like" de
    // fila (fondo neutro, no el color del turno) que "Por Turno".
    for (const s of shifts) {
      const labelCell = ws.getCell(row, 1);
      labelCell.value = `${s}\n${SHIFT_HOURS[s] ?? ''}`;
      labelCell.fill = ROW_HEADER_FILL;
      labelCell.font = ROW_HEADER_FONT;
      labelCell.alignment = LEFT;
      labelCell.border = BORDER;

      weekDates.forEach((d, j) => {
        const people = data.turnos_por_dia[d]?.[s] ?? [];
        const cell = ws.getCell(row, 2 + j);
        if (people.length > 0) {
          cell.value = people.join(', ');
          cell.font = fontColorFor(s);
        } else {
          cell.value = 'SIN COBERTURA';
          cell.font = GAP_FONT;
        }
        cell.alignment = CENTER;
        cell.border = BORDER;
      });
      ws.getRow(row).height = 34;
      row += 1;
    }

    // Filas de estado (Descanso / Feriado / Vacaciones / Sin turno):
    // calculadas día a día desde `grid`, así que reflejan a quién le toca
    // realmente ESA semana (el feriado de un Fape o unas vacaciones que
    // caigan ahí se ven igual, no solo el descanso fijo del mes completo).
    for (const status of STATUS_ROWS) {
      const labelCell = ws.getCell(row, 1);
      labelCell.value = status;
      labelCell.fill = ROW_HEADER_FILL;
      labelCell.font = ROW_HEADER_FONT;
      labelCell.alignment = LEFT;
      labelCell.border = BORDER;

      weekDates.forEach((d, j) => {
        const names = data.employees.filter((p) => (data.grid[p]?.[d] ?? '') === status);
        const cell = ws.getCell(row, 2 + j);
        if (names.length > 0) {
          cell.value = names.join(', ');
          cell.font = fontColorFor(status);
        } else {
          cell.value = '—';
          cell.font = DIM_FONT;
        }
        cell.alignment = CENTER;
        cell.border = BORDER;
      });
      ws.getRow(row).height = 30;
      row += 1;
    }

    row += 1; // fila en blanco entre semanas
  }

  const maxDays = Math.max(...weeks.map((w) => w.dates.length));
  ws.getColumn(1).width = 18;
  for (let j = 0; j < maxDays; j++) ws.getColumn(2 + j).width = 18;
}

// ---------------------------------------------------------------------------
// Por Turno (turno x día, con sub-columnas por persona, agrupado por semana)
// ---------------------------------------------------------------------------
function sheetPorTurno(ws: ExcelJS.Worksheet, data: ScheduleResult): void {
  const shifts = data.active_shifts;
  const capacity = data.capacity;
  const weeks = fallbackWeeks(data);
  const maxCap = Math.max(1, ...shifts.map((s) => capacity[s] ?? 1));

  let row = 1;
  for (const week of weeks) {
    const weekDates = week.dates;
    const nCols = 1 + weekDates.length * maxCap;

    // El rango de la semana va en la celda de esquina del encabezado
    // (igual que la web: ya no dice "Turno", confirmado 2026-10-25).
    const headerRow = row;
    ws.getCell(headerRow, 1).value = week.label;
    let col = 2;
    const holidayCols: number[] = [];
    for (const d of weekDates) {
      const span = maxCap;
      if (span > 1) ws.mergeCells(headerRow, col, headerRow, col + span - 1);
      const isHoliday = has(data.holidays, d);
      const label = `${d}\n${wd(d)}` + (isHoliday ? ' ★' : '');
      ws.getCell(headerRow, col).value = label;
      if (isHoliday) holidayCols.push(col);
      col += span;
    }
    styleHeaderRow(ws, headerRow, nCols);
    // El feriado se marca en rojo y negrita por encima del estilo de
    // cabecera general (mismo criterio que la web: th.holiday-col).
    for (const c of holidayCols) ws.getCell(headerRow, c).font = HOLIDAY_HEADER_FONT;
    ws.getRow(headerRow).height = 30;
    row += 1;

    for (const s of shifts) {
      const cap = capacity[s] ?? 1;
      // Fila "header-like" (igual que tbody th en la web): fondo neutro,
      // no coloreado por turno — el color por turno queda reservado
      // para las celdas de datos (texto, no fondo).
      const labelCell = ws.getCell(row, 1);
      labelCell.value = `${s}\n${SHIFT_HOURS[s] ?? ''}`;
      labelCell.border = BORDER;
      labelCell.font = ROW_HEADER_FONT;
      labelCell.fill = ROW_HEADER_FILL;
      labelCell.alignment = LEFT;

      col = 2;
      for (const d of weekDates) {
        const people = data.turnos_por_dia[d]?.[s] ?? [];
        const isGap = people.length === 0;
        if (cap === maxCap) {
          for (let k = 0; k < cap; k++) {
            const cell = ws.getCell(row, col + k);
            const name = k < people.length ? people[k] : null;
            if (name) {
              cell.value = name;
              cell.font = fontColorFor(s);
            } else if (isGap) {
              cell.value = 'SIN COBERTURA';
              cell.font = GAP_FONT;
            } else {
              cell.value = '********';
              cell.font = DIM_FONT;
            }
            cell.alignment = CENTER;
            cell.border = BORDER;
          }
        } else {
          const span = maxCap;
          if (span > 1) ws.mergeCells(row, col, row, col + span - 1);
          const cell = ws.getCell(row, col);
          if (people.length > 0) {
            cell.value = people.join(', ');
            cell.font = fontColorFor(s);
          } else {
            cell.value = 'SIN COBERTURA';
            cell.font = GAP_FONT;
          }
          cell.alignment = CENTER;
          for (let cc = col; cc < col + span; cc++) ws.getCell(row, cc).border = BORDER;
        }
        col += maxCap;
      }
      ws.getRow(row).height = 34;
      row += 1;
    }

    row += 1; // fila en blanco entre semanas
  }

  const maxDays = Math.max(...weeks.map((w) => w.dates.length));
  const nColsFull = 1 + maxDays * maxCap;
  ws.getColumn(1).width = 18;
  for (let c = 2; c <= nColsFull; c++) ws.getColumn(c).width = 13;
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
function dashboardTable(
  ws: ExcelJS.Worksheet,
  startRow: number,
  title: string,
  header: string[],
  rows: (string | number)[][],
): number {
  let r = startRow;
  const nCols = Math.max(1, header.length);
  const tcell = ws.getCell(r, 1);
  tcell.value = title;
  tcell.font = { bold: true, size: 12 };
  ws.mergeCells(r, 1, r, nCols);
  r += 1;

  header.forEach((h, i) => {
    ws.getCell(r, i + 1).value = h;
  });
  styleHeaderRow(ws, r, nCols);
  r += 1;

  for (const rowVals of rows) {
    rowVals.forEach((v, i) => {
      const c = i + 1;
      const cell = ws.getCell(r, c);
      cell.value = v;
      cell.border = BORDER;
      cell.alignment = c === 1 ? LEFT : CENTER;
      if (c === rowVals.length && c > 1) {
        cell.font = TOTAL_FONT;
        cell.fill = TOTAL_FILL;
      }
    });
    r += 1;
  }

  return r + 1; // deja una fila en blanco antes de la siguiente tabla
}

function sheetDashboard(ws: ExcelJS.Worksheet, data: ScheduleResult): void {
  const stats = data.stats;
  const weeks = data.weeks ?? [];
  const employees = data.employees;
  const activeShifts = data.active_shifts;
  const perEmployee = stats.per_employee ?? {};
  const perShift = stats.per_shift ?? {};

  let row = 1;
  row = dashboardTable(
    ws,
    row,
    'Turnos cubiertos por semana',
    ['Colaborador', ...weeks.map((w, i) => `Sem. ${i + 1} (${w.label})`), 'Total'],
    employees.map((p) => [p, ...(perEmployee[p]?.weekly_shifts ?? []), perEmployee[p]?.total_trabajado ?? 0]),
  );

  const statusCols = [...activeShifts, DESCANSO, FERIADO, VACACIONES];
  row = dashboardTable(
    ws,
    row,
    'Resumen del mes por colaborador',
    ['Colaborador', ...statusCols, 'Total trabajado'],
    employees.map((p) => [
      p,
      ...statusCols.map((s) => perEmployee[p]?.counts[s] ?? 0),
      perEmployee[p]?.total_trabajado ?? 0,
    ]),
  );

  dashboardTable(
    ws,
    row,
    'Personas por turno (total del mes)',
    ['Turno', ...employees, 'Total'],
    activeShifts.map((s) => [
      s,
      ...employees.map((p) => perShift[s]?.by_employee[p] ?? 0),
      perShift[s]?.total ?? 0,
    ]),
  );

  ws.getColumn(1).width = 24;
  const widest = Math.max(employees.length, weeks.length, statusCols.length) + 2;
  for (let c = 2; c < 2 + widest; c++) ws.getColumn(c).width = 15;
}

// ---------------------------------------------------------------------------
// Alertas
// ---------------------------------------------------------------------------
function sheetAlertas(ws: ExcelJS.Worksheet, data: ScheduleResult): void {
  ws.getCell(1, 1).value = 'Fecha';
  ws.getCell(1, 2).value = 'Día';
  ws.getCell(1, 3).value = 'Turno';
  ws.getCell(1, 4).value = 'Motivo';
  styleHeaderRow(ws, 1, 4);

  const alerts = data.alerts;
  if (alerts.length === 0) {
    ws.getCell(2, 1).value = 'Sin alertas: todos los turnos quedaron cubiertos las 5 semanas.';
    ws.mergeCells('A2:D2');
  } else {
    alerts.forEach((a, i) => {
      const r = 2 + i;
      ws.getCell(r, 1).value = a.fecha;
      ws.getCell(r, 1).border = BORDER;
      ws.getCell(r, 2).value = wd(a.fecha);
      ws.getCell(r, 2).border = BORDER;
      ws.getCell(r, 3).value = a.turno;
      ws.getCell(r, 3).border = BORDER;
      const mcell = ws.getCell(r, 4);
      mcell.value = a.motivo;
      mcell.border = BORDER;
      // Las alertas SÍ llevan fondo (tarjeta de aviso, igual que
      // .alert-item en la web) — es la excepción deliberada a "sin
      // fondo en celdas de datos", ver nota de ALERT_FILL arriba.
      for (let c = 1; c <= 4; c++) {
        ws.getCell(r, c).fill = ALERT_FILL;
        ws.getCell(r, c).font = ALERT_FONT;
      }
    });
  }

  ws.getColumn(1).width = 14;
  ws.getColumn(2).width = 12;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 55;
}

// ---------------------------------------------------------------------------
// Ausencias (feriados y vacaciones, día a día) - información adicional no
// presente como pestaña en la web, pero relevante para revisar de un
// vistazo quién no tiene turno por esos motivos.
// ---------------------------------------------------------------------------
function sheetAusencias(ws: ExcelJS.Worksheet, data: ScheduleResult): void {
  ws.getCell(1, 1).value = 'Fecha';
  ws.getCell(1, 2).value = 'Día';
  ws.getCell(1, 3).value = 'Colaborador';
  ws.getCell(1, 4).value = 'Motivo';
  styleHeaderRow(ws, 1, 4);

  const rows: [string, string, string, string][] = [];
  for (const d of data.dates) {
    for (const p of data.employees) {
      const st = data.grid[p]?.[d];
      if (st === FERIADO || st === VACACIONES) rows.push([d, wd(d), p, st]);
    }
  }

  if (rows.length === 0) {
    ws.getCell(2, 1).value = 'Sin feriados ni vacaciones registrados este mes.';
    ws.mergeCells('A2:D2');
  } else {
    rows.forEach(([d, dayName, p, st], i) => {
      const r = 2 + i;
      ws.getCell(r, 1).value = d;
      ws.getCell(r, 1).border = BORDER;
      ws.getCell(r, 2).value = dayName;
      ws.getCell(r, 2).border = BORDER;
      ws.getCell(r, 3).value = p;
      ws.getCell(r, 3).border = BORDER;
      const mcell = ws.getCell(r, 4);
      mcell.value = st;
      mcell.border = BORDER;
      mcell.font = fontColorFor(st);
    });
  }

  ws.getColumn(1).width = 14;
  ws.getColumn(2).width = 12;
  ws.getColumn(3).width = 22;
  ws.getColumn(4).width = 20;
}

function sheetFeriados(ws: ExcelJS.Worksheet, data: ScheduleResult): void {
  ws.getCell(1, 1).value = 'Fecha';
  ws.getCell(1, 2).value = 'Feriado';
  ws.getCell(1, 3).value = 'Aplica a';
  styleHeaderRow(ws, 1, 3);
  const entries = Object.entries(data.holidays).sort(([a], [b]) => a.localeCompare(b));
  entries.forEach(([d, name], i) => {
    const r = 2 + i;
    ws.getCell(r, 1).value = d;
    ws.getCell(r, 1).border = BORDER;
    ws.getCell(r, 2).value = name;
    ws.getCell(r, 2).border = BORDER;
    ws.getCell(r, 3).value = 'Personal tipo Fape no labora';
    ws.getCell(r, 3).border = BORDER;
  });
  ws.getColumn(1).width = 14;
  ws.getColumn(2).width = 38;
  ws.getColumn(3).width = 28;
}

function sheetLeyenda(ws: ExcelJS.Worksheet): void {
  ws.getCell(1, 1).value = 'Estado / Turno';
  ws.getCell(1, 2).value = 'Horario';
  ws.getCell(1, 3).value = 'Color';
  styleHeaderRow(ws, 1, 3);
  // Madrugada primero (confirmado 2026-10-23, ver engine.ts/CLAUDE.md):
  // mismo orden de visualización que el resto de la app.
  const rows: [string, string][] = [
    [MADRUGADA, SHIFT_HOURS[MADRUGADA]],
    [MANANA, SHIFT_HOURS[MANANA]],
    [INTERMEDIO, SHIFT_HOURS[INTERMEDIO]],
    [TARDE, SHIFT_HOURS[TARDE]],
    [DESCANSO, 'Día de descanso'],
    [FERIADO, 'Feriado - personal Fape no labora'],
    [VACACIONES, 'Vacaciones'],
    [SIN_ASIGNAR, 'Sin turno asignado ese ciclo'],
  ];
  rows.forEach(([name, hours], i) => {
    const r = 2 + i;
    ws.getCell(r, 1).value = name;
    ws.getCell(r, 1).border = BORDER;
    ws.getCell(r, 2).value = hours;
    ws.getCell(r, 2).border = BORDER;
    const c = ws.getCell(r, 3);
    c.value = '';
    c.fill = bgFor(name);
    c.border = BORDER;
  });
  const r = 2 + rows.length;
  ws.getCell(r, 1).value = 'Turno sin cobertura';
  ws.getCell(r, 1).border = BORDER;
  ws.getCell(r, 2).value = 'Ver hoja Alertas';
  ws.getCell(r, 2).border = BORDER;
  ws.getCell(r, 3).fill = ALERT_FILL;
  ws.getColumn(1).width = 24;
  ws.getColumn(2).width = 34;
  ws.getColumn(3).width = 10;
}

/** Mantenido por compatibilidad con el nombre del scaffold. */
export async function exportToWorkbook(data: ScheduleResult): Promise<ExcelJS.Workbook> {
  return buildWorkbook(data);
}

/** Dispara la descarga del .xlsx en el navegador (sin servidor). */
export async function downloadWorkbook(data: ScheduleResult, filename = 'Horario_TI.xlsx'): Promise<void> {
  const wb = buildWorkbook(data);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
