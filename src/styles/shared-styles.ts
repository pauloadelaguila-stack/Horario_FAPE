import { css } from 'lit';

/**
 * Port de static/style.css del proyecto Python original. Cambios respecto
 * al original (necesarios por vivir dentro de un Shadow DOM, ver README):
 *   - `:root` -> `:host` (las variables deben colgar del propio elemento,
 *     no de <html>, para que apliquen dentro del shadow tree).
 *   - Se quitó el `@import` de Google Fonts: el componente no depende de
 *     ningún recurso externo (debe funcionar sin internet). Se deja
 *     'IBM Plex Sans/Mono' como preferencia por si la página host ya las
 *     carga, con una pila de fuentes del sistema como respaldo real.
 *   - Las reglas que apuntaban a `html, body` se fusionaron en `:host`
 *     (el propio custom element hace de "body" de este widget).
 */
export const sharedStyles = css`
  :host {
    /* Paleta clara (confirmada 2026-10-23): fondo blanco, cabecera de los
       días de la tabla en #cfe2f3 (ver .schedule-table thead th), feriado
       en rojo+negrita y cyberday en amarillo (ver .holiday-col/.cyberday-col
       más abajo). El resto de tokens (surface/border/text/accent y los
       colores por turno) se adaptaron de sus equivalentes de tema oscuro
       para que el texto siga siendo legible sobre el fondo blanco. */
    --bg: #ffffff;
    --surface: #f4f6f9;
    --surface-2: #e9edf3;
    --border: #d7dde6;
    --text: #1f2733;
    --text-muted: #5b6676;
    --text-dim: #99a3b0;
    --accent: #f2a93b;
    --accent-dim: #fdeac6;
    --danger: #d64530;
    --danger-bg: #fbe4e1;

    --c-manana: #8a6d14;
    --c-manana-bg: #fdf3da;
    --c-intermedio: #1f7a52;
    --c-intermedio-bg: #e2f5ec;
    --c-tarde: #a6501b;
    --c-tarde-bg: #fdebe0;
    --c-madrugada: #2f4ea3;
    --c-madrugada-bg: #e6ecfa;
    --c-descanso: #5c6878;
    --c-descanso-bg: #eef1f4;
    --c-feriado: #7a3fae;
    --c-feriado-bg: #f1e8fa;
    --c-vacaciones: #a8386a;
    --c-vacaciones-bg: #fbe7ef;

    --radius: 6px;
    --mono: 'IBM Plex Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
    --sans: 'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;

    display: block;
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: var(--sans);
    font-size: 14px;
    line-height: 1.5;
  }

  * {
    box-sizing: border-box;
  }

  /* ---------------------------------------------------------- layout */
  .app {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 24px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    position: sticky;
    top: 0;
    z-index: 20;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .brand-mark {
    width: 34px;
    height: 34px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--accent-dim);
    color: var(--accent);
    border-radius: var(--radius);
    font-size: 17px;
    flex-shrink: 0;
  }
  .brand h1 {
    font-size: 16px;
    font-weight: 600;
    margin: 0;
    letter-spacing: 0.01em;
  }
  .brand p {
    font-size: 12.5px;
    color: var(--text-muted);
    margin: 2px 0 0;
    font-family: var(--mono);
  }

  .topbar-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .layout {
    flex: 1;
    display: flex;
    align-items: flex-start;
    gap: 1px;
    background: var(--border);
  }
  @media (max-width: 980px) {
    .layout {
      flex-direction: column;
    }
    .config-panel {
      width: 100% !important;
    }
  }

  .panel {
    background: var(--bg);
    padding: 20px 22px 32px;
    overflow: auto;
    align-self: stretch;
  }
  .config-panel {
    width: 360px;
    flex-shrink: 0;
  }
  .results-panel {
    flex: 1;
    min-width: 0;
  }
  .panel h2 {
    font-size: 12.5px;
    font-weight: 600;
    text-transform: none;
    color: var(--text-muted);
    margin: 0 0 14px;
    font-family: var(--mono);
  }

  /* ---------------------------------------------------------- controles de generación */
  /* Botonera modernizada (confirmado 2026-10-25): tarjeta propia en vez
     de un simple borde inferior — fondo suave, bordes redondeados y una
     sombra apenas visible, para separarla claramente del contenido. */
  .gen-controls {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    flex-wrap: wrap;
    margin-bottom: 20px;
    padding: 16px 18px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(31, 39, 51, 0.06);
  }
  .field {
    margin: 0;
  }
  .field label {
    display: block;
    font-size: 13px;
    font-weight: 600;
    margin-bottom: 6px;
  }
  .field input[type='date'] {
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--text);
    padding: 8px 10px;
    border-radius: var(--radius);
    font-family: var(--mono);
    font-size: 13px;
  }
  .hint {
    font-size: 12px;
    color: var(--text-dim);
    margin: 6px 0 0;
  }
  .gen-controls-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  /* Separa visualmente los grupos de acciones (generar | configurar |
     exportar) sin necesitar más texto — confirmado 2026-10-25. */
  .toolbar-divider {
    width: 1px;
    align-self: stretch;
    min-height: 22px;
    background: var(--border);
    margin: 0 4px;
  }
  /* Captura de imagen (botón "Descargar", confirmado 2026-10-25): se
     agrega esta clase momentáneamente al contenedor ".app" para que las
     tablas con scroll horizontal propio se expandan sin recortar nada
     mientras dura la captura — ver _onDownloadImage. No basta con
     "overflow: visible" solo: como ".week-table-wrap" es un flex-item
     con flex:1 (ancho angosto fijo), revelar el overflow sin cambiar su
     ancho hace que la tabla ancha se dibuje ENCIMA de las columnas
     vecinas en vez de empujarlas. "flex: none" + "width: max-content"
     hace que el propio wrap crezca a su ancho real, y recién ahí
     flexbox reacomoda a sus hermanas correctamente. */
  .capturing .table-wrap {
    overflow: visible;
  }
  .capturing .week-table-wrap {
    flex: none;
    width: max-content;
  }
  /* Botonera modernizada: los botones de esta barra (no los de toda la
     app) levantan sutilmente al pasar el mouse, confirmado 2026-10-25. */
  .gen-controls-actions .btn {
    border-radius: 8px;
    transition:
      background 0.12s ease,
      border-color 0.12s ease,
      transform 0.12s ease,
      box-shadow 0.12s ease;
  }
  .gen-controls-actions .btn:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 3px 8px rgba(31, 39, 51, 0.12);
  }
  .gen-controls-actions .btn:active:not(:disabled) {
    transform: translateY(0);
    box-shadow: none;
  }

  /* ---------------------------------------------------------- pills & buttons */
  .pill {
    font-family: var(--mono);
    font-size: 12px;
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
  }
  .pill-idle {
    color: var(--text-muted);
  }
  .pill-running {
    color: var(--accent);
    border-color: var(--accent-dim);
    background: var(--accent-dim);
  }
  .pill-done {
    color: #1f7a52;
    border-color: #cdeedd;
    background: #e2f5ec;
  }
  .pill-error {
    color: var(--danger);
    border-color: var(--danger-bg);
    background: var(--danger-bg);
  }

  .btn {
    font-family: var(--sans);
    font-size: 13.5px;
    font-weight: 600;
    padding: 9px 16px;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text);
    cursor: pointer;
    transition:
      background 0.12s ease,
      border-color 0.12s ease,
      opacity 0.12s ease;
  }
  .btn:hover:not(:disabled) {
    background: #e4e9f0;
    border-color: #c3cbd6;
  }
  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .btn-primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #1c1406;
  }
  .btn-primary:hover:not(:disabled) {
    background: #ffb94f;
    border-color: #ffb94f;
  }
  .btn-block {
    width: 100%;
    margin-top: 18px;
    padding: 11px;
  }
  .btn-ghost {
    background: transparent;
  }
  .btn-sm {
    font-size: 12.5px;
    padding: 6px 10px;
    margin-top: 8px;
  }

  /* ---------------------------------------------------------- tabs */
  .tabs {
    display: flex;
    gap: 4px;
    border-bottom: 1px solid var(--border);
    margin-bottom: 14px;
  }
  .tab-btn {
    background: none;
    border: none;
    color: var(--text-muted);
    font-family: var(--sans);
    font-size: 13px;
    font-weight: 600;
    padding: 9px 14px;
    cursor: pointer;
    border-bottom: 2px solid transparent;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .tab-btn.active {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
  .tab-badge {
    background: var(--danger-bg);
    color: var(--danger);
    font-size: 11px;
    font-family: var(--mono);
    border-radius: 999px;
    padding: 1px 7px;
  }
  .tab-badge.hidden {
    display: none;
  }
  .tab-panel {
    display: none;
  }
  .tab-panel.active {
    display: block;
  }

  /* ---------------------------------------------------------- tab "Hoy" */
  .day-nav {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 18px;
    padding: 10px 14px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  .day-nav-label {
    flex: 1;
    display: flex;
    align-items: baseline;
    gap: 10px;
  }
  .day-nav-weekday {
    font-size: 16px;
    font-weight: 700;
    color: var(--text);
  }
  .day-nav-date {
    font-family: var(--mono);
    font-size: 13px;
    color: var(--text-muted);
  }
  .day-nav-today {
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 700;
    color: #1c1406;
    background: var(--accent);
    border-radius: 999px;
    padding: 2px 9px;
  }
  .day-nav-picker {
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--text);
    padding: 6px 8px;
    border-radius: var(--radius);
    font-family: var(--mono);
    font-size: 12.5px;
  }
  .day-holiday-banner {
    background: var(--c-feriado-bg);
    color: var(--c-feriado);
    border: 1px solid #dcc9f0;
    border-radius: var(--radius);
    padding: 9px 14px;
    margin-bottom: 18px;
    font-size: 13px;
    font-weight: 600;
  }

  .day-shift-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 16px;
  }
  .day-shift-card {
    border: 1px solid var(--border);
    border-radius: 10px;
    overflow: hidden;
    background: var(--surface);
    border-top: 3px solid currentColor;
  }
  .day-shift-head {
    padding: 14px 16px;
    background: color-mix(in srgb, currentColor 14%, var(--surface));
  }
  .day-shift-name {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    opacity: 0.9;
  }
  .day-shift-hours {
    font-family: var(--mono);
    font-size: 21px;
    font-weight: 600;
    margin-top: 4px;
    color: var(--text);
  }
  .day-shift-people {
    padding: 6px 0;
  }
  .day-shift-gap {
    padding: 14px 16px;
    color: var(--danger);
    font-weight: 600;
    font-size: 13px;
  }
  .day-person {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 16px;
    border-top: 1px solid var(--border);
  }
  .day-person:first-child {
    border-top: none;
  }
  .day-person-name {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text);
  }
  .day-person-email {
    font-family: var(--mono);
    font-size: 11.5px;
    color: var(--text-muted);
    margin-top: 1px;
  }
  .day-person-tipo {
    flex-shrink: 0;
    font-family: var(--mono);
    font-size: 10.5px;
    color: var(--text-muted);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 2px 8px;
  }

  .day-off-section {
    margin-top: 24px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
  }
  .day-off-title {
    margin: 0 0 10px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-muted);
    font-family: var(--mono);
  }
  .day-off-groups {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .day-off-group {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
  }
  .day-off-label {
    font-size: 11px;
    font-weight: 600;
    border-radius: 999px;
    padding: 3px 10px;
    flex-shrink: 0;
  }
  .day-off-names {
    color: var(--text-muted);
  }

  /* ---------------------------------------------------------- weekly blocks */
  .weeks-wrap {
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .week-block {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .week-title {
    margin: 0;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-muted);
    font-family: var(--mono);
    letter-spacing: 0.02em;
  }
  /* ".table-wrap" nunca se había portado de static/style.css (hueco real
     del port original) — quedaba oculto porque table-layout: auto no
     necesitaba overflow-x para verse bien. Se nota al fijar anchos
     (table-layout: fixed, ver más abajo), que si no entran necesitan
     poder scrollear horizontal dentro de su propio contenedor. */
  .table-wrap {
    overflow-x: auto;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  .week-table-wrap {
    max-height: none;
    flex: 1;
    min-width: 0;
  }
  .turno-hours {
    font-size: 10.5px;
    font-weight: 400;
    color: var(--text-dim);
  }
  .cell-empty {
    color: var(--text-dim);
  }

  /* Fila semanal: 3 columnas (confirmado 2026-10-24) — tabla principal,
     "Turnos asignados" y "Descanso y vacaciones", las 3 como hermanas
     directas de .week-row (no 2 de ellas apiladas dentro de una
     envoltura). Mismo ancho fijo entre semanas (ver table-layout: fixed
     más abajo) para que todas las semanas luzcan simétricas.
     "align-items: stretch" hace que las 3 columnas midan lo mismo de
     alto (la más alta manda), para que queden alineadas en la misma
     fila en vez de quedar "flotando" a distinta altura. */
  .week-row {
    display: flex;
    align-items: stretch;
    gap: 14px;
  }
  .week-col-wrap {
    flex-shrink: 0;
    width: 190px;
  }
  /* Responsive (confirmado 2026-10-24): en pantallas angostas, las 3
     columnas se apilan en vez de comprimirse una al lado de la otra —
     mismo quiebre que .layout (980px). */
  @media (max-width: 980px) {
    .week-row {
      flex-direction: column;
      align-items: stretch;
    }
    .week-col-wrap {
      width: 100%;
    }
  }
  .summary-table {
    width: 100%;
    table-layout: fixed;
  }
  .summary-table th {
    font-size: 10.5px;
  }
  .summary-name {
    text-align: left;
  }
  .summary-count {
    font-weight: 700;
    color: var(--text);
  }
  /* Leyenda de descanso y vacaciones al costado de cada semana
     (confirmado 2026-10-23). Descanso: 1 fila por día, ej. "Sábado 01:
     Luis, Pepe". Vacaciones (ajustado 2026-10-24, separado del descanso
     — nunca mezclados en la misma fila): 1 fila por tramo contiguo de
     vacaciones dentro de la semana, ej. "Lunes 26 - Viernes 30: Luis
     (vac. 5 días)", bajo su propio sub-encabezado ".rest-section-divider". */
  .rest-row {
    text-align: left;
    white-space: normal;
    font-size: 11px;
    line-height: 1.4;
  }
  .rest-section-divider td {
    text-align: left;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-muted);
    border-top: 2px solid var(--border);
    padding-top: 8px;
  }

  /* ---------------------------------------------------------- schedule table */
  .schedule-wrap {
    max-height: 520px;
  }
  .schedule-table {
    border-collapse: collapse;
    font-size: 12px;
    font-family: var(--mono);
    white-space: nowrap;
  }
  .schedule-table th,
  .schedule-table td {
    border: 1px solid var(--border);
    padding: 6px 9px;
    text-align: center;
  }
  /* Ancho homologado entre todas las semanas (confirmado 2026-10-23): sin
     esto, cada semana auto-ajustaba su ancho al contenido (table-layout
     auto) y terminaban con anchos ligeramente distintos entre sí. Ancho
     de columna FIJO en px (no %) para que el ancho total sea el mismo
     sin importar cuántas columnas quepan en el panel — si no entran
     todas, el scroll horizontal de .table-wrap (overflow-x: auto) se
     encarga, igual que antes. */
  .schedule-table:not(.summary-table) {
    table-layout: fixed;
  }
  .schedule-table:not(.summary-table) th:first-child,
  .schedule-table:not(.summary-table) td:first-child {
    width: 150px;
  }
  .schedule-table:not(.summary-table) th:not(:first-child),
  .schedule-table:not(.summary-table) td:not(:first-child) {
    width: 80px;
  }
  .schedule-table:not(.summary-table) td,
  .schedule-table:not(.summary-table) th {
    white-space: normal;
  }
  /* Drag and drop de nombres (confirmado 2026-10-23): swap libre entre
     cualquier celda, sin validar reglas de negocio (salvo la validación
     de "no 2 turnos el mismo día", ver horarios-fape.ts). */
  .schedule-table td[draggable='true'] {
    cursor: grab;
  }
  .schedule-table td[draggable='true']:active {
    cursor: grabbing;
  }
  /* Resaltado al pasar por encima durante un drag, y destello breve al
     soltar (confirmado 2026-10-23) — van después de las reglas .cell-<turno>
     (misma especificidad), así ganan sin necesitar !important. */
  .schedule-table td.drag-over {
    outline: 2px dashed var(--accent);
    outline-offset: -2px;
    background: var(--accent-dim);
  }
  @keyframes horarios-fape-swap-flash {
    0% {
      background: #ffe9a8;
    }
    100% {
      background: transparent;
    }
  }
  .schedule-table td.swap-flash {
    animation: horarios-fape-swap-flash 0.6s ease-out;
  }
  .drag-warning {
    background: var(--danger-bg);
    color: var(--danger);
    border: 1px solid #f3c6c0;
    border-radius: var(--radius);
    padding: 9px 14px;
    margin-bottom: 14px;
    font-size: 13px;
    font-weight: 600;
  }
  .schedule-table thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background: #cfe2f3;
    color: var(--text-muted);
    font-weight: 600;
    font-size: 11px;
  }
  /* Cyberday (día promocional, ver propiedad "cyberDays"): resalta en
     amarillo la cabecera de ese día. */
  .schedule-table th.cyberday-col {
    background: #ffd94a;
    color: #4a3b06;
  }
  /* Feriado: el texto de la cabecera de ese día se marca en rojo y
     negrita (confirmado 2026-10-23), por encima del fondo que le toque
     (#cfe2f3 normal, o amarillo si además es cyberday). */
  .schedule-table th.holiday-col {
    color: #d32f2f;
    font-weight: 700;
  }
  .schedule-table tbody th {
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--surface);
    text-align: left;
    font-weight: 600;
    color: var(--text);
  }
  .schedule-table td.holiday-col {
    box-shadow: inset 0 -2px 0 var(--c-feriado);
  }
  /* Celdas de datos sin color de fondo (confirmado 2026-10-23): el fondo
     queda reservado para la cabecera (.schedule-table thead th). Estas
     reglas, más específicas que .cell-<turno>, solo pisan el fondo
     dentro de <td> — fuera de la tabla (leyenda, tarjetas "Hoy") esas
     mismas clases siguen usando su fondo normal. */
  .schedule-table td.cell-Mañana,
  .schedule-table td.cell-Intermedio,
  .schedule-table td.cell-Tarde,
  .schedule-table td.cell-Madrugada,
  .schedule-table td.cell-Descanso,
  .schedule-table td.cell-Feriado,
  .schedule-table td.cell-Vacaciones,
  .schedule-table td.cell-gap,
  .schedule-table td.weekend-col {
    background: none;
  }

  .cell-Mañana {
    background: var(--c-manana-bg);
    color: var(--c-manana);
  }
  .cell-Intermedio {
    background: var(--c-intermedio-bg);
    color: var(--c-intermedio);
  }
  .cell-Tarde {
    background: var(--c-tarde-bg);
    color: var(--c-tarde);
  }
  .cell-Madrugada {
    background: var(--c-madrugada-bg);
    color: var(--c-madrugada);
  }
  .cell-Descanso {
    background: var(--c-descanso-bg);
    color: var(--c-descanso);
  }
  .cell-Feriado {
    background: var(--c-feriado-bg);
    color: var(--c-feriado);
  }
  .cell-Vacaciones {
    background: var(--c-vacaciones-bg);
    color: var(--c-vacaciones);
  }
  .cell-gap {
    background: var(--danger-bg);
    color: var(--danger);
    font-weight: 600;
  }

  /* ---------------------------------------------------------- dashboard */
  .dashboard-section {
    margin-bottom: 26px;
  }
  .dashboard-title {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-muted);
    font-family: var(--mono);
    letter-spacing: 0.02em;
    margin: 0 0 8px;
  }
  .dashboard-table {
    border-collapse: collapse;
    font-size: 12.5px;
  }
  .dashboard-table th,
  .dashboard-table td {
    border: 1px solid var(--border);
    padding: 7px 11px;
    text-align: center;
    white-space: nowrap;
  }
  .dashboard-table thead th {
    background: var(--surface);
    color: var(--text-muted);
    font-weight: 600;
    font-size: 11px;
  }
  .dashboard-table tbody th {
    text-align: left;
    font-weight: 600;
    color: var(--text);
    background: var(--surface);
  }
  .dashboard-table td.dashboard-total {
    font-weight: 700;
    color: var(--accent);
    background: var(--accent-dim);
  }
  .dashboard-table .legend-swatch {
    display: inline-block;
    margin-right: 4px;
    vertical-align: middle;
  }

  /* ---------------------------------------------------------- alerts */
  .alerts-list {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .alert-block {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .alert-item {
    display: flex;
    gap: 12px;
    align-items: baseline;
    background: var(--danger-bg);
    border: 1px solid #f3c6c0;
    border-radius: var(--radius);
    padding: 10px 14px;
  }
  .alert-date {
    font-family: var(--mono);
    font-size: 12px;
    color: var(--danger);
    flex-shrink: 0;
    width: 150px;
  }
  .alert-body {
    font-size: 13px;
    color: var(--text);
  }
  .alert-body b {
    color: var(--danger);
  }
  .alert-conflict {
    margin: 0;
    padding: 0 2px;
    font-size: 12.5px;
    color: var(--text-muted);
  }
  .empty-state {
    color: var(--text-dim);
    font-size: 13px;
  }
  .success-state {
    color: #1f7a52;
    font-size: 13px;
    background: #e2f5ec;
    border: 1px solid #bfe6d2;
    padding: 10px 14px;
    border-radius: var(--radius);
  }

  .resolved-section {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
  }
  .resolved-title {
    margin: 0 0 10px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-muted);
    font-family: var(--mono);
  }
  .resolved-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .resolved-item {
    display: flex;
    gap: 12px;
    align-items: baseline;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 8px 14px;
    font-size: 12.5px;
  }
  .resolved-date {
    font-family: var(--mono);
    font-size: 11.5px;
    color: var(--text-muted);
    flex-shrink: 0;
    width: 140px;
  }
  .resolved-text {
    color: var(--text);
  }
  .resolved-text b {
    color: #1f7a52;
  }

  .reco-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 12px;
  }
  .reco-card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 12px 14px;
  }
  .reco-title {
    font-size: 13px;
    font-weight: 700;
    color: var(--text);
  }
  .reco-desc {
    margin: 0;
    font-size: 12.5px;
    color: var(--text-muted);
  }
  .reco-line {
    margin: 0;
    font-size: 11.5px;
  }
  .reco-cost {
    color: var(--accent);
  }
  .reco-impact {
    color: #1f7a52;
  }
  .reco-card .btn {
    margin-top: 4px;
    align-self: flex-start;
  }

  /* ---------------------------------------------------------- legend */
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 18px;
    margin-top: 24px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
  }
  .legend-item {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--text-muted);
  }
  .legend-swatch {
    width: 12px;
    height: 12px;
    border-radius: 3px;
  }

  /* ---------------------------------------------------------- spinner de generación */
  .processing-overlay {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    padding: 70px 20px;
    min-height: 280px;
  }
  .spinner-big {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    border: 6px solid var(--surface-2);
    border-top-color: var(--accent);
    animation: horarios-fape-spin 0.9s linear infinite;
  }
  @keyframes horarios-fape-spin {
    to {
      transform: rotate(360deg);
    }
  }
  .processing-text {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-muted);
    margin: 0;
  }

  /* ---------------------------------------------------------- modal (CyberDays) */
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(17, 21, 27, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
    padding: 20px;
  }
  .modal {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: 0 12px 36px rgba(17, 21, 27, 0.22);
    padding: 20px 22px;
    width: 100%;
    max-width: 640px;
    max-height: 85vh;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .modal-header h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
    color: var(--text);
  }
  .modal-close {
    background: none;
    border: none;
    color: var(--text-muted);
    font-size: 15px;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: var(--radius);
  }
  .modal-close:hover {
    background: var(--surface-2);
    color: var(--text);
  }
  .modal-calendar {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin: 10px 0 16px;
  }
  .modal-week-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
    font-family: var(--mono);
    margin-bottom: 6px;
  }
  .modal-week-days {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 6px;
  }
  .modal-day {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 8px 4px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--text);
    cursor: pointer;
    font-family: var(--sans);
  }
  .modal-day.weekend {
    background: var(--surface-2);
  }
  .modal-day:hover {
    border-color: #c3cbd6;
  }
  .modal-day.selected {
    background: #ffd94a;
    border-color: #e0bc2e;
    color: #4a3b06;
  }
  .modal-day-num {
    font-family: var(--mono);
    font-size: 12.5px;
    font-weight: 700;
  }
  .modal-day-name {
    font-size: 10.5px;
    color: var(--text-muted);
  }
  .modal-day.selected .modal-day-name {
    color: #4a3b06;
  }
  /* Deshabilitado (confirmado 2026-10-23): un CyberDay no se puede elegir
     como vacación — se ve atenuado y no clickeable. */
  .modal-day.disabled {
    opacity: 0.4;
    cursor: not-allowed;
    background: var(--surface-2);
  }
  .modal-day.disabled:hover {
    border-color: var(--border);
  }
  /* Animación de "recién marcado" al rellenar un rango (confirmado
     2026-10-23) — después de .modal-day.selected en el cascade, así
     gana sin !important. */
  @keyframes horarios-fape-mark-flash {
    0% {
      background: #fff3c4;
      transform: scale(1.06);
    }
    100% {
      background: #ffd94a;
      transform: scale(1);
    }
  }
  .modal-day.mark-flash {
    animation: horarios-fape-mark-flash 0.6s ease-out;
  }
  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 4px;
  }
  /* Modal de Vacaciones: dropdown + 2 fechas en una fila (confirmado
     2026-10-23). */
  .vacation-fields {
    display: flex;
    gap: 14px;
    margin: 6px 0 14px;
    flex-wrap: wrap;
  }
  .vacation-fields .field {
    flex: 1;
    min-width: 140px;
  }
  .field select {
    width: 100%;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--text);
    padding: 8px 10px;
    border-radius: var(--radius);
    font-family: var(--sans);
    font-size: 13px;
  }
  .field input[type='text'],
  .field input[type='email'] {
    width: 100%;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--text);
    padding: 8px 10px;
    border-radius: var(--radius);
    font-family: var(--sans);
    font-size: 13px;
  }
  /* Modal Equipo (dev, confirmado 2026-10-31): checkbox "Disponible" en
     línea con el resto de campos, no apilado como un .field normal. */
  .field-checkbox {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: 26px; /* alinea con los inputs de los campos vecinos, que sí tienen label arriba */
  }
  .field-checkbox label {
    margin: 0;
  }
  .team-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 6px 0 14px;
    max-height: 220px;
    overflow-y: auto;
  }
  .team-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }
  .team-row-name {
    font-weight: 600;
    color: var(--text);
  }
  .team-row-meta {
    flex: 1;
    font-size: 12px;
    color: var(--text-muted);
  }
  .team-row-remove {
    background: none;
    border: none;
    color: var(--danger);
    cursor: pointer;
    font-size: 14px;
    padding: 2px 6px;
    border-radius: var(--radius);
  }
  .team-row-remove:hover {
    background: var(--danger-bg);
  }
`;
