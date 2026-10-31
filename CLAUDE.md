# horarios-fape

Web Component Lit standalone (sin backend) que genera el horario mensual
del equipo de TI. Reemplaza, como componente embebible en una app host
PHP, a la app Python/Flask original en
`Generador_Horarios_TI/app` (ruta de referencia, mismo equipo de
desarrollo — consultarla para ver las reglas ya resueltas y probadas
antes de reinventarlas aquí).

## Cómo ejecutar

```bash
npm install
npm run dev      # harness de prueba en dev/index.html
npm test         # vitest
npm run build    # dist/horarios-fape.js (un solo archivo autocontenido)
```

## Estructura

Ver README.md — resumen: `src/core/*.ts` es la lógica de negocio (port
de `core/*.py`), `src/components/horarios-fape.ts` es el custom element,
`src/styles/shared-styles.ts` es el CSS portado.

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

## Bug corregido: fecha de inicio parseada un día antes (2026-10-23)

`generate()` hacía `new Date(this.startDate)` con un string tipo
"2026-11-09" (sin hora) — el spec de ECMAScript parsea ese formato como
**medianoche UTC**, no local. En timezones detrás de UTC (ej. Perú,
UTC-5) eso cae en el día anterior en hora local, y como el resto del
motor arma el rango de 30 días a partir de ahí con getters de hora local
(`getFullYear`/`getMonth`/`getDate`), toda la tabla terminaba un día
antes de la fecha seleccionada. Fix: `new Date(\`${this.startDate}T00:00:00\`)`
(mismo patrón ya usado en `recommendations.ts`). **Si se vuelve a ver un
horario corrido un día, revisar primero cualquier `new Date(isoString)`
nuevo sin la hora explícita** — es la causa más probable.

## Spinner de "Generando…" (confirmado 2026-10-23)

Mientras `_status === 'running'`, la tabla se reemplaza por un spinner
grande (`_renderSpinner`, clase `.processing-overlay`/`.spinner-big`) en
vez de la tabla o el estado vacío. `generate()` fuerza una duración
mínima de `MIN_PROCESSING_MS` (3000 ms) antes de pasar a `_status =
'done'`, aunque la generación real (sin red de por medio) termine casi
al instante — si no, el spinner parpadearía. No bajar ese mínimo sin que
el usuario lo pida.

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
3. **Botón "Descargar" (imagen)**: captura `.tab-panel.active` como PNG
   con `html-to-image` (`toPng`), conservando colores/diseño.
   `_onDownloadImage` agrega momentáneamente la clase `.capturing` al
   contenedor `.app` antes de medir/capturar, porque las tablas
   semanales tienen su propio scroll horizontal
   (`.table-wrap { overflow-x: auto }`) y si no se revela ese contenido
   quedaría recortado en la imagen. **Importante**: no basta con
   `overflow: visible` solo — `.week-table-wrap` es un flex-item con
   `flex: 1` (ancho angosto fijo), así que revelar el overflow sin
   cambiar su ancho hacía que la tabla ancha se dibujara ENCIMA de las
   columnas vecinas (se vio y se corrigió en este mismo cambio). La regla
   `.capturing .week-table-wrap { flex: none; width: max-content; }`
   es la que hace que flexbox reacomode a sus hermanas correctamente. Si
   se agrega una nueva columna/tabla al `.week-row` en el futuro, revisar
   si también necesita una regla `.capturing` análoga.
4. **Botonera modernizada y reordenada**: "Exportar a Excel" bajó del
   topbar a `.gen-controls-actions` (junto a Generar/CyberDays/
   Vacaciones/Descargar) — el topbar ahora solo tiene la marca y el pill
   de estado. `.gen-controls` es una tarjeta propia (fondo, borde
   redondeado, sombra sutil) en vez de un simple borde inferior;
   `.toolbar-divider` separa visualmente generar | configurar | exportar;
   los botones de esta barra específicamente (`.gen-controls-actions
   .btn`) tienen una animación de "levantar" al pasar el mouse — los
   botones de otras partes de la app (modales, etc.) no se tocaron.

## Descanso incluye vacaciones, 3 columnas, alturas alineadas (confirmado 2026-10-23, ajustado 2026-10-24)

- **3 columnas, no 2+1**: `.week-row` tiene ahora 3 hermanas directas —
  tabla principal, "Turnos asignados", "Descanso y vacaciones" — cada
  una su propio `.table-wrap`/`.week-col-wrap`. **No volver a envolver**
  las 2 últimas en un contenedor de columna único (existió brevemente
  como `.week-summary-wrap`, ya no se usa): el pedido explícito fue "3
  tablas, 3 columnas, misma fila".
