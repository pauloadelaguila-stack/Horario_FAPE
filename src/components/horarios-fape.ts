import { LitElement, html, nothing, svg } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { toJpeg } from 'html-to-image';
import { sharedStyles } from '../styles/shared-styles.js';
import type { Employee } from '../core/models.js';
import { DESCANSO, FERIADO, VACACIONES, SIN_ASIGNAR, MADRUGADA, INTERMEDIO, SHIFT_HOURS, isTurnoActiveAt, weekdayName } from '../core/models.js';
import { generateSchedule, nextMondayOnOrAfter, REST_ROTATION, activeShiftsAndCapacity } from '../core/engine.js';
import { buildRecommendations, autoResolveSaturdayGaps, applyRecommendation } from '../core/recommendations.js';
import { downloadWorkbook } from '../core/excel-export.js';
import type { HolidayInput, CyberDayInput, PreviousState, ScheduleResult, Recommendation, RecommendationAction, WeekBlock } from '../core/types.js';
import { SCHEDULE_GENERATED_EVENT, shiftActiveOn } from '../core/types.js';
import { LOGO_FP_DATA_URI, LOGO_FP_WIDTH, LOGO_FP_HEIGHT } from '../assets/logo-fp.js';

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

/** Ícono y clase del círculo de la columna "Turno" (vista moderna). Turno
 * desconocido: sin ícono. */
const TURNO_ICON: Record<string, { icon: string; cls: string }> = {
  Madrugada: { icon: 'moon', cls: 'turno-icon-madrugada' },
  Mañana: { icon: 'sunrise', cls: 'turno-icon-manana' },
  Intermedio: { icon: 'sun', cls: 'turno-icon-intermedio' },
  Tarde: { icon: 'moon', cls: 'turno-icon-tarde' },
};

function satCls(iso: string): string {
  return weekdayNameIso(iso) === 'Sábado' ? 'is-sat' : '';
}

function weekdayNameIso(iso: string): string {
  return weekdayName(new Date(`${iso}T00:00:00`));
}

function shortDate(iso: string): string {
  const parts = iso.split('-');
  return `${parts[2]}/${parts[1]}`;
}

/** Fin de semana VISUAL (confirmado 2026-11-16): solo Sábado y Domingo se
 * pintan distinto en la tabla y en los calendarios. No usar WEEKEND_DAYS
 * del motor aquí: ese incluye Viernes y es una regla de negocio. */
