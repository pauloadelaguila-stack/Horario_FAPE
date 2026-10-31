import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { toPng } from 'html-to-image';
import { sharedStyles } from '../styles/shared-styles.js';
import type { Employee } from '../core/models.js';
import { DESCANSO, FERIADO, VACACIONES, SIN_ASIGNAR, SHIFT_HOURS, WEEKEND_DAYS, weekdayName } from '../core/models.js';
import { generateSchedule, nextMondayOnOrAfter } from '../core/engine.js';
import { buildRecommendations, autoResolveSaturdayGaps, applyRecommendation } from '../core/recommendations.js';
import { downloadWorkbook } from '../core/excel-export.js';
import type { HolidayInput, CyberDayInput, ScheduleResult, Recommendation, RecommendationAction } from '../core/types.js';
import { SCHEDULE_GENERATED_EVENT } from '../core/types.js';

type TabKey = 'dia' | 'horario' | 'porTurno' | 'dashboard' | 'alertas';

/** Posición de una celda de la tabla "Por turno": día + turno + sub-columna
 * (0 para turnos fusionados en una sola celda, ver _renderPorTurnoTab). */
type CellPos = { date: string; shift: string; index: number };

function posKey(pos: CellPos): string {
  return `${pos.date}|${pos.shift}|${pos.index}`;
}

/** Estados de `grid` que un swap no puede pisar, con la frase del aviso. */
const FIXED_STATUS_PHRASE: Record<string, string> = {
  [DESCANSO]: 'tiene descanso',
  [VACACIONES]: 'está de vacaciones',
  [FERIADO]: 'no labora por feriado',
};