- **Descanso y vacaciones: separados, nunca mezclados en la misma fila**
  (ajustado 2026-10-24 — antes se mezclaban por día con un sufijo
  "(vac.)", eso se revirtió). `_restGroupsForWeek` devuelve
  `{ restGroups, vacationRows, hasVacation }`:
  - `restGroups`: igual que antes, 1 fila por día con quien tiene
    `DESCANSO` ese día (nunca incluye vacaciones).
  - `vacationRows`: 1 fila por **tramo contiguo** de `VACACIONES` de una
    persona dentro de ESA semana (no 1 fila por día) — recorre
    `week.dates` buscando corridas consecutivas por persona. Formato:
    `"{Día DD} - {Día DD}: Nombre (vac. N días)"` (o sin el rango si
    `N === 1`). Si la vacación de alguien cruza de una semana a la
    siguiente, cada semana ve y muestra SOLO su propio tramo — es
    automático por construcción (cada llamada a `_restGroupsForWeek`
    solo mira `week.dates` de esa semana), no hace falta lógica aparte
    para "repartir" los días entre semanas.
  - En la tabla, las filas de `vacationRows` van después de las de
    `restGroups`, bajo un sub-encabezado `.rest-section-divider`
    ("VACACIONES") — solo se muestra si `hasVacation` es `true` esa
    semana. El `<th>` de la tabla dice "Descanso y vacaciones" esa
    semana, o simplemente "Descanso" si no hubo vacaciones (por semana,
    no global).
  - Nota de precedencia (ya existía en el motor, no es nuevo): si el
    descanso fijo de alguien cae un día que también está dentro de su
    rango de vacaciones, ese día cuenta como `DESCANSO` (gana), no
    `VACACIONES` — `_restGroupsForWeek` simplemente lee `data.grid`, así
    que hereda esa precedencia sin esfuerzo extra.
- **Tablas alineadas en la misma altura**: `.week-row` usa
  `align-items: stretch` (no `flex-start`), que por sí solo estira las 3
  columnas a la altura de la más alta — ya no hace falta un `flex: 1`
  especial en ninguna de ellas (se simplificó al pasar a 3 hermanas
  directas). Esto es best-effort (alinea los BORDES de las 3 tablas, no
  fila-por-fila dentro de cada una, que requeriría medir con JS).
- **Responsive**: a ≤980px (mismo quiebre que `.layout`), `.week-row`
  pasa a columna — las 3 tablas se apilan verticalmente, cada una a
  ancho completo (`.week-col-wrap { width: 100% }`).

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

## Estado actual

`engine.ts` ya es el **port real** de `core/engine.py` (las 11 reglas,
no una versión simplificada) y `test/engine.test.ts` porta las 5
validaciones de `test_engine.py` sobre ese motor real — todas pasan.
Única diferencia deliberada: no muta los `Employee` recibidos por props
(usa un mapa local para `dia_descanso` en vez de `emp.dia_descanso = ...`
como hace Python), porque el componente es controlado.

`recommendations.ts` también es el **port real** de
`core/recommendations.py` (regla automática de sábado,
`build_recommendations`, `apply_recommendation`), con
`test/recommendations.test.ts` verificando paridad byte a byte (texto en
español incluido) contra una corrida real del motor Python. El
componente ya encadena `autoResolveSaturdayGaps` → `buildRecommendations`
igual que `app.py`, y expone `acceptRecommendation()` para cuando se
construya la UI de la pestaña Alertas.

`excel-export.ts` también es el **port real** de `core/excel_export.py`
(8 hojas, mismos colores, semanas apiladas hacia abajo), con
`test/excel-export.test.ts` verificando el workbook resultante.

Con esto, toda la lógica de negocio (`src/core/*.ts`) es el port real —
no quedan placeholders en motor, recomendaciones ni export.

`horarios-fape.ts` tiene portadas las 5 vistas (Hoy, Horario, Por turno,
Dashboard, Alertas), pero **la UI actual (rediseño 2026-10-23) solo
muestra "Por turno"** — se quitó la barra de tabs a propósito; las otras
4 vistas siguen como métodos privados del componente (`_renderDayView`,
`_renderHorarioTab`, `_renderDashboardTab`, `_renderAlertasTab`) sin
ninguna UI que las muestre, por si se reactivan más adelante. Lo único
deliberadamente NO portado nunca fue un panel de equipo PERSISTENTE: el
componente es controlado, esa UI vive en la app host. Ver nota siguiente
sobre el modal "Equipo (dev)", que es otra cosa.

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

