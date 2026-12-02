# Interfaz: decisiones de diseño del componente

Detalle completo de `src/components/horarios-fape.ts`,
`src/styles/shared-styles.ts` y `src/core/excel-export.ts`, movido tal
cual desde CLAUDE.md el 2026-11-16 para no cargarlo en cada sesión.
**Leer la sección que corresponda antes de tocar esa parte de la
interfaz.** Varias secciones antiguas describen cosas ya reemplazadas:
cada una lo dice en su título o en una nota al inicio; ante la duda,
manda la sección más reciente y el resumen de CLAUDE.md.

## Vista moderna rediseñada: "Soft UI – Spherical Corporate Design" (confirmado 2026-11-16 — REEMPLAZA el look "Cabecera roja")

El usuario pasó un prompt maestro de 21 secciones + una imagen de
referencia. Se aplicó **solo a la vista moderna** (`.ui-modern` /
`.table-modern`); **la vista original no cambió** y sigue en
Configuración → "Vista de la tabla". Sigue siendo el mismo marcado para
ambas vistas: todo elemento nuevo está oculto por defecto y solo se
muestra bajo las clases del tema. **No duplicar el render.**

Decisiones de esta especificación que **pisan cosas confirmadas antes**
(valen las nuevas, son posteriores y explícitas):