// ---------------------------------------------------------------------------
// Helpers de presentación (port de las funciones homónimas en static/app.js)
// ---------------------------------------------------------------------------
function todayIso(): string {
  return toIsoDate(new Date());
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function weekdayNameIso(iso: string): string {
  return weekdayName(new Date(`${iso}T00:00:00`));
}

function shortDate(iso: string): string {
  const parts = iso.split('-');
  return `${parts[2]}/${parts[1]}`;
}

function isWeekendIso(iso: string): boolean {
  return WEEKEND_DAYS.has(weekdayNameIso(iso));
}

const ABBREVIATE: Record<string, string> = {
  Mañana: 'Mañana',
  Intermedio: 'Interm.',
  Tarde: 'Tarde',
  Madrugada: 'Madrug.',
  Descanso: 'Desc.',
  'Feriado (Fape)': 'Feriado',
  Vacaciones: 'Vacac.',
  'Sin turno': '—',
};
function abbreviate(estado: string): string {
  return ABBREVIATE[estado] ?? estado;
}

const SHIFT_LEGEND: [string, string][] = [
  ['Mañana', '8:00 am - 5:00 pm'],
  ['Intermedio', '11:00 am - 8:00 pm'],
  ['Tarde', '4:00 pm - 12:00 am'],
  ['Madrugada', '12:00 am - 8:00 am'],
  ['Descanso', 'Día de descanso'],
  ['Feriado', 'Fape no labora'],
  ['Vacaciones', 'Vacaciones'],
];

/** Duración mínima (ms) que se muestra el spinner grande de "Generando…",
 * confirmado 2026-10-23, aunque la generación real termine antes. */
const MIN_PROCESSING_MS = 3000;

const TABS: [TabKey, string][] = [
  ['dia', 'Hoy'],
  ['horario', 'Horario'],
  ['porTurno', 'Por turno'],
  ['dashboard', 'Dashboard'],
  ['alertas', 'Alertas'],
];

/**
 * `<horarios-fape>` — Web Component standalone (sin backend) que genera
 * el horario mensual del equipo de TI.
 *
 * Propiedades públicas (ver README.md para el contrato completo):
 *   - `team`: Employee[] — el equipo. Se asigna por JS: `el.team = [...]`.
 *   - `holidays`: {fecha, nombre}[] — feriados del año. Se asigna por JS.
 *   - `cyberDays`: {fecha, nombre?}[] — días promocionales (CyberDay/Black
 *     Friday, etc.) que solo se resaltan en amarillo en la cabecera de la
 *     tabla; no afectan ninguna regla de negocio (a diferencia de
 *     `holidays`). Se asigna por JS.
 *   - `start-date` (atributo) / `startDate` (propiedad): fecha ISO opcional;
 *     si se omite, se usa el lunes más cercano a hoy (igual que la app
 *     original). El componente sí muestra un input de fecha + botón
 *     "Generar Horario" (confirmado 2026-10-23) para poder regenerar sin
 *     depender de que el host reasigne la propiedad.
 *   - `allow-team-editing` (atributo) / `allowTeamEditing` (propiedad,
 *     default `false`): flag de DESARROLLO (confirmado 2026-10-31) —
 *     cuando está en `true`, muestra un botón "👤 Equipo (dev)" para
 *     agregar/quitar colaboradores sin pasar por el host, pensado para
 *     probar el componente de forma aislada mientras no hay una app host
 *     armada todavía. NO persiste ni se guarda en ningún lado: es una
 *     copia local (`_team`) que se pierde si el host reasigna `team` o al
 *     recargar la página. El plan es apagar este flag (dejarlo en
 *     `false`, su default) en cuanto la app host PHP provea su propio
 *     panel de equipo — no es un reemplazo de eso, ver nota en
 *     `_renderTeamModal`.
 *
 * Es un componente CONTROLADO para `team`/`holidays`: no tiene panel de
 * edición de equipo PERSISTENTE, esa UI vive en la app host. `cyberDays` y
 * `startDate`, en cambio, tienen un pequeño control propio en el
 * componente (input de fecha + botón generar; modal de calendario para
 * marcar CyberDays) que parte del valor de la propiedad pero permite
 * editarlo localmente sin ida y vuelta con el host. El resultado
 * calculado (horario, alertas, dashboard) sigue siendo estado interno, no
 * vuelve por props.
 *
 * UI: las 5 pestañas de la app original (Hoy/Horario/Por turno/Dashboard/
 * Alertas), port de `templates/index.html` + `static/app.js`. Lo único que
 * no se portó a propósito es un panel de equipo PERSISTENTE — eso sigue
 * viviendo en la app host, que reasigna `el.team`. El modal de
 * `allowTeamEditing` es solo una herramienta de desarrollo no persistente,
 * no esa pieza.
 */
@customElement('horarios-fape')
export class HorariosFape extends LitElement {
  static styles = [sharedStyles];

  @property({ attribute: false })
  team: Employee[] = [];

  @property({ attribute: false })
  holidays: HolidayInput[] = [];

  @property({ attribute: false })
  cyberDays: CyberDayInput[] = [];

  @property({ attribute: 'start-date' })
  startDate?: string;

  /** Flag de desarrollo (confirmado 2026-10-31, default `false`): muestra
   * un botón para agregar/quitar colaboradores sin host. Ver nota en el
   * docstring de la clase — no persiste, se pierde si el host reasigna
   * `team` o al recargar. */
  @property({ type: Boolean, attribute: 'allow-team-editing' })
  allowTeamEditing = false;

  @state()
  private _logs: string[] = [];

  @state()
  private _progress = 0;

  @state()
  private _result: ScheduleResult | null = null;

  @state()
  private _status: 'idle' | 'running' | 'done' | 'error' = 'idle';

  @state()
  private _activeTab: TabKey = 'dia';

  @state()
  private _dayViewIndex = 0;

  /** Valor local del input de fecha de inicio (editable sin tocar la
   * propiedad `startDate` hasta apretar "Generar Horario"). */
  @state()
  private _startDateInput = '';

  /** Copia local editable de `cyberDays` (el modal del calendario la
   * modifica directamente; se re-siembra desde la propiedad pública si el
   * host la reasigna, ver `willUpdate`). */
  @state()
  private _cyberDays: CyberDayInput[] = [];

  @state()
  private _showCyberModal = false;

  @state()
  private _cyberModalSelection: Set<string> = new Set();

  @state()
  private _showVacationModal = false;

  @state()
  private _vacationEmployee = '';

  @state()
  private _vacationDesde = '';

  @state()
  private _vacationHasta = '';

  /** Calendario reutilizable (confirmado 2026-10-23): comparten esta
   * mecánica tanto el modal de CyberDays como el de Vacaciones. Clic en
   * una fecha fija el "ancla" (y en CyberDays además la marca/desmarca
   * sola); un segundo clic en otra fecha rellena automáticamente todo el
   * rango [ancla, fecha] y limpia el ancla. */
  private _calendarAnchor: string | null = null;

  /** Días recién marcados por un rellenado de rango — animación breve
   * (`.mark-flash`), igual que `_flashKeys` en la tabla principal. */
  @state()
  private _calendarFlashDays: Set<string> = new Set();
  private _calendarFlashTimer?: ReturnType<typeof setTimeout>;

  /** Advertencia dentro de un modal (ej. rango de vacaciones que choca
   * con un CyberDay) — banner temporal, igual que `_dragWarning`. */
  @state()
  private _calendarWarning: string | null = null;
  private _calendarWarningTimer?: ReturnType<typeof setTimeout>;

  /** Celda sobre la que pasa un drag activo ahora mismo (resaltado "drag
   * over", confirmado 2026-10-23) — `posKey` de la celda, o null. */
  @state()
  private _dragOverKey: string | null = null;

  /** Celdas que acaban de participar en un swap (animación breve de
   * "soltado", confirmado 2026-10-23) — se vacía sola tras `_flash`. */
  @state()
  private _flashKeys: Set<string> = new Set();
  private _flashTimer?: ReturnType<typeof setTimeout>;

  /** Mensaje de advertencia del drag and drop (ej. "ya tiene un turno
   * asignado ese día") — banner temporal, confirmado 2026-10-23. */
  @state()
  private _dragWarning: string | null = null;
  private _dragWarningTimer?: ReturnType<typeof setTimeout>;

  /** Copia local editable de `team` (el modal de Vacaciones le agrega
   * rangos a un colaborador directamente aquí, nunca a la propiedad
   * pública — mismo patrón que `_cyberDays`). `generate()` usa esta
   * copia, no `this.team`. */
  @state()
  private _team: Employee[] = [];

  // --------------------------------------------------- modal Equipo (dev)
  // Solo se renderiza si `allowTeamEditing` es true (ver docstring de la
  // clase). Agrega/quita directamente sobre `_team` — mismo patrón que
  // Vacaciones, así que ya dispara `generate()` vía `willUpdate` sin
  // código adicional.
  @state()
  private _showTeamModal = false;

  @state()
  private _newMemberName = '';

  @state()
  private _newMemberTipo = 'Devos';

  @state()
  private _newMemberCorreo = '';

  @state()
  private _newMemberDisponible = true;

  /** Advertencia del modal Equipo (nombre vacío/duplicado, o intento de
   * dejar el equipo en 0) — banner temporal, mismo patrón que
   * `_dragWarning`/`_calendarWarning`. */
  @state()
  private _teamWarning: string | null = null;
  private _teamWarningTimer?: ReturnType<typeof setTimeout>;

  connectedCallback(): void {
    super.connectedCallback();
    this._startDateInput = this.startDate ?? toIsoDate(nextMondayOnOrAfter(new Date()));
    this._cyberDays = this.cyberDays;
    this._team = this.team;
  }

  willUpdate(changed: Map<string, unknown>) {
    if (changed.has('startDate')) {
      this._startDateInput = this.startDate ?? toIsoDate(nextMondayOnOrAfter(new Date()));
    }
    if (changed.has('cyberDays')) {
      this._cyberDays = this.cyberDays;
    }
    if (changed.has('team')) {
      this._team = this.team;
    }
    if (changed.has('team') || changed.has('holidays') || changed.has('startDate') || changed.has('_team')) {
      void this.generate();
    }
  }

  /** Dispara (o re-dispara) la generación del horario con las propiedades actuales. */
  async generate(): Promise<void> {
    if (this._team.length === 0) return;
    this._status = 'running';
    this._logs = [];
    this._progress = 0;
    this._result = null;
    const startedAt = Date.now();

    const holidaysMap = Object.fromEntries(this.holidays.map((h) => [h.fecha, h.nombre]));
    // `new Date('2026-11-02')` (sin hora) se parsea como medianoche UTC, no
    // local — en timezones detrás de UTC (ej. Perú, UTC-5) eso retrocede un
    // día. Forzamos medianoche LOCAL agregando la hora explícita (mismo
    // patrón que recommendations.ts).
    const start = this.startDate ? new Date(`${this.startDate}T00:00:00`) : nextMondayOnOrAfter(new Date());

    try {
      for (const event of generateSchedule(start, this._team, holidaysMap)) {
        if (event.type === 'log') this._logs = [...this._logs, event.message];
        else if (event.type === 'progress') this._progress = event.pct;
        else if (event.type === 'result') {
          // Igual que app.py: primero la regla automática de sábado (sin
          // confirmación, es una regla de negocio), luego las
          // recomendaciones manuales sobre lo que quede sin resolver.
          const { data: resolved, logs: fixLogs } = autoResolveSaturdayGaps(event.data);
          this._logs = [...this._logs, ...fixLogs];
          resolved.recommendations = buildRecommendations(resolved);
          this._result = resolved;
          const idx = resolved.dates.indexOf(todayIso());
          this._dayViewIndex = idx >= 0 ? idx : 0;
        }
      }
      // El spinner grande ("Generando horario…") debe verse al menos
      // MIN_PROCESSING_MS, confirmado 2026-10-23 — la generación en sí es
      // casi instantánea (no hay red de por medio), así que sin este
      // mínimo el spinner parpadearía y sería ilegible.
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_PROCESSING_MS) {
        await new Promise((resolve) => setTimeout(resolve, MIN_PROCESSING_MS - elapsed));
      }
      this._status = 'done';
      this.dispatchEvent(
        new CustomEvent(SCHEDULE_GENERATED_EVENT, {
          detail: { data: this._result },
          bubbles: true,
          composed: true,
        }),
      );
    } catch (err) {
      this._status = 'error';
      this._logs = [...this._logs, `✗ Error: ${(err as Error).message}`];
    }
  }

  /** Acepta una recomendación de la pestaña Alertas (equivalente a
   * `/api/apply-recommendation` en la app Python): aplica la acción sobre
   * el resultado actual y repinta, sin tocar en qué día está parado el
   * usuario en la pestaña "Hoy" (igual que `refreshResult` en app.js). */
  acceptRecommendation(accion: RecommendationAction): void {
    if (!this._result) return;
    this._result = applyRecommendation(this._result, accion);
  }

  private async _onExport() {
    if (!this._result) return;
    await downloadWorkbook(this._result, `Horario_TI_${this._result.start_date}.xlsx`);
  }

  /** Descarga el contenido de la pestaña activa (".tab-panel.active") como
   * imagen PNG, conservando colores/diseño (confirmado 2026-10-25). Las
   * tablas de la semana tienen su propio scroll horizontal
   * (`.table-wrap { overflow-x: auto }`) — para que la imagen capture el
   * contenido completo (no solo lo visible sin scrollear), se agrega
   * momentáneamente la clase `.capturing` (ver shared-styles.ts, pone
   * `overflow: visible` mientras dura la captura) y se mide el tamaño
   * real ya expandido antes de llamar a `toPng`. */
  private _onDownloadImage = async (): Promise<void> => {
    if (!this._result) return;
    const node = this.shadowRoot?.querySelector('.tab-panel.active') as HTMLElement | null;
    const root = this.shadowRoot?.querySelector('.app') as HTMLElement | null;
    if (!node || !root) return;

    root.classList.add('capturing');
    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const width = node.scrollWidth;
      const height = node.scrollHeight;
      const dataUrl = await toPng(node, { backgroundColor: '#ffffff', width, height, pixelRatio: 2 });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `Horario_TI_${this._result.start_date}.png`;
      a.click();
    } finally {
      root.classList.remove('capturing');
    }
  };

  private _onStartDateInputChange = (e: Event): void => {
    this._startDateInput = (e.target as HTMLInputElement).value;
  };

  private _onGenerateClick = (): void => {
    const next = this._startDateInput || undefined;
    if (next === this.startDate) {
      // El valor no cambió (p.ej. el usuario solo quiere re-generar tal
      // cual quedó) -> asignar la propiedad no dispara willUpdate, así
      // que se regenera a mano.
      void this.generate();
    } else {
      this.startDate = next; // dispara willUpdate -> generate()
    }
  };

  // --------------------------------------------------------- calendario compartido
  private _dateRangeInclusive(a: string, b: string): string[] {
    const [from, to] = a <= b ? [a, b] : [b, a];
    const out: string[] = [];
    let cur = new Date(`${from}T00:00:00`);
    const end = new Date(`${to}T00:00:00`);
    while (cur <= end) {
      out.push(toIsoDate(cur));
      cur = new Date(cur);
      cur.setDate(cur.getDate() + 1);
    }
    return out;
  }

  private _flashCalendarDays(days: string[]): void {
    this._calendarFlashDays = new Set(days);
    clearTimeout(this._calendarFlashTimer);
    this._calendarFlashTimer = setTimeout(() => {
      this._calendarFlashDays = new Set();
    }, 650);
  }

  private _showCalendarWarning(message: string): void {
    this._calendarWarning = message;
    clearTimeout(this._calendarWarningTimer);
    this._calendarWarningTimer = setTimeout(() => {
      this._calendarWarning = null;
    }, 3000);
  }

  /** Evita que un click dentro del cuadro del modal burbujee hasta el
   * overlay y lo cierre (el overlay cierra el modal al hacer click fuera). */
  private _stopPropagation = (e: Event): void => {
    e.stopPropagation();
  };

  // --------------------------------------------------------- modal CyberDays
  private _openCyberModal = (): void => {
    if (!this._result) return;
    this._cyberModalSelection = new Set(this._cyberDays.map((c) => c.fecha));
    this._calendarAnchor = null;
    this._showCyberModal = true;
  };

  private _closeCyberModal = (): void => {
    this._showCyberModal = false;
    this._calendarAnchor = null;
  };

  /** Clic en el calendario del modal CyberDays: sin ancla, el clic
   * marca/desmarca solo esa fecha (y la deja de ancla si quedó
   * marcada); con ancla puesta, el segundo clic rellena todo el rango
   * [ancla, fecha] (fuerza marcado, no toggle) y limpia el ancla. */
  private _onCyberDayClick = (fecha: string): void => {
    if (this._calendarAnchor === null) {
      const next = new Set(this._cyberModalSelection);
      if (next.has(fecha)) {
        next.delete(fecha);
      } else {
        next.add(fecha);
        this._calendarAnchor = fecha;
      }
      this._cyberModalSelection = next;
      return;
    }
    const range = this._dateRangeInclusive(this._calendarAnchor, fecha);
    const next = new Set(this._cyberModalSelection);
    for (const r of range) next.add(r);
    this._cyberModalSelection = next;
    this._calendarAnchor = null;
    this._flashCalendarDays(range);
  };

  private _saveCyberModal = (): void => {
    this._cyberDays = [...this._cyberModalSelection]
      .sort()
      .map((fecha) => ({ fecha, nombre: 'CyberDay' }));
    this._showCyberModal = false;
  };

  // --------------------------------------------------------- modal Vacaciones
  private _openVacationModal = (): void => {
    if (!this._result) return;
    this._vacationEmployee = this._team[0]?.nombre ?? '';
    this._vacationDesde = '';
    this._vacationHasta = '';
    this._calendarAnchor = null;
    this._showVacationModal = true;
  };

  private _closeVacationModal = (): void => {
    this._showVacationModal = false;
    this._calendarAnchor = null;
  };

  private _onVacationEmployeeChange = (e: Event): void => {
    this._vacationEmployee = (e.target as HTMLSelectElement).value;
  };

  private _isCyberDay = (fecha: string): boolean => this._cyberDays.some((c) => c.fecha === fecha);

  private _onVacationDesdeInput = (e: Event): void => {
    const value = (e.target as HTMLInputElement).value;
    if (this._isCyberDay(value)) {
      this._showCalendarWarning('No puedes marcar vacaciones sobre un CyberDay.');
      return;
    }
    this._vacationDesde = value;
    if (this._vacationHasta && this._vacationHasta < value) this._vacationHasta = '';
    this._calendarAnchor = null;
  };

  private _onVacationHastaInput = (e: Event): void => {
    const value = (e.target as HTMLInputElement).value;
    if (!this._vacationDesde || value < this._vacationDesde) {
      this._showCalendarWarning('La fecha "hasta" no puede ser anterior a "desde".');
      return;
    }
    const range = this._dateRangeInclusive(this._vacationDesde, value);
    if (range.some((r) => this._isCyberDay(r))) {
      this._showCalendarWarning('No puedes marcar vacaciones sobre un CyberDay.');
      return;
    }
    this._vacationHasta = value;
    this._calendarAnchor = null;
    this._flashCalendarDays(range);
  };

  /** Clic en el calendario del modal Vacaciones: siempre arma un único
   * rango desde/hasta (nunca multi-selección libre, a diferencia de
   * CyberDays) — primer clic fija el inicio, segundo clic completa el
   * rango. Bloquea cualquier fecha u rango que toque un CyberDay. */
  private _onVacationDayClick = (fecha: string): void => {
    if (this._isCyberDay(fecha)) return; // celda ya viene deshabilitada, por si acaso
    if (this._calendarAnchor === null || this._vacationHasta) {
      this._vacationDesde = fecha;
      this._vacationHasta = '';
      this._calendarAnchor = fecha;
      return;
    }
    const range = this._dateRangeInclusive(this._calendarAnchor, fecha);
    if (range.some((r) => this._isCyberDay(r))) {
      this._showCalendarWarning('No puedes marcar vacaciones sobre un CyberDay.');
      this._calendarAnchor = null;
      return;
    }
    const [from, to] = this._calendarAnchor <= fecha ? [this._calendarAnchor, fecha] : [fecha, this._calendarAnchor];
    this._vacationDesde = from;
    this._vacationHasta = to;
    this._calendarAnchor = null;
    this._flashCalendarDays(range);
  };

  private _saveVacationModal = (): void => {
    if (!this._vacationEmployee || !this._vacationDesde) return;
    const inicio = this._vacationDesde;
    const fin = this._vacationHasta || this._vacationDesde;
    this._team = this._team.map((e) =>
      e.nombre === this._vacationEmployee ? { ...e, vacaciones: [...(e.vacaciones ?? []), { inicio, fin }] } : e,
    );
    this._showVacationModal = false;
  };

  // ------------------------------------------------------- modal Equipo (dev)
  private _showTeamWarning(message: string): void {
    this._teamWarning = message;
    clearTimeout(this._teamWarningTimer);
    this._teamWarningTimer = setTimeout(() => {
      this._teamWarning = null;
    }, 3000);
  }

  private _openTeamModal = (): void => {
    this._newMemberName = '';
    this._newMemberTipo = 'Devos';
    this._newMemberCorreo = '';
    this._newMemberDisponible = true;
    this._teamWarning = null;
    this._showTeamModal = true;
  };

  private _closeTeamModal = (): void => {
    this._showTeamModal = false;
  };

  private _onNewMemberNameInput = (e: Event): void => {
    this._newMemberName = (e.target as HTMLInputElement).value;
  };

  private _onNewMemberTipoChange = (e: Event): void => {
    this._newMemberTipo = (e.target as HTMLSelectElement).value;
  };

  private _onNewMemberCorreoInput = (e: Event): void => {
    this._newMemberCorreo = (e.target as HTMLInputElement).value;
  };

  private _onNewMemberDisponibleChange = (e: Event): void => {
    this._newMemberDisponible = (e.target as HTMLInputElement).checked;
  };

  /** Agrega un colaborador a `_team` (nunca a la propiedad pública
   * `team` — mismo patrón que Vacaciones/CyberDays). Valida nombre no
   * vacío y no duplicado (el motor usa el nombre como clave única en
   * `grid`/`turnos_por_dia`/etc., un duplicado pisaría en silencio al
   * existente). `dia_descanso` se deja sin asignar a propósito: el motor
   * lo reparte solo, de forma balanceada, al generar. */
  private _onAddMember = (): void => {
    const nombre = this._newMemberName.trim();
    if (!nombre) {
      this._showTeamWarning('Escribe un nombre para el nuevo colaborador.');
      return;
    }
    if (this._team.some((e) => e.nombre.trim().toLowerCase() === nombre.toLowerCase())) {
      this._showTeamWarning(`Ya existe un colaborador llamado "${nombre}".`);
      return;
    }
    const nuevo: Employee = {
      nombre,
      tipo: this._newMemberTipo,
      disponible: this._newMemberDisponible,
      correo: this._newMemberCorreo.trim() || undefined,
    };
    this._team = [...this._team, nuevo];
    this._newMemberName = '';
    this._newMemberCorreo = '';
  };

  /** Quita un colaborador de `_team`. Bloquea dejar el equipo en 0 — el
   * motor no tiene ninguna regla de negocio pensada para ese caso (ver
   * CLAUDE.md), así que no es un estado que la UI deba permitir alcanzar. */
  private _onRemoveMember = (nombre: string): void => {
    if (this._team.length <= 1) {
      this._showTeamWarning('El equipo necesita al menos 1 colaborador.');
      return;
    }
    this._team = this._team.filter((e) => e.nombre !== nombre);
  };

  private _renderTeamModal() {
    return html`
      <div class="modal-overlay" @click=${this._closeTeamModal}>
        <div class="modal" @click=${this._stopPropagation}>
          <div class="modal-header">
            <h3>Equipo (herramienta de desarrollo)</h3>
            <button class="modal-close" @click=${this._closeTeamModal} aria-label="Cerrar">✕</button>
          </div>
          <p class="hint">
            Solo para probar el componente sin una app host todavía: agregar o quitar colaboradores
            aquí NO se guarda en ningún lado — se pierde si el host reasigna <code>team</code> o al
            recargar la página. La gestión real (alta/baja persistente) vive en la app host.
          </p>
          ${this._teamWarning ? html`<div class="drag-warning">⚠ ${this._teamWarning}</div>` : nothing}

          <div class="team-list">
            ${this._team.map(
              (e) => html`
                <div class="team-row">
                  <span class="team-row-name">${e.nombre}</span>
                  <span class="team-row-meta"
                    >${e.tipo} · ${e.disponible ? 'Disponible' : 'No disponible'}${e.correo
                      ? ` · ${e.correo}`
                      : ''}</span
                  >
                  <button
                    class="team-row-remove"
                    title="Quitar ${e.nombre}"
                    aria-label="Quitar ${e.nombre}"
                    @click=${() => this._onRemoveMember(e.nombre)}
                  >
                    ✕
                  </button>
                </div>
              `,
            )}
          </div>

          <div class="vacation-fields">
            <div class="field">
              <label for="newMemberName">Nombre</label>
              <input
                type="text"
                id="newMemberName"
                .value=${this._newMemberName}
                placeholder="Nombre del colaborador"
                @input=${this._onNewMemberNameInput}
              />
            </div>
            <div class="field">
              <label for="newMemberTipo">Tipo</label>
              <select id="newMemberTipo" .value=${this._newMemberTipo} @change=${this._onNewMemberTipoChange}>
                <option value="Devos">Devos</option>
                <option value="Fape">Fape</option>
              </select>
            </div>
            <div class="field">
              <label for="newMemberCorreo">Correo (opcional)</label>
              <input
                type="email"
                id="newMemberCorreo"
                .value=${this._newMemberCorreo}
                placeholder="nombre@empresa.pe"
                @input=${this._onNewMemberCorreoInput}
              />
            </div>
            <div class="field field-checkbox">
              <label for="newMemberDisponible">Disponible</label>
              <input
                type="checkbox"
                id="newMemberDisponible"
                .checked=${this._newMemberDisponible}
                @change=${this._onNewMemberDisponibleChange}
              />
            </div>
          </div>

          <div class="modal-actions">
            <button class="btn btn-ghost" @click=${this._closeTeamModal}>Cerrar</button>
            <button class="btn btn-primary" @click=${this._onAddMember}>+ Agregar colaborador</button>
          </div>
        </div>
      </div>
    `;
  }

  render() {
    return html`
      <div class="app">
        <header class="topbar">
          <div class="brand">
            <span class="brand-mark">⏱</span>
            <div>
              <h1>Generador de Horarios</h1>
              <p>Equipo de TI · ciclos de 7 días · 5 semanas por horario</p>
            </div>
          </div>
          <div class="topbar-actions">
            <span class="pill pill-${this._status === 'running' ? 'running' : this._status === 'done' ? 'done' : this._status === 'error' ? 'error' : 'idle'}">
              ${{ idle: 'En espera', running: 'Generando…', done: 'Listo', error: 'Error' }[this._status]}
            </span>
          </div>
        </header>

        <main class="layout">
          <section class="panel results-panel">
            <div class="gen-controls">
              <div class="field">
                <label for="startDateInput">Fecha de inicio del horario (5 semanas)</label>
                <input
                  type="date"
                  id="startDateInput"
                  .value=${this._startDateInput}
                  @change=${this._onStartDateInputChange}
                />
                <p class="hint">Por defecto: el lunes más cercano a hoy.</p>
              </div>
              <div class="gen-controls-actions">
                <button class="btn btn-primary" @click=${this._onGenerateClick}>▶ Generar Horario</button>
                <span class="toolbar-divider"></span>
                <button class="btn btn-ghost" ?disabled=${!this._result} @click=${this._openCyberModal}>
                  📅 CyberDays
                </button>
                <button class="btn btn-ghost" ?disabled=${!this._result} @click=${this._openVacationModal}>
                  🌴 Vacaciones
                </button>
                ${this.allowTeamEditing
                  ? html`
                      <button class="btn btn-ghost" @click=${this._openTeamModal}>👤 Equipo (dev)</button>
                    `
                  : nothing}
                <span class="toolbar-divider"></span>
                <button class="btn btn-ghost" ?disabled=${!this._result} @click=${this._onExport}>
                  ⬇ Exportar a Excel
                </button>
                <button class="btn btn-ghost" ?disabled=${!this._result} @click=${this._onDownloadImage}>
                  🖼 Descargar
                </button>
              </div>
            </div>

            <div class="tab-panel active">
              ${this._status === 'running'
                ? this._renderSpinner()
                : this._result
                  ? this._renderPorTurnoTab(this._result)
                  : html`<p class="empty-state">Aún no hay horario generado.</p>`}
            </div>

            ${this._renderLegend()}
          </section>
        </main>
      </div>

      ${this._showCyberModal && this._result ? this._renderCyberModal(this._result) : nothing}
      ${this._showVacationModal && this._result ? this._renderVacationModal(this._result) : nothing}
      ${this._showTeamModal ? this._renderTeamModal() : nothing}
    `;
  }

  private _renderSpinner() {
    return html`
      <div class="processing-overlay">
        <div class="spinner-big" role="status" aria-label="Generando horario"></div>
        <p class="processing-text">Generando horario…</p>
      </div>
    `;
  }

  // ------------------------------------------------------------- calendario compartido
  /** Grilla de calendario reutilizada por los modales de CyberDays y
   * Vacaciones (confirmado 2026-10-23) — agrupada por semana, igual que
   * el horario generado. `isSelected`/`isDisabled` deciden el estado
   * visual de cada día; `onClick` decide qué hace cada modal con el
   * clic (multi-toggle con rango en CyberDays, rango único en
   * Vacaciones — ver `_onCyberDayClick`/`_onVacationDayClick`). */
  private _renderCalendarGrid(
    weeks: ScheduleResult['weeks'],
    options: {
      isSelected: (d: string) => boolean;
      isDisabled?: (d: string) => boolean;
      onClick: (d: string) => void;
    },
  ) {
    return html`
      <div class="modal-calendar">
        ${weeks.map(
          (week) => html`
            <div class="modal-week">
              <div class="modal-week-label">${week.label}</div>
              <div class="modal-week-days">
                ${week.dates.map((d) => {
                  const selected = options.isSelected(d);
                  const disabled = options.isDisabled?.(d) ?? false;
                  const cls = [
                    'modal-day',
                    selected ? 'selected' : '',
                    isWeekendIso(d) ? 'weekend' : '',
                    disabled ? 'disabled' : '',
                    this._calendarFlashDays.has(d) ? 'mark-flash' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return html`
                    <button
                      type="button"
                      class=${cls}
                      ?disabled=${disabled}
                      @click=${() => options.onClick(d)}
                    >
                      <span class="modal-day-num">${shortDate(d)}</span>
                      <span class="modal-day-name">${weekdayNameIso(d).slice(0, 3)}</span>
                    </button>
                  `;
                })}
              </div>
            </div>
          `,
        )}
      </div>
    `;
  }

  // ------------------------------------------------------------- modal CyberDays
  private _renderCyberModal(data: ScheduleResult) {
    return html`
      <div class="modal-overlay" @click=${this._closeCyberModal}>
        <div class="modal" @click=${this._stopPropagation}>
          <div class="modal-header">
            <h3>Marcar días CyberDay</h3>
            <button class="modal-close" @click=${this._closeCyberModal} aria-label="Cerrar">✕</button>
          </div>
          <p class="hint">
            Selecciona una o más fechas del horario generado para marcarlas como día promocional
            (CyberDay). Un clic marca/desmarca un solo día; clic en una fecha de inicio y luego en
            una de fin rellena todo el rango automáticamente.
          </p>
          ${this._renderCalendarGrid(data.weeks, {
            isSelected: (d) => this._cyberModalSelection.has(d),
            onClick: this._onCyberDayClick,
          })}
          <div class="modal-actions">
            <button class="btn btn-ghost" @click=${this._closeCyberModal}>Cancelar</button>
            <button class="btn btn-primary" @click=${this._saveCyberModal}>Guardar</button>
          </div>
        </div>
      </div>
    `;
  }

  // ------------------------------------------------------------- modal Vacaciones
  private _renderVacationModal(data: ScheduleResult) {
    return html`
      <div class="modal-overlay" @click=${this._closeVacationModal}>
        <div class="modal" @click=${this._stopPropagation}>
          <div class="modal-header">
            <h3>Marcar vacaciones</h3>
            <button class="modal-close" @click=${this._closeVacationModal} aria-label="Cerrar">✕</button>
          </div>
          <p class="hint">
            Elige un colaborador y el rango de fechas — clic en una fecha de inicio y luego en una
            de fin en el calendario rellena el rango automáticamente. No se puede marcar vacaciones
            sobre un día CyberDay.
          </p>
          ${this._calendarWarning ? html`<div class="drag-warning">⚠ ${this._calendarWarning}</div>` : nothing}
          <div class="vacation-fields">
            <div class="field">
              <label for="vacationEmployee">Colaborador</label>
              <select id="vacationEmployee" .value=${this._vacationEmployee} @change=${this._onVacationEmployeeChange}>
                ${this._team.map((e) => html`<option value=${e.nombre}>${e.nombre}</option>`)}
              </select>
            </div>
            <div class="field">
              <label for="vacationDesde">Desde</label>
              <input
                type="date"
                id="vacationDesde"
                .value=${this._vacationDesde}
                min=${data.dates[0]}
                max=${data.dates[data.dates.length - 1]}
                @change=${this._onVacationDesdeInput}
              />
            </div>
            <div class="field">
              <label for="vacationHasta">Hasta</label>
              <input
                type="date"
                id="vacationHasta"
                .value=${this._vacationHasta}
                min=${this._vacationDesde || data.dates[0]}
                max=${data.dates[data.dates.length - 1]}
                @change=${this._onVacationHastaInput}
              />
            </div>
          </div>
          ${this._renderCalendarGrid(data.weeks, {
            isSelected: (d) =>
              this._vacationHasta
                ? d >= this._vacationDesde && d <= this._vacationHasta
                : d === this._vacationDesde,
            isDisabled: (d) => this._isCyberDay(d),
            onClick: this._onVacationDayClick,
          })}
          <div class="modal-actions">
            <button class="btn btn-ghost" @click=${this._closeVacationModal}>Cancelar</button>
            <button
              class="btn btn-primary"
              ?disabled=${!this._vacationEmployee || !this._vacationDesde}
              @click=${this._saveVacationModal}
            >
              Guardar
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // Las demás vistas (Hoy/Horario/Dashboard/Alertas) se mantienen portadas
  // más abajo pero sin pestaña que las muestre — el rediseño actual deja
  // "Por turno" como única vista. Reactivarlas es volver a renderizar
  // `this._renderActiveTab(this._result)` con la barra de tabs (ver
  // historial de este archivo antes de este cambio).

  // ------------------------------------------------------------- tab "Hoy"
  private _prevDay = (): void => {
    this._dayViewIndex -= 1;
  };

  private _nextDay = (): void => {
    this._dayViewIndex += 1;
  };

  private _onDatePick = (e: Event): void => {
    const value = (e.target as HTMLInputElement).value;
    const idx = this._result?.dates.indexOf(value) ?? -1;
    if (idx >= 0) this._dayViewIndex = idx;
  };

  private _renderDayView(data: ScheduleResult) {
    if (data.dates.length === 0) return html`<p class="empty-state">Aún no hay horario generado.</p>`;

    let idx = this._dayViewIndex;
    if (idx < 0) idx = 0;
    if (idx > data.dates.length - 1) idx = data.dates.length - 1;
    const d = data.dates[idx]!;
    const isToday = d === todayIso();

    const offGroups: Record<string, string[]> = {};
    for (const p of data.employees) {
      const st = data.grid[p]?.[d] ?? '';
      if (!(data.active_shifts as string[]).includes(st)) (offGroups[st] ??= []).push(p);
    }

    return html`
      <div class="day-nav">
        <button class="btn btn-ghost btn-sm" ?disabled=${idx === 0} @click=${this._prevDay}>← Anterior</button>
        <div class="day-nav-label">
          <span class="day-nav-weekday">${weekdayNameIso(d)}</span>
          <span class="day-nav-date">${d}</span>
          ${isToday ? html`<span class="day-nav-today">HOY</span>` : nothing}
        </div>
        <button class="btn btn-ghost btn-sm" ?disabled=${idx === data.dates.length - 1} @click=${this._nextDay}>
          Siguiente →
        </button>
        <input
          type="date"
          class="day-nav-picker"
          min=${data.dates[0]}
          max=${data.dates[data.dates.length - 1]}
          .value=${d}
          @change=${this._onDatePick}
        />
      </div>

      ${data.holidays[d] ? html`<div class="day-holiday-banner">🎉 Feriado: ${data.holidays[d]}</div>` : nothing}

      <div class="day-shift-grid">
        ${data.active_shifts.map((s) => {
          const people = data.turnos_por_dia[d]?.[s] ?? [];
          return html`
            <div class="day-shift-card cell-${s}">
              <div class="day-shift-head">
                <div class="day-shift-name">${s}</div>
                <div class="day-shift-hours">${SHIFT_HOURS[s] ?? ''}</div>
              </div>
              <div class="day-shift-people">
                ${people.length === 0
                  ? html`<div class="day-shift-gap">SIN COBERTURA</div>`
                  : people.map(
                      (p) => html`
                        <div class="day-person">
                          <div class="day-person-info">
                            <div class="day-person-name">${p}</div>
                            <div class="day-person-email">${data.employee_emails[p] || '—'}</div>
                          </div>
                          <span class="day-person-tipo">${data.employee_types[p]}</span>
                        </div>
                      `,
                    )}
              </div>
            </div>
          `;
        })}
      </div>

      ${Object.keys(offGroups).length > 0
        ? html`
            <div class="day-off-section">
              <h4 class="day-off-title">No trabajan hoy</h4>
              <div class="day-off-groups">
                ${Object.entries(offGroups).map(
                  ([status, names]) => html`
                    <div class="day-off-group">
                      <span class="day-off-label cell-${status.split(' ')[0]}">${abbreviate(status)}</span>
                      <span class="day-off-names">${names.join(', ')}</span>
                    </div>
                  `,
                )}
              </div>
            </div>
          `
        : nothing}
    `;
  }

  // ------------------------------------------------------------- tab "Horario"
  private _dayHeaderCell(data: ScheduleResult, d: string, colSpan = 1) {
    const isCyberDay = this._cyberDays.some((c) => c.fecha === d);
    const classes = [
      isWeekendIso(d) ? 'weekend-col' : '',
      data.holidays[d] ? 'holiday-col' : '',
      isCyberDay ? 'cyberday-col' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const title = data.holidays[d] ?? (isCyberDay ? this._cyberDays.find((c) => c.fecha === d)?.nombre ?? '' : '');
    return html`<th class=${classes} colspan=${colSpan} title=${title} style="white-space: pre-line"
      >${shortDate(d)}
${weekdayNameIso(d).slice(0, 3)}</th
    >`;
  }

  private _renderHorarioTab(data: ScheduleResult) {
    return html`
      <div class="weeks-wrap">
        ${data.weeks.map(
          (week) => html`
            <div class="week-block">
              <h3 class="week-title">${week.label}</h3>
              <div class="table-wrap week-table-wrap">
                <table class="schedule-table">
                  <thead>
                    <tr>
                      <th></th>
                      ${week.dates.map((d) => this._dayHeaderCell(data, d))}
                    </tr>
                  </thead>
                  <tbody>
                    ${data.employees.map(
                      (p) => html`
                        <tr>
                          <th>${p} (${data.employee_types[p]})</th>
                          ${week.dates.map((d) => {
                            const estado = data.grid[p]?.[d] ?? '';
                            const cls = `cell-${estado.split(' ')[0]} ${isWeekendIso(d) ? 'weekend-col' : ''}`;
                            return html`<td class=${cls} title=${estado}>${abbreviate(estado)}</td>`;
                          })}
                        </tr>
                      `,
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          `,
        )}
      </div>
    `;
  }

  // ------------------------------------------------------------- tab "Por turno"
  // Drag and drop (confirmado 2026-10-23): edición manual libre, sin
  // validar reglas de negocio (6 días seguidos, cero huecos, etc.) ni
  // dejar registro en ningún log — solo intercambia (swap) el nombre de
  // la celda arrastrada con el de la celda destino. Se puede soltar en
  // cualquier celda de la tabla (cualquier turno, cualquier día). Solo se
  // bloquea, con aviso, si el swap deja un turno sin cobertura, a alguien
  // con 2 turnos el mismo día, o pisa un descanso/vacaciones/feriado — ver
  // `_swapAssignments`.
  private _dragSource: CellPos | null = null;

  private _onNameDragStart(pos: CellPos) {
    return (e: DragEvent): void => {
      this._dragSource = pos;
      e.dataTransfer?.setData('text/plain', '');
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    };
  }

  private _onDragEnd = (): void => {
    this._dragSource = null;
    this._dragOverKey = null;
  };

  private _onCellDragOver = (e: DragEvent): void => {
    if (!this._dragSource) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  };

  /** Resalta la celda bajo el cursor mientras dura el arrastre (mejora de
   * UX confirmada 2026-10-23) — `dragenter`/`dragleave` dan la precisión
   * exacta de "entró"/"salió" de una celda (a diferencia de `dragover`,
   * que dispara decenas de veces por segundo sobre la misma celda). */
  private _onCellDragEnter(pos: CellPos) {
    return (e: DragEvent): void => {
      if (!this._dragSource) return;
      e.preventDefault();
      this._dragOverKey = posKey(pos);
    };
  }

  private _onCellDragLeave(pos: CellPos) {
    return (): void => {
      if (this._dragOverKey === posKey(pos)) this._dragOverKey = null;
    };
  }

  private _onCellDrop(pos: CellPos) {
    return (e: DragEvent): void => {
      e.preventDefault();
      const source = this._dragSource;
      this._dragSource = null;
      this._dragOverKey = null;
      if (!source) return;
      if (source.date === pos.date && source.shift === pos.shift && source.index === pos.index) return;
      this._swapAssignments(source, pos);
    };
  }

  private _getSlot(data: ScheduleResult, pos: CellPos): string {
    return data.turnos_por_dia[pos.date]?.[pos.shift]?.[pos.index] ?? '';
  }

  private _setSlot(data: ScheduleResult, pos: CellPos, value: string): void {
    const maxCap = Math.max(1, ...data.active_shifts.map((s) => data.capacity[s] ?? 1));
    const cap = data.capacity[pos.shift] ?? 1;
    const byDate = (data.turnos_por_dia[pos.date] ??= {});
    const list = (byDate[pos.shift] ??= []);
    if (cap === maxCap) {
      // Posición estable (sub-columna propia): un hueco se deja como ''
      // (se ve como "********" en la tabla), nunca se recorta el arreglo.
      list[pos.index] = value;
    } else {
      // Turno escaso fusionado en una sola celda: solo existe la
      // posición 0 (nunca hay sub-columnas reales que preservar).
      if (value === '') list.length = 0;
      else {
        list[0] = value;
        list.length = 1;
      }
    }
  }

  /** ¿`name` ya trabaja ese día en otro turno/posición? (excluye la propia
   * celda `exclude`, que es donde `name` está parado antes del swap). */
  private _worksAnotherShiftThatDay(data: ScheduleResult, date: string, exclude: CellPos, name: string): boolean {
    const shiftsThatDay = data.turnos_por_dia[date] ?? {};
    for (const [shift, people] of Object.entries(shiftsThatDay)) {
      for (let i = 0; i < people.length; i++) {
        if (shift === exclude.shift && i === exclude.index) continue;
        if (people[i] === name) return true;
      }
    }
    return false;
  }

  private _showDragWarning(message: string): void {
    this._dragWarning = message;
    clearTimeout(this._dragWarningTimer);
    this._dragWarningTimer = setTimeout(() => {
      this._dragWarning = null;
    }, 3000);
  }

  private _flash(keys: string[]): void {
    this._flashKeys = new Set(keys);
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => {
      this._flashKeys = new Set();
    }, 650);
  }

  /** Cuántas personas reales (sin huecos `''`) cubren `shift` ese `date`. */
  private _shiftCountThatDay(data: ScheduleResult, date: string, shift: string): number {
    return (data.turnos_por_dia[date]?.[shift] ?? []).filter(Boolean).length;
  }

  /** Frase del aviso si ese día `name` tiene un estado fijo en `grid`
   * (descanso, vacaciones o feriado); `null` si no tiene ninguno. */
  private _fixedStatusThatDay(data: ScheduleResult, date: string, name: string): string | null {
    return FIXED_STATUS_PHRASE[data.grid[name]?.[date] ?? ''] ?? null;
  }

  private _swapAssignments(a: CellPos, b: CellPos): void {
    if (!this._result) return;
    const data = this._result;
    const nameA = this._getSlot(data, a);
    const nameB = this._getSlot(data, b);
    if (!nameA) return; // no se arrastra una celda vacía

    // Validación (confirmada 2026-10-23): ningún turno puede quedar sin
    // asignación. Solo el lado `a` (de donde sale `nameA`) puede bajar a
    // 0 — `b` nunca puede, porque siempre recibe a `nameA`. Si `nameA`
    // era la única persona cubriendo ese turno ese día y nadie la
    // reemplaza (`nameB` vacío), se bloquea.
    if (nameB === '' && this._shiftCountThatDay(data, a.date, a.shift) <= 1) {
      this._showDragWarning(`No puedes dejar el turno ${a.shift} sin cobertura el ${a.date}.`);
      return;
    }

    // Validación (confirmada 2026-10-23): un swap entre días distintos no
    // puede dejar a nadie trabajando 2 turnos el mismo día. Un swap
    // dentro del mismo día nunca puede provocar esto (cada quien sigue
    // trabajando exactamente un turno ese día), así que solo hace falta
    // revisar cuando `a.date !== b.date`.
    if (a.date !== b.date) {
      if (this._worksAnotherShiftThatDay(data, b.date, b, nameA)) {
        this._showDragWarning(`${nameA} ya tiene un turno asignado el ${b.date}.`);
        return;
      }
      if (nameB && this._worksAnotherShiftThatDay(data, a.date, a, nameB)) {
        this._showDragWarning(`${nameB} ya tiene un turno asignado el ${a.date}.`);
        return;
      }
    }

    // Validación: un swap no puede pisar el descanso, las vacaciones o el
    // feriado de quien llega a ese día (si no, ese estado se perdía de
    // `grid` en silencio y "Descanso y vacaciones" quedaba mal).
    const statusA = this._fixedStatusThatDay(data, b.date, nameA);
    if (statusA) {
      this._showDragWarning(`${nameA} ${statusA} el ${b.date}.`);
      return;
    }
    const statusB = nameB ? this._fixedStatusThatDay(data, a.date, nameB) : null;
    if (statusB) {
      this._showDragWarning(`${nameB} ${statusB} el ${a.date}.`);
      return;
    }

    this._setSlot(data, a, nameB);
    this._setSlot(data, b, nameA);

    // Mantiene `grid` razonablemente al día para quien se movió, por si
    // se reactivan otras vistas que lean de ahí (Dashboard/Hoy) — esto es
    // una edición visual libre, no intenta recomputar el resto del mes.
    if (nameA) (data.grid[nameA] ??= {})[b.date] = b.shift;
    if (nameB) (data.grid[nameB] ??= {})[a.date] = a.shift;
    // Bug corregido (confirmado 2026-10-25): el día de ORIGEN de cada
    // quien quedaba con el turno viejo (nunca se limpiaba) cuando cruza
    // de día — se deja en SIN_ASIGNAR, no con un turno que ya no existe
    // en `turnos_por_dia`. Si el swap fue dentro del mismo día, ambas
    // fechas de origen ya quedaron bien arriba (son la misma fecha que
    // el destino de la otra persona), así que esto solo aplica cruzando
    // de día.
    if (a.date !== b.date) {
      if (nameA) (data.grid[nameA] ??= {})[a.date] = SIN_ASIGNAR;
      if (nameB) (data.grid[nameB] ??= {})[b.date] = SIN_ASIGNAR;
    }

    this._result = { ...data };
    this._flash([posKey(a), posKey(b)]);
  }

  /** Para la leyenda "Descanso y vacaciones" al costado de cada semana
   * (confirmado 2026-10-24, ajustado 2026-10-24): descanso y vacaciones
   * se calculan y se muestran SEPARADOS (nunca mezclados en la misma
   * fila) — `restGroups` sigue siendo 1 fila por día con quien descansa
   * ese día (sin tocar vacaciones); `vacationRows` es 1 fila por CADA
   * tramo contiguo de vacaciones de una persona dentro de esta semana
   * (no 1 fila por día): se recorre `week.dates` en orden buscando
   * corridas consecutivas con estado VACACIONES por persona, así que una
   * vacación de varias semanas queda automáticamente partida en un tramo
   * por semana — cada semana solo "ve" sus propias fechas. `hasVacation`
   * decide el texto de la cabecera ("Descanso" vs "Descanso y
   * vacaciones", ver _renderPorTurnoTab). */
  private _restGroupsForWeek(
    data: ScheduleResult,
    week: ScheduleResult['weeks'][number],
  ): {
    restGroups: { label: string; names: string[] }[];
    vacationRows: { label: string; name: string; days: number }[];
    hasVacation: boolean;
  } {
    const restGroups: { label: string; names: string[] }[] = [];
    for (const d of week.dates) {
      const names = data.employees.filter((p) => data.grid[p]?.[d] === DESCANSO);
      if (names.length === 0) continue;
      const day = d.split('-')[2];
      restGroups.push({ label: `${weekdayNameIso(d)} ${day}`, names });
    }

    const vacationRows: { label: string; name: string; days: number }[] = [];
    for (const p of data.employees) {
      let runStart: string | null = null;
      let runEnd: string | null = null;
      const flushRun = () => {
        if (runStart === null || runEnd === null) return;
        const startDay = runStart.split('-')[2];
        const endDay = runEnd.split('-')[2];
        const days = week.dates.indexOf(runEnd) - week.dates.indexOf(runStart) + 1;
        const label =
          runStart === runEnd
            ? `${weekdayNameIso(runStart)} ${startDay}`
            : `${weekdayNameIso(runStart)} ${startDay} - ${weekdayNameIso(runEnd)} ${endDay}`;
        vacationRows.push({ label, name: p, days });
        runStart = null;
        runEnd = null;
      };
      for (const d of week.dates) {
        if (data.grid[p]?.[d] === VACACIONES) {
          if (runStart === null) runStart = d;
          runEnd = d;
        } else {
          flushRun();
        }
      }
      flushRun();
    }

    return { restGroups, vacationRows, hasVacation: vacationRows.length > 0 };
  }

  private _renderPorTurnoTab(data: ScheduleResult) {
    const maxCap = Math.max(1, ...data.active_shifts.map((s) => data.capacity[s] ?? 1));
    const perEmployee = data.stats.per_employee;

    return html`
      ${this._dragWarning ? html`<div class="drag-warning">⚠ ${this._dragWarning}</div>` : nothing}
      <div class="weeks-wrap">
        ${data.weeks.map((week, weekIndex) => {
          const rest = this._restGroupsForWeek(data, week);
          return html`
            <div class="week-block">
              <div class="week-row">
                <div class="table-wrap week-table-wrap">
                  <table class="schedule-table turno-table">
                    <thead>
                      <tr>
                        <th>${week.label}</th>
                        ${week.dates.map((d) => this._dayHeaderCell(data, d, maxCap))}
                      </tr>
                    </thead>
                    <tbody>
                      ${data.active_shifts.map((s) => {
                        const cap = data.capacity[s] ?? 1;
                        return html`
                          <tr>
                            <th>${s}<br />
                              <span class="turno-hours">${SHIFT_HOURS[s] ?? ''}</span></th
                            >
                            ${week.dates.map((d) => {
                              const people = data.turnos_por_dia[d]?.[s] ?? [];
                              const isGap = people.length === 0;
                              const weekendCls = isWeekendIso(d) ? 'weekend-col' : '';
                              if (cap === maxCap) {
                                return Array.from({ length: cap }, (_, i) => {
                                  const name = people[i];
                                  const pos: CellPos = { date: d, shift: s, index: i };
                                  const key = posKey(pos);
                                  let cls = weekendCls;
                                  let text = '********';
                                  if (name) {
                                    cls += ` cell-${s}`;
                                    text = name;
                                  } else if (isGap) {
                                    cls += ' cell-gap';
                                    text = 'SIN COBERTURA';
                                  } else {
                                    cls += ' cell-empty';
                                  }
                                  if (this._dragOverKey === key) cls += ' drag-over';
                                  if (this._flashKeys.has(key)) cls += ' swap-flash';
                                  return html`<td
                                    class=${cls}
                                    draggable=${name ? 'true' : 'false'}
                                    @dragstart=${this._onNameDragStart(pos)}
                                    @dragend=${this._onDragEnd}
                                    @dragover=${this._onCellDragOver}
                                    @dragenter=${this._onCellDragEnter(pos)}
                                    @dragleave=${this._onCellDragLeave(pos)}
                                    @drop=${this._onCellDrop(pos)}
                                    >${text}</td
                                  >`;
                                });
                              }
                              const pos: CellPos = { date: d, shift: s, index: 0 };
                              const key = posKey(pos);
                              const singleName = people.length === 1 ? people[0]! : '';
                              let cls = weekendCls;
                              let text: string;
                              if (people.length > 0) {
                                cls += ` cell-${s}`;
                                text = people.join(', ');
                              } else {
                                cls += ' cell-gap';
                                text = 'SIN COBERTURA';
                              }
                              if (this._dragOverKey === key) cls += ' drag-over';
                              if (this._flashKeys.has(key)) cls += ' swap-flash';
                              return html`<td
                                class=${cls}
                                colspan=${maxCap}
                                draggable=${singleName ? 'true' : 'false'}
                                @dragstart=${this._onNameDragStart(pos)}
                                @dragend=${this._onDragEnd}
                                @dragover=${this._onCellDragOver}
                                @dragenter=${this._onCellDragEnter(pos)}
                                @dragleave=${this._onCellDragLeave(pos)}
                                @drop=${this._onCellDrop(pos)}
                                >${text}</td
                              >`;
                            })}
                          </tr>
                        `;
                      })}
                    </tbody>
                  </table>
                </div>

                <div class="table-wrap week-col-wrap">
                  <table class="schedule-table summary-table">
                    <thead>
                      <tr>
                        <th colspan="2">Turnos asignados</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${data.employees.map(
                        (p) => html`
                          <tr>
                            <td class="summary-name">${p}</td>
                            <td class="summary-count">${perEmployee[p]?.weekly_shifts[weekIndex] ?? 0}</td>
                          </tr>
                        `,
                      )}
                    </tbody>
                  </table>
                </div>

                <div class="table-wrap week-col-wrap">
                  <table class="schedule-table summary-table">
                    <thead>
                      <tr>
                        <th>${rest.hasVacation ? 'Descanso y vacaciones' : 'Descanso'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${rest.restGroups.map(
                        (g) => html`
                          <tr>
                            <td class="rest-row"><b>${g.label}</b>: ${g.names.join(', ')}</td>
                          </tr>
                        `,
                      )}
                      ${rest.hasVacation
                        ? html`
                            <tr class="rest-section-divider">
                              <td>Vacaciones</td>
                            </tr>
                            ${rest.vacationRows.map(
                              (v) => html`
                                <tr>
                                  <td class="rest-row">
                                    <b>${v.label}</b>: ${v.name} (vac. ${v.days} día${v.days === 1 ? '' : 's'})
                                  </td>
                                </tr>
                              `,
                            )}
                          `
                        : nothing}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          `;
        })}
      </div>
    `;
  }

  // ------------------------------------------------------------- tab "Dashboard"
  private _renderDashboardTab(data: ScheduleResult) {
    const stats = data.stats;
    if (!stats) return html`<p class="empty-state">Aún no hay horario generado.</p>`;
    const perEmployee = stats.per_employee;
    const perShift = stats.per_shift;
    const statusCols = [...data.active_shifts, DESCANSO, FERIADO, VACACIONES];

    return html`
      <div class="dashboard-section">
        <h3 class="dashboard-title">Turnos cubiertos por semana</h3>
        <div class="table-wrap">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>Colaborador</th>
                ${data.weeks.map((w, i) => html`<th title=${w.label}>Sem. ${i + 1}</th>`)}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              ${data.employees.map((p) => {
                const row = perEmployee[p];
                return html`
                  <tr>
                    <th>${p}</th>
                    ${(row?.weekly_shifts ?? []).map((n) => html`<td>${n}</td>`)}
                    <td class="dashboard-total">${row?.total_trabajado ?? 0}</td>
                  </tr>
                `;
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div class="dashboard-section">
        <h3 class="dashboard-title">Resumen del mes por colaborador</h3>
        <div class="table-wrap">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>Colaborador</th>
                ${statusCols.map((s) => html`<th>${abbreviate(s)}</th>`)}
                <th>Total trabajado</th>
              </tr>
            </thead>
            <tbody>
              ${data.employees.map((p) => {
                const row = perEmployee[p];
                return html`
                  <tr>
                    <th>${p}</th>
                    ${statusCols.map((s) => html`<td class="cell-${s.split(' ')[0]}">${row?.counts[s] ?? 0}</td>`)}
                    <td class="dashboard-total">${row?.total_trabajado ?? 0}</td>
                  </tr>
                `;
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div class="dashboard-section">
        <h3 class="dashboard-title">Personas por turno (total del mes)</h3>
        <div class="table-wrap">
          <table class="dashboard-table">
            <thead>
              <tr>
                <th>Turno</th>
                ${data.employees.map((p) => html`<th>${p}</th>`)}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              ${data.active_shifts.map((s) => {
                const row = perShift[s];
                return html`
                  <tr>
                    <th><span class="legend-swatch cell-${s}"></span> ${s}</th>
                    ${data.employees.map((p) => html`<td>${row?.by_employee[p] ?? 0}</td>`)}
                    <td class="dashboard-total">${row?.total ?? 0}</td>
                  </tr>
                `;
              })}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ------------------------------------------------------------- tab "Alertas"
  private _renderAlertasTab(data: ScheduleResult) {
    const recoByKey: Record<string, (typeof data.recommendations)[number]> = {};
    for (const r of data.recommendations ?? []) recoByKey[`${r.fecha}|${r.turno}`] = r;

    return html`
      <div class="alerts-list">
        ${data.alerts.length === 0
          ? html`<p class="success-state">✓ Todos los turnos quedaron cubiertos durante las 5 semanas.</p>`
          : data.alerts.map((a) => {
              const reco = recoByKey[`${a.fecha}|${a.turno}`];
              const motivoText = a.motivo.replace(/^Turno sin cobertura \(|\)$/g, '');
              return html`
                <div class="alert-block">
                  <div class="alert-item">
                    <div class="alert-date">${a.fecha} (${weekdayNameIso(a.fecha).slice(0, 3)})</div>
                    <div class="alert-body"><b>${a.turno}</b> sin cobertura — ${motivoText}</div>
                  </div>
                  ${reco
                    ? html`
                        <p class="alert-conflict">${reco.conflicto}</p>
                        <div class="reco-grid">${reco.recomendaciones.map((r) => this._renderRecoCard(r))}</div>
                      `
                    : nothing}
                </div>
              `;
            })}
        ${this._renderResolvedMoves(data)}
      </div>
    `;
  }

  private _renderResolvedMoves(data: ScheduleResult) {
    const moves = data.resolved_moves ?? [];
    if (moves.length === 0) return nothing;
    return html`
      <div class="resolved-section">
        <h4 class="resolved-title">Movimientos resueltos automáticamente (${moves.length})</h4>
        <div class="resolved-list">
          ${moves.map((m) => {
            const who = m.persona ?? 'Respaldo externo';
            const origen = m.turno_origen ? ` — prestado de ${m.turno_origen}` : '';
            return html`
              <div class="resolved-item">
                <span class="resolved-date">${m.fecha} (${(m.dia ?? '').slice(0, 3)})</span>
                <span class="resolved-text"><b>${who}</b> cubrió <b>${m.turno_cubierto}</b>${origen}</span>
              </div>
            `;
          })}
        </div>
      </div>
    `;
  }

  private _renderRecoCard(r: Recommendation) {
    return html`
      <div class="reco-card">
        <div class="reco-title">${r.titulo}</div>
        <p class="reco-desc">${r.descripcion}</p>
        <p class="reco-line reco-cost">⚠ ${r.costo}</p>
        <p class="reco-line reco-impact">✓ Impacto en semanas futuras: ${r.impacto_futuro}</p>
        <button class="btn btn-primary btn-sm" @click=${() => this.acceptRecommendation(r.accion)}>
          Aceptar esta recomendación
        </button>
      </div>
    `;
  }

  // ------------------------------------------------------------- leyenda
  private _renderLegend() {
    return html`
      <div class="legend">
        ${SHIFT_LEGEND.map(
          ([name, hours]) => html`
            <div class="legend-item">
              <span class="legend-swatch cell-${name.split(' ')[0]}"></span>
              <span>${name} · ${hours}</span>
            </div>
          `,
        )}
        <div class="legend-item">
          <span class="legend-swatch cell-gap"></span>
          <span>Sin cobertura (alerta)</span>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'horarios-fape': HorariosFape;
  }
}