## Bug corregido en el motor: equipos de más de 6 personas dejaban Mañana y Tarde en 0 todo el mes (confirmado 2026-10-31)

Encontrado al verificar el modal "Equipo (dev)" de arriba (agregar un 7º
colaborador lo disparaba al toque), pero **es un bug del motor, no del
componente ni del modal** — reproducido generando directo con
`generateSchedule`, sin pasar por la UI, con cualquier equipo de 7+
personas disponibles.

**Causa:** `searchBigShiftAssignment` (dentro de `CyclePlanner.assignCycle`
en `engine.ts`), el backtracking que reparte Mañana/Tarde cada ciclo,
exigía `peopleLeft.length === 0` para aceptar una combinación — es decir,
que la lista de personas restantes (tras asignar los turnos escasos) se
consumiera por completo. Eso nunca falló porque todos los equipos usados
hasta ahora (5 o 6 personas disponibles) suman EXACTO la capacidad total
de los turnos (1 Madrugada + 1 Intermedio + 2 Mañana + 2 Tarde = 6). En
cuanto el equipo supera esa suma sobra gente — **banca**, un caso que el
propio motor ya documentaba y manejaba río abajo (`SIN_ASIGNAR` en
`generateSchedule`, ver "Personas que este ciclo no tienen turno") — pero
esa condición rechazaba TODAS las combinaciones posibles para Mañana/Tarde
cuando sobraba aunque sea 1 persona, dejando esos dos turnos sin NADIE los
35 días. Eso viola la regla núcleo: "Ningún turno puede quedar en 0
personas, nunca."

**Fix:** se quitó la condición `if (peopleLeft.length > 0) return;` del
caso base del backtracking — la gente que sobra tras repartir los turnos
grandes simplemente queda sin asignar ese ciclo (banca real), nada nuevo
que inventar, el resto del motor ya sabía manejarlo. `test/engine.test.ts`
suma un describe aparte ("equipo de 7 — banca") que cubre este caso
específico (Mañana/Tarde nunca en 0, capacidad nunca excedida, nadie
trabaja más de 6 días seguidos) — **no quitar ese describe** si se vuelve
a tocar `searchBigShiftAssignment`, es la única cobertura de este caso.

**Orden de turnos: Madrugada primero** (confirmado 2026-10-23). Tanto
`CANONICAL_ORDER` (models.ts) como el array `active_shifts` que arma
`activeShiftsAndCapacity` (engine.ts) empiezan por Madrugada en vez de
terminar en ella. Esto es seguro porque la rotación de ciclos es un
cálculo **circular** (`_canonical_next`/`canonicalNext` usa módulo sobre
la posición relativa, no la posición absoluta en el array): reordenar
dónde empieza la lista NO cambia a qué turno pasa cada quien el próximo
ciclo (Mañana→Intermedio→Tarde→Madrugada→Mañana es el mismo ciclo que
Madrugada→Mañana→Intermedio→Tarde→Madrugada). Lo que SÍ cambia, y es la
intención del cambio, es el orden de visualización: la tabla "Por turno",
el Dashboard, la hoja Excel "Por Turno" y la leyenda muestran Madrugada
primero, porque todos iteran sobre `active_shifts` en ese orden. Los 19
tests existentes pasan sin modificación tras este cambio (confirmado).

## Reglas de negocio a portar (NO reinventar — ya están resueltas y probadas)

Toda esta sección viene de `Generador_Horarios_TI/app/CLAUDE.md` y
`README.md`, que documentan ~2 semanas de iteración para llegar a estas
reglas exactas. **Léelos antes de tocar el port del motor** — varias
reglas se intentaron simplificar y se revirtieron por romper otras:

- Horario de **5 semanas completas (35 días)**, empieza el lunes más
  cercano a la fecha de inicio. **Regla actualizada 2026-10-23** (esta
  rama del port en `horarios_fape` ya no sigue los "30 días corridos" del
  `engine.py` original): el criterio se define en semanas, no en días
  sueltos — 30 días dejaba un último ciclo parcial de 2 días (30 % 7 ==
  2); 35 días (`WEEK_COUNT=5` × `CYCLE_LENGTH=7` en `engine.ts`) hace que
  los 5 ciclos sean siempre semanas completas.