- Cabecera de Sábado/Domingo: **coral tenue** (`--weekend-coral`
  #FFE9DC, texto #B94A36) con ícono chico; ya no rojo profundo. El
  pedido anterior ("mantener el rojo") quedó reemplazado por este.
  Toda la columna va en coral y sus píldoras en `--weekend-chip`.
- Botón "Generar horario" en moderna: **relleno rojo en cápsula** (antes
  contorno rojo). En la vista original sigue celeste.
- Paleta: el usuario dio los códigos, así que los tokens `--brand-*` ya
  no son estimados: rojo #E51E26, rojo profundo #B71919, rojo suave
  #FFE8E8, texto #172B4D (`--brand-gray`), secundario #718096, gris
  perla #F0F2F6, bordes #E7EAF0, fondo `--soft-bg` #F4F5FA.
- La columna de turnos lleva íconos con color suave (luna violeta,
  amanecer/sol naranja). Las celdas siguen SIN color por turno.
- En moderna el rango de la semana vuelve a ir en un encabezado propio
  de la tarjeta (`.week-head`) y la esquina de la tabla dice "Turno"
  (`.corner-turno`); en la original la esquina sigue mostrando el rango
  (`.corner-week`).

Piezas:

- **Semana actual**: `_currentWeekIndex(data, todayIso)` (fecha local,
  -1 si ninguna semana contiene hoy → sin etiqueta) pone `is-current`
  en `.week-block`: etiqueta "Semana actual", acento rojo a la
  izquierda, sombra más marcada. `_weekMonthLabel(dates)` da el mes con
  más días de la semana ("Diciembre 2026" para Nov 30 – Dic 6). Ambos
  cubiertos por `test/week-header.test.ts`.
- Tabla: `border-collapse: separate` (solo en moderna, hace falta para
  los radios), tipografía sans, primera columna 17% (16% hasta 1400 px,
  150 px en móvil), separador vertical sutil por día (`td.day-start`),
  y `is-sat` marca el borde laborables | fin de semana.
- Píldoras (`.name-chip`): 26 px de alto, con `text-overflow: ellipsis`
  solo como último recurso y `title` con el nombre completo. A 1280 px
  de ventana entran las 8 columnas sin scroll y sin recortar nombres de
  hasta 8 letras; nombres más largos se recortarían en ese ancho.
- Hasta 1400 px el horario del turno va siempre debajo del nombre, para
  que las 4 filas midan igual.
- **Modales**: se renderizan fuera de `.app`, por eso existe
  `.modal-layer` (`display: contents`) que les pasa `ui-modern`. En
  moderna el botón principal de los modales es rojo (en la original
  sigue ámbar). Si se agrega un modal, va dentro de esa capa.
- Decoración: 2 círculos rojos muy tenues en el encabezado
  (`::before`/`::after` de `.topbar`). No se agregó el lema ni el patrón
  de puntos de la imagen de referencia (no estaban en el texto).
- `swap-flash` en moderna anima `box-shadow` inset en vez del fondo,
  para que en fin de semana no termine en blanco.
- **No verificado en pantalla**: descarga de imagen y de Excel, un
  arrastre real, feriado o CyberDay en sábado/domingo, y el estado
  "error" del pill. La lógica no se tocó y los 94 tests pasan.

## Feriados con paleta champagne (confirmado 2026-11-17 — REEMPLAZA el blanco+borde rojo)

Solo vista moderna (`.table-modern`). La vista original no cambió y sigue
con su cabecera roja/negrita. Es puramente visual: no se tocó la lógica de
feriados, fechas, asignación de turnos ni ninguna funcionalidad.

Antes, un feriado tenía cabecera blanca con borde rojo grueso, y si caía
sábado o domingo ese borde tapaba el coral del fin de semana. Ahora:

- **Feriado en día laborable (lunes a viernes)**: paleta "champagne"
  suave. Cabecera con fondo `--holiday-header-bg` (#FFE7C2), texto de la
  fecha `--holiday-header-text` (#8A642B), nombre del día
  `--holiday-header-text-secondary` (#A17C43) y borde
  `--holiday-header-border` (#E8C99A). Las 4 celdas del cuerpo de esa
  columna van con fondo `--holiday-cell-bg` (#FFFCF6, casi imperceptible)
  y separadores `--holiday-divider` (#F0E8DA). A diferencia de antes, ahora
  se tiñen también las celdas, no solo la cabecera. Un ícono pequeño de
  calendario va junto a la fecha (igual que ya lo tenían sábado y domingo),
  para no depender solo del color.
- **Feriado que además cae sábado o domingo**: gana el coral del fin de
  semana (nueva regla de prioridad, por eso el selector
  `th.weekend-col.holiday-col` vuelve a mostrar el coral). No se tiñe de
  champagne. Solo se agrega un punto pequeño `.holiday-dot` de color
  `--holiday-badge-bg` (#FCE8BD) junto a la fecha, como indicador de que
  también es feriado.
- **Marcado**: la clase `holiday-col` ahora se aplica también a las
  celdas del cuerpo (`<td>`), además del `<th>` de la cabecera. Antes del
  2026-11-17 el motor de render solo la ponía en el `<th>`; si se toca
  ese render, no quitarla de los `<td>`. El punto `.holiday-dot` solo se
  renderiza cuando el feriado cae en fin de semana.
- **Nombres de los colaboradores** (píldoras grises): sin cambios.
- Los tokens viven en el bloque de tokens del `:host` de
  `shared-styles.ts`, junto a `--soft-bg` y `--weekend-coral`; no
  reintroducir el blanco con borde rojo.

## Tabla al 100% del ancho, días en partes iguales (confirmado 2026-11-16 — AJUSTA el punto 4 de "4 mejoras a Por turno")

Pedido del usuario: tabla al 100% de la pantalla y elementos bien
repartidos. Antes medía 1270 px fijos y en pantallas anchas dejaba un
hueco a la derecha.

- `.schedule-table.turno-table { width: 100%; min-width: calc(150px +
  var(--day-cols) * 80px) }`, todavía con `table-layout: fixed`. La
  primera columna es fija (150 px; 180 px desde 1500 px de ancho) y los
  días usan `width: auto`, así se reparten el resto en partes iguales.
  `--day-cols` (días × sub-columnas) lo pone el render como estilo
  inline.
- **Las 5 semanas siguen midiendo lo mismo** (era el objetivo de los
  anchos fijos): comparten contenedor y reparto. El piso de 80 px por
  sub-columna se conserva vía `min-width`; por debajo de ~1340 px de
  ventana la tabla scrollea dentro de `.table-wrap`, como antes. No
  bajar ese piso sin revisar nombres largos en las píldoras.
- **Vista moderna: los 2 nombres de un turno doble van juntos al centro
  del día** (`td.sub-first` alineado a la derecha, `td.sub-last` a la
  izquierda), para que cada día se lea como grupo bajo su fecha y el
  aire quede entre días. Decisión del orquestador, no pedido literal.
  En la vista original (bordes por celda) cada nombre sigue centrado.
- Captura de imagen: `.capturing .week-table-wrap` pasó de `width:
  max-content` a `width: auto; min-width: max-content` para que la
  imagen salga al mismo ancho que en pantalla. **Sí se probó la
  descarga después de este cambio y rompía la captura**: la imagen
  salía casi en blanco (una franja angosta). Causa y fix en el punto 3
  de "Excel con la paleta clara..." (2026-11-17).

## Fin de semana con contraste propio en la tabla (confirmado 2026-11-16)

Pedido del usuario: que Sábado y Domingo se distingan de Lunes a Viernes
en el horario. Solo CSS + qué días llevan la clase `weekend-col`.

- **Visualmente el fin de semana es solo Sábado y Domingo**:
  `isWeekendIso` (en `horarios-fape.ts`) ya no usa `WEEKEND_DAYS` del
  motor, que incluye Viernes y sigue siendo regla de negocio (texto de
  las alertas). No volver a unirlos: el Viernes dejaría de verse como
  día de semana. Afecta la tabla y los calendarios de los modales.
- **Vista moderna**: desde el rediseño Soft UI (sección de arriba) la
  cabecera y la columna de Sábado/Domingo van en **coral tenue**, con
  píldoras cálidas. Historia: primero se probó gris corporativo (el
  usuario lo rechazó: quería mantener el rojo), luego rojo profundo, y
  finalmente su propia especificación pidió coral. No volver al gris.
- **Celdas del cuerpo más claras que la cabecera** (confirmado
  2026-11-17): la cabecera del fin de semana usa `--weekend-coral`
  (#ffe9dc) y las celdas de datos un tono nuevo y más claro,
  `--weekend-row-bg` (#fffcfa) — mismo criterio ya usado para feriados
  (cabecera más saturada, celdas casi blancas), para que la fila no se
  vea plana contra la cabecera. Solo toca
  `.table-modern .schedule-table td.weekend-col { background }`; el
  borde divisor (`--weekend-coral-border`) y las píldoras
  (`--weekend-chip`) no cambiaron. El skeleton de carga tiene su propio
  tinte de fin de semana (`--skel-base`/`--skel-shine`), no usa estos
  tokens y no se tocó.
- **Vista original**: cabecera en celeste más intenso
  (`--weekend-head`, #9fc5e8) y columna con tinte celeste suave
  (`--weekend-tint`, #eef5fc). Es la única excepción a "las celdas de
  datos no tienen color de fondo": ese criterio era para los colores
  por turno, que siguen sin fondo.
- Feriado y CyberDay siguen ganando sobre el fin de semana en la
  cabecera; por eso las reglas `weekend-col` van ANTES de las de
  `cyberday-col`/`holiday-col` en `shared-styles.ts` (misma
  especificidad, gana el orden). No se probó en pantalla un feriado o
  CyberDay que caiga en sábado o domingo.
- El Excel no se tocó (tiene su propia paleta en `excel-export.ts`).

## Paleta de colores y cabecera de la tabla (confirmado 2026-10-23)

- Fondo general del componente: blanco (`--bg: #ffffff` en
  `shared-styles.ts`). El resto de tokens (surface/border/text/accent y
  los colores `--c-<turno>`/`--c-<turno>-bg`) se adaptaron de sus
  equivalentes de tema oscuro para seguir siendo legibles sobre blanco —
  no son un pedido explícito del usuario, son una consecuencia necesaria
  del cambio de fondo (de lo contrario el texto claro original quedaba
  invisible). Si se pide ajustar algún tono puntual, es válido tocarlo
  sin releer esta nota.
- Cabecera de los días de la tabla (`.schedule-table thead th`, celda
  con el nombre del día + fecha): fondo `#cfe2f3` fijo (no depende de
  variables, es el color pedido literal).
- **Cyberday**: propiedad de entrada `cyberDays: {fecha, nombre?}[]`
  (días promocionales, ej. CyberDay/Black Friday) — **puramente visual**,
  no toca ninguna regla de negocio del motor (a diferencia de
  `holidays`, que sí excluye a Fape). Pinta la cabecera de ese día en
  amarillo (`.schedule-table th.cyberday-col`).
- **Feriado**: el texto de la cabecera de ese día se marca en rojo y
  negrita (`.schedule-table th.holiday-col`), por encima del fondo que
  le toque (azul normal, o amarillo si además es cyberday).
- El texto "Turno" de la esquina superior izquierda de la tabla "Por
  turno" se reemplazó por el rango de la semana (`week.label`, ej.
  "Semana Oct 26 - Nov 1") — ya no hay un `<h3>` de título separado
  arriba de la tabla, para no duplicar esa info.
- **Las celdas de datos de la tabla ya no tienen color de fondo**, solo
  texto coloreado (`.schedule-table td.cell-<turno>` pisa el fondo de
  `.cell-<turno>` a `none`, más específico así que no afecta el uso de
  esas mismas clases fuera de la tabla — leyenda, tarjetas "Hoy"). El
  color de fondo queda solo en la cabecera (`#cfe2f3`/amarillo/`--surface`
  en `thead th`/`tbody th`).

## Estado de carga: spinner en el botón + skeleton de las tablas (confirmado 2026-11-16 — REEMPLAZA el spinner grande)

Pedido del usuario: quitar el spinner principal, pasarlo al botón
"Generar horario", mostrar un skeleton de cada tabla y reducir el
tiempo de generación. `_renderSpinner`, `.processing-overlay` y
`.spinner-big` ya no existen — no reintroducirlos.

- **Tiempo mínimo**: `MIN_PROCESSING_MS` bajó de 3000 a **1000 ms** (el
  usuario pidió reducirlo sin dar cifra; 1 s lo eligió el orquestador:
  suficiente para que el skeleton se perciba sin parpadear). La
  generación real es casi instantánea; medido en pantalla: 1024 ms.
- **Botón**: mientras `_status === 'running'` lleva `is-loading`,
  `disabled`, `aria-busy`, un `.btn-spinner` (anillo de 16 px en
  `currentColor`, reutiliza `@keyframes horarios-fape-spin`) y el texto
  "Generando…". Conserva sus colores (no se agrisa) y tiene `min-width`
  (168 px original, 186 px moderna) para que no cambie de tamaño al
  cambiar el texto. "Exportar" también se deshabilita mientras genera,
  para no exportar un skeleton.
- **Skeleton** (`_renderSkeleton`): calca la estructura y las CLASES
  del horario real (`.week-block`, `.week-head`, `.table-wrap`,
  `table.schedule-table.turno-table`, `weekend-col`, `day-start`,
  `sub-first/sub-last`…) con bloques `.skel` en vez de contenido. Por
  eso ocupa el mismo espacio y nada salta al terminar: medido, 316 px
  por semana en moderna y 288 px en original, idéntico al real. **Si se
  cambia la estructura o las alturas de la tabla real, actualizar el
  skeleton y volver a medir.**
  - `_skeletonShape()` (puro, con `test/skeleton.test.ts`) decide filas
    y píldoras: turnos y capacidades de `activeShiftsAndCapacity`
    según los disponibles, y semanas del resultado previo (5 por
    defecto). Anchos de píldora deterministas (`SKEL_WIDTHS`), sin
    `Math.random`.
  - La cabecera del skeleton es neutra (sin rojo, celeste ni coral);
    el cuerpo SÍ conserva el tinte de sábado y domingo para que la
    estructura se reconozca antes de que llegue el contenido.
  - En la vista original las alturas no salen solas (ahí el alto lo da
    el texto): están fijadas a mano (cabecera 46 px, filas 49 px) bajo
    `.tab-panel:not(.table-modern) .schedule-table.skeleton-table`.
  - Accesibilidad: `aria-busy` en el contenedor, texto "Generando
    horario…" con `role="status"` (`.sr-only`), tarjetas con
    `aria-hidden`, sin eventos ni arrastre, y sin animación con
    `prefers-reduced-motion`.
- El pill de estado del encabezado ("Generando…") no cambió.

## Input de fecha de inicio + botón Generar, y modal de CyberDays (confirmado 2026-10-23)

El componente sí tiene un input de fecha ("Fecha de inicio del horario
(30 días)") + botón "▶ Generar Horario" visibles (se habían omitido por
error de alcance al portar la UI — el componente sigue siendo controlado
para `team`/`holidays`, pero `startDate` y `cyberDays` ahora tienen un
control propio):

- `_startDateInput` (estado interno) es el valor del input; se siembra
  desde la propiedad pública `startDate` (o el lunes más cercano a hoy
  si no vino) en `connectedCallback`/`willUpdate`. Escribir en el input
  NO regenera solo; hace falta apretar "Generar Horario"
  (`_onGenerateClick`), que asigna `this.startDate` (si cambió, dispara
  `willUpdate` → `generate()`) o llama `generate()` directamente (si el
  valor no cambió, para que el botón siempre funcione).
- Botón "📅 Marcar CyberDays" abre un modal (`_showCyberModal`) con un
  calendario agrupado por semana (mismo `data.weeks` del horario
  generado) — cada día es un botón toggle; los ya marcados aparecen
  preseleccionados en amarillo. "Guardar" escribe la selección en
  `_cyberDays` (estado interno editable, sembrado desde la propiedad
  pública `cyberDays` igual que `_startDateInput`); "Cancelar"/cerrar
  descarta los cambios sin tocar `_cyberDays`.
- `_dayHeaderCell` lee de `this._cyberDays` (no de la propiedad pública
  `this.cyberDays` directamente), para que el modal pueda editar sin
  esperar que el host reasigne la propiedad.

## Excel con la paleta clara, bug de drag corregido, descarga de imagen, botonera modernizada (confirmado/corregido 2026-10-25)

1. **Excel-export.ts re-diseñado con la misma paleta que `shared-styles.ts`**:
   fondo blanco, cabecera de días en `#CFE2F3`, feriado en rojo y
   negrita en la cabecera, **sin color de fondo en las celdas de datos**
   de Horario/Por Turno/Ausencias (solo texto coloreado vía
   `TEXT_COLOR`/`fontColorFor`) — mismo patrón que `.schedule-table td`
   en la web. `BG_FILL`/`bgFor` quedó reservado para usos "insignia" que
   SÍ mantienen fondo en la web (banner de turno y etiquetas de "no
   trabajan hoy" en Hoy, swatches de la Leyenda) — no confundir ambos
   helpers. La fila/columna "header-like" sin color por turno (nombre de
   colaborador en Horario, nombre de turno en Por Turno) usa
   `ROW_HEADER_FILL`/`ROW_HEADER_FONT` (gris neutro), nunca el color del
   turno — igual que `tbody th` en la web. Las alertas (hoja Alertas,
   swatch "sin cobertura" de la Leyenda) SÍ mantienen fondo
   (`ALERT_FILL`), igual que `.alert-item` en la web — es la excepción
   deliberada a "sin fondo en datos". Se eliminó `weekTitleRow` (la barra
   de título de semana aparte): el rango de semana ahora va en la celda
   de esquina del encabezado, igual que la tabla "Por turno" de la web.
   La Leyenda reordena Madrugada primero. **No reintroducir** fondos de
   color en celdas de datos de Horario/Por Turno/Ausencias sin releer
   esta nota.
2. **Bug corregido: drag and drop pisaba descanso/vacaciones/feriado sin
   avisar**. `_swapAssignments` hacía `grid[nameA][b.date] = b.shift`
   incondicionalmente — si `b.date` coincidía con el descanso fijo,
   vacación o feriado de `nameA`, ese estado se sobrescribía en
   silencio, y por eso la tabla "Descanso y vacaciones" parecía "no
   actualizarse bien" (en realidad sí reflejaba el grid, pero el grid se
   había corrompido). Fix: nueva validación (`_fixedStatusThatDay` +
   `FIXED_STATUS_PHRASE`) bloquea el swap si el destino coincide con un
   estado fijo de cualquiera de los 2, con aviso. Además se corrigió un
   bug secundario: el día de ORIGEN de cada quien (cuando el swap cruza
   de día) quedaba con el turno viejo sin limpiar — ahora se deja en
   `SIN_ASIGNAR`. **Antes de tocar `_swapAssignments` de nuevo**, repasar
   que sigue habiendo 3 validaciones (no 2 turnos el mismo día, no turno
   sin cobertura, no pisar descanso/vacaciones/feriado) — no quitar
   ninguna sin que el usuario lo pida.
3. **Botón "Descargar" (imagen)**: captura `.tab-panel.active` como JPG
   con `html-to-image` (`toJpeg`, calidad 0.95; antes PNG), conservando
   colores/diseño. Cambio confirmado 2026-11-23 por pedido explícito del
   usuario. Como JPEG no tiene transparencia, `backgroundColor: '#ffffff'`
   es obligatorio. El archivo se descarga como `Horario_TI_<fecha>.jpg` y el
   ítem del menú Exportar dice "Imagen (.jpg)".
   `_onDownloadImage` agrega momentáneamente la clase `.capturing` al
   contenedor `.app` antes de medir/capturar, porque las tablas
   semanales tienen su propio scroll horizontal
   (`.table-wrap { overflow-x: auto }`) y si no se revela ese contenido
   quedaría recortado en la imagen. **Importante**: no basta con
   `overflow: visible` solo — `.week-table-wrap` es un flex-item con
   `flex: 1` (ancho angosto fijo), así que revelar el overflow sin
   cambiar su ancho hacía que la tabla ancha se dibujara ENCIMA de las
   columnas vecinas (se vio y se corrigió en este mismo cambio). La regla
   `.capturing .week-table-wrap { flex: none; ... }` de esa fecha **fue
   eliminada el 2026-11-17** (era vestigial: el layout de 3 columnas flex
   ya no existe desde 2026-11-15). Ver el estado final abajo.
   **Estado FINAL de `.capturing` (2026-11-17): UNA sola regla**, en
   `src/styles/shared-styles.ts`:
   `.capturing .table-wrap { overflow: visible; }`.
   No reintroducir las reglas que se quitaron el mismo día (abajo).

   Historial del 2026-11-17 (bug de "Imagen (.png)" casi en blanco):
   - Causa: desde "tabla al 100% del ancho" (2026-11-16), la tabla
     `.schedule-table.turno-table` tiene `width: 100%` dentro de un
     contenedor que se mide por su propio contenido. Caso circular: Chrome
     lo resolvía poniendo la tabla en su límite interno de layout
     (1 000 000 px) y la captura salía con una franja angosta y el resto
     vacío.
   - Primer fix (introdujo un bug nuevo): se agregaron
     `.capturing .week-table-wrap { width: auto; min-width: max-content; }`
     y `.capturing .schedule-table.turno-table { width: auto; }`. Arregló
     la captura, pero en pantallas anchas (1920 px) la tabla quedaba en su
     ancho mínimo de contenido y dejaba un hueco grande a la derecha de
     cada cabecera.
   - **Fix definitivo**: se eliminaron ambas reglas, y también la de
     2026-10-25 indicada arriba. En pantallas anchas la tabla llena la
     tarjeta sola con su `width: 100%` normal; en pantallas angostas su
     `min-width` la hace desbordar el contenedor, y `overflow: visible`
     evita que esa parte se recorte al capturar.
   - **Verificado** llamando a `_onDownloadImage()` real y analizando los
     píxeles de la imagen (no solo sus dimensiones):
     - 1920 px de ventana: imagen 3722×3304 px; cabecera y cuerpo llenan
       el 100% del ancho de cada tarjeta, sin hueco.
     - 900 px de ventana: imagen 2406×3654 px; las cabeceras (roja entre
       semana, coral en fin de semana) llegan al 100% del ancho en cada
       fila. Único tramo que no llega al 100%: la cabecera superior de la
       app (logo y título), que nunca fue de ancho completo por diseño.
   - Si se toca el ancho de la tabla o cualquier regla `.capturing`,
     repetir ambas pruebas (1920 y 900 px) antes de dar el cambio por bueno.
   - **Tercer ajuste del 2026-11-17 (ANCHO FIJO DE CAPTURA; estado ACTUAL y
     final de `_onDownloadImage` por ahora)**: la nitidez de la imagen
     dependía del monitor de quien exportaba (desde un 2K la tabla salía
     más estirada y al verla más chica el texto perdía detalle). Fix en
     `src/components/horarios-fape.ts`: constante `CAPTURE_WIDTH = 1440`
     (CSS px), junto a `MIN_PROCESSING_MS` y `SKEL_WIDTHS`. Antes de medir
     (`scrollWidth`/`scrollHeight`) y de `toPng`, `_onDownloadImage` fija
     `node.style.width = '1440px'` como estilo inline temporal, y en el
     `finally` lo restaura (`prevWidth`) junto con quitar `.capturing`.
     Con `pixelRatio: 2` (sin cambios) la imagen sale siempre de 2880 px
     de ancho, sin importar la ventana.
     - Por qué 1440: queda con margen sobre el ancho mínimo real de la
       tabla (~1188-1264 px con los turnos actuales de 6 personas) sin
       quedar apretada.
     - Verificado llamando a `_onDownloadImage()` real con ventana de 900 px
       y de 1920 px: la imagen midió 2880 px de ancho en ambos casos.
     - No se tocó `shared-styles.ts` ni la regla `.capturing` (sigue la
       única de arriba). El tamaño fijo tipo 920×1200 que pidió el usuario
       se descartó: comprimía de forma ilegible las 8 columnas, varias filas
       y 5 semanas; se optó por un ancho fijo generoso en vez de un recuadro.
     - Si se cambia `CAPTURE_WIDTH`, verificar que siga por encima del
       ancho mínimo de la tabla; si se achica, la tabla se desborda.
4. **Botonera modernizada y reordenada**: "Exportar a Excel" bajó del
   topbar a `.gen-controls-actions` (junto a Generar/CyberDays/
   Vacaciones/Descargar) — el topbar ahora solo tiene la marca y el pill
   de estado. `.gen-controls` es una tarjeta propia (fondo, borde
   redondeado, sombra sutil) en vez de un simple borde inferior;
   `.toolbar-divider` separa visualmente generar | configurar | exportar;
   los botones de esta barra específicamente (`.gen-controls-actions
   .btn`) tienen una animación de "levantar" al pasar el mouse — los
   botones de otras partes de la app (modales, etc.) no se tocaron.
   **Reemplazado el 2026-11-15** por la barra con menús (sección
   siguiente): `.gen-controls-actions`, `.toolbar-divider` y el efecto
   de "levantar" ya no existen.

## Botonera rediseñada: 1 acción principal + menús Configuración y Exportar (confirmado 2026-11-15)

Pedido del usuario: rediseñar la botonera con un patrón moderno y, si
hacía falta, agrupar la configuración bajo un botón propio.

- `.gen-controls` (tarjeta blanca) tiene `.toolbar-main` (fecha "Inicio
  del horario" + botón primario "Generar horario"). Los botones-menú
  "Configuración" y "Exportar" ya no están aquí: desde 2026-11-17 son
  flotantes (ver sección nueva). `.toolbar-secondary` se eliminó.
- **Configuración**: CyberDays, Vacaciones y —solo con
  `allowTeamEditing`— "Equipo" bajo el rótulo "Desarrollo".
  **Exportar**: Excel (.xlsx) e Imagen (.png); el botón entero se
  deshabilita si no hay horario. Los ítems llaman a los handlers de
  siempre vía `_menuAction` (cierra el menú y ejecuta); no se cambió
  ninguna lógica.
- Estado `_openMenu: 'config' | 'export' | null`. Cierra con clic
  fuera (`_onDocPointerDown`, listener `pointerdown` en `document` que
  usa `composedPath()` porque estamos en Shadow DOM; se quita en
  `disconnectedCallback`), con Escape (devuelve el foco al botón) y al
  elegir un ítem. Flechas arriba/abajo mueven el foco entre ítems.
- Íconos: SVG inline escritos a mano (`_icon(name)`), sin librerías ni
  recursos externos. Los emojis de la botonera se quitaron.
- El hint "Por defecto: el lunes más cercano a hoy" pasó a `title` del
  input de fecha.
- Responsive: a ≤720px la barra pasa a 2 filas; a ≤420px los
  botones-menú pierden el chevron para caber. Se verificó a 375px que
  nada se sale de la tarjeta.
- Ojo con la especificidad: `.btn` está definido más abajo en
  `shared-styles.ts`, por eso el botón-menú usa `.btn.toolbar-menu-btn`.
- **Si se agrega una opción de configuración nueva, va como ítem del
  menú Configuración**, no como botón suelto en la barra.
- **Botón "Generar horario" (`.btn.btn-generate`), vista ORIGINAL =
  celeste de la cabecera de la tabla** (pedido del usuario 2026-11-15,
  reemplaza al contorno índigo que había elegido antes): relleno
  `--header-blue` (#cfe2f3) con texto `--header-blue-ink` (#1f3a5f) y
  borde `--header-blue-border`. Va de relleno y no de contorno porque el
  celeste es demasiado claro para texto o borde sobre blanco. En la
  vista moderna es contorno rojo (ver sección siguiente). Solo ese
  botón; `.btn-primary` (ámbar) sigue en los modales.

## Configuración y Exportar pasan a botones flotantes (confirmado 2026-11-17; AJUSTA la botonera de 2026-11-15)

Pedido del usuario: el horario tiene 5 semanas de tabla, una página
larga, y había que subir hasta la tarjeta de controles para llegar a
Configuración o Exportar. Ahora quedan siempre a la vista.

- Salieron de `.gen-controls`: esa tarjeta solo contiene la fecha de
  inicio y "Generar horario" (`.toolbar-main`). El contenedor
  `.toolbar-secondary` de la sección anterior **se eliminó**.
- Nuevo `<div class="floating-actions">` (role `group`, aria-label
  "Configuración y exportación") con los dos botones-menú. Clase CSS
  nueva, no es una propiedad del componente. Fijo con `position: fixed`
  en la esquina inferior derecha, visible sin importar el scroll.
- Cada envoltorio conserva `.toolbar-menu-wrap`, `.toolbar-menu-btn` y
  `.toolbar-menu` y suma `floating-menu-wrap`. Mismo marcado para las
  dos vistas (moderna y original); el estilo moderno va bajo
  `.ui-modern`.
- Como los botones están pegados al borde inferior, los menús se abren
  **hacia arriba** (antes hacia abajo).
- z-index 40: por encima de la tabla y del encabezado, por debajo de los
  modales (100). Un modal abierto tapa los botones.
- Responsive: a ≤720px se ajusta el margen. No hay modo "solo ícono".
- No cambió ninguna función: mismos ítems de menú, mismos atajos
  (flechas, Escape), mismo cierre al hacer clic afuera (`composedPath()`).
  Es un cambio puramente visual y estructural.

## Tabla con dos vistas: moderna "Cabecera roja" (corporativa) y original (confirmado 2026-11-15)

> **El aspecto de la vista moderna descrito aquí ("Cabecera roja") fue
> reemplazado el 2026-11-16** por el rediseño Soft UI (ver esa sección).
> Sigue vigente todo lo estructural: el flag, que es solo CSS sobre el
> mismo marcado, `ui-modern`, y que la vista original no se toca.

Pedido del usuario: modernizar la tabla del horario **sin perder la
actual**, con un flag en Configuración para alternar. Pasó el logo de
Farmacias Peruanas y pidió usar los colores corporativos "de manera
equilibrada, sin recargar"; eligió el diseño **B, "Cabecera roja"**
entre 10 bocetos (5 genéricos + 5 corporativos).

- **Flag**: propiedad pública `tableStyle: 'modern' | 'original'`
  (atributo `table-style`, default `'modern'`; valor inválido → moderna)
  + estado `_tableStyle`. Se alterna en Configuración → "Vista de la
  tabla" (`_toggleTableStyle`). Cambiarlo no regenera el horario.
- **La vista moderna es solo CSS sobre el mismo marcado**: clase
  `table-modern` en `.tab-panel` y en `.legend`; todas sus reglas van
  prefijadas con `.table-modern`. No hay un segundo render: drag and
  drop, sus 3 validaciones, anchos fijos, `********` y la captura de
  imagen son los mismos en ambas vistas. **No duplicar
  `_renderPorTurnoTab` para la vista moderna.**
- Únicos cambios de marcado (en ambas vistas, sin efecto en la
  original): el texto de cada celda va en `<span class="name-chip">` y
  la cabecera del día en `<span class="d-date">` + `<span class="d-name">`.
- **La vista original no cambia nada** (cabecera `#cfe2f3`, texto
  coloreado por turno, sin fondo en celdas): todo lo confirmado en
  "Paleta de colores y cabecera de la tabla" sigue rigiendo ahí.
- Moderna: tokens `--brand-red` (#e1251b), `--brand-red-dark`,
  `--brand-red-tint`, `--brand-gray` (#3f4144), `--brand-gray-mid`,
  `--brand-gray-light`, `--brand-border`. **Son tonos estimados desde la
  imagen del logo**; si el usuario pasa los códigos oficiales del manual
  de marca, se cambian solo esas variables.
  - Cabecera: banda roja, fecha en blanco, día en rosa claro.
  - Cuerpo blanco, líneas horizontales grises, sin bordes verticales;
    nombres como etiquetas grises (píldora). **Sin colores por turno**
    en esta vista (los turnos se distinguen por fila); por eso la
    leyenda oculta ahí las entradas por turno.
  - Feriado: celda blanca con borde y texto rojos dentro de la banda.
    (REEMPLAZADO el 2026-11-17 por la paleta champagne; ver esa sección.)
    CyberDay: conserva su amarillo (marca funcional); feriado + CyberDay
    = amarillo con texto rojo, como en la original.
  - "SIN COBERTURA": etiqueta rojo suave. Fin de semana: fondo #fafafb.
- **La vista arrastra un tema de toda la interfaz** (pedido del usuario
  2026-11-15): `.app` lleva la clase `ui-modern` cuando la tabla está
  en vista moderna, y bajo `.ui-modern`:
  - el botón "Generar horario" pasa a **contorno rojo corporativo**
    (fondo blanco, borde y texto rojos; se rellena al pasar el mouse).
    En vista original va en el celeste de la cabecera;
  - el resumen semanal (píldora y tarjetas por persona) usa grises
    corporativos, con el avatar en rojo suave;
  - los anillos de foco pasan de ámbar a rojo suave.
  Si se agrega un elemento nuevo que deba acompañar a la vista moderna,
  su variante va bajo `.ui-modern` (no bajo `.table-modern`, que es solo
  de la tabla y la leyenda).
- **Logo de Farmacias Peruanas en la cabecera**, a la IZQUIERDA del
  título con un divisor fino, **en ambas vistas** (`.brand-logo`,
  34px de alto). **Reemplaza al ícono del reloj ⏱ (`.brand-mark`), que
  el usuario pidió quitar** señalándolo en pantalla — no reintroducirlo. Va embebido como data URI en `src/assets/logo-fp.ts`
  (sin recursos externos). Es la imagen que pegó el usuario (206×75 px)
  con el fondo gris quitado: baja resolución, se ve bien a 34px pero no
  aguanta ampliarse. Con el logo oficial (SVG o PNG grande) se
  reemplaza solo esa constante.
- `test/table-style.test.ts` cubre el flag (default, alternar, sembrar
  desde la propiedad, valor inválido).

## Resumen semanal en tarjetas por persona, oculto por defecto (confirmado 2026-11-15 — REEMPLAZA las 2 tablas de la derecha)

Pedido del usuario: ocultar "Turnos asignados" y "Descanso" y mostrarlas
con una acción, rediseñadas. Eligió entre 5 alternativas la **E,
"Tarjetas por persona"**. **La tabla del horario (`.schedule-table`) no
se tocó a propósito**: el usuario lo aclaró dos veces ("la tabla de
horario generado se queda como está") — no rediseñarla sin un pedido
nuevo.

- Ya no existen las 2 tablas ni las 3 columnas: `.week-row` solo tiene
  la tabla del horario, a todo el ancho. La sección siguiente ("Descanso
  incluye vacaciones, 3 columnas…") y el punto 1 de "4 mejoras a Por
  turno" quedan como historia; `_restGroupsForWeek`, `.week-col-wrap`,
  `.summary-table` y `.rest-section-divider` se eliminaron.
- Debajo de cada semana, la píldora `.week-summary-toggle` ("Resumen de
  la semana") abre/cierra `.week-summary`. Estado `_openSummaries:
  Set<number>` (índices de semana), **vacío por defecto** y conservado
  al regenerar. El menú Configuración tiene "Resúmenes semanales", que
  abre o cierra los de todas las semanas (`_toggleAllSummaries`).
- Una `.person-card` por colaborador: iniciales, nombre y
  "N turnos · descansa Vie 20"; líneas extra solo si aplica:
  "Vacaciones: Lun 16 – Mié 18 (3 días)" (un tramo por corrida contigua
  dentro de ESA semana, mismo criterio que antes) y "Feriado: Mié 28".
  En banca toda la semana: "Sin turno esta semana".
- Los datos salen de `_personSummaryForWeek(data, week, weekIndex)`
  (strings ya formateados; el render solo pinta), cubierto por
  `test/week-summary.test.ts`.
- Captura de imagen: el panel solo existe en el DOM si está abierto, así
  que sale en la imagen únicamente abierto.
- Los selectores `.schedule-table:not(.summary-table)` quedaron
  redundantes pero se dejaron para no tocar el CSS de la tabla.

## Vacaciones, CyberDays como rango, y validación de cero cobertura (confirmado 2026-10-23)

- **Drag and drop — nueva validación**: ningún swap puede dejar un turno
  en 0 personas. Solo el lado de ORIGEN (`a`) puede bajar a 0 (el destino
  `b` siempre recibe a alguien); se bloquea si `nameA` era la única
  persona cubriendo `a.shift`/`a.date` y nadie la reemplaza (`nameB`
  vacío) — `_shiftCountThatDay` + chequeo al inicio de `_swapAssignments`,
  antes incluso del chequeo de "2 turnos el mismo día".
- **`_team` (estado interno, copia editable de `team`)**: el modal de
  Vacaciones le agrega rangos a un colaborador ahí, nunca a la propiedad
  pública `team` — mismo patrón que `_cyberDays`/`_startDateInput`. Se
  re-siembra desde `this.team` en `connectedCallback`/`willUpdate` si el
  host la reasigna. `generate()` usa `this._team`, no `this.team`. A
  diferencia de `cyberDays` (puramente visual), una vacación SÍ afecta al
  motor (`Employee.vacaciones`), así que `willUpdate` dispara
  `generate()` también cuando cambia `_team` (no solo `team`).
- **Calendario reutilizable** (`_renderCalendarGrid`): un solo método de
  render, parametrizado por `isSelected`/`isDisabled`/`onClick`, usado
  tanto por el modal de CyberDays como por el de Vacaciones — no
  duplicar esta grilla si se agrega un tercer modal con calendario.
  - **Mecánica de ancla + rango** (`_calendarAnchor`, compartida): 1er
    clic en una fecha la fija como ancla; un 2do clic en otra fecha
    rellena automáticamente todo el rango [ancla, fecha] (fuerza
    marcado, no toggle) y limpia el ancla — con animación `.mark-flash`
    en los días recién rellenados (`_flashCalendarDays`, 650ms, mismo
    patrón que `_flashKeys` en la tabla principal).
  - **CyberDays** (`_onCyberDayClick`): sin ancla, el clic hace
    toggle de un solo día (y lo deja de ancla si quedó marcado); con
    ancla, el 2do clic rellena el rango. Selección libre/multi (un
    `Set<string>`, `_cyberModalSelection`).
  - **Vacaciones** (`_onVacationDayClick`): siempre arma UN único rango
    desde/hasta (`_vacationDesde`/`_vacationHasta`), nunca multi-selección
    libre — 1er clic fija el inicio, 2do clic completa el rango
    (ordenando fechas si se clickeó al revés). Los 2 inputs de fecha
    (`#vacationDesde`/`#vacationHasta`) y el calendario están
    sincronizados en ambos sentidos.
  - **Regla: no se puede marcar vacaciones sobre un CyberDay**
    (confirmada 2026-10-23) — en el calendario del modal Vacaciones, los
    días CyberDay vienen deshabilitados (`isDisabled`, no clickeables);
    además, si un rango llegara a CONTENER un CyberDay en medio (sin que
    los extremos lo sean), se rechaza igual al completar el rango
    (`_onVacationDayClick`) o al escribir directamente en el input
    "hasta" (`_onVacationHastaInput`) — con aviso `_calendarWarning`
    (banner temporal, mismo patrón que `_dragWarning`).

## 4 mejoras a "Por turno" (confirmado 2026-10-23)

1. **Tabla de resumen al costado de cada semana**: cada bloque semanal
   (`.week-row`, dentro de `_renderPorTurnoTab`) ahora muestra, a la
   derecha de la tabla principal, una tabla chica "Turnos asignados" con
   el total de turnos de cada colaborador ESA semana — reusa
   `data.stats.per_employee[p].weekly_shifts[weekIndex]`, ya calculado
   por el motor (no se recalcula nada nuevo).
2. **Validación al soltar**: un swap entre DÍAS DISTINTOS se bloquea
   (sin aplicar el cambio) si alguna de las 2 personas quedaría
   trabajando 2 turnos el mismo día — `_worksAnotherShiftThatDay` +
   `_swapAssignments` en `horarios-fape.ts`. Un swap dentro del MISMO día
   nunca necesita este chequeo (estructuralmente no puede duplicar a
   nadie). Al bloquear se muestra un banner `.drag-warning` por 3 s con
   el nombre y la fecha en conflicto. **Actualización 2026-10-23**: se
   sumó una segunda validación, "ningún turno puede quedar sin
   asignación" (ver sección siguiente), y luego una tercera, "no pisar
   descanso/vacaciones/feriado" — son las ÚNICAS 3 reglas que se
   validan; el resto de reglas de negocio (6 días seguidos, un descanso
   por semana, etc.) sigue sin validarse — eso fue explícitamente
   confirmado como fuera de alcance, no agregar más validaciones sin que
   el usuario lo pida.
3. **Feedback visual del drag**: `_dragOverKey` (vía `dragenter`/
   `dragleave`, no `dragover` — ese dispara demasiado seguido para usarlo
   de estado) resalta la celda bajo el cursor (`.drag-over`). Al soltar
   con éxito, `_flash()` marca las 2 celdas involucradas con
   `.swap-flash` (animación `horarios-fape-swap-flash`, se limpia sola a
   los 650 ms) para que el cambio se note.
4. **Anchos homologados entre semanas**: `table-layout: fixed` +
   anchos de columna fijos en **px** (no `%`) en `.schedule-table` —
   primera columna 150px, el resto 80px — para que las 5 tablas
   semanales midan exactamente lo mismo sin importar su contenido. Si no
   caben en el panel, cada una scrollea horizontal por su cuenta
   (`.table-wrap { overflow-x: auto }`).

   **Bug de paso encontrado y corregido en el mismo cambio**: la clase
   `.table-wrap` (overflow-x/border) de `static/style.css` **nunca se
   había portado** a `shared-styles.ts` — quedaba oculto porque
   `table-layout: auto` no la necesitaba para verse bien. Se notó recién
   al fijar anchos. Si algo similar reaparece (un estilo que "debería
   existir" pero no hace nada), comparar contra `static/style.css` del
   proyecto Python original antes de asumir que el bug está en la lógica
   nueva.

## Placeholder de turno no asignado: "********" (confirmado 2026-10-23)

Cuando un turno grande (capacidad > 1) tiene una sub-columna sin nadie
asignado ese día (pero no es un hueco real — `cell-empty`, no
`cell-gap`), el texto mostrado es `"********"` (antes era "—"). Aplica
tanto en la tabla web (`horarios-fape.ts`, `_renderPorTurnoTab`) como en
la hoja "Por Turno" del Excel (`excel-export.ts`). **No revertir a "—"**
sin que el usuario lo pida — "SIN COBERTURA" (hueco real, `cell-gap`) es
un texto distinto y no cambia.

## Drag and drop en "Por turno" (confirmado 2026-10-23)

Se puede arrastrar el nombre de cualquier celda con una persona asignada
y soltarlo sobre **cualquier otra celda** de la tabla (cualquier turno,
cualquier día) — **intercambia** (swap) los dos nombres, nunca sobrescribe
sin más. Es una **edición manual libre**: fuera de las 3 validaciones de
`_swapAssignments` (turno sin cobertura, 2 turnos el mismo día, pisar
descanso/vacaciones/feriado), no valida ninguna regla de negocio (6 días
seguidos, un descanso por semana, etc.) ni queda registrada en ningún
log — a diferencia de `resolved_moves` (préstamos automáticos del motor)
y de `apply_recommendation` (recomendaciones de Alertas), que si
validan/registran. **No agregar** más validación ni logging a este
drag-and-drop sin que el usuario lo pida explícitamente — se confirmó así
a propósito (ver conversación 2026-10-23).

Implementación en `horarios-fape.ts`: `_dragSource` (estado interno,
`CellPos = {date, shift, index}`), `_onNameDragStart`/`_onCellDragOver`/
`_onCellDrop`/`_onDragEnd` (eventos HTML5 drag-and-drop nativos) y
`_swapAssignments`/`_getSlot`/`_setSlot` (mutan `turnos_por_dia` y,
de paso, `grid`, directamente sobre `this._result` — sin recomputar
`stats` ni re-correr el motor). `index` siempre es `0` para turnos
escasos fusionados en una sola celda (capacidad 1 con `colspan`); para
turnos grandes (capacidad == `maxCap`) cada sub-columna tiene su propio
índice estable, y una celda vacía se representa como `''` (se ve como
"—"), nunca se recorta el arreglo para no desplazar las demás
sub-columnas.

## Modal "Equipo (dev)": agregar/quitar colaboradores, detrás de un flag (confirmado 2026-10-31)

Pedido explícito del usuario: necesita una forma de agregar y quitar
colaboradores **mientras desarrolla**, sin tener todavía la app host PHP
armada para probar el componente de punta a punta. Esto **no** es el
panel de equipo persistente que el proyecto decidió no portar (sección de
arriba) — es una herramienta de desarrollo, apagada por defecto:

- Propiedad pública `allowTeamEditing` / atributo `allow-team-editing`,
  default `false`. Cuando está en `true`, aparece el botón
  "👤 Equipo (dev)" en `.gen-controls-actions`, que abre un modal
  (`_renderTeamModal`) con la lista de `_team` (cada fila con botón "✕"
  para quitar) y un formulario para agregar uno nuevo (nombre, tipo
  Fape/Devos, correo opcional, disponible).
- **No persiste.** Igual que el modal de Vacaciones, agrega/quita sobre
  `_team` (copia local), nunca sobre la propiedad pública `team` — se
  pierde si el host reasigna `team` o al recargar la página. El plan
  confirmado por el usuario es apagar el flag (volver a `false`) en
  cuanto la app host tenga su propio panel de equipo real; **no
  reemplaza** esa pieza, que sigue pendiente del lado del host.
- **Validaciones mínimas** en `_onAddMember`/`_onRemoveMember`: nombre no
  vacío, no duplicado (el motor usa `nombre` como clave única en
  `grid`/`turnos_por_dia`/`rest_days`, un duplicado pisaría en silencio
  al existente) y no se puede dejar el equipo en 0 colaboradores (el
  motor no tiene ninguna regla pensada para ese caso). `dia_descanso` del
  nuevo colaborador se deja sin asignar a propósito — el motor lo reparte
  solo, de forma balanceada, al generar.
- **Riesgos ya identificados y aceptados por el usuario** (no hace falta
  re-explicarlos si se vuelve a tocar esto): agregar/quitar gente puede
  hacer aparecer o desaparecer el turno Intermedio (`activeShiftsAndCapacity`
  depende de `nPeople <= 5`), y siempre dispara una regeneración completa
  del horario (`willUpdate` ya escucha cambios de `_team`) — cualquier
  Excel o captura ya exportados quedan desactualizados sin aviso
  automático.
- `dev/index.html` lo activa (`el.allowTeamEditing = true`) para poder
  probarlo en el harness de desarrollo.

## Resaltado en vivo del colaborador activo ("en turno ahora") (confirmado 2026-11-17)

Pedido del usuario: ver de un vistazo quién está trabajando en este
momento. Solo presentación; no toca el motor ni el Excel.

- **Qué es**: en la vista moderna, el nombre de cada colaborador que
  está trabajando EN ESTE MOMENTO (según la hora del navegador) se
  resalta con una píldora verde y texto blanco. Reusa los tokens
  `--ok-green` / `--ok-green-bg`, el mismo verde del badge "Disponible".
- **Alcance**: solo en la tarjeta de "Semana actual" (`_currentWeekIndex`)
  y solo en la columna del día de hoy (`todayIso()`). Nunca en semanas
  pasadas o futuras, ni en otros días.
- **Rangos horarios por turno**: son nuevos y puramente de presentación;
  el motor de generación no los usa.
  - Madrugada 00:00–08:00
  - Mañana 08:00–17:00
  - Intermedio 11:00–20:00
  - Tarde 16:00–00:00
  Los rangos se solapan a propósito (relevo entre turnos), confirmado con
  el usuario el 2026-11-17. Viven en `src/core/models.ts` como
  `SHIFT_HOUR_RANGE` (minutos desde medianoche, inicio inclusivo y fin
  exclusivo) junto con la función pura `isTurnoActiveAt(turno, when)`.
  Cubiertos por `test/shift-active.test.ts`.
- **Refresco en vivo**: un `setInterval` de 30 s en `connectedCallback`
  llama `this.requestUpdate()` (campo `_liveClockInterval`, limpiado en
  `disconnectedCallback`). NO dispara `generate()` ni toca el motor; solo
  vuelve a pintar qué celda se ve verde a medida que pasa el reloj.
- **Solo con turno real**: nunca se resalta sobre descanso, vacaciones,
  feriado ni SIN COBERTURA. Se cumple solo porque la clase
  `chip-active-now` se agrega únicamente cuando ya hay un nombre real en
  la celda.
- **Convive con fin de semana y feriado**: el verde gana visualmente sobre
  el chip coral de fin de semana. Las reglas CSS usan el selector extendido
  `td.weekend-col:not(.cell-empty):not(.cell-gap) .name-chip.chip-active-now`.
- **Solo vista moderna**: las reglas van bajo `.table-modern`. En la vista
  original la clase `chip-active-now` se agrega igual en el DOM, pero no
  hay CSS que la pinte. Es el mismo patrón que feriados y fin de semana.
- **Exportes sin resaltado (pedido explícito y no negociable)**:
  - **Imagen**: se logró con reglas CSS bajo `.app.capturing` (dos clases
    reales que coexisten en el elemento `.app` durante `_onDownloadImage`)
    que fuerzan el color de reposo, gris o coral según corresponda. Se usa
    `.app.capturing` y no solo `.capturing` porque un intento anterior con
    solo `.capturing` perdía el empate de especificidad contra
    `.table-modern`, que aparece antes en el archivo. Bug real, confirmado
    exportando una imagen y midiendo píxeles.
  - Además, `.app.capturing .name-chip { transition: none; }` anula la
    transición de 120 ms del chip durante la captura. Sin esto la captura
    ocurría a mitad de la animación de color y dejaba un verde residual en
    el PNG. Segundo bug real, también confirmado con píxeles.
  - **Excel**: no aplica ningún cambio. El resaltado vive solo en el render
    de pantalla y `excel-export.ts` no se tocó.
- **Marcado**: clase `chip-active-now`, definida en
  `src/styles/shared-styles.ts` y aplicada sobre el `<span class="name-chip">`
  existente en `_renderPorTurnoTab` (`src/components/horarios-fape.ts`), en
  las dos variantes de celda: la de `cap === maxCap` y la celda fusionada.
- **No reintroducir**: un `setInterval` que llame a `generate()` (refrescar
  el horario cada 30 s sería un bug), ni aplicar el resaltado a la vista
  original o a los exportes.

### Cabecera coral de fin de semana: un poco más oscura (2026-11-18)

A pedido del usuario, se oscureció levemente la cabecera coral de
Sábado/Domingo en la vista moderna: `--weekend-coral` pasa de
`#fff5f1` a `#ffe9dc`, y `--weekend-coral-border` de `#f8dfd5` a
`#f3c9b4`. No cambia `--weekend-coral-ink` (#b94a36, texto), ni
`--weekend-row-bg` (celdas del cuerpo), ni `--weekend-chip`
(píldoras). Solo afecta la cabecera (`th.weekend-col`), no las
celdas de datos.

### Cabecera champagne de feriados: un poco más oscura (2026-11-18)

A pedido del usuario, se oscureció levemente la cabecera champagne de
feriado en día laborable, en la misma magnitud que ya se hizo con la
cabecera coral de fin de semana: `--holiday-header-bg` pasa de
`#fff3df` a `#ffe7c2`, y `--holiday-header-border` de `#f0ddbd` a
`#e8c99a`. No cambia `--holiday-header-text` (#8a642b),
`--holiday-header-text-secondary` (#a17c43), `--holiday-cell-bg`
(celdas del cuerpo) ni `--holiday-badge-bg` (píldoras/indicador en
modales). Solo afecta la cabecera (`th.holiday-col` en día
laborable, sin fin de semana). Cuando el feriado además cae
sábado/domingo, sigue ganando `--weekend-coral` sin cambios por esta
tarea (paletas distintas a propósito, no se unifican).

### Identificar nuevo ingreso en la tabla y el menú (confirmado 2026-11-19)

Dos señales discretas, sin texto adicional en la tabla, para que se note
quién está en curva de aprendizaje sin competir visualmente con el resto:

- **Punto junto a "Intermedio"**: en `_renderPorTurnoTab`
  (`src/components/horarios-fape.ts`), cada fila de turno calcula, por
  semana, si hay alguien en nuevo ingreso con `_onboardingEmployeeForWeek`.
  Cuando el turno de la fila es Intermedio y esa semana tiene a alguien en
  curva de aprendizaje, aparece un punto (`.onboard-active-dot`) después del
  nombre del turno, con tooltip ("Nuevo ingreso: Nombre (dd/mm – dd/mm)").
  `_onboardingEmployeeForWeek` usa la misma fórmula de overlap que el motor
  (`engine.ts`): `nuevo_ingreso.inicio <= isoSat && nuevo_ingreso.fin >=
  isoMon`, comparando contra el lunes y el sábado de esa semana — no es un
  chequeo día a día, es toda la semana si el rango la toca. El punto es
  **solo de la vista moderna**: mismo patrón que `.holiday-dot` (oculto por
  defecto, visible bajo `.table-modern`). Variables nuevas en
  `shared-styles.ts`: `--onboard-dot` (relleno) y `--onboard-dot-ring`
  (contorno).
- **Píldora de conteo en el menú**: el ítem "Nuevo ingreso" del menú
  flotante de Configuración muestra, a la derecha, cuántas personas tienen
  un rango de nuevo ingreso activo ahora mismo (`_onboardCount`, cuenta
  `_team` con `nuevo_ingreso` definido). Se oculta cuando el conteo es 0. A
  diferencia del punto de la tabla, esta píldora es **visible en las dos
  vistas** (el menú flotante es compartido), así que usa los tokens base
  del `:host` (`--surface-2`, `--text-muted`, `--border`), no la paleta de
  la vista moderna.
  La 3ª columna del grid (`grid-template-columns: 18px 1fr auto`) vive en
  un modificador `.toolbar-menu-item.has-badge`, aplicado solo al botón
  "Nuevo ingreso" cuando el conteo es mayor a 0, y no en la regla compartida
  `.toolbar-menu-item`; así no se corre el texto de los demás ítems del menú
  (CyberDays, Vacaciones, etc.) ni un píxel.

Se consideró y se descartó teñir toda la fila de Intermedio durante esa
semana: leía como "color por turno en las celdas", algo que el proyecto
evita a propósito (ver la paleta moderna en `CLAUDE.md`). El punto discreto
cumple lo mismo sin ese efecto.

### Aviso de drag-and-drop como toast flotante (confirmado 2026-11-19)

El campo `_dragWarning` vive FUERA de cualquier modal (arriba de las
tarjetas de semana, en `_renderPorTurnoTab`), así que es el único de
los 3 avisos (`_dragWarning`/`_calendarWarning`/`_teamWarning`) que
pasó a toast. `_calendarWarning` y `_teamWarning` son validaciones de
formulario DENTRO de un modal (Vacaciones/Nuevo ingreso/Equipo dev):
ahí el banner inline (`.drag-warning`, sin cambios) sigue siendo el
patrón correcto porque el aviso tiene que quedarse pegado al campo que
lo generó, no flotar sobre toda la pantalla.

El toast usa clases nuevas (`.toast-stack`/`.toast`/`.toast-close`),
separadas de `.drag-warning` que sigue intacta y en uso por los otros
dos avisos. Reutiliza los tokens `--danger`/`--danger-bg` ya
existentes (mismo color que el banner de siempre) y no está scopeado a
ninguna vista — se ve igual en `modern` y en `original`, mismo criterio
que ya tenía `.drag-warning`, así que no se duplicó render.

Posición fija, centrado abajo (`bottom: 28px`), `z-index: 150`: por
encima de `.floating-actions` (40) y de los modales (100) a propósito
— un aviso transitorio de drag-and-drop tiene que verse incluso con un
modal abierto o con los menús flotantes a la vista. Se sigue
autocerrando a los 3s con el mismo timer de `_showDragWarning` (sin
cambios); ahora además hay un botón ✕ (`_dismissDragWarning`) para
cerrarlo antes, que limpia el timer para no pisar un estado ya
limpiado.

### Cobertura manual excepcional de turnos sin cobertura (confirmado 2026-11-19)

Problema que resuelve: cuando un turno queda "SIN COBERTURA" (0
personas) ese día, a veces no hay forma de cubrirlo con el
drag-and-drop existente — porque todos los demás turnos de ese día ya
están al mínimo (cualquier swap dejaría OTRO turno en 0, así que las
validaciones normales lo bloquean) o porque la única persona libre
está de descanso/vacaciones/feriado ese día y, por lo tanto, no
aparece como celda arrastrable en esta tabla (no tiene ninguna celda
con turno asignado ese día desde la cual arrastrarse). Esta
herramienta es una vía EXCEPCIONAL, separada del drag-and-drop, para
esos casos límite.

Clic en una celda "SIN COBERTURA" (o en una ya marcada como cubierta,
ver más abajo — `cell-coverable`, ambas con cursor de clic) abre el
modal "Cubrir turno excepcional" (`_renderCoverageModal`):

- **Asignar a alguien** (`<select>` + botón "Asignar"/"Asignar de
  todas formas"): la lista excluye a quien ya trabaja otro turno ese
  mismo día (`_worksAnotherShiftThatDay`, eso sigue bloqueado siempre,
  no tiene sentido permitirlo). A diferencia del drag-and-drop normal
  — que SIEMPRE bloquea pisar descanso/vacaciones/feriado — este modal
  SÍ permite elegir a alguien con un estado fijo ese día
  (`_fixedStatusThatDay`): se muestra un aviso inline
  (`.coverage-conflict-hint`, paleta `--override-warn-bg`/
  `--override-warn-border`/`--manual-dot-ring`) y el botón cambia su
  texto a "Asignar de todas formas" — es un override explícito, no un
  descuido. Al confirmar (`_confirmCoverageAssign`) escribe en
  `turnos_por_dia` y en `grid` igual que un swap normal, y agrega la
  clave de la celda a `_manualAssignedKeys`.
- **Marcar como cubierto** (`_toggleGapCovered`, acción separada, sin
  elegir a nadie): la celda pasa de la alerta roja "SIN COBERTURA" a la
  placa neutra "********", pensada para cuando la cobertura real pasó
  por fuera del sistema (otra tienda, refuerzo externo). Agrega la
  clave a `_manualCoveredKeys`; un segundo clic en la misma celda la
  vuelve a abrir y permite "Quitar marca" para deshacerlo.

Ninguna de las dos acciones toca las 3 validaciones del drag-and-drop
existente (`_swapAssignments`): siguen intactas para el uso normal de
arrastrar y soltar. Esto es un camino alternativo, no un reemplazo.

Rastro visual: `.manual-dot`, un punto discreto junto al nombre o junto
a "********" (`showManualDot` en `_renderPorTurnoTab`), para no perder
que ahí hubo una asignación o una marca manual — mismo lenguaje visual
que `.onboard-active-dot` y mismo patrón de scope: oculto por defecto,
visible solo bajo `.table-modern`. Importante: ese scope es SOLO del
punto decorativo — la funcionalidad en sí (el clic en la celda, el
modal, asignar o marcar como cubierto) funciona igual en las dos
vistas (`modern` y `original`), porque el problema que resuelve no es
exclusivo de una vista. La regla `.cell-coverable { cursor: pointer }`
tampoco está scopeada, a propósito, por el mismo motivo.

Extensión (confirmado 2026-11-19): ahora clic en CUALQUIER celda con
alguien asignado (no solo las huecas) abre el mismo modal, pero en
modo "Quitar del turno" (`_renderCoverageModal` distingue el modo según
si `_getSlot` devuelve un nombre). Al confirmar (`_removeAssignment`),
esa persona sale de esa celda en `turnos_por_dia` y ese día queda como
descanso suyo en `grid` — caso excepcional, puede no coincidir con el
régimen de descanso normal de la semana, y no valida "no dejar el turno
en 0" ni "un descanso por semana" (mismo criterio de override explícito
que ya tiene la asignación manual). El "Resumen de la semana" ya lo
refleja solo, porque lee `grid` en vivo, PERO el conteo "turnos" de ese
resumen sigue siendo el valor estático de `stats` que no se recalcula
(mismo límite ya aceptado y documentado para el drag-and-drop, sección
"Drag and drop en Por turno" de este mismo archivo).

`_manualAssignedKeys` y `_manualCoveredKeys` se reinician a un `Set`
vacío en cada `generate()` nuevo (junto con `this._result = null`):
una regeneración (cambio de equipo, vacaciones, fecha, feriados)
produce una grilla distinta, así que las claves (`posKey`, que
combina fecha + turno + sub-columna) de un horario anterior ya no
corresponden a nada.

Alcance a propósito: esto SOLO vive en la vista "Por turno" en vivo.
El Excel (`excel-export.ts`) y la pestaña "Alertas" (sin UI hoy) no se
tocaron — siguen mostrando el hueco real tal cual lo generó el motor,
sin ningún rastro de estas asignaciones o marcas manuales.

Segunda extensión (confirmado 2026-11-19): el modo "Quitar del turno"
ahora ofrece DOS botones en vez de uno. "Quitar" (`_removeAssignmentOnly`)
saca a la persona de la celda y deja ese día como `SIN_ASIGNAR` en
`grid` — no toca su descanso. "Quitar y marcar descanso"
(`_removeAssignment`, el botón que ya existía) además registra ese día
como descanso suyo. Son dos métodos separados a propósito (no uno
parametrizado): casi iguales, pero el proyecto prefiere la duplicación
chica a una abstracción prematura acá. Además, ahora TODA celda vacía
de un turno que existe ese día es clickeable para abrir el modal de
asignar — no solo el hueco real (`isGap`, "SIN COBERTURA"): también la
celda ya cubierta manualmente y la celda "********" estructural (por
ejemplo, la segunda sub-columna de un turno con capacidad 2 cuando solo
queda 1 persona trabajando ahí tras un "Quitar"). Antes esa
"********" estructural no abría nada, así que si alguien se equivocaba
al quitar a una persona no había forma de volver a poner un nombre ahí;
pedido explícito del usuario para poder deshacer un error y reacomodar
el horario a mano con total libertad. La única celda que sigue sin
abrir el modal es la de un turno que NO EXISTE ese día (ej. Intermedio
un viernes) — ese `return` temprano con colspan no se tocó.

En la captura de imagen (exportación con `html-to-image`, clase `.capturing`) el punto `.manual-dot` no se muestra — es una marca solo para uso en vivo, no para el export (pedido explícito del usuario, 2026-11-19). El Excel nunca mostró estos puntos (tiene su propia paleta, sin colores por celda).
