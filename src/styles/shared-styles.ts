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
    /* Botón "Generar horario" en la vista ORIGINAL: mismo celeste de la
       cabecera de la tabla (#cfe2f3), a pedido del usuario 2026-11-15
       (reemplaza al índigo). Como el celeste es muy claro para usarlo de
       texto o contorno sobre blanco, va de relleno con texto azul oscuro. */
    --header-blue: #cfe2f3;
    --header-blue-strong: #b7d2ec;
    --header-blue-border: #a9c6e3;
    --header-blue-ink: #1f3a5f;
    --brand-red-deep: #9c160e;
    --weekend-head: #9fc5e8;
    --weekend-tint: #eef5fc;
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

    /* Colores corporativos de la vista moderna (tonos tomados del logo;
       reemplazables por los oficiales). */
    --brand-red: #e51e26;
    --brand-red-dark: #b71919;
    --brand-red-tint: #ffe8e8;
    --brand-gray: #172b4d;
    --brand-gray-mid: #718096;
    --brand-gray-light: #f0f2f6;
    --brand-border: #e7eaf0;

    /* Soft UI (rediseño 2026-11-16), solo vista moderna. */
    --soft-bg: #f4f5fa;
    --weekend-coral: #ffe9dc;
    --weekend-coral-border: #f3c9b4;
    --weekend-coral-ink: #b94a36;
    /* Celdas del cuerpo de fin de semana (confirmado 2026-11-17): más
       claro que la cabecera (--weekend-coral), mismo criterio que ya se
       usa para feriados (cabecera más saturada, celdas casi blancas). */
    --weekend-row-bg: #fffcfa;
    --weekend-chip: #ffe7de;
    --holiday-header-bg: #ffe7c2;
    --holiday-header-text: #8a642b;
    --holiday-header-text-secondary: #a17c43;
    --holiday-header-border: #e8c99a;
    --holiday-cell-bg: #fffcf6;
    --holiday-divider: #f0e8da;
    --holiday-badge-bg: #fce8bd;
    --onboard-dot: #4f7cff;
    --onboard-dot-ring: #2e4fa8;
    --manual-dot: #d97706;
    --manual-dot-ring: #92400e;
    --override-warn-bg: #fef3e2;
    --override-warn-border: #fcd9a8;
    --ok-green-bg: #e1f5e9;
    --ok-green: #1e9e5a;
    --soft-shadow: 0 6px 20px rgba(23, 43, 77, 0.06);
    --soft-shadow-strong: 0 10px 28px rgba(23, 43, 77, 0.1);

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
  /* Botonera rediseñada (2026-11-15): barra de una sola fila dentro de una
     tarjeta blanca. Izquierda (.toolbar-main): fecha de inicio + acción
     primaria "Generar horario". Derecha (.toolbar-secondary): dos botones
     -menú (Configuración, Exportar) con desplegable (.toolbar-menu). */
  .gen-controls {
    display: flex;
    align-items: flex-end;
    gap: 12px;
    margin-bottom: 20px;
    padding: 14px 16px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow:
      0 1px 2px rgba(31, 39, 51, 0.05),
      0 4px 12px rgba(31, 39, 51, 0.04);
  }
  .toolbar-main {
    display: flex;
    align-items: flex-end;
    gap: 10px;
  }
  .toolbar-main .field label {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
    margin-bottom: 4px;
  }
  .toolbar-main .field input[type='date'] {
    height: 40px;
    padding: 0 10px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    transition:
      border-color 0.12s ease,
      box-shadow 0.12s ease;
  }
  .toolbar-main .field input[type='date']:focus {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-dim);
  }
  .toolbar-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 40px;
    padding: 0 14px;
    border-radius: 8px;
    white-space: nowrap;
    transition:
      background 0.12s ease,
      border-color 0.12s ease,
      box-shadow 0.12s ease;
  }
  .toolbar-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--accent-dim);
  }
  /* Botón "Generar horario", vista ORIGINAL: relleno del celeste de la
     cabecera de la tabla con texto azul oscuro (pedido 2026-11-15). En
     la vista moderna lo pisa ".ui-modern .btn.btn-generate" (contorno
     rojo). Solo este botón; los primarios de los modales siguen en
     ámbar (.btn-primary). ".btn.btn-generate" (2 clases) por la misma
     razón de especificidad que ".btn.toolbar-menu-btn". */
  .btn.btn-generate {
    background: var(--header-blue);
    border: 1.5px solid var(--header-blue-border);
    color: var(--header-blue-ink);
    font-weight: 600;
    transition:
      background 0.14s ease,
      color 0.14s ease,
      border-color 0.14s ease,
      box-shadow 0.14s ease;
  }
  .btn.btn-generate:hover:not(:disabled) {
    background: var(--header-blue-strong);
    border-color: var(--header-blue-border);
    color: var(--header-blue-ink);
    box-shadow: 0 2px 8px rgba(31, 58, 95, 0.16);
  }
  .btn.btn-generate:active:not(:disabled) {
    background: var(--header-blue-border);
    box-shadow: none;
  }
  .btn.btn-generate:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px rgba(207, 226, 243, 0.9);
  }
  /* ".btn.toolbar-menu-btn" (2 clases) a propósito: ".btn" se define más
     abajo en este archivo y, con la misma especificidad, pisaba el fondo
     blanco y dejaba el estado abierto más claro que el normal. */
  .btn.toolbar-menu-btn {
    background: var(--bg);
    border-color: var(--border);
    color: var(--text);
  }
  .btn.toolbar-menu-btn:hover:not(:disabled),
  .btn.toolbar-menu-btn.open {
    background: var(--surface);
    border-color: #c3cbd6;
  }
  .toolbar-menu-btn .chevron {
    transition: transform 0.12s ease;
  }
  .toolbar-menu-btn.open .chevron {
    transform: rotate(180deg);
  }
  .toolbar-menu-wrap {
    position: relative;
  }
  /* Botones flotantes "Configuración"/"Exportar" (confirmado 2026-11-17):
     salieron de la tarjeta de controles y quedan fijos en pantalla, para
     que sean fáciles de encontrar con 5 semanas de tabla debajo sin
     tener que volver a subir. Mismo botón y mismo menú de siempre
     (".toolbar-menu-btn"/".toolbar-menu"), solo cambia dónde viven y
     hacia dónde abre el menú (hacia arriba, porque ahora están abajo).
     z-index 40: por encima de la tabla y la cabecera (20), por debajo
     de los modales (100). */
  .floating-actions {
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 40;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 10px;
  }
  .floating-menu-wrap .toolbar-menu-btn {
    box-shadow: 0 8px 20px rgba(31, 39, 51, 0.18);
    width: 56px;
    height: 56px;
    padding: 0;
    gap: 0;
    border-radius: 50%;
  }
  .floating-menu-wrap .toolbar-menu-btn:hover:not(:disabled),
  .floating-menu-wrap .toolbar-menu-btn.open {
    box-shadow: 0 10px 24px rgba(31, 39, 51, 0.22);
  }
  /* El menú abre HACIA ARRIBA del botón, no hacia abajo (el botón vive
     pegado al borde inferior de la pantalla). */
  .floating-menu-wrap .toolbar-menu {
    top: auto;
    bottom: calc(100% + 8px);
  }
  @media (max-width: 720px) {
    .floating-actions {
      right: 16px;
      bottom: 16px;
    }
    .floating-menu-wrap .toolbar-menu-btn {
      width: 48px;
      height: 48px;
    }
  }
  .toolbar-menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    min-width: 270px;
    z-index: 30;
    padding: 6px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(31, 39, 51, 0.14);
    animation: horarios-fape-menu-in 0.12s ease;
  }
  @keyframes horarios-fape-menu-in {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .toolbar-menu {
      animation: none;
    }
    .toolbar-menu-btn .chevron {
      transition: none;
    }
  }
  .toolbar-menu-item {
    display: grid;
    grid-template-columns: 18px 1fr;
    align-items: center;
    column-gap: 10px;
    width: 100%;
    padding: 8px 10px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--text);
    font-family: var(--sans);
    text-align: left;
    cursor: pointer;
  }
  .toolbar-menu-item.has-badge {
    grid-template-columns: 18px 1fr auto;
  }
  .toolbar-menu-item svg {
    color: var(--text-muted);
  }
  .toolbar-menu-item:hover:not(:disabled),
  .toolbar-menu-item:focus-visible {
    outline: none;
    background: var(--surface);
  }
  .toolbar-menu-item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .toolbar-menu-title {
    display: block;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text);
  }
  .toolbar-menu-desc {
    display: block;
    font-size: 12px;
    color: var(--text-muted);
  }
  .toolbar-menu-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--text-muted);
    border: 1px solid var(--border);
    font-size: 11.5px;
    font-weight: 600;
  }
  .toolbar-menu-sep {
    height: 1px;
    background: var(--border);
    margin: 6px 4px;
  }
  .toolbar-menu-label {
    padding: 4px 10px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text-dim);
  }
  @media (max-width: 720px) {
    .gen-controls {
      flex-wrap: wrap;
    }
    .toolbar-main {
      flex: 1 1 100%;
      min-width: 0;
    }
    .toolbar-main .field {
      flex: 1 1 0;
      min-width: 0;
    }
    .toolbar-main .field input[type='date'] {
      width: 100%;
    }
    .toolbar-main .toolbar-btn {
      flex: 0 0 auto;
    }
    .toolbar-menu {
      max-width: calc(100vw - 32px);
    }
  }
  /* Teléfono: sin chevron y con menos relleno, para que los dos
     botones-menú quepan en una fila sin salirse de la tarjeta. */
  @media (max-width: 420px) {
    .toolbar-btn {
      padding: 0 10px;
      gap: 6px;
    }
    .toolbar-menu-btn .chevron {
      display: none;
    }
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
  /* 2026-11-17: se quitaron las reglas que forzaban ".week-table-wrap" y
     la tabla a su ancho mínimo de contenido durante la captura — dejaban
     un hueco grande a la derecha en pantallas anchas (la tabla no
     llegaba a llenar la tarjeta) y eran además la causa del bug anterior
     de la tabla en 1 000 000px. Con solo "overflow: visible" alcanza: en
     pantallas anchas la tabla ya llena la tarjeta sola (su "width: 100%"
     normal, sin tocar); en pantallas angostas su propio "min-width" la
     hace desbordar, y "overflow: visible" evita que esa parte se recorte
     al capturar. Verificado a 1920px y a 900px de ancho. */
  .capturing .table-wrap {
    overflow: visible;
  }
  /* El resaltado "en turno ahora" es solo para la pantalla en vivo: la
     exportación a imagen debe verse igual que antes de agregarlo (pedido
     explícito del usuario, 2026-11-17). Mismas reglas base, con selector
     ".app.capturing" (dos clases reales que coexisten en el mismo elemento
     durante la captura) para ganar por ESPECIFICIDAD, no por orden de
     aparición — un intento anterior solo con ".capturing" perdía el
     empate de especificidad contra ".table-modern" por aparecer antes en
     el archivo (bug real, confirmado con píxeles de un export real). */
  .app.capturing .schedule-table td .name-chip.chip-active-now {
    background: var(--brand-gray-light);
    color: var(--brand-gray);
    box-shadow: none;
  }
  .app.capturing .schedule-table td.weekend-col:not(.cell-empty):not(.cell-gap) .name-chip.chip-active-now {
    background: var(--weekend-chip);
    color: var(--brand-gray);
    box-shadow: none;
  }
  .app.capturing .schedule-table td .name-chip.chip-active-now::before {
    content: none;
  }
  /* La transición de 120ms del chip (pensada para el hover al arrastrar)
     deja un verde residual "a medio camino" en la imagen exportada si la
     captura ocurre antes de que termine de animar hacia el color de
     reposo. Durante la captura no debe animar: el cambio tiene que ser
     instantáneo (confirmado 2026-11-17, bug real visto en píxeles de un
     export real). */
  .app.capturing .name-chip {
    transition: none;
  }
  /* El punto de "asignación manual excepcional" es solo para la pantalla en
     vivo: la exportación a imagen no debe mostrarlo (pedido explícito del
     usuario, 2026-11-19). Selector ".app.capturing" por la misma razón de
     especificidad que las reglas de arriba: ".manual-dot" ya está scopeado
     bajo ".table-modern .manual-dot" (dos clases), así que hace falta
     ".app.capturing .manual-dot" (tres clases) para ganarle por
     especificidad, no por orden de aparición en el archivo. */
  .app.capturing .manual-dot {
    display: none;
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

  /* Fila semanal (diseño "Tarjetas por persona", 2026-11-15): solo la
     tabla del horario, a todo el ancho. El resumen por persona vive debajo,
     en un panel desplegable (.week-summary). */
  .week-row {
    display: block;
  }
  .week-summary-toggle {
    display: inline-flex;
    /* ".week-block" es una columna flex: sin esto el botón se estira a
       todo el ancho en vez de quedar como píldora a la izquierda. */
    align-self: flex-start;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
    padding: 4px 12px 4px 8px;
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 999px;
    font-family: var(--sans);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-muted);
    cursor: pointer;
  }
  .week-summary-toggle svg {
    width: 14px;
    height: 14px;
    transition: transform 120ms ease;
  }
  .week-summary-toggle.open svg {
    transform: rotate(180deg);
  }
  .week-summary-toggle:hover,
  .week-summary-toggle.open {
    background: var(--surface);
    color: var(--text);
  }
  .week-summary-toggle:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--accent-dim);
  }
  .week-summary {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 8px;
    margin-top: 8px;
    animation: horarios-fape-summary-in 120ms ease-out;
  }
  @keyframes horarios-fape-summary-in {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .week-summary {
      animation: none;
    }
    .week-summary-toggle svg {
      transition: none;
    }
  }
  .person-card {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 10px 12px;
  }
  .person-avatar {
    flex: none;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--surface-2);
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .person-body {
    min-width: 0;
  }
  .person-name {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text);
  }
  .person-meta {
    font-size: 12.5px;
    color: var(--text-muted);
  }
  .person-extra {
    font-size: 12px;
  }
  .person-vac {
    color: var(--c-vacaciones);
  }
  .person-hol {
    color: var(--c-feriado);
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
  /* Tabla "Por turno" al 100% del ancho disponible (confirmado
     2026-11-16). Sigue en table-layout: fixed: la primera columna queda
     fija y los días se reparten el resto EN PARTES IGUALES (width: auto),
     así las 5 semanas miden lo mismo porque comparten contenedor. El
     min-width conserva el piso anterior (80px por sub-columna): en
     pantallas angostas la tabla no se aplasta, scrollea dentro de
     .table-wrap como antes. --day-cols lo pone el render (días x
     sub-columnas). Estas reglas deben ir DESPUÉS de las de arriba
     (misma especificidad). */
  .schedule-table.turno-table {
    width: 100%;
    min-width: calc(150px + var(--day-cols, 14) * 80px);
  }
  .schedule-table.turno-table th:not(:first-child),
  .schedule-table.turno-table td:not(:first-child) {
    width: auto;
  }
  @media (min-width: 1500px) {
    .schedule-table.turno-table th:first-child,
    .schedule-table.turno-table td:first-child {
      width: 180px;
    }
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
  .coverage-conflict-hint {
    font-size: 12px;
    font-weight: 600;
    color: var(--manual-dot-ring);
    background: var(--override-warn-bg);
    border: 1px solid var(--override-warn-border);
    border-radius: var(--radius);
    padding: 8px 10px;
  }
  .coverage-actions-secondary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-top: 1px solid var(--border);
    padding-top: 12px;
    margin-top: 4px;
  }
  .coverage-actions-secondary p {
    font-size: 12px;
    color: var(--text-muted);
    margin: 0;
    max-width: 260px;
  }
  /* Cursor de clic en celdas "SIN COBERTURA" cubribles — SIN scope a
     .table-modern a propósito: la funcionalidad de cobertura manual
     excepcional funciona en las dos vistas (confirmado 2026-11-19). */
  .cell-coverable {
    cursor: pointer;
  }
  .toast-stack {
    position: fixed;
    left: 50%;
    bottom: 28px;
    transform: translateX(-50%);
    z-index: 150;
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: min(90vw, 440px);
    padding: 12px 16px;
    border-radius: 12px;
    background: var(--danger-bg);
    color: var(--danger);
    border: 1px solid #f3c6c0;
    box-shadow: 0 10px 30px rgba(31, 39, 51, 0.18);
    font-size: 13px;
    font-weight: 600;
    animation: toast-in 220ms ease-out;
  }
  .toast svg {
    flex: none;
  }
  .toast span {
    flex: 1;
  }
  .toast-close {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font-size: 13px;
    line-height: 1;
    padding: 0;
    opacity: 0.7;
  }
  .toast-close:hover {
    opacity: 1;
    background: rgba(0, 0, 0, 0.06);
  }
  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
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
  /* Fin de semana (Sábado y Domingo, confirmado 2026-11-16): cabecera en
     un celeste más intenso. Va ANTES de cyberday/feriado para que esos
     dos sigan ganando cuando coinciden con un fin de semana. */
  .schedule-table th.weekend-col {
    background: var(--weekend-head);
    color: var(--header-blue-ink);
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
  .schedule-table td.cell-gap {
    background: none;
  }
  /* Fin de semana: tinte celeste suave en toda la columna. No es un color
     por turno (esos siguen sin fondo), solo marca Sábado y Domingo. Debe
     ir DESPUÉS del bloque de arriba (misma especificidad). */
  .schedule-table td.weekend-col {
    background: var(--weekend-tint);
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

  /* ------------------------------------------------ vista moderna de la tabla
     (Soft UI, 2026-11-16, sobre el diseño "Cabecera roja" de 2026-11-15):
     mismo marcado que la original, solo otro tema. Todo bajo .table-modern. */

  /* Marcado nuevo: neutro/oculto en la vista original. */
  .week-head,
  .turno-icon,
  .d-icon,
  .corner-turno {
    display: none;
  }
  .turno-name {
    display: block;
  }

  /* Tarjeta por semana */
  .table-modern .weeks-wrap {
    gap: 18px;
  }
  .table-modern .week-block {
    position: relative;
    gap: 10px;
    padding: 14px 14px 12px;
    background: #ffffff;
    border: 1px solid var(--brand-border);
    border-radius: 18px;
    box-shadow: var(--soft-shadow);
  }
  .table-modern .week-block.is-current {
    box-shadow: var(--soft-shadow-strong);
  }
  .table-modern .week-block.is-current::before {
    content: '';
    position: absolute;
    left: 0;
    top: 14px;
    bottom: 14px;
    width: 4px;
    background: var(--brand-red);
    border-radius: 0 4px 4px 0;
    pointer-events: none;
  }
  .table-modern .week-head {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 32px;
  }
  .table-modern .week-head-icon {
    flex: none;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--brand-gray-light);
    color: var(--brand-gray-mid);
  }
  .table-modern .week-head-icon svg {
    width: 16px;
    height: 16px;
  }
  .table-modern .week-block.is-current .week-head-icon {
    background: var(--brand-red-tint);
    color: var(--brand-red);
  }
  .table-modern .week-head-title {
    font-size: 17px;
    font-weight: 700;
    color: var(--brand-gray);
    line-height: 1.2;
  }
  .table-modern .week-month {
    padding: 3px 10px;
    border-radius: 999px;
    background: var(--brand-gray-light);
    color: var(--brand-gray-mid);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }
  .table-modern .week-current-badge {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--brand-red-tint);
    color: var(--brand-red);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }
  .table-modern .week-current-badge .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--brand-red);
  }

  .table-modern .table-wrap {
    background: transparent;
    border: 0;
    border-radius: 0;
  }
  .table-modern .schedule-table {
    border: 0;
    border-collapse: separate;
    border-spacing: 0;
    /* Tipografía sans en toda la tabla moderna (la original sigue en
       mono): fechas, turnos y horarios se leen como interfaz, no como
       hoja de cálculo. */
    font-family: var(--sans);
  }
  .table-modern .schedule-table.turno-table {
    min-width: calc(200px + var(--day-cols, 14) * 76px);
  }
  .table-modern .schedule-table.turno-table th:first-child,
  .table-modern .schedule-table.turno-table td:first-child {
    width: 17%;
  }
  .table-modern .schedule-table th,
  .table-modern .schedule-table td {
    border: 0;
  }

  /* Cabecera de días */
  .table-modern .schedule-table thead th {
    height: 46px;
    padding: 4px 6px;
    background: var(--brand-red);
    color: #ffffff;
    border: 0;
    border-left: 1px solid rgba(255, 255, 255, 0.22);
    vertical-align: middle;
    text-align: center;
  }
  .table-modern .schedule-table thead th:first-child {
    position: sticky;
    left: 0;
    z-index: 3;
    border-left: 0;
    background: var(--brand-gray-light);
    color: var(--brand-gray);
    font-size: 12.5px;
    font-weight: 700;
    text-align: left;
    padding-left: 12px;
    border-radius: 10px;
  }
  .table-modern .corner-week {
    display: none;
  }
  .table-modern .corner-turno {
    display: inline;
  }
  .table-modern .schedule-table thead th.day-mon {
    border-top-left-radius: 10px;
    border-left: 0;
  }
  .table-modern .schedule-table thead th.day-fri {
    border-top-right-radius: 10px;
  }
  .table-modern .d-wrap {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .table-modern .d-icon {
    display: inline-flex;
  }
  .table-modern .d-icon svg {
    width: 15px;
    height: 15px;
  }
  /* Indicador de feriado en fin de semana (punto discreto dentro de
     ".d-wrap"), lo pone horarios-fape.ts. Oculto fuera de la vista
     moderna por si el marcado llegara a existir ahí (no debería). */
  .holiday-dot {
    display: none;
  }
  .table-modern .holiday-dot {
    display: inline-block;
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--holiday-badge-bg);
    box-shadow: 0 0 0 1px var(--holiday-header-text);
  }
  /* Punto de "nuevo ingreso" junto al nombre del turno Intermedio, visible
     solo en la semana que le toca (confirmado 2026-11-19). Igual patrón que
     ".holiday-dot": oculto por defecto, visible solo en la vista moderna. */
  .onboard-active-dot {
    display: none;
  }
  .table-modern .onboard-active-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 6px;
    border-radius: 50%;
    background: var(--onboard-dot);
    box-shadow: 0 0 0 1px var(--onboard-dot-ring);
    vertical-align: middle;
  }
  /* Punto de "cobertura manual excepcional" (confirmado 2026-11-19) —
     mismo patrón que ".onboard-active-dot": oculto por defecto, visible
     solo en la vista moderna. La funcionalidad (clic, modal, asignación)
     funciona en las dos vistas; solo este rastro decorativo es exclusivo
     de ".table-modern". */
  .manual-dot {
    display: none;
  }
  .table-modern .manual-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 6px;
    border-radius: 50%;
    background: var(--manual-dot);
    box-shadow: 0 0 0 1px var(--manual-dot-ring);
    vertical-align: middle;
  }
  .table-modern .d-text {
    display: inline-block;
    text-align: center;
    line-height: 1.25;
  }
  .table-modern .schedule-table thead th .d-date {
    font-size: 13px;
    font-weight: 700;
    color: #ffffff;
  }
  .table-modern .schedule-table thead th .d-name {
    font-size: 11px;
    font-weight: 500;
    color: rgba(255, 255, 255, 0.85);
  }
  /* Fin de semana: coral suave (reemplaza al rojo profundo). Va ANTES de
     feriado/cyberday para que esos sigan ganando si coinciden. */
  .table-modern .schedule-table thead th.weekend-col {
    background: var(--weekend-coral);
    color: var(--weekend-coral-ink);
    border: 1px solid var(--weekend-coral-border);
    border-bottom: 1px solid var(--weekend-coral-border);
    box-shadow: none;
  }
  .table-modern .schedule-table thead th.weekend-col .d-date,
  .table-modern .schedule-table thead th.weekend-col .d-name {
    color: var(--weekend-coral-ink);
  }
  .table-modern .schedule-table thead th.weekend-col.day-sat {
    border-top-left-radius: 10px;
  }
  .table-modern .schedule-table thead th.weekend-col.day-sun {
    border-top-right-radius: 10px;
  }
  /* Feriado en día laborable: identidad "champagne", una fecha especial,
     no una alerta (confirmado 2026-11-17 — REEMPLAZA el blanco+borde rojo
     anterior). Va DESPUÉS de ".weekend-col" a secas para poder perder
     contra la regla siguiente cuando el feriado cae sábado o domingo. */
  .table-modern .schedule-table thead th.holiday-col {
    background: var(--holiday-header-bg);
    color: var(--holiday-header-text);
    font-weight: 700;
    border: 1px solid var(--holiday-header-border);
    box-shadow: none;
  }
  .table-modern .schedule-table thead th.holiday-col .d-date {
    color: var(--holiday-header-text);
  }
  .table-modern .schedule-table thead th.holiday-col .d-name {
    color: var(--holiday-header-text-secondary);
  }
  /* Feriado que ADEMÁS es fin de semana: gana el coral (regla de
     prioridad pedida por el usuario) — el champagne de arriba no debe
     verse ahí. Se avisa con el punto ".holiday-dot" en vez de cambiar de
     color. Dos clases, más específico que ".holiday-col" solo, así gana
     sin importar el orden. */
  .table-modern .schedule-table thead th.weekend-col.holiday-col {
    background: var(--weekend-coral);
    color: var(--weekend-coral-ink);
    border: 1px solid var(--weekend-coral-border);
    box-shadow: none;
  }
  .table-modern .schedule-table thead th.weekend-col.holiday-col .d-date,
  .table-modern .schedule-table thead th.weekend-col.holiday-col .d-name {
    color: var(--weekend-coral-ink);
  }
  .table-modern .schedule-table thead th.cyberday-col {
    background: #ffd94a;
    color: var(--brand-gray);
    border-color: transparent;
    box-shadow: none;
  }
  .table-modern .schedule-table thead th.cyberday-col .d-date,
  .table-modern .schedule-table thead th.cyberday-col .d-name {
    color: var(--brand-gray);
  }
  .table-modern .schedule-table thead th.cyberday-col.holiday-col {
    color: var(--brand-red);
    font-weight: 700;
    box-shadow: none;
  }
  .table-modern .schedule-table thead th.cyberday-col.holiday-col .d-date,
  .table-modern .schedule-table thead th.cyberday-col.holiday-col .d-name {
    color: var(--brand-red);
  }

  /* Columna "Turno" */
  .table-modern .schedule-table tbody th {
    background: #ffffff;
    color: var(--brand-gray);
    font-weight: 600;
    border-top: 1px solid var(--brand-border);
    text-align: left;
    vertical-align: middle;
    padding: 5px 8px 5px 4px;
  }
  .table-modern .schedule-table tbody tr:first-child th {
    border-top: 0;
  }
  .table-modern .turno-cell {
    display: flex;
    align-items: center;
    gap: 10px;
    justify-content: flex-start;
  }
  .table-modern .turno-icon {
    flex: none;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .table-modern .turno-icon svg {
    width: 16px;
    height: 16px;
  }
  .table-modern .turno-icon-madrugada {
    background: #eeeafb;
    color: #6b5bd6;
  }
  .table-modern .turno-icon-manana {
    background: #fff1e0;
    color: #f0932b;
  }
  .table-modern .turno-icon-intermedio {
    background: #ffebd6;
    color: #ee7b1c;
  }
  .table-modern .turno-icon-tarde {
    background: #f1eefb;
    color: #8577dc;
  }
  .table-modern .turno-text {
    display: flex;
    flex-wrap: wrap;
    column-gap: 8px;
    align-items: baseline;
    min-width: 0;
  }
  .table-modern .turno-name {
    display: inline;
    font-size: 13px;
    font-weight: 700;
    color: var(--brand-gray);
  }
  .table-modern .schedule-table tbody th .turno-hours {
    font-size: 11.5px;
    font-weight: 400;
    color: var(--brand-gray-mid);
  }

  /* Cuerpo */
  .table-modern .schedule-table td {
    height: 38px;
    padding: 5px 4px;
    background: #ffffff;
    border-top: 1px solid var(--brand-border);
    vertical-align: middle;
  }
  .table-modern .schedule-table td.holiday-col:not(.weekend-col) {
    border-top-color: var(--holiday-divider);
  }
  .table-modern .schedule-table tbody tr:first-child td {
    border-top: 0;
  }
  .table-modern .schedule-table td.day-start {
    border-left: 1px solid #f1f3f7;
  }
  .table-modern .schedule-table td.day-start.is-sat {
    border-left-color: var(--weekend-coral-border);
  }
  .table-modern .schedule-table td.cell-Mañana,
  .table-modern .schedule-table td.cell-Intermedio,
  .table-modern .schedule-table td.cell-Tarde,
  .table-modern .schedule-table td.cell-Madrugada,
  .table-modern .schedule-table td.cell-Descanso,
  .table-modern .schedule-table td.cell-Feriado,
  .table-modern .schedule-table td.cell-Vacaciones {
    color: var(--brand-gray);
  }
  .table-modern .schedule-table td.weekend-col {
    background: var(--weekend-row-bg);
  }
  /* Celdas de un feriado en día laborable: fondo champagne casi
     imperceptible. En fin de semana NO se toca (gana el coral, igual
     que en la cabecera): por eso ":not(.weekend-col)". */
  .table-modern .schedule-table td.holiday-col:not(.weekend-col) {
    background: var(--holiday-cell-bg);
    box-shadow: none;
  }
  .table-modern .schedule-table td.holiday-col.weekend-col {
    box-shadow: none;
  }
  .table-modern .schedule-table td.day-start.holiday-col:not(.weekend-col) {
    border-left-color: var(--holiday-divider);
  }
  /* Turnos de 2 personas: los dos nombres se juntan al centro del día. */
  .table-modern .schedule-table td.sub-first {
    text-align: right;
    padding-right: 3px;
  }
  .table-modern .schedule-table td.sub-last {
    text-align: left;
    padding-left: 3px;
  }
  .table-modern .name-chip {
    display: inline-block;
    max-width: 100%;
    background: var(--brand-gray-light);
    color: var(--brand-gray);
    border-radius: 999px;
    height: 26px;
    line-height: 26px;
    padding: 0 10px;
    font-family: var(--sans);
    font-size: 12.5px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    vertical-align: middle;
    transition: background 120ms ease;
  }
  .table-modern .schedule-table td.weekend-col:not(.cell-empty):not(.cell-gap) .name-chip {
    background: var(--weekend-chip);
    box-shadow: none;
  }
  .table-modern .schedule-table td[draggable='true'] .name-chip {
    cursor: grab;
  }
  .table-modern .schedule-table td[draggable='true']:hover .name-chip {
    background: #e3e7ef;
  }
  .table-modern .schedule-table td.weekend-col[draggable='true']:hover .name-chip {
    background: #ffd9ca;
  }
  /* Colaborador "en turno ahora" (confirmado 2026-11-17, rediseñado el
     mismo día para calcar la píldora "Listo" del header: fondo verde
     suave + texto verde + punto, en vez de verde sólido + texto blanco).
     Solo columna de hoy y tarjeta de semana actual. Gana por
     especificidad/orden al chip de fin de semana y sobrevive al hover
     (no debe apagarse al pasar el mouse para arrastrar). El punto es un
     ::before puramente CSS, no toca el marcado del componente. */
  .table-modern .schedule-table td .name-chip.chip-active-now {
    background: var(--ok-green-bg);
    color: var(--ok-green);
    box-shadow: none;
  }
  .table-modern .schedule-table td .name-chip.chip-active-now::before {
    content: '';
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-right: 6px;
    border-radius: 50%;
    background: var(--ok-green);
    vertical-align: middle;
  }
  .table-modern .schedule-table td.weekend-col:not(.cell-empty):not(.cell-gap) .name-chip.chip-active-now {
    background: var(--ok-green-bg);
    color: var(--ok-green);
    box-shadow: none;
  }
  .table-modern .schedule-table td[draggable='true']:hover .name-chip.chip-active-now,
  .table-modern .schedule-table td.weekend-col[draggable='true']:hover .name-chip.chip-active-now {
    background: var(--ok-green-bg);
    color: var(--ok-green);
  }
  /* Laptop (<= 1400px de ventana): piso más bajo y píldoras un poco más
     compactas para que las 8 columnas entren sin scroll desde ~1280px.
     Con 72px por sub-columna un nombre de 8 letras ("Patricia") sigue
     entrando completo; por debajo de eso la tabla scrollea, no se
     aplasta. */
  @media (max-width: 1400px) {
    .table-modern .schedule-table.turno-table {
      min-width: calc(180px + var(--day-cols, 14) * 72px);
    }
    .table-modern .schedule-table.turno-table th:first-child,
    .table-modern .schedule-table.turno-table td:first-child {
      width: 16%;
    }
    .table-modern .name-chip {
      padding: 0 8px;
      font-size: 12px;
    }
    /* En este ancho el horario no cabe al lado de los nombres largos
       (Madrugada, Intermedio) y sí al lado de "Tarde": se fuerza debajo
       en todos para que las 4 filas midan lo mismo. */
    .table-modern .schedule-table .turno-cell .turno-text {
      flex-direction: column;
      align-items: flex-start;
      row-gap: 0;
    }
  }
  .table-modern .schedule-table td.cell-empty {
    color: #b8c0cc;
    letter-spacing: 0.08em;
  }
  .table-modern .schedule-table td.cell-empty:not(.sub-first):not(.sub-last) {
    text-align: center;
  }
  .table-modern .schedule-table td.cell-empty .name-chip {
    background: none;
    color: #b8c0cc;
    height: auto;
    line-height: inherit;
    padding: 0;
    font-family: inherit;
    font-size: inherit;
    font-weight: inherit;
  }
  .table-modern .schedule-table td.cell-gap .name-chip {
    background: var(--brand-red-tint);
    color: var(--brand-red-dark);
    font-weight: 600;
  }
  .table-modern .schedule-table td.drag-over {
    background: var(--brand-red-tint);
    outline: 2px dashed var(--brand-red);
    outline-offset: -2px;
  }
  /* El destello va en box-shadow (no en background) para que al terminar
     la celda conserve su fondo, también el coral del fin de semana. */
  @keyframes horarios-fape-swap-flash-modern {
    0% {
      box-shadow: inset 0 0 0 100px var(--brand-red-tint);
    }
    100% {
      box-shadow: inset 0 0 0 100px rgba(255, 232, 232, 0);
    }
  }
  .table-modern .schedule-table td.swap-flash {
    animation: horarios-fape-swap-flash-modern 0.6s ease-out;
  }
  /* Leyenda moderna: la muestra "sin cobertura" usa el estilo de la etiqueta. */
  .legend.table-modern .legend-swatch.cell-gap {
    background: var(--brand-red-tint);
    border: 1px solid var(--brand-red);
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

  /* ---------------------------------------------------------- spinner de acción (botón) */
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
  /* Modal "Nuevo ingreso" */
  .modal-hint {
    margin: 0 0 12px;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--text-muted);
  }
  .onboard-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 14px 0 6px;
  }
  .onboard-list-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
  }
  .onboard-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }
  .onboard-row-text {
    flex: 1;
    font-size: 13px;
    color: var(--text);
  }
  .onboard-row-remove {
    background: none;
    border: none;
    color: var(--danger);
    cursor: pointer;
    font-size: 14px;
    padding: 2px 6px;
    border-radius: var(--radius);
  }
  .onboard-row-remove:hover {
    background: var(--danger-bg);
  }
  /* Modal "Estado de la semana anterior" (2026-11-14): nombre flexible +
     2 selects de ancho parejo; scrollea si la lista es larga. */
  .prev-state-grid {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 8px 0 14px;
    overflow-y: auto;
    min-height: 0;
  }
  .prev-state-head,
  .prev-state-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 150px 150px;
    gap: 10px;
    align-items: center;
  }
  .prev-state-head {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text-muted);
    padding: 0 10px;
  }
  .prev-state-row {
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }
  .prev-state-name {
    font-weight: 600;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .prev-state-row select {
    width: 100%;
    background: var(--bg);
    border: 1px solid var(--border);
    color: var(--text);
    padding: 6px 8px;
    border-radius: var(--radius);
    font-family: var(--sans);
    font-size: 13px;
  }
  .prev-state-row select:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
  @media (max-width: 600px) {
    .prev-state-head {
      display: none;
    }
    .prev-state-row {
      grid-template-columns: 1fr;
    }
    .modal-actions {
      flex-wrap: wrap;
    }
  }

  /* ---------------------------------------------------------- logo en la cabecera */
  /* Logo de Farmacias Peruanas a la izquierda del título, en ambas
     vistas (pedido 2026-11-15). Reemplaza al ícono del reloj (".brand-mark",
     eliminado a pedido del usuario). Fondo transparente (src/assets). */
  .brand-divider {
    width: 1px;
    height: 30px;
    background: var(--border);
    margin: 0 4px;
    flex-shrink: 0;
  }
  .brand-logo {
    height: 34px;
    width: auto;
    display: block;
    flex-shrink: 0;
  }
  @media (max-width: 600px) {
    .brand-divider {
      display: none;
    }
    .brand-logo {
      height: 24px;
    }
  }

  /* ---------------------------------------------------------- tema corporativo (vista moderna) */
  /* ".ui-modern" se pone en ".app" cuando la tabla está en vista moderna.
     Soft UI (2026-11-16): fondo gris-lavanda, tarjetas blancas con sombra
     suave, botón primario relleno rojo en cápsula. En vista original nada
     de esto aplica. */
  .pill-dot,
  .date-icon {
    display: none;
  }
  .ui-modern {
    background: var(--soft-bg);
  }
  .ui-modern .layout {
    background: transparent;
  }
  .ui-modern .panel,
  .ui-modern .results-panel {
    background: transparent;
    border: 0;
  }

  /* Encabezado */
  .ui-modern .topbar {
    position: sticky;
    overflow: hidden;
    min-height: 80px;
    padding: 12px 28px;
    background: #ffffff;
    border-bottom: 1px solid var(--brand-border);
  }
  .ui-modern .topbar::before,
  .ui-modern .topbar::after {
    content: '';
    position: absolute;
    border-radius: 50%;
    background: var(--brand-red);
    pointer-events: none;
  }
  .ui-modern .topbar::before {
    width: 300px;
    height: 300px;
    top: -190px;
    right: -70px;
    opacity: 0.08;
  }
  .ui-modern .topbar::after {
    width: 150px;
    height: 150px;
    bottom: -100px;
    right: 210px;
    opacity: 0.06;
  }
  .ui-modern .brand,
  .ui-modern .topbar-actions {
    position: relative;
    z-index: 1;
  }
  .ui-modern .brand-divider {
    background: var(--brand-border);
  }
  .ui-modern .brand h1 {
    font-size: 21px;
    font-weight: 700;
    color: var(--brand-gray);
    letter-spacing: 0;
  }
  .ui-modern .brand p {
    font-family: var(--sans);
    font-size: 13px;
    color: var(--brand-gray-mid);
    margin: 2px 0 0;
  }
  .ui-modern .pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px;
    font-family: var(--sans);
    font-size: 13px;
    font-weight: 600;
  }
  .ui-modern .pill-done {
    background: var(--ok-green-bg);
    color: var(--ok-green);
    border-color: var(--ok-green-bg);
  }
  .ui-modern .pill-done .pill-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ok-green);
  }

  /* Móvil: el título no debe montarse sobre el logo ni el estado. */
  @media (max-width: 600px) {
    .ui-modern .topbar {
      min-height: 64px;
      padding: 10px 16px;
    }
    .ui-modern .brand h1 {
      font-size: 16px;
      line-height: 1.2;
    }
    .ui-modern .brand p {
      display: none;
    }
    .ui-modern .topbar::after {
      display: none;
    }
  }

  /* Móvil (<= 600px): controles en dos filas limpias, cabecera de semana
     que envuelve en vez de cortarse, y columna de turnos más angosta
     para que se vean más días a la vez. */
  @media (max-width: 600px) {
    .ui-modern .toolbar-main {
      flex-wrap: wrap;
    }
    .ui-modern .toolbar-main .field {
      flex: 1 1 0;
    }
    .ui-modern .toolbar-main .field label {
      white-space: nowrap;
    }
    .ui-modern .toolbar-main .toolbar-btn {
      flex: 1 1 100%;
      justify-content: center;
    }
    .table-modern .week-head {
      flex-wrap: wrap;
      row-gap: 6px;
    }
    .table-modern .week-head-title {
      white-space: nowrap;
      font-size: 16px;
    }
    .table-modern .schedule-table.turno-table th:first-child,
    .table-modern .schedule-table.turno-table td:first-child {
      width: 150px;
    }
    .table-modern .schedule-table.turno-table {
      min-width: calc(150px + var(--day-cols, 14) * 72px);
    }
  }

  /* Los modales se renderizan fuera de ".app"; ".modal-layer" no genera
     caja y solo les pasa la clase del tema. */
  .modal-layer {
    display: contents;
  }
  /* Modales: mismo lenguaje (esquinas amplias, acción principal en rojo
     corporativo en cápsula). Solo en la vista moderna. */
  .ui-modern .modal {
    border: 1px solid var(--brand-border);
    border-radius: 18px;
    box-shadow: 0 18px 48px rgba(23, 43, 77, 0.18);
  }
  .ui-modern .modal .btn {
    border-radius: 999px;
    transition:
      background 150ms ease,
      box-shadow 150ms ease;
  }
  .ui-modern .modal .btn.btn-primary {
    background: var(--brand-red);
    border-color: var(--brand-red);
    color: #ffffff;
  }
  .ui-modern .modal .btn.btn-primary:hover:not(:disabled) {
    background: var(--brand-red-dark);
    border-color: var(--brand-red-dark);
  }
  .ui-modern .modal .btn:focus-visible {
    outline: 2px solid rgba(229, 30, 38, 0.35);
    outline-offset: 2px;
  }

  /* Panel de controles */
  .ui-modern .gen-controls {
    background: #ffffff;
    border: 1px solid var(--brand-border);
    border-radius: 18px;
    box-shadow: var(--soft-shadow);
  }
  .ui-modern .toolbar-main {
    align-items: flex-end;
    gap: 12px;
  }
  .ui-modern .date-icon {
    flex: none;
    width: 38px;
    height: 38px;
    margin-bottom: 1px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--brand-red-tint);
    color: var(--brand-red);
  }
  .ui-modern .date-icon svg {
    width: 18px;
    height: 18px;
  }
  .ui-modern .toolbar-main .field label {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--brand-gray-mid);
  }
  .ui-modern .toolbar-main .field input[type='date'] {
    border: 1px solid var(--brand-border);
    border-radius: 12px;
    color: var(--brand-gray);
    font-family: var(--sans);
    font-weight: 600;
  }
  .ui-modern .toolbar-main .field input[type='date']:focus {
    border-color: var(--brand-red);
    box-shadow: 0 0 0 3px var(--brand-red-tint);
  }
  .ui-modern .btn.btn-generate {
    height: 42px;
    padding: 0 22px;
    background: var(--brand-red);
    border: 0;
    border-radius: 999px;
    color: #ffffff;
    box-shadow: 0 6px 16px rgba(229, 30, 38, 0.28);
    transition:
      background 150ms ease,
      box-shadow 150ms ease,
      transform 150ms ease;
  }
  .ui-modern .btn.btn-generate:hover:not(:disabled) {
    background: var(--brand-red-dark);
    color: #ffffff;
    box-shadow: 0 8px 20px rgba(229, 30, 38, 0.36);
  }
  .ui-modern .btn.btn-generate:active:not(:disabled) {
    background: var(--brand-red-dark);
    box-shadow: 0 3px 8px rgba(229, 30, 38, 0.28);
  }
  .ui-modern .btn.toolbar-menu-btn {
    height: 42px;
    padding: 0 16px;
    background: #ffffff;
    border: 1px solid var(--brand-border);
    border-radius: 999px;
    color: var(--brand-gray);
    box-shadow: 0 1px 2px rgba(23, 43, 77, 0.04);
    transition:
      background 150ms ease,
      box-shadow 150ms ease;
  }
  .ui-modern .btn.toolbar-menu-btn:hover:not(:disabled),
  .ui-modern .btn.toolbar-menu-btn.open {
    background: var(--brand-gray-light);
    border-color: var(--brand-border);
  }
  .ui-modern .floating-menu-wrap .toolbar-menu-btn {
    box-shadow: 0 8px 22px rgba(23, 43, 77, 0.16);
    width: 56px;
    height: 56px;
    padding: 0;
    gap: 0;
    border-radius: 50%;
  }
  .ui-modern .floating-menu-wrap .toolbar-menu-btn:hover:not(:disabled),
  .ui-modern .floating-menu-wrap .toolbar-menu-btn.open {
    box-shadow: 0 10px 26px rgba(23, 43, 77, 0.2);
  }
  .ui-modern .toolbar-menu {
    border: 1px solid var(--brand-border);
    border-radius: 14px;
    box-shadow: var(--soft-shadow-strong);
  }

  /* Foco visible */
  .ui-modern .btn:focus-visible,
  .ui-modern .toolbar-btn:focus-visible,
  .ui-modern .week-summary-toggle:focus-visible,
  .ui-modern .toolbar-menu-item:focus-visible,
  .ui-modern input:focus-visible,
  .ui-modern select:focus-visible {
    outline: 2px solid rgba(229, 30, 38, 0.35);
    outline-offset: 2px;
  }
  .ui-modern .toolbar-menu-item:focus-visible {
    outline-offset: -2px;
  }
  .ui-modern .toolbar-main .field input[type='date']:focus-visible {
    outline: 2px solid rgba(229, 30, 38, 0.35);
    outline-offset: 2px;
  }
  .ui-modern .btn.btn-generate:focus-visible {
    outline: 2px solid rgba(229, 30, 38, 0.35);
    outline-offset: 2px;
    box-shadow: 0 6px 16px rgba(229, 30, 38, 0.28);
  }
  .ui-modern .btn.toolbar-menu-btn:focus-visible {
    box-shadow: 0 1px 2px rgba(23, 43, 77, 0.04);
  }

  /* Resumen semanal */
  .ui-modern .week-summary-toggle {
    background: #ffffff;
    border-color: var(--brand-border);
    color: var(--brand-gray);
    box-shadow: 0 1px 2px rgba(23, 43, 77, 0.05);
    transition:
      background 140ms ease,
      color 140ms ease;
  }
  .ui-modern .week-summary-toggle:hover,
  .ui-modern .week-summary-toggle[aria-expanded='true'] {
    background: var(--brand-gray-light);
    color: var(--brand-gray);
  }
  .ui-modern .week-summary-toggle[aria-expanded='true'] svg {
    color: var(--brand-red);
  }
  .ui-modern .week-summary {
    animation: horarios-fape-summary-in-modern 160ms ease-out;
  }
  @keyframes horarios-fape-summary-in-modern {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  .ui-modern .person-card {
    border-color: var(--brand-border);
    border-radius: 14px;
  }
  .ui-modern .person-avatar {
    background: var(--brand-red-tint);
    color: var(--brand-red);
  }
  .ui-modern .person-name {
    color: var(--brand-gray);
  }
  .ui-modern .person-meta {
    color: var(--brand-gray-mid);
  }
  .ui-modern .person-vac,
  .ui-modern .person-hol {
    color: var(--brand-red-dark);
  }

  @media (max-width: 720px) {
    .ui-modern .topbar {
      padding: 10px 16px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ui-modern .week-summary,
    .table-modern .schedule-table td.swap-flash {
      animation: none;
    }
    .ui-modern .btn,
    .ui-modern .week-summary-toggle,
    .table-modern .name-chip {
      transition: none;
    }
  }

  /* ---------------------------------------------------------- estado de carga
     Botón "Generar horario" con spinner + skeleton del horario. El skeleton
     reutiliza el marcado/medidas de la tabla real (mismas clases base). */
  :host {
    --skel-base: #e6eaf0;
    --skel-shine: #f3f5f9;
  }
  .ui-modern,
  .table-modern {
    --skel-base: #e9ecf2;
    --skel-shine: #f6f7fa;
  }
  @keyframes horarios-fape-skel {
    0% {
      background-position: 200% 0;
    }
    100% {
      background-position: -200% 0;
    }
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .btn-spinner {
    display: inline-block;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 2px solid currentColor;
    border-right-color: transparent;
    animation: horarios-fape-spin 0.7s linear infinite;
    flex: none;
  }
  .btn.btn-generate {
    min-width: 168px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .ui-modern .btn.btn-generate {
    min-width: 186px;
  }
  .btn.btn-generate:disabled,
  .btn.btn-generate.is-loading {
    opacity: 1;
    cursor: progress;
  }
  .ui-modern .btn.btn-generate:disabled,
  .ui-modern .btn.btn-generate.is-loading {
    box-shadow: 0 3px 10px rgba(229, 30, 38, 0.2);
  }

  .skel,
  .table-modern .week-head-icon.skel,
  .table-modern .week-month.skel {
    display: inline-block;
    vertical-align: middle;
    box-sizing: border-box;
    border-radius: 6px;
    background: linear-gradient(90deg, var(--skel-base) 0%, var(--skel-shine) 50%, var(--skel-base) 100%);
    background-size: 200% 100%;
    animation: horarios-fape-skel 1.4s ease-in-out infinite;
  }
  .skel-circle,
  .table-modern .week-head-icon.skel {
    border-radius: 50%;
  }
  .skel-pill,
  .table-modern .week-month.skel {
    border-radius: 999px;
  }
  .skel-line {
    height: 10px;
  }
  .skeleton-wrap,
  .week-block.is-skeleton {
    pointer-events: none;
    user-select: none;
  }

  /* Encabezado de semana (solo visible en moderna: .week-head ya se oculta
     en la original). */
  .table-modern .week-head-icon.skel {
    padding: 0;
  }
  .skel-title {
    width: 150px;
    height: 16px;
  }
  .table-modern .week-month.skel {
    padding: 0;
  }
  .skel-month {
    width: 96px;
    height: 22px;
  }

  /* Cabecera de días: neutra en las dos vistas. */
  .schedule-table.skeleton-table thead th {
    background: var(--surface-2);
    color: transparent;
    box-shadow: none;
  }
  .table-modern .schedule-table.skeleton-table thead th,
  .table-modern .schedule-table.skeleton-table thead th.skel-day,
  .table-modern .schedule-table.skeleton-table thead th.weekend-col {
    background: var(--brand-gray-light);
    border: 0;
    border-left: 1px solid rgba(255, 255, 255, 0.7);
    box-shadow: none;
  }
  .table-modern .schedule-table.skeleton-table thead th.day-mon {
    border-left: 0;
  }
  .table-modern .schedule-table.skeleton-table thead th:first-child {
    border-left: 0;
  }
  .skeleton-table thead .skel {
    --skel-base: #d9dee7;
    --skel-shine: #e9edf3;
  }
  .skel-corner {
    width: 48px;
    height: 12px;
  }
  .skel-date {
    display: block;
    width: 38px;
    height: 12px;
    margin: 0 auto 5px;
  }
  .skel-dayname {
    display: block;
    width: 22px;
    height: 9px;
    margin: 0 auto;
  }

  /* Columna de turnos */
  .skel-turno-icon {
    display: none;
    width: 28px;
    height: 28px;
  }
  .table-modern .skel-turno-icon {
    display: inline-block;
    flex: none;
  }
  .skeleton-table .turno-text {
    display: block;
  }
  .table-modern .skeleton-table .turno-text {
    display: flex;
  }
  .skel-turno-name {
    display: block;
    width: 78px;
    height: 12px;
    margin-bottom: 6px;
  }
  .skel-turno-hours {
    display: block;
    width: 96px;
    height: 9px;
  }
  .table-modern .skel-turno-name,
  .table-modern .skel-turno-hours {
    margin-bottom: 0;
  }

  /* Píldoras de las celdas */
  .schedule-table td .skel-pill {
    height: 12px;
    max-width: 100%;
    border-radius: 4px;
  }
  .table-modern .schedule-table td .skel-pill {
    height: 26px;
    border-radius: 999px;
  }
  .schedule-table td.weekend-col {
    --skel-base: #d5e3f2;
    --skel-shine: #e6eff8;
  }
  .table-modern .schedule-table td.weekend-col {
    --skel-base: #f6ddd3;
    --skel-shine: #fcece5;
  }

  .skel-summary-toggle {
    align-self: flex-start;
    width: 168px;
    height: 27px;
    margin-top: 8px;
  }
  /* Vista original: alturas MEDIDAS en pantalla sobre la tabla real
     (cabecera 46px, filas 49px) para que al terminar de cargar nada
     salte. En la moderna las alturas ya coinciden por las reglas de la
     tabla real, por eso esto se limita a la original. Si cambia el alto
     de la tabla original, volver a medir. */
  .tab-panel:not(.table-modern) .schedule-table.skeleton-table thead th {
    height: 46px;
  }
  .tab-panel:not(.table-modern) .schedule-table.skeleton-table tbody th,
  .tab-panel:not(.table-modern) .schedule-table.skeleton-table tbody td {
    height: 49px;
  }

  @media (prefers-reduced-motion: reduce) {
    .skel,
    .table-modern .week-head-icon.skel,
    .table-modern .week-month.skel {
      animation: none;
      background: var(--skel-base);
    }
    .btn-spinner {
      animation: none;
    }
  }
`;