- Solo rotan colaboradores con `disponible: true`.
- Ciclos de 7 días (6 laborales + 1 descanso); al reiniciar ciclo la
  persona cambia de turno (nunca repite el turno inmediato anterior).
- Orden canónico de rotación: Mañana → Intermedio → Tarde → Madrugada.
- Equipo ≤ 5 personas → se omite Intermedio (2 Mañana + 2 Tarde + 1
  Madrugada).
- **Cada persona tiene UN día de descanso fijo** (Vie/Sáb/Dom) para todo
  el mes — es lo que garantiza matemáticamente que nadie trabaje más de
  6 días seguidos. **No volver esto dinámico/rotativo**: ya se probó y
  generaba hasta 7 días seguidos de trabajo (ver "Nota técnica" en el
  README original).
- **Nadie puede tener 2 descansos en la misma semana.** Por eso, en
  Vie/Sáb/Dom, un turno de 2 personas baja a 1 trabajando **solo** el
  día que coincide con el descanso fijo real de uno de los 2 — el otro
  día de fin de semana que no es descanso de ninguno, ambos trabajan
  normal. **No reintroducir** una reducción preventiva "por si acaso":
  ese fue el bug original del doble descanso.
- **Ningún turno puede quedar en 0 personas, nunca.** Si el titular
  falta (descanso, feriado de un Fape, vacaciones), se cubre prestando a
  quien menos cargado esté de otro turno con más de 1 persona presente
  ese día, bajándolo un puesto — nunca a 0. Quien presta termina
  **trabajando**, no descansando (para no chocar con la regla anterior).
- Personal **Fape** no labora feriados (se cubre vía la regla de cero
  huecos).
- Vacaciones (por rango de fechas): la persona no trabaja esos días (se
  cubre vía cero huecos si hiciera falta).
- **Madrugada trabaja Lunes a Sábado y descansa SIEMPRE Domingo**
  (corrido hacia atrás a Sábado/Viernes/... si el domingo es feriado-Fape
  o vacaciones). Por esto, **Madrugada ya NO rota entre todo el
  equipo**: solo se asigna a quienes tienen Domingo como descanso fijo
  para TODO el mes. Se probó ajustar solo el ciclo de transición y
  matemáticamente no alcanza — la única forma de no romper el límite de
  6 días es que la persona ya descansara domingo el ciclo anterior, lo
  cual en cascada exige que descanse domingo TODO el mes. El reparto
  automático de descanso fijo le da el doble de peso a Domingo para que
  Madrugada pueda rotar entre un sub-grupo de más de 1 persona.
- **Regla de sábado**: el préstamo de cero huecos es siempre reactivo
  (nunca preventivo); en sábado se prefiere pedírselo a Mañana primero
  (es la fuente designada de respaldo ese día). **No existe ninguna
  reducción preventiva de ningún turno**: se probó y rompía la regla de
  6 trabajo + 1 descanso cuando la persona liberada no terminaba
  prestada a nadie. El principio: todos terminan con exactamente 6 días
  trabajados + 1 descanso por semana completa (o menos días trabajados
  solo si son Fape y hay feriado esa semana), nunca con un día
  "reservado" sin asignación real.
- Cada movimiento de préstamo automático queda registrado (lo que en la
  app Python es `resolved_moves`) para mostrarlo en la UI, no solo en un
  log interno.
- Para alertas que SÍ queden sin resolver automáticamente: explicar el
  conflicto (quién está ausente y por qué) y ofrecer hasta 2
  recomendaciones (reordenar turnos levantando una excepción de feriado
  o vacaciones -nunca de descanso fijo-, validando que no supere 6 días
  seguidos; o cubrir con respaldo externo).

## Notas al tocar código

- Antes de dar por bueno el port de `engine.ts`, portar
  `test_engine.py` → `test/engine.test.ts` con las mismas validaciones
  (máximo 6 días seguidos, 1 descanso/semana, capacidad nunca excedida,
  Fape nunca trabaja feriado) y correrlo.
- El componente es un Web Component con Shadow DOM: los estilos no se
  filtran hacia afuera ni desde afuera (excepto variables CSS
  heredadas). `:root` en el CSS original se portó a `:host`.
- Sin dependencias externas en runtime (ni fuentes de Google Fonts, ni
  CDNs): el componente debe funcionar sin internet, igual que la app
  original.
- El componente es **controlado**: no reintroducir una tabla de equipo
  editable interna sin confirmarlo primero — la decisión fue que toda la
  configuración (`team`, `holidays`, `startDate`) entra por propiedades,
  sin UI de edición propia.