function isWeekendIso(iso: string): boolean {
  const name = weekdayNameIso(iso);
  return name === 'Sábado' || name === 'Domingo';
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

/** Duración mínima (ms) que se muestra el skeleton de "Generando…"
 * (reducido de 3000 a 1000 por pedido del usuario), aunque la generación
 * real termine antes. */
const MIN_PROCESSING_MS = 1000;

/** Anchos (px) deterministas de las píldoras del skeleton. */
const SKEL_WIDTHS = [48, 58, 44, 62, 52];

/** Ancho fijo (CSS px) para exportar la imagen, sea cual sea el ancho real
 * de la ventana de quien exporta (confirmado 2026-11-17): capturar al
 * ancho real de pantalla hacía que exportar desde un monitor ancho (2K/4K)
 * diera una tabla más estirada y, al verla después más chica, con menos
 * detalle. 1440px da margen de sobra sobre el ancho mínimo real de la
 * tabla (~1188-1264px con los turnos actuales) sin quedar apretada, y da
 * el mismo resultado sin importar el monitor — verificado idéntico a
 * 900px y a 1920px de ventana. Con pixelRatio 2 (ver _onDownloadImage) la
 * imagen final sale siempre en 2880px de ancho. */
const CAPTURE_WIDTH = 1440;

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
 *
 * Estado de la semana anterior (2026-11-14): el botón "▶ Generar Horario"
 * abre un modal (`_renderPrevStateModal`) donde se indica, por colaborador,
 * el último turno y el último día de descanso; al confirmar se guarda en
 * `_previousState` y se genera. SOLO el botón abre el modal: las
 * regeneraciones automáticas (cambio de equipo, vacaciones, feriados)
 * reutilizan el último estado capturado sin volver a preguntar. No
 * persiste (se pierde al recargar; el host puede sembrarlo con la
 * propiedad `previousState`).
 *
 * Vista de la tabla (2026-11-15): `table-style` / `tableStyle`
 * ('modern' default | 'original'), alternable desde Configuración > "Vista
 * de la tabla". La moderna ("Cabecera roja", colores corporativos) es SOLO
 * CSS (`.table-modern` en shared-styles.ts) sobre el mismo marcado; no
 * regenera el horario.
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

  /** Cómo terminó cada colaborador la semana anterior (turno y último
   * descanso). Se asigna por JS; el modal "Estado de la semana anterior"
   * también lo edita, pero sobre la copia interna `_previousState`. */
  @property({ attribute: false })
  previousState: PreviousState = {};

  /** Copia local editable de `previousState` (mismo patrón que `_cyberDays`). */
  @state()
  private _previousState: PreviousState = {};

  /** Vista de la tabla del horario (2026-11-15): 'modern' (colores
   * corporativos, default) u 'original'. Cualquier otro valor cae en
   * 'modern'. Cambiarla no regenera el horario. */
  @property({ attribute: 'table-style' })
  tableStyle: 'modern' | 'original' = 'modern';

  @state()
  private _tableStyle: 'modern' | 'original' = 'modern';

  @state()
  private _showPrevStateModal = false;

  /** Borrador del modal (se confirma recién al apretar "Generar horario"). */
  @state()
  private _prevStateDraft: PreviousState = {};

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
  private _liveClockInterval: ReturnType<typeof setInterval> | null = null;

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

  @state()
  private _showOnboardModal = false;

  @state()
  private _onboardEmployee = '';

  @state()
  private _onboardDesde = '';

  @state()
  private _onboardHasta = '';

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

  /** Celdas "SIN COBERTURA" cubiertas manualmente con un colaborador elegido
   * a mano (confirmado 2026-11-19) — override explícito de las validaciones
   * normales del drag-and-drop, para casos excepcionales. Clave = `posKey`. */
  @state()
  private _manualAssignedKeys: Set<string> = new Set();
  /** Celdas "SIN COBERTURA" marcadas como cubiertas SIN asignar a nadie en el
   * sistema (cobertura externa) — se muestran como "********" en vez de la
   * alerta roja, con un punto discreto (`.manual-dot`) para no perder el
   * rastro de que hubo un hueco real ahí. Clave = `posKey`. */
  @state()
  private _manualCoveredKeys: Set<string> = new Set();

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

  // ------------------------------------------------- modal Cubrir turno excepcional
  @state()
  private _showCoverageModal = false;
  private _coverageTarget: CellPos | null = null;
  @state()
  private _coverageEmployee = '';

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

  // ---------------------------------------------- botonera (2026-11-15)
  // Barra de una fila: fecha + "Generar horario" a la izquierda, y dos
  // botones-menú (Configuración, Exportar) a la derecha. `_openMenu` dice
  // cuál desplegable está abierto; cierra con clic fuera (pointerdown en
  // `document`, usando composedPath por el Shadow DOM), Escape o al elegir
  // un ítem.
  @state()
  private _openMenu: 'config' | 'export' | null = null;

  /** Índices de semana con el "Resumen de la semana" desplegado (vacío al
   * inicio; se conserva al regenerar). Siempre se reasigna un Set nuevo. */
  @state()
  private _openSummaries: Set<number> = new Set();

  private _onDocPointerDown = (e: PointerEvent): void => {
    if (!this._openMenu) return;
    const inside = e
      .composedPath()
      .some((n) => n instanceof Element && n.classList.contains('toolbar-menu-wrap'));
    if (!inside) this._openMenu = null;
  };

  /** Íconos SVG inline (18x18, trazo simple) de la botonera. */
  private _icon(name: string, size = 18) {
    const paths: Record<string, unknown> = {
      play: svg`<polygon points="6 4 20 12 6 20 6 4"></polygon>`,
      calendar: svg`<rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>`,
      sun: svg`<circle cx="12" cy="12" r="4"></circle><line x1="12" y1="2" x2="12" y2="4"></line><line x1="12" y1="20" x2="12" y2="22"></line><line x1="4.9" y1="4.9" x2="6.3" y2="6.3"></line><line x1="17.7" y1="17.7" x2="19.1" y2="19.1"></line><line x1="2" y1="12" x2="4" y2="12"></line><line x1="20" y1="12" x2="22" y2="12"></line><line x1="4.9" y1="19.1" x2="6.3" y2="17.7"></line><line x1="17.7" y1="6.3" x2="19.1" y2="4.9"></line>`,
      users: svg`<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>`,
      settings: svg`<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>`,
      download: svg`<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>`,
      sheet: svg`<rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="3" y1="15" x2="21" y2="15"></line><line x1="9" y1="3" x2="9" y2="21"></line>`,
      image: svg`<rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline>`,
      list: svg`<line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line>`,
      table: svg`<rect x="3" y="4" width="18" height="16" rx="2"></rect><line x1="3" y1="10" x2="21" y2="10"></line><line x1="9" y1="10" x2="9" y2="20"></line><line x1="15" y1="10" x2="15" y2="20"></line>`,
      'user-plus': svg`<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><line x1="19" y1="8" x2="19" y2="14"></line><line x1="16" y1="11" x2="22" y2="11"></line>`,
      'chevron-down': svg`<polyline points="6 9 12 15 18 9"></polyline>`,
      'calendar-days': svg`<rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line><line x1="8" y1="14" x2="8.01" y2="14"></line><line x1="12" y1="14" x2="12.01" y2="14"></line><line x1="16" y1="14" x2="16.01" y2="14"></line><line x1="8" y1="18" x2="8.01" y2="18"></line><line x1="12" y1="18" x2="12.01" y2="18"></line>`,
      'alert-triangle': svg`<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line>`,
      moon: svg`<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>`,
      sunrise: svg`<path d="M17 18a5 5 0 0 0-10 0"></path><line x1="12" y1="2" x2="12" y2="9"></line><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"></line><line x1="1" y1="18" x2="3" y2="18"></line><line x1="21" y1="18" x2="23" y2="18"></line><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"></line><line x1="23" y1="22" x2="1" y2="22"></line><polyline points="8 6 12 2 16 6"></polyline>`,
    };
    return html`<svg
      width=${size}
      height=${size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      >${paths[name]}</svg
    >`;
  }

  private _menuItems(which: 'config' | 'export'): HTMLButtonElement[] {
    const wrap = this.renderRoot.querySelector(`.toolbar-menu-wrap[data-menu="${which}"]`);
    return Array.from(wrap?.querySelectorAll<HTMLButtonElement>('.toolbar-menu-item:not(:disabled)') ?? []);
  }

  private _focusMenuItem(which: 'config' | 'export'): void {
    void this.updateComplete.then(() => this._menuItems(which)[0]?.focus());
  }

  private _toggleMenu(which: 'config' | 'export', e: Event): void {
    const opening = this._openMenu !== which;
    this._openMenu = opening ? which : null;
    // detail === 0 => clic generado por teclado (Enter/Espacio)
    if (opening && (e as MouseEvent).detail === 0) this._focusMenuItem(which);
  }

  private _onMenuBtnKeydown(which: 'config' | 'export', e: KeyboardEvent): void {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this._openMenu = which;
      this._focusMenuItem(which);
    }
  }

  private _onMenuKeydown(which: 'config' | 'export', e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      if (!this._openMenu) return;
      e.preventDefault();
      this._openMenu = null;
      this.renderRoot
        .querySelector<HTMLButtonElement>(`.toolbar-menu-wrap[data-menu="${which}"] .toolbar-menu-btn`)
        ?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = this._menuItems(which);
    const active = (this.renderRoot as ShadowRoot).activeElement as HTMLButtonElement | null;
    const i = active ? items.indexOf(active) : -1;
    if (i < 0) return; // el foco está en el botón-menú: lo maneja _onMenuBtnKeydown
    e.preventDefault();
    const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i === 0 ? items.length - 1 : i - 1);
    items[next]?.focus();
  }

  private _menuAction(handler: () => void): void {
    this._openMenu = null;
    handler();
  }

  connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('pointerdown', this._onDocPointerDown);
    this._startDateInput = this.startDate ?? toIsoDate(nextMondayOnOrAfter(new Date()));
    this._cyberDays = this.cyberDays;
    this._team = this.team;
    this._previousState = this.previousState;
    this._tableStyle = this.tableStyle === 'original' ? 'original' : 'modern';
    this._liveClockInterval = setInterval(() => this.requestUpdate(), 30_000);
  }

  /** Alterna vista moderna/original de la tabla (no regenera el horario). */
  private _toggleTableStyle(): void {
    this._tableStyle = this._tableStyle === 'modern' ? 'original' : 'modern';
  }

  disconnectedCallback(): void {
    document.removeEventListener('pointerdown', this._onDocPointerDown);
    if (this._liveClockInterval) {
      clearInterval(this._liveClockInterval);
      this._liveClockInterval = null;
    }
    super.disconnectedCallback();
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
    if (changed.has('previousState')) {
      this._previousState = this.previousState;
    }
    if (changed.has('tableStyle')) {
      this._tableStyle = this.tableStyle === 'original' ? 'original' : 'modern';
    }
    if (
      changed.has('team') ||
      changed.has('holidays') ||
      changed.has('startDate') ||
      changed.has('_team') ||
      changed.has('previousState')
    ) {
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
    this._manualAssignedKeys = new Set();
    this._manualCoveredKeys = new Set();
    const startedAt = Date.now();

    const holidaysMap = Object.fromEntries(this.holidays.map((h) => [h.fecha, h.nombre]));
    // `new Date('2026-11-02')` (sin hora) se parsea como medianoche UTC, no
    // local — en timezones detrás de UTC (ej. Perú, UTC-5) eso retrocede un
    // día. Forzamos medianoche LOCAL agregando la hora explícita (mismo
    // patrón que recommendations.ts).
    const start = this.startDate ? new Date(`${this.startDate}T00:00:00`) : nextMondayOnOrAfter(new Date());

    try {
      for (const event of generateSchedule(start, this._team, holidaysMap, undefined, this._previousState)) {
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
      // El skeleton de carga debe verse al menos MIN_PROCESSING_MS — la
      // generación en sí es casi instantánea (no hay red de por medio),
      // así que sin este mínimo el skeleton parpadearía y sería ilegible.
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

  /** Descarga la tabla activa como imagen JPG con `html-to-image`. Para
   * capturar el contenido completo (no solo lo visible sin scrollear), se
   * agrega momentáneamente la clase `.capturing` (ver shared-styles.ts,
   * pone `overflow: visible` mientras dura la captura) y se mide el
   * tamaño real ya expandido antes de llamar a `toPng`. Además se fija el
   * ancho a `CAPTURE_WIDTH` (ver constante arriba) para que la imagen no
   * dependa del ancho de ventana de quien exporta. */
  private _onDownloadImage = async (): Promise<void> => {
    if (!this._result) return;
    const node = this.shadowRoot?.querySelector('.tab-panel.active') as HTMLElement | null;
    const root = this.shadowRoot?.querySelector('.app') as HTMLElement | null;
    if (!node || !root) return;

    root.classList.add('capturing');
    const prevWidth = node.style.width;
    node.style.width = `${CAPTURE_WIDTH}px`;
    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const width = node.scrollWidth;
      const height = node.scrollHeight;
      const dataUrl = await toJpeg(node, { backgroundColor: '#ffffff', width, height, pixelRatio: 2, quality: 0.95 });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `Horario_TI_${this._result.start_date}.jpg`;
      a.click();
    } finally {
      node.style.width = prevWidth;
      root.classList.remove('capturing');
    }
  };

  private _onStartDateInputChange = (e: Event): void => {
    this._startDateInput = (e.target as HTMLInputElement).value;
  };

  /** Abre el modal de estado anterior con un borrador sembrado desde
   * `_previousState` (una entrada por colaborador disponible). */
  private _onGenerateClick = (): void => {
    const draft: PreviousState = {};
    for (const e of this._team) {
      if (!e.disponible) continue;
      draft[e.nombre] = { ...(this._previousState[e.nombre] ?? {}) };
    }
    this._prevStateDraft = draft;
    this._showPrevStateModal = true;
  };

  private _closePrevStateModal = (): void => {
    this._showPrevStateModal = false;
  };

  private _availableNames(): string[] {
    return this._team.filter((e) => e.disponible).map((e) => e.nombre);
  }

  private _prevActiveShifts(): string[] {
    return activeShiftsAndCapacity(this._availableNames().length)[0] as string[];
  }

  private _onPrevTurnoChange(nombre: string, value: string): void {
    const cur = { ...(this._prevStateDraft[nombre] ?? {}) };
    cur.turno = value;
    if (value === MADRUGADA) cur.descanso = 'Domingo';
    else if (value === INTERMEDIO) cur.descanso = 'Viernes';
    this._prevStateDraft = { ...this._prevStateDraft, [nombre]: cur };
  }

  private _onPrevDescansoChange(nombre: string, value: string): void {
    const cur = { ...(this._prevStateDraft[nombre] ?? {}), descanso: value };
    this._prevStateDraft = { ...this._prevStateDraft, [nombre]: cur };
  }

  /** Llena el borrador con la última semana del horario actual. */
  private _fillPrevFromCurrent = (): void => {
    const r = this._result;
    if (!r) return;
    const active = this._prevActiveShifts();
    const draft: PreviousState = { ...this._prevStateDraft };
    for (const nombre of this._availableNames()) {
      const shifts = r.shift_by_week?.[nombre];
      const rests = r.rest_days_by_week?.[nombre];
      const turnoRaw = (shifts && shifts.length ? shifts[shifts.length - 1] : '') ?? '';
      const descRaw = (rests && rests.length ? rests[rests.length - 1] : '') ?? '';
      const turno = turnoRaw !== SIN_ASIGNAR && active.includes(turnoRaw) ? turnoRaw : '';
      draft[nombre] = { turno, descanso: descRaw || '' };
    }
    this._prevStateDraft = draft;
  };

  private _confirmPrevState = (): void => {
    const clean: PreviousState = {};
    for (const [nombre, v] of Object.entries(this._prevStateDraft)) {
      const entry: { turno?: string; descanso?: string } = {};
      if (v.turno) entry.turno = v.turno;
      if (v.descanso) entry.descanso = v.descanso;
      if (entry.turno || entry.descanso) clean[nombre] = entry;
    }
    this._previousState = clean;
    this._showPrevStateModal = false;
    this._runGenerate();
  };

  private _renderPrevStateModal() {
    const shifts = this._prevActiveShifts();
    const names = this._availableNames();
    return html`
      <div class="modal-overlay" @click=${this._closePrevStateModal}>
        <div class="modal" @click=${this._stopPropagation}>
          <div class="modal-header">
            <h3>Estado de la semana anterior</h3>
            <button class="modal-close" @click=${this._closePrevStateModal} aria-label="Cerrar">✕</button>
          </div>
          <p class="hint">
            Indica cómo terminó cada colaborador la semana anterior. El nuevo horario continúa desde ahí: el
            turno avanza al siguiente y el descanso se asigna según el turno de cada semana. Lo que dejes en
            “Sin dato” lo decide el generador.
          </p>
          <div class="prev-state-grid">
            <div class="prev-state-head">
              <span>Colaborador</span><span>Último turno</span><span>Último descanso</span>
            </div>
            ${names.map((nombre) => {
              const cur = this._prevStateDraft[nombre] ?? {};
              const turno = cur.turno ?? '';
              const isMad = turno === MADRUGADA;
              const isInter = turno === INTERMEDIO;
              const descanso = isMad ? 'Domingo' : isInter ? 'Viernes' : (cur.descanso ?? '');
              return html`
                <div class="prev-state-row">
                  <span class="prev-state-name">${nombre}</span>
                  <select
                    aria-label="Último turno de ${nombre}"
                    @change=${(e: Event) => this._onPrevTurnoChange(nombre, (e.target as HTMLSelectElement).value)}
                  >
                    <option value="" .selected=${turno === ''}>Sin dato</option>
                    ${shifts.map((s) => html`<option value=${s} .selected=${turno === s}>${s}</option>`)}
                  </select>
                  <select
                    aria-label="Último descanso de ${nombre}"
                    ?disabled=${isMad || isInter}
                    @change=${(e: Event) => this._onPrevDescansoChange(nombre, (e.target as HTMLSelectElement).value)}
                  >
                    <option value="" .selected=${descanso === ''}>Sin dato</option>
                    ${REST_ROTATION.map((d) => html`<option value=${d} .selected=${descanso === d}>${d}</option>`)}
                  </select>
                </div>
              `;
            })}
          </div>
          <div class="modal-actions">
            <button class="btn btn-ghost" @click=${this._closePrevStateModal}>Cancelar</button>
            <button class="btn btn-ghost" ?disabled=${!this._result} @click=${this._fillPrevFromCurrent}>
              Usar última semana del horario actual
            </button>
            <button class="btn btn-primary" @click=${this._confirmPrevState}>▶ Generar horario</button>
          </div>
        </div>
      </div>
    `;
  }

  private _runGenerate(): void {
    const next = this._startDateInput || undefined;
    if (next === this.startDate) {
      // El valor no cambió (p.ej. el usuario solo quiere re-generar tal
      // cual quedó) -> asignar la propiedad no dispara willUpdate, así
      // que se regenera a mano.
      void this.generate();
    } else {
      this.startDate = next; // dispara willUpdate -> generate()
    }
  }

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

  // --------------------------------------------------------- modal Nuevo ingreso
  private _ddmm(iso: string): string {
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  }

  /** Amplía [inicio, fin] a semanas completas (lunes..domingo), en ISO. */
  private _expandToWeeks(inicio: string, fin: string): [string, string] {
    const a = new Date(`${inicio}T00:00:00`);
    a.setDate(a.getDate() - ((a.getDay() + 6) % 7));
    const b = new Date(`${fin}T00:00:00`);
    b.setDate(b.getDate() + ((7 - b.getDay()) % 7));
    return [toIsoDate(a), toIsoDate(b)];
  }

  /** Nombre de OTRA persona cuyo nuevo ingreso (a semanas completas) se
   * cruza con el rango dado (a semanas completas), o null. */
  private _onboardConflict(nombre: string, inicio: string, fin: string): string | null {
    const [ni, nf] = this._expandToWeeks(inicio, fin);
    for (const e of this._team) {
      if (e.nombre === nombre || !e.nuevo_ingreso) continue;
      const [ei, ef] = this._expandToWeeks(e.nuevo_ingreso.inicio, e.nuevo_ingreso.fin);
      if (ni <= ef && ei <= nf) return e.nombre;
    }
    return null;
  }

  private _loadOnboardRange(nombre: string): void {
    const ni = this._team.find((e) => e.nombre === nombre)?.nuevo_ingreso;
    this._onboardDesde = ni?.inicio ?? '';
    this._onboardHasta = ni?.fin ?? '';
    this._calendarAnchor = null;
  }

  /** Persona en curva de aprendizaje (nuevo ingreso) cuya semana de Intermedio
   * incluye esta semana — misma fórmula de overlap que usa el motor
   * (`engine.ts`): no es un chequeo día a día, es toda la semana si el rango
   * la toca. A lo sumo una persona a la vez (regla del negocio). */
  private _onboardingEmployeeForWeek(week: WeekBlock): Employee | null {
    if (week.dates.length < 6) return null;
    const isoMon = week.dates[0]!;
    const isoSat = week.dates[5]!;
    return (
      this._team.find((e) => e.nuevo_ingreso && e.nuevo_ingreso.inicio <= isoSat && e.nuevo_ingreso.fin >= isoMon) ??
      null
    );
  }

  /** Cuántas personas tienen un rango de nuevo ingreso registrado ahora mismo. */
  private _onboardCount(): number {
    return this._team.filter((e) => e.nuevo_ingreso).length;
  }

  private _openOnboardModal = (): void => {
    if (!this._result) return;
    this._onboardEmployee = this._team.find((e) => e.disponible === true)?.nombre ?? '';
    this._loadOnboardRange(this._onboardEmployee);
    this._showOnboardModal = true;
  };

  private _closeOnboardModal = (): void => {
    this._showOnboardModal = false;
    this._calendarAnchor = null;
  };

  private _onOnboardEmployeeChange = (e: Event): void => {
    this._onboardEmployee = (e.target as HTMLSelectElement).value;
    this._loadOnboardRange(this._onboardEmployee);
  };

  private _onOnboardDesdeInput = (e: Event): void => {
    const value = (e.target as HTMLInputElement).value;
    this._onboardDesde = value;
    if (this._onboardHasta && this._onboardHasta < value) this._onboardHasta = '';
    this._calendarAnchor = null;
  };

  private _onOnboardHastaInput = (e: Event): void => {
    const value = (e.target as HTMLInputElement).value;
    if (!this._onboardDesde || value < this._onboardDesde) {
      this._showCalendarWarning('La fecha "hasta" no puede ser anterior a "desde".');
      return;
    }
    this._onboardHasta = value;
    this._calendarAnchor = null;
    this._flashCalendarDays(this._dateRangeInclusive(this._onboardDesde, value));
  };

  private _onOnboardDayClick = (fecha: string): void => {
    if (this._calendarAnchor === null || this._onboardHasta) {
      this._onboardDesde = fecha;
      this._onboardHasta = '';
      this._calendarAnchor = fecha;
      return;
    }
    const [from, to] = this._calendarAnchor <= fecha ? [this._calendarAnchor, fecha] : [fecha, this._calendarAnchor];
    this._onboardDesde = from;
    this._onboardHasta = to;
    this._calendarAnchor = null;
    this._flashCalendarDays(this._dateRangeInclusive(from, to));
  };

  private _saveOnboardModal = (): void => {
    if (!this._onboardEmployee || !this._onboardDesde) return;
    const nombre = this._onboardEmployee;
    const inicio = this._onboardDesde;
    const fin = this._onboardHasta || this._onboardDesde;
    if (this._team.filter((e) => e.disponible === true).length <= 5) {
      this._showCalendarWarning('El turno Intermedio solo existe con 6 o más colaboradores disponibles.');
      return;
    }
    const other = this._onboardConflict(nombre, inicio, fin);
    if (other) {
      this._showCalendarWarning(`${other} ya tiene un nuevo ingreso en esas semanas; solo puede haber uno a la vez.`);
      return;
    }
    this._team = this._team.map((e) => (e.nombre === nombre ? { ...e, nuevo_ingreso: { inicio, fin } } : e));
    this._showOnboardModal = false;
    this._calendarAnchor = null;
  };

  private _removeOnboard = (nombre: string): void => {
    this._team = this._team.map((e) => (e.nombre === nombre ? { ...e, nuevo_ingreso: null } : e));
  };

  // ------------------------------------------------- modal Cubrir turno excepcional
  private _openCoverageModal(pos: CellPos): void {
    if (!this._result) return;
    const data = this._result;
    const candidates = this._team.filter(
      (e) => e.disponible === true && !this._worksAnotherShiftThatDay(data, pos.date, pos, e.nombre),
    );
    const free = candidates.find((e) => !this._fixedStatusThatDay(data, pos.date, e.nombre));
    this._coverageTarget = pos;
    this._coverageEmployee = (free ?? candidates[0])?.nombre ?? '';
    this._calendarWarning = null;
    this._showCoverageModal = true;
  }

  private _closeCoverageModal = (): void => {
    this._showCoverageModal = false;
    this._coverageTarget = null;
  };

  private _onCoverageEmployeeChange = (e: Event): void => {
    this._coverageEmployee = (e.target as HTMLSelectElement).value;
  };

  private _confirmCoverageAssign = (): void => {
    if (!this._result || !this._coverageTarget) return;
    const data = this._result;
    const pos = this._coverageTarget;
    const name = this._coverageEmployee;
    if (!name) {
      this._calendarWarning = 'Elegí un colaborador.';
      return;
    }
    if (this._worksAnotherShiftThatDay(data, pos.date, pos, name)) {
      this._calendarWarning = `${name} ya tiene un turno asignado el ${pos.date}.`;
      return;
    }
    this._setSlot(data, pos, name);
    (data.grid[name] ??= {})[pos.date] = pos.shift;
    const key = posKey(pos);
    this._manualAssignedKeys = new Set(this._manualAssignedKeys).add(key);
    if (this._manualCoveredKeys.has(key)) {
      const next = new Set(this._manualCoveredKeys);
      next.delete(key);
      this._manualCoveredKeys = next;
    }
    this._result = { ...data };
    this._flash([key]);
    this._calendarWarning = null;
    this._showCoverageModal = false;
    this._coverageTarget = null;
  };

  private _toggleGapCovered = (): void => {
    if (!this._coverageTarget) return;
    const key = posKey(this._coverageTarget);
    const next = new Set(this._manualCoveredKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this._manualCoveredKeys = next;
    this._showCoverageModal = false;
    this._coverageTarget = null;
  };

  private _removeAssignment = (): void => {
    if (!this._result || !this._coverageTarget) return;
    const data = this._result;
    const pos = this._coverageTarget;
    const name = this._getSlot(data, pos);
    if (!name) return;
    this._setSlot(data, pos, '');
    (data.grid[name] ??= {})[pos.date] = DESCANSO;
    const key = posKey(pos);
    if (this._manualAssignedKeys.has(key)) {
      const next = new Set(this._manualAssignedKeys);
      next.delete(key);
      this._manualAssignedKeys = next;
    }
    this._result = { ...data };
    this._flash([key]);
    this._showCoverageModal = false;
    this._coverageTarget = null;
  };

  private _removeAssignmentOnly = (): void => {
    if (!this._result || !this._coverageTarget) return;
    const data = this._result;
    const pos = this._coverageTarget;
    const name = this._getSlot(data, pos);
    if (!name) return;
    this._setSlot(data, pos, '');
    (data.grid[name] ??= {})[pos.date] = SIN_ASIGNAR;
    const key = posKey(pos);
    if (this._manualAssignedKeys.has(key)) {
      const next = new Set(this._manualAssignedKeys);
      next.delete(key);
      this._manualAssignedKeys = next;
    }
    this._result = { ...data };
    this._flash([key]);
    this._showCoverageModal = false;
    this._coverageTarget = null;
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
    const running = this._status === 'running';
    const onboardCount = this._onboardCount();
    return html`
      <div class="app ${this._tableStyle === 'modern' ? 'ui-modern' : ''}">
        <header class="topbar">
          <div class="brand">
            <img
              class="brand-logo"
              src=${LOGO_FP_DATA_URI}
              width=${LOGO_FP_WIDTH}
              height=${LOGO_FP_HEIGHT}
              alt="Farmacias Peruanas"
            />
            <span class="brand-divider" aria-hidden="true"></span>
            <div>
              <h1>Generador de Horarios</h1>
              <p>Equipo de TI · ciclos de 7 días · 5 semanas por horario</p>
            </div>
          </div>
        </header>

        <main class="layout">
          <section class="panel results-panel">
            <div class="gen-controls">
              <div class="toolbar-main">
                <span class="date-icon" aria-hidden="true">${this._icon('calendar', 18)}</span>
                <div class="field">
                  <label for="startDateInput">Inicio del horario</label>
                  <input
                    type="date"
                    id="startDateInput"
                    title="Por defecto: el lunes más cercano a hoy."
                    .value=${this._startDateInput}
                    @change=${this._onStartDateInputChange}
                  />
                </div>
                <button class="btn toolbar-btn btn-generate ${running ? 'is-loading' : ''}" ?disabled=${running} aria-busy=${running ? 'true' : 'false'} @click=${this._onGenerateClick}>
                  ${running ? html`<span class="btn-spinner" aria-hidden="true"></span>` : this._icon('play')}
                  <span>${running ? 'Generando…' : 'Generar horario'}</span>
                </button>
              </div>
            </div>

            <div class="tab-panel active ${this._tableStyle === 'modern' ? 'table-modern' : ''}">
              ${this._status === 'running'
                ? this._renderSkeleton()
                : this._result
                  ? this._renderPorTurnoTab(this._result)
                  : html`<p class="empty-state">Aún no hay horario generado.</p>`}
            </div>

            ${this._renderLegend()}
          </section>
        </main>

        <div class="floating-actions" role="group" aria-label="Configuración y exportación">
          <div class="toolbar-menu-wrap floating-menu-wrap" data-menu="config" @keydown=${(e: KeyboardEvent) => this._onMenuKeydown('config', e)}>
            <button
              class="btn toolbar-btn toolbar-menu-btn ${this._openMenu === 'config' ? 'open' : ''}"
              aria-haspopup="menu"
              aria-expanded=${this._openMenu === 'config' ? 'true' : 'false'}
              aria-label="Configuración"
              title="Configuración"
              @click=${(e: Event) => this._toggleMenu('config', e)}
              @keydown=${(e: KeyboardEvent) => this._onMenuBtnKeydown('config', e)}
            >
              ${this._icon('settings', 22)}
            </button>
            ${this._openMenu === 'config'
              ? html`
                  <div class="toolbar-menu" role="menu">
                    <button class="toolbar-menu-item" role="menuitem" ?disabled=${!this._result} @click=${() => this._menuAction(() => this._openCyberModal())}>
                      ${this._icon('calendar')}
                      <span><span class="toolbar-menu-title">CyberDays</span><span class="toolbar-menu-desc">Marcar días promocionales</span></span>
                    </button>
                    <button class="toolbar-menu-item" role="menuitem" ?disabled=${!this._result} @click=${() => this._menuAction(() => this._openVacationModal())}>
                      ${this._icon('sun')}
                      <span><span class="toolbar-menu-title">Vacaciones</span><span class="toolbar-menu-desc">Registrar vacaciones por colaborador</span></span>
                    </button>
                    <button class="toolbar-menu-item ${onboardCount > 0 ? 'has-badge' : ''}" role="menuitem" ?disabled=${!this._result} @click=${() => this._menuAction(() => this._openOnboardModal())}>
                      ${this._icon('user-plus')}
                      <span><span class="toolbar-menu-title">Nuevo ingreso</span><span class="toolbar-menu-desc">Solo Intermedio durante un rango</span></span>
                      ${onboardCount > 0 ? html`<span class="toolbar-menu-badge">${onboardCount}</span>` : nothing}
                    </button>
                    <button class="toolbar-menu-item" role="menuitem" ?disabled=${!this._result} @click=${() => this._menuAction(() => this._toggleAllSummaries())}>
                      ${this._icon('list')}
                      <span><span class="toolbar-menu-title">Resúmenes semanales</span><span class="toolbar-menu-desc">Mostrar u ocultar en todas las semanas</span></span>
                    </button>
                    <button class="toolbar-menu-item" role="menuitem" @click=${() => this._menuAction(() => this._toggleTableStyle())}>
                      ${this._icon('table')}
                      <span><span class="toolbar-menu-title">Vista de la tabla</span><span class="toolbar-menu-desc">${this._tableStyle === 'modern' ? 'Cambiar a la vista original' : 'Cambiar a la vista moderna'}</span></span>
                    </button>
                    ${this.allowTeamEditing
                      ? html`
                          <div class="toolbar-menu-sep" role="separator"></div>
                          <div class="toolbar-menu-label">Desarrollo</div>
                          <button class="toolbar-menu-item" role="menuitem" @click=${() => this._menuAction(() => this._openTeamModal())}>
                            ${this._icon('users')}
                            <span><span class="toolbar-menu-title">Equipo</span><span class="toolbar-menu-desc">Agregar o quitar colaboradores</span></span>
                          </button>
                        `
                      : nothing}
                  </div>
                `
              : nothing}
          </div>
          <div class="toolbar-menu-wrap floating-menu-wrap" data-menu="export" @keydown=${(e: KeyboardEvent) => this._onMenuKeydown('export', e)}>
            <button
              class="btn toolbar-btn toolbar-menu-btn ${this._openMenu === 'export' ? 'open' : ''}"
              aria-haspopup="menu"
              aria-expanded=${this._openMenu === 'export' ? 'true' : 'false'}
              aria-label="Exportar"
              title="Exportar"
              ?disabled=${!this._result || running}
              @click=${(e: Event) => this._toggleMenu('export', e)}
              @keydown=${(e: KeyboardEvent) => this._onMenuBtnKeydown('export', e)}
            >
              ${this._icon('download', 22)}
            </button>
            ${this._openMenu === 'export'
              ? html`
                  <div class="toolbar-menu" role="menu">
                    <button class="toolbar-menu-item" role="menuitem" @click=${() => this._menuAction(() => this._onExport())}>
                      ${this._icon('sheet')}
                      <span><span class="toolbar-menu-title">Excel (.xlsx)</span><span class="toolbar-menu-desc">Libro con todas las hojas</span></span>
                    </button>
                    <button class="toolbar-menu-item" role="menuitem" @click=${() => this._menuAction(() => this._onDownloadImage())}>
                      ${this._icon('image')}
                      <span><span class="toolbar-menu-title">Imagen (.jpg)</span><span class="toolbar-menu-desc">Captura del horario en pantalla</span></span>
                    </button>
                  </div>
                `
              : nothing}
          </div>
        </div>
      </div>

      <!-- Los modales viven fuera de ".app": esta capa (display: contents)
           solo existe para que también reciban el tema ".ui-modern". -->
      <div class="modal-layer ${this._tableStyle === 'modern' ? 'ui-modern' : ''}">
        ${this._showCyberModal && this._result ? this._renderCyberModal(this._result) : nothing}
        ${this._showVacationModal && this._result ? this._renderVacationModal(this._result) : nothing}
        ${this._showOnboardModal && this._result ? this._renderOnboardModal(this._result) : nothing}
        ${this._showTeamModal ? this._renderTeamModal() : nothing}
        ${this._showPrevStateModal ? this._renderPrevStateModal() : nothing}
        ${this._showCoverageModal && this._result ? this._renderCoverageModal(this._result) : nothing}
      </div>
    `;
  }

  /** Forma del skeleton de carga: semanas, turnos y capacidades que tendrá
   * el horario real (mismo cálculo que el motor, sin correrlo). */
  private _skeletonShape(): { weeks: number; maxCap: number; shifts: { cap: number }[] } {
    const weeks = this._result?.weeks.length ?? 5;
    const n = this._team.filter((e) => e.disponible === true).length;
    const [activeShifts, capacity] = activeShiftsAndCapacity(n);
    const shifts = (activeShifts as string[]).map((s) => ({ cap: (capacity as Record<string, number>)[s] ?? 1 }));
    const maxCap = Math.max(1, ...shifts.map((s) => s.cap));
    return { weeks, maxCap, shifts };
  }

  /** Esqueleto del horario mientras `_status === 'running'`: calca la
   * estructura y clases de `_renderPorTurnoTab`, sin datos ni handlers. */
  private _renderSkeleton() {
    const { weeks, maxCap, shifts } = this._skeletonShape();
    const cls = (...parts: (string | false)[]) => parts.filter(Boolean).join(' ');
    const days = [0, 1, 2, 3, 4, 5, 6];
    const headCells = days.map((d) => {
      const c = cls(
        'skel-day',
        d >= 5 && 'weekend-col',
        d === 0 && 'day-mon',
        d === 4 && 'day-fri',
        d === 5 && 'day-sat',
        d === 6 && 'day-sun',
      );
      return html`<th class=${c} colspan=${maxCap}>
        <span class="skel skel-line skel-date"></span><span class="skel skel-line skel-dayname"></span>
      </th>`;
    });
    const bodyRows = shifts.map((shift, row) => {
      const cells = days.flatMap((d) => {
        const split = shift.cap === maxCap && shift.cap > 1;
        const count = split ? shift.cap : 1;
        return Array.from({ length: count }, (_, p) => {
          const w = SKEL_WIDTHS[(row * 7 + d + p) % SKEL_WIDTHS.length];
          const c = cls(
            d >= 5 && 'weekend-col',
            p === 0 && 'day-start',
            d === 5 && 'is-sat',
            split && p === 0 && 'sub-first',
            split && p === count - 1 && 'sub-last',
          );
          return split
            ? html`<td class=${c}><span class="skel skel-pill" style="width: ${w}px"></span></td>`
            : html`<td class=${c} colspan=${maxCap}><span class="skel skel-pill" style="width: ${w}px"></span></td>`;
        });
      });
      return html`<tr>
        <th><span class="turno-cell"><span class="skel skel-circle skel-turno-icon"></span><span class="turno-text"><span class="skel skel-line skel-turno-name"></span><span class="skel skel-line skel-turno-hours"></span></span></span></th>
        ${cells}
      </tr>`;
    });
    return html`
      <div class="weeks-wrap skeleton-wrap" aria-busy="true">
        <span class="sr-only" role="status">Generando horario…</span>
        ${Array.from({ length: weeks }, () => html`
          <div class="week-block is-skeleton" aria-hidden="true">
            <div class="week-head">
              <span class="week-head-icon skel skel-circle"></span>
              <span class="skel skel-line skel-title"></span>
              <span class="skel skel-pill skel-month"></span>
            </div>
            <div class="week-row">
              <div class="table-wrap week-table-wrap">
                <table class="schedule-table turno-table skeleton-table" style="--day-cols: ${7 * maxCap}">
                  <thead><tr>
                    <th><span class="skel skel-line skel-corner"></span></th>
                    ${headCells}
                  </tr></thead>
                  <tbody>${bodyRows}</tbody>
                </table>
              </div>
            </div>
            <span class="skel skel-pill skel-summary-toggle"></span>
          </div>
        `)}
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

  // ------------------------------------------------------------- modal Nuevo ingreso
  private _renderOnboardModal(data: ScheduleResult) {
    const available = this._team.filter((e) => e.disponible === true);
    const registered = this._team.filter((e) => e.nuevo_ingreso);
    return html`
      <div class="modal-overlay" @click=${this._closeOnboardModal}>
        <div class="modal" @click=${this._stopPropagation}>
          <div class="modal-header">
            <h3>Nuevo Ingreso</h3>
            <button class="modal-close" @click=${this._closeOnboardModal} aria-label="Cerrar">✕</button>
          </div>
          <p class="modal-hint">
            Durante el rango elegido la persona trabaja de lunes a sábado solo en el turno Intermedio
            y descansa el domingo. El turno se asigna por semana completa: toda semana que toque el
            rango cuenta.
          </p>
          ${this._calendarWarning ? html`<div class="drag-warning">⚠ ${this._calendarWarning}</div>` : nothing}
          <div class="vacation-fields">
            <div class="field">
              <label for="onboardEmployee">Colaborador</label>
              <select id="onboardEmployee" @change=${this._onOnboardEmployeeChange}>
                ${available.map(
                  (e) => html`<option value=${e.nombre} .selected=${e.nombre === this._onboardEmployee}>${e.nombre}</option>`,
                )}
              </select>
            </div>
            <div class="field">
              <label for="onboardDesde">Desde</label>
              <input
                type="date"
                id="onboardDesde"
                .value=${this._onboardDesde}
                min=${data.dates[0]}
                max=${data.dates[data.dates.length - 1]}
                @change=${this._onOnboardDesdeInput}
              />
            </div>
            <div class="field">
              <label for="onboardHasta">Hasta</label>
              <input
                type="date"
                id="onboardHasta"
                .value=${this._onboardHasta}
                min=${this._onboardDesde || data.dates[0]}
                max=${data.dates[data.dates.length - 1]}
                @change=${this._onOnboardHastaInput}
              />
            </div>
          </div>
          ${this._renderCalendarGrid(data.weeks, {
            isSelected: (d) =>
              this._onboardHasta ? d >= this._onboardDesde && d <= this._onboardHasta : d === this._onboardDesde,
            onClick: this._onOnboardDayClick,
          })}
          ${registered.length
            ? html`
                <div class="onboard-list">
                  <div class="onboard-list-title">Ingresos registrados</div>
                  ${registered.map(
                    (e) => html`
                      <div class="onboard-row">
                        <span class="onboard-row-text">${e.nombre} · ${this._ddmm(e.nuevo_ingreso!.inicio)} – ${this._ddmm(e.nuevo_ingreso!.fin)}</span>
                        <button
                          class="onboard-row-remove"
                          aria-label=${`Quitar nuevo ingreso de ${e.nombre}`}
                          @click=${() => this._removeOnboard(e.nombre)}
                        >
                          ✕
                        </button>
                      </div>
                    `,
                  )}
                </div>
              `
            : nothing}
          <div class="modal-actions">
            <button class="btn btn-ghost" @click=${this._closeOnboardModal}>Cancelar</button>
            <button
              class="btn btn-primary"
              ?disabled=${!this._onboardEmployee || !this._onboardDesde}
              @click=${this._saveOnboardModal}
            >
              Guardar
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // ------------------------------------------------- modal Cubrir turno excepcional
  private _renderCoverageModal(data: ScheduleResult) {
    const pos = this._coverageTarget;
    if (!pos) return nothing;
    const key = posKey(pos);
    const currentName = this._getSlot(data, pos);
    if (currentName) {
      return html`
        <div class="modal-overlay" @click=${this._closeCoverageModal}>
          <div class="modal" @click=${this._stopPropagation}>
            <div class="modal-header">
              <h3>Quitar del turno</h3>
              <button class="modal-close" @click=${this._closeCoverageModal} aria-label="Cerrar">✕</button>
            </div>
            <p class="modal-hint">${pos.shift} · ${weekdayNameIso(pos.date)} ${this._ddmm(pos.date)}</p>
            <p class="modal-hint"><strong>${currentName}</strong> está asignado acá.</p>
            <p class="coverage-conflict-hint">
              "Quitar" deja el ${this._ddmm(pos.date)} sin asignar (podés volver a elegir a alguien después, incluso
              a ${currentName} de nuevo, si fue un error). "Quitar y marcar descanso" además registra ese día como
              descanso de ${currentName} — caso excepcional, puede no coincidir con su descanso habitual de la
              semana.
            </p>
            <div class="modal-actions">
              <button class="btn btn-ghost" @click=${this._closeCoverageModal}>Cancelar</button>
              <button class="btn btn-ghost" @click=${this._removeAssignmentOnly}>Quitar</button>
              <button class="btn btn-primary" @click=${this._removeAssignment}>Quitar y marcar descanso</button>
            </div>
          </div>
        </div>
      `;
    }
    const alreadyCovered = this._manualCoveredKeys.has(key);
    const candidates = this._team.filter(
      (e) => e.disponible === true && !this._worksAnotherShiftThatDay(data, pos.date, pos, e.nombre),
    );
    const status = this._coverageEmployee ? this._fixedStatusThatDay(data, pos.date, this._coverageEmployee) : null;
    return html`
      <div class="modal-overlay" @click=${this._closeCoverageModal}>
        <div class="modal" @click=${this._stopPropagation}>
          <div class="modal-header">
            <h3>Cubrir turno excepcional</h3>
            <button class="modal-close" @click=${this._closeCoverageModal} aria-label="Cerrar">✕</button>
          </div>
          <p class="modal-hint">${pos.shift} · ${weekdayNameIso(pos.date)} ${this._ddmm(pos.date)}</p>
          ${this._calendarWarning ? html`<div class="drag-warning">⚠ ${this._calendarWarning}</div>` : nothing}
          ${candidates.length === 0
            ? html`<p class="modal-hint">No hay colaboradores disponibles para asignar.</p>`
            : html`
                <div class="vacation-fields">
                  <div class="field">
                    <label for="coverageEmployee">Colaborador</label>
                    <select id="coverageEmployee" @change=${this._onCoverageEmployeeChange}>
                      ${candidates.map((e) => {
                        const st = this._fixedStatusThatDay(data, pos.date, e.nombre);
                        const label = st ? `${e.nombre} — ${st}` : e.nombre;
                        return html`<option value=${e.nombre} .selected=${e.nombre === this._coverageEmployee}>${label}</option>`;
                      })}
                    </select>
                  </div>
                </div>
                ${status
                  ? html`<p class="coverage-conflict-hint">${this._coverageEmployee} ${status} el ${pos.date}. Podés asignarlo igual.</p>`
                  : nothing}
                <div class="modal-actions">
                  <button class="btn btn-ghost" @click=${this._closeCoverageModal}>Cancelar</button>
                  <button class="btn btn-primary" @click=${this._confirmCoverageAssign}>
                    ${status ? 'Asignar de todas formas' : 'Asignar'}
                  </button>
                </div>
              `}
          <div class="coverage-actions-secondary">
            <p>¿Se cubre por fuera del sistema (otra tienda, refuerzo)?</p>
            <button class="btn btn-ghost" @click=${this._toggleGapCovered}>
              ${alreadyCovered ? 'Quitar marca' : 'Marcar como cubierto'}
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
          const active = shiftActiveOn(data, d, s);
          return html`
            <div class="day-shift-card cell-${s}">
              <div class="day-shift-head">
                <div class="day-shift-name">${s}</div>
                <div class="day-shift-hours">${SHIFT_HOURS[s] ?? ''}</div>
              </div>
              <div class="day-shift-people">
                ${people.length === 0
                  ? active
                    ? html`<div class="day-shift-gap">SIN COBERTURA</div>`
                    : html`<div class="day-shift-gap">********</div>`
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
  /** Índice de la semana cuyo `dates` incluye `todayIso`, o -1. */
  _currentWeekIndex(data: ScheduleResult, todayIso: string): number {
    return data.weeks.findIndex((w) => w.dates.includes(todayIso));
  }

  /** "Noviembre 2026": mes (y año) con más días dentro de la semana. */
  _weekMonthLabel(dates: string[]): string {
    const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const counts = new Map<string, number>();
    for (const d of dates) {
      const [y, m] = d.split('-');
      const key = `${y}-${m}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let best = '';
    let bestN = 0;
    for (const [k, n] of counts) {
      if (n > bestN) {
        best = k;
        bestN = n;
      }
    }
    if (!best) return '';
    const [y, m] = best.split('-');
    return `${MESES[Number(m) - 1] ?? ''} ${y}`;
  }

  private _dayHeaderCell(data: ScheduleResult, d: string, colSpan = 1) {
    const isCyberDay = this._cyberDays.some((c) => c.fecha === d);
    const dayName = weekdayNameIso(d);
    const isWeekend = isWeekendIso(d);
    const isHoliday = Boolean(data.holidays[d]);
    const dayCls: Record<string, string> = {
      Lunes: 'day-mon',
      Viernes: 'day-fri',
      Sábado: 'day-sat',
      Domingo: 'day-sun',
    };
    const classes = [
      isWeekend ? 'weekend-col' : '',
      dayCls[dayName] ?? '',
      isHoliday ? 'holiday-col' : '',
      isCyberDay ? 'cyberday-col' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const title = data.holidays[d] ?? (isCyberDay ? this._cyberDays.find((c) => c.fecha === d)?.nombre ?? '' : '');
    // Fin de semana: su propio ícono, sin cambios. Feriado entre semana:
    // ícono de calendario como indicador (no depender solo del color,
    // confirmado 2026-11-17). Ninguno de los dos: sin ícono.
    const dayIcon =
      dayName === 'Sábado'
        ? this._icon('calendar-days', 15)
        : dayName === 'Domingo'
          ? this._icon('sun', 15)
          : isHoliday
            ? this._icon('calendar-days', 13)
            : nothing;
    // Feriado que ADEMÁS es fin de semana: el fin de semana ya mostró su
    // ícono arriba, así que este punto es solo un indicador adicional de
    // que también es feriado (el fondo sigue siendo el coral del fin de
    // semana, no el champagne del feriado — ver shared-styles.ts).
    const holidayDot = isHoliday && isWeekend ? html`<span class="holiday-dot" aria-hidden="true"></span>` : nothing;
    return html`<th class=${classes} colspan=${colSpan} title=${title} style="white-space: pre-line"
      ><span class="d-wrap"><span class="d-icon">${dayIcon}</span><span class="d-text"><span class="d-date">${shortDate(d)}</span>
<span class="d-name">${dayName.slice(0, 3)}</span></span>${holidayDot}</span></th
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

  private _dismissDragWarning = (): void => {
    clearTimeout(this._dragWarningTimer);
    this._dragWarning = null;
  };

  private _flash(keys: string[]): void {
    this._flashKeys = new Set(keys);
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => {
      this._flashKeys = new Set();
    }, 650);
  }

  /** Cuántas personas reales (sin huecos `''`) cubren `shift` ese `date`. */
  private _shiftCountThatDay(data: ScheduleResult, date: string, shift: string): number {
    if (!shiftActiveOn(data, date, shift)) return Infinity; // turno inexistente: no cuenta como "quedaría en 0"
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

    // Soltar sobre un turno que no existe ese día (ej. Intermedio en
    // Viernes/Domingo) se bloquea.
    if (!shiftActiveOn(data, b.date, b.shift)) {
      this._showDragWarning(`El ${b.date} no hay turno ${b.shift}.`);
      return;
    }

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

  /** Resumen por persona de UNA semana (diseño "Tarjetas por persona",
   * 2026-11-15): lógica pura, el render solo pinta. Devuelve un item por
   * colaborador (en el orden de `data.employees`) con strings ya
   * formateados ("Vie 20"). `vacaciones` trae un string por tramo contiguo
   * dentro de ESTA semana (una vacación que cruza semanas se parte sola,
   * cada semana solo mira su `week.dates`). `sinTurno` = todos los días de
   * la semana en SIN_ASIGNAR (banca). */
  private _personSummaryForWeek(
    data: ScheduleResult,
    week: ScheduleResult['weeks'][number],
    weekIndex: number,
  ): {
    nombre: string;
    iniciales: string;
    turnos: number;
    descansos: string[];
    vacaciones: string[];
    feriados: string[];
    sinTurno: boolean;
  }[] {
    const fmt = (iso: string) => `${weekdayNameIso(iso).slice(0, 3)} ${String(Number(iso.split('-')[2]))}`;
    return data.employees.map((p) => {
      const row = data.grid[p] ?? {};
      const descansos: string[] = [];
      const feriados: string[] = [];
      const vacaciones: string[] = [];
      let runStart: string | null = null;
      let runEnd: string | null = null;
      const flushRun = () => {
        if (runStart === null || runEnd === null) return;
        const days = week.dates.indexOf(runEnd) - week.dates.indexOf(runStart) + 1;
        const range = runStart === runEnd ? fmt(runStart) : `${fmt(runStart)} – ${fmt(runEnd)}`;
        vacaciones.push(`${range} (${days} día${days === 1 ? '' : 's'})`);
        runStart = null;
        runEnd = null;
      };
      for (const d of week.dates) {
        const st = row[d];
        if (st === DESCANSO) descansos.push(fmt(d));
        if (st === FERIADO) feriados.push(fmt(d));
        if (st === VACACIONES) {
          if (runStart === null) runStart = d;
          runEnd = d;
        } else {
          flushRun();
        }
      }
      flushRun();
      return {
        nombre: p,
        iniciales: p.trim().slice(0, 2).toUpperCase(),
        turnos: data.stats?.per_employee?.[p]?.weekly_shifts?.[weekIndex] ?? 0,
        descansos,
        vacaciones,
        feriados,
        sinTurno: week.dates.every((d) => (row[d] ?? SIN_ASIGNAR) === SIN_ASIGNAR),
      };
    });
  }

  private _toggleSummary(weekIndex: number): void {
    const next = new Set(this._openSummaries);
    if (next.has(weekIndex)) next.delete(weekIndex);
    else next.add(weekIndex);
    this._openSummaries = next;
  }

  /** Ítem del menú Configuración: abre todos si hay alguno cerrado, si no cierra todos. */
  private _toggleAllSummaries(): void {
    const total = this._result?.weeks.length ?? 0;
    const allOpen = total > 0 && this._openSummaries.size >= total;
    this._openSummaries = allOpen ? new Set() : new Set(Array.from({ length: total }, (_, i) => i));
  }

  private _renderWeekSummary(data: ScheduleResult, week: ScheduleResult['weeks'][number], weekIndex: number) {
    const open = this._openSummaries.has(weekIndex);
    const panelId = `week-summary-${weekIndex}`;
    return html`
      <button
        type="button"
        class="week-summary-toggle ${open ? 'open' : ''}"
        aria-expanded=${open ? 'true' : 'false'}
        aria-controls=${panelId}
        @click=${() => this._toggleSummary(weekIndex)}
      >
        <span class="chevron">${this._icon('chevron-down')}</span><span>Resumen de la semana</span>
      </button>
      ${open
        ? html`
            <div class="week-summary" id=${panelId} role="region" aria-label="Resumen de la semana ${week.label}">
              ${this._personSummaryForWeek(data, week, weekIndex).map((c) => {
                const main = c.sinTurno
                  ? 'Sin turno esta semana'
                  : `${c.turnos} turno${c.turnos === 1 ? '' : 's'} · ${
                      c.descansos.length > 0 ? `descansa ${c.descansos.join(', ')}` : 'sin descanso esta semana'
                    }`;
                return html`
                  <div class="person-card">
                    <div class="person-avatar" aria-hidden="true">${c.iniciales}</div>
                    <div class="person-body">
                      <div class="person-name">${c.nombre}</div>
                      <div class="person-meta">${main}</div>
                      ${c.vacaciones.map((v) => html`<div class="person-extra person-vac">Vacaciones: ${v}</div>`)}
                      ${c.feriados.length > 0
                        ? html`<div class="person-extra person-hol">Feriado: ${c.feriados.join(', ')}</div>`
                        : nothing}
                    </div>
                  </div>
                `;
              })}
            </div>
          `
        : nothing}
    `;
  }

  private _renderPorTurnoTab(data: ScheduleResult) {
    const maxCap = Math.max(1, ...data.active_shifts.map((s) => data.capacity[s] ?? 1));
    const currentWeek = this._currentWeekIndex(data, todayIso());
    const now = new Date();
    const todayIsoStr = todayIso();

    return html`
      ${this._dragWarning
        ? html`<div class="toast-stack">
            <div class="toast" role="status" aria-live="polite">
              ${this._icon('alert-triangle', 16)}
              <span>${this._dragWarning}</span>
              <button class="toast-close" @click=${this._dismissDragWarning} aria-label="Cerrar aviso">✕</button>
            </div>
          </div>`
        : nothing}
      <div class="weeks-wrap">
        ${data.weeks.map((week, weekIndex) => {
          const isCurrent = weekIndex === currentWeek;
          const onboardEmployee = this._onboardingEmployeeForWeek(week);
          return html`
            <div class="week-block ${isCurrent ? 'is-current' : ''}">
              <div class="week-head">
                <span class="week-head-icon" aria-hidden="true">${this._icon('calendar', 16)}</span>
                <span class="week-head-title">${week.label}</span>
                <span class="week-month">${this._weekMonthLabel(week.dates)}</span>
                ${isCurrent
                  ? html`<span class="week-current-badge"><span class="dot"></span>Semana actual</span>`
                  : nothing}
              </div>
              <div class="week-row">
                <div class="table-wrap week-table-wrap">
                  <table class="schedule-table turno-table" style="--day-cols: ${week.dates.length * maxCap}">
                    <thead>
                      <tr>
                        <th><span class="corner-week">${week.label}</span><span class="corner-turno">Turno</span></th>
                        ${week.dates.map((d) => this._dayHeaderCell(data, d, maxCap))}
                      </tr>
                    </thead>
                    <tbody>
                      ${data.active_shifts.map((s) => {
                        const cap = data.capacity[s] ?? 1;
                        return html`
                          <tr>
                            <th
                              ><span class="turno-cell"
                                ><span class="turno-icon ${TURNO_ICON[s]?.cls ?? ''}" aria-hidden="true"
                                  >${TURNO_ICON[s] ? this._icon(TURNO_ICON[s]!.icon, 16) : nothing}</span
                                ><span class="turno-text"
                                  ><span class="turno-name"
                                    >${s}${s === INTERMEDIO && onboardEmployee
                                      ? html`<span
                                          class="onboard-active-dot"
                                          title="Nuevo ingreso: ${onboardEmployee.nombre} (${this._ddmm(onboardEmployee.nuevo_ingreso!.inicio)} – ${this._ddmm(onboardEmployee.nuevo_ingreso!.fin)})"
                                        ></span>`
                                      : nothing}</span
                                  ><span class="turno-hours">${SHIFT_HOURS[s] ?? ''}</span></span
                                ></span
                              ></th
                            >
                            ${week.dates.map((d) => {
                              const people = data.turnos_por_dia[d]?.[s] ?? [];
                              const isToday = d === todayIsoStr;
                              // `holiday-col` también va en las celdas del cuerpo (no solo en
                              // la cabecera): la diferenciación champagne del feriado cubre
                              // toda la columna, igual que `weekend-col` (confirmado 2026-11-17).
                              const holidayCls = data.holidays[d] ? 'holiday-col' : '';
                              if (!shiftActiveOn(data, d, s)) {
                                const wk = `${isWeekendIso(d) ? 'weekend-col' : ''} ${holidayCls} ${satCls(d)}`;
                                return html`<td class="${wk} day-start cell-empty" colspan=${maxCap}>********</td>`;
                              }
                              const isGap = people.length === 0;
                              const weekendCls = `${isWeekendIso(d) ? 'weekend-col' : ''} ${holidayCls} ${satCls(d)}`;
                              if (cap === maxCap) {
                                return Array.from({ length: cap }, (_, i) => {
                                  const name = people[i];
                                  const pos: CellPos = { date: d, shift: s, index: i };
                                  const key = posKey(pos);
                                  const isActiveNow = !!name && isToday && weekIndex === currentWeek && isTurnoActiveAt(s, now);
                                  const covered = this._manualCoveredKeys.has(key);
                                  let cls = `${weekendCls} cell-coverable`;
                                  if (i === 0) cls += ' day-start';
                                  if (cap > 1 && i === 0) cls += ' sub-first';
                                  else if (cap > 1 && i === cap - 1) cls += ' sub-last';
                                  let text = '********';
                                  if (name) {
                                    cls += ` cell-${s}`;
                                    text = name;
                                  } else if (covered) {
                                    cls += ' cell-empty';
                                  } else if (isGap) {
                                    cls += ' cell-gap';
                                    text = 'SIN COBERTURA';
                                  } else {
                                    cls += ' cell-empty';
                                  }
                                  if (this._dragOverKey === key) cls += ' drag-over';
                                  if (this._flashKeys.has(key)) cls += ' swap-flash';
                                  const showManualDot = (!!name && this._manualAssignedKeys.has(key)) || (!name && covered);
                                  return html`<td
                                    class=${cls}
                                    title=${name ?? nothing}
                                    draggable=${name ? 'true' : 'false'}
                                    @click=${() => this._openCoverageModal(pos)}
                                    @dragstart=${this._onNameDragStart(pos)}
                                    @dragend=${this._onDragEnd}
                                    @dragover=${this._onCellDragOver}
                                    @dragenter=${this._onCellDragEnter(pos)}
                                    @dragleave=${this._onCellDragLeave(pos)}
                                    @drop=${this._onCellDrop(pos)}
                                    ><span class="name-chip${isActiveNow ? ' chip-active-now' : ''}">${text}${showManualDot ? html`<span class="manual-dot" title="Asignación manual excepcional"></span>` : nothing}</span></td
                                  >`;
                                });
                              }
                              const pos: CellPos = { date: d, shift: s, index: 0 };
                              const key = posKey(pos);
                              const covered = this._manualCoveredKeys.has(key);
                              const singleName = people.length === 1 ? people[0]! : '';
                              const isActiveNow = people.length > 0 && isToday && weekIndex === currentWeek && isTurnoActiveAt(s, now);
                              let cls = `${weekendCls} day-start cell-coverable`;
                              let text: string;
                              if (people.length > 0) {
                                cls += ` cell-${s}`;
                                text = people.join(', ');
                              } else if (covered) {
                                cls += ' cell-empty';
                                text = '********';
                              } else {
                                cls += ' cell-gap';
                                text = 'SIN COBERTURA';
                              }
                              if (this._dragOverKey === key) cls += ' drag-over';
                              if (this._flashKeys.has(key)) cls += ' swap-flash';
                              const showManualDot = (people.length > 0 && this._manualAssignedKeys.has(key)) || (people.length === 0 && covered);
                              return html`<td
                                class=${cls}
                                colspan=${maxCap}
                                title=${people.length > 0 ? text : nothing}
                                draggable=${singleName ? 'true' : 'false'}
                                @click=${() => this._openCoverageModal(pos)}
                                @dragstart=${this._onNameDragStart(pos)}
                                @dragend=${this._onDragEnd}
                                @dragover=${this._onCellDragOver}
                                @dragenter=${this._onCellDragEnter(pos)}
                                @dragleave=${this._onCellDragLeave(pos)}
                                @drop=${this._onCellDrop(pos)}
                                ><span class="name-chip${isActiveNow ? ' chip-active-now' : ''}">${text}${showManualDot ? html`<span class="manual-dot" title="Asignación manual excepcional"></span>` : nothing}</span></td
                              >`;
                            })}
                          </tr>
                        `;
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              ${this._renderWeekSummary(data, week, weekIndex)}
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
    const modern = this._tableStyle === 'modern';
    return html`
      <div class="legend ${modern ? 'table-modern' : ''}">
        ${(modern ? [] : SHIFT_LEGEND).map(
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
