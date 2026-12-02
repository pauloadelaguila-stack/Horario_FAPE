# horarios-fape

Web Component Lit standalone (sin backend) que genera el horario del
equipo de TI de Farmacias Peruanas: 5 semanas, un solo archivo
embebible en una app host PHP. Nació como port de la app Python/Flask
`Generador_Horarios_TI/app`, pero **ya diverge de ella a propósito** en
descansos y rotación: la referencia es este repo, no el Python.

## Cómo ejecutar

```bash
npm install
npm run dev      # harness de prueba en dev/index.html
npm test         # vitest
npm run build    # dist/horarios-fape.js (un solo archivo autocontenido)
```

## Estructura

- `src/core/*.ts` — lógica de negocio: `engine.ts` (motor),
  `recommendations.ts`, `excel-export.ts`, `models.ts`, `types.ts`.
- `src/components/horarios-fape.ts` — el custom element.
- `src/styles/shared-styles.ts` — todo el CSS (Shadow DOM, `:host`).
- `src/assets/logo-fp.ts` — logo embebido como data URI.
- `test/*.test.ts` — vitest. `dev/index.html` — harness con datos de prueba.

## Documentación de detalle (NO se carga sola)

Este archivo es el resumen de lo vigente. El porqué de cada decisión,
los casos límite y lo ya descartado están en `docs/`. **Leer la sección
que corresponda ANTES de tocar ese tema; no leerlos enteros "por si
acaso"** (ese es justamente el costo que se quiso evitar el 2026-11-16).

| Archivo | Leer antes de tocar… |
|---|---|
| `docs/motor.md` | `src/core/*`: descansos, rotación, estado previo, nuevo ingreso, banca, recomendaciones |
| `docs/interfaz.md` | el componente, el CSS, los modales, el skeleton, drag and drop, Excel e imagen |
| `docs/historial.md` | solo si hace falta entender una decisión ya reemplazada |

Al confirmar algo nuevo con el usuario: el detalle va a `docs/` (sección
nueva con fecha, o editar la existente); aquí solo se cambia una línea
si cambia una regla vigente. No volver a engordar este archivo.

## Forma de trabajo: orquestador + subagentes

Pedido explícito del usuario (2026-11-14, reforzado 2026-11-17): el
modelo principal es **cerebro y orquestador** y delega la
implementación a subagentes (herramienta Agent), sea cual sea el
modelo de la sesión. **Siempre delegar, incluida toda tarea de menor
complejidad** (un color, una línea, un texto, un ajuste chico de
CSS): el usuario pidió explícitamente ver que cada agente al que se
delega cumple el objetivo encargado, así que ya no aplica la antigua
excepción de "cambios triviales se hacen directo" — eso se retiró el
2026-11-17. Lo único que el orquestador sigue haciendo con sus propias
manos es lo que no se le puede encargar a un agente: decidir el
diseño, escribir el brief, y la revisión/verificación final.

- **Se queda en el orquestador**: entender el pedido, detectar
  conflictos con reglas confirmadas, diseñar la solución, decidir qué
  se delega, revisar lo que devuelve cada subagente, la verificación
  final y hablar con el usuario. Nunca delegar el diseño: el brief
  lleva la solución decidida, los archivos concretos y qué es
  "terminado".
- **Se delega, SIEMPRE, sin excepción por tamaño**: escribir código y
  tests desde un diseño cerrado, correr `npm test`/`tsc`/`build`,
  búsquedas amplias, README/docs y cambios mecánicos — del más grande
  al más chico (un token de color, una línea de texto, un ajuste de
  CSS). Si algo parece "demasiado pequeño para un agente", igual se
  delega: ese es justo el pedido del usuario.
- **Modelo**: `haiku` para documentación, búsquedas, cambios mecánicos
  y tareas triviales (así el costo de delegar lo pequeño sigue siendo
  bajo); `sonnet` para lógica y tests; uno mayor solo si hace falta.
- En paralelo (un solo mensaje) los que tocan archivos distintos; nunca
  dos escribiendo el mismo archivo. Si comparten clases o tipos, el
  brief de ambos lleva el mismo contrato exacto.
- Todo brief prohíbe commit y exige: no aflojar aserciones (reportar el
  caso) y un reporte final corto.
- **El reporte de un subagente no es prueba, nunca.** El usuario quiere
  ver que cada agente cumplió lo encargado, así que después de CADA
  delegación (grande o chica) el orquestador revisa el diff real
  (`git diff`/leer el archivo) contra el brief, y vuelve a correr
  tests, tipos y, si es visible, el navegador — no basta con que el
  reporte diga "hecho".
- **Commits solo cuando el usuario lo pide.**

## Motor: reglas vigentes (detalle en `docs/motor.md`)

- Horario de **5 semanas completas (35 días)** desde el lunes más
  cercano a la fecha de inicio. Solo rotan los `disponible: true`.
- Turnos: Madrugada, Mañana, Intermedio, Tarde. Rotación ascendente
  semana a semana (Mañana → Intermedio → Tarde → Madrugada → Mañana),
  nunca se repite el turno anterior. Madrugada rota entre todo el
  equipo. Se muestran con Madrugada primero.
- **Ningún turno puede quedar en 0 personas.** Se cubre con un préstamo
  **reactivo** (nunca preventivo) desde un turno con más de 1 presente;
  queda registrado en `resolved_moves`. En sábado se pide primero a
  Mañana.
- Nadie descansa de lunes a jueves. Nadie tiene 2 descansos en una
  semana. **Tope: 7 días seguidos** (8 es un bug; 7 es inevitable y
  está aceptado).
- Personal **Fape** no trabaja feriados. Vacaciones por rango de fechas.
- **Dos regímenes de descanso; no unificarlos:**
  - **Equipo ≤ 5** (sin Intermedio): descanso rotativo Vie → Sáb → Dom,
    y quien tiene Madrugada descansa siempre domingo.
  - **Equipo ≥ 6** (con Intermedio): el descanso lo define el turno.
    Madrugada → domingo; Intermedio → viernes; en cada pareja de Mañana
    y de Tarde, uno sábado y otro domingo. Intermedio **no existe**
    viernes ni domingo (se muestra `********`, no es un hueco); el
    domingo quien tiene Intermedio cubre Tarde.
- **Regla de domingo**: quien descansó el sábado se considera primero
  para Madrugada del domingo.
- **Estado previo** (`previousState`, 5º parámetro de
  `generateSchedule`): último turno y descanso de la semana anterior,
  para continuar la rotación.
- **Nuevo ingreso** (`Employee.nuevo_ingreso = {inicio, fin}`): toda
  semana que toque el rango, esa persona tiene solo Intermedio de lunes
  a sábado y descansa domingo; esas semanas Intermedio sí existe el
  viernes y Tarde queda con 1 persona ese día. Solo con equipo ≥ 6 y un
  ingreso a la vez.
- Banca: con 7 o más disponibles sobra gente cada semana (`SIN_ASIGNAR`).
- Límites conocidos y aceptados (no "arreglarlos" sin pedido): un
  feriado o vacación de lunes a jueves puede dejar Mañana o Tarde en 1;
  con equipo ≥ 6, sábado y domingo quedan con 1 persona por turno.
- El motor no muta los `Employee` que recibe.

## Interfaz: lo vigente (detalle en `docs/interfaz.md`)

- **Componente controlado**: `team`, `holidays`, `cyberDays`,
  `startDate`, `previousState`, `tableStyle` entran por propiedades.
  Cada una tiene una copia interna (`_team`, `_cyberDays`,
  `_startDateInput`, `_previousState`, `_tableStyle`) sembrada en
  `connectedCallback`/`willUpdate`; los modales escriben en la copia,
  nunca en la propiedad pública. Nada persiste: eso es tarea del host.
- Solo se muestra la vista **"Por turno"**. Las otras 4 (Hoy, Horario,
  Dashboard, Alertas) existen como métodos sin UI.
- **Dos vistas con el MISMO marcado** (`tableStyle`): `modern` (por
  defecto, "Soft UI" corporativo) y `original`. La moderna es solo CSS
  bajo `.ui-modern` (en `.app` y en `.modal-layer`) y `.table-modern`.
  **No duplicar el render y no tocar la vista original** salvo pedido
  expreso. Todo marcado nuevo debe quedar oculto o neutro en la
  original.
- Paleta moderna (dada por el usuario): rojo `#E51E26`, rojo profundo
  `#B71919`, rojo suave `#FFE8E8`, coral de fin de semana `#FFE9DC`,
  fondo `#F4F5FA`, píldoras `#F0F2F6`, texto `#172B4D`. El rojo es para
  acciones y la cabecera de lunes a viernes; las celdas van en blanco y
  sin colores por turno.
- Feriados en moderna: paleta champagne (cabecera y celdas de la columna;
  si cae sábado/domingo gana el coral + punto `.holiday-dot`). Detalle en
  `docs/interfaz.md`, sección 2026-11-17.
- **Fin de semana visual = solo sábado y domingo** (`isWeekendIso`).
  No usar `WEEKEND_DAYS` del motor para pintar: incluye viernes.
- Tabla al 100% del ancho, `table-layout: fixed`, primera columna fija
  y días en partes iguales. Cada día tiene una sub-columna por puesto
  (las usa el arrastre). Bajo el mínimo, scrollea dentro de
  `.table-wrap`.
- Cada semana es una tarjeta; la que contiene la fecha de hoy lleva
  "Semana actual" (`_currentWeekIndex`, sin etiqueta si ninguna).
- Botonera: una acción principal ("Generar horario") en la tarjeta de
  controles. Configuración y Exportar son dos menús **flotantes** (fijos
  abajo a la derecha, visibles al hacer scroll; se abren hacia arriba;
  clase `.floating-actions`, detalle en `docs/interfaz.md`, sección
  2026-11-17). **Una opción de configuración nueva va como ítem del
  menú**, no como botón suelto. Íconos SVG inline en `_icon(name)`.
- "Generar horario" abre el modal "Estado de la semana anterior"; las
  regeneraciones automáticas (cambios de equipo, vacaciones, fecha) no
  preguntan.
- **Carga**: spinner dentro del botón + skeleton que calca la
  estructura y las clases de la tabla real (mismo alto, nada salta).
  `MIN_PROCESSING_MS = 1000`. Si cambia la estructura o el alto de la
  tabla, actualizar el skeleton y volver a medir.
- `********` = puesto vacío o turno que no existe ese día;
  "SIN COBERTURA" = hueco real (alerta). Son cosas distintas.
- **Drag and drop**: intercambio libre entre celdas, con exactamente 3
  validaciones (no dejar un turno sin cobertura, no 2 turnos el mismo
  día, no pisar descanso/vacaciones/feriado). No agregar ni quitar
  ninguna sin pedido.
- Resumen semanal: tarjetas por persona, ocultas por defecto.
- Modales con calendario comparten `_renderCalendarGrid`. No se pueden
  marcar vacaciones sobre un CyberDay. CyberDay es solo visual.
- Excel: paleta propia en `excel-export.ts`, sin fondo de color en las
  celdas de datos. Imagen: `html-to-image` (JPG, calidad 0.95) con la clase `.capturing`.
- "Equipo (dev)": alta y baja de colaboradores detrás de
  `allowTeamEditing` (apagado por defecto); es herramienta de
  desarrollo, no el panel de equipo del host.
- Nuevo ingreso se identifica de forma sutil: un punto junto a "Intermedio" en la semana que corresponde (solo vista moderna) y una píldora con el conteo en el ítem "Nuevo ingreso" del menú Configuración. Detalle en `docs/interfaz.md`, sección 2026-11-19.
- Aviso de drag-and-drop (`_dragWarning`) como toast flotante (abajo, centrado, se autocierra a los 3s o con ✕); los avisos DENTRO de un modal (`_calendarWarning`/`_teamWarning`) siguen siendo banner inline a propósito, no se tocaron. Detalle en `docs/interfaz.md`.
- "Cubrir turno excepcional" / "Quitar del turno": clic en CUALQUIER celda de "Por turno" (con nombre o vacía, incluido `********` estructural) abre un modal — vacía: asignar a mano o marcarla cubierta sin nombre; con alguien: "Quitar" (sin asignar) o "Quitar y marcar descanso" (caso excepcional). Todo reversible con otro clic — no recalcula `stats`. Solo la vista "Por turno" en vivo; Excel/Alertas no cambian. Detalle en `docs/interfaz.md`.

## Trampas ya pisadas (no repetir)

- **Fechas**: nunca `new Date("2026-11-09")` ni `toISOString()` para
  fechas locales; en Perú caen un día antes. Usar
  `new Date(\`${iso}T00:00:00\`)` y los helpers de formato local. Si un
  horario aparece corrido un día, revisar esto primero.
- **Especificidad**: `.btn` está definido tarde en la hoja; para
  pisarlo usar doble clase (`.btn.btn-generate`). Las reglas de la
  vista moderna se pisan con una clase más y colocándolas después.
- **Lit**: en `<option>` usar `.selected=${…}` (propiedad), no
  `?selected`.
- **Shadow DOM**: los clics fuera se detectan con `composedPath()`.
- Sin dependencias en runtime ni recursos externos (fuentes, CDNs): el
  componente debe funcionar sin internet.
- **No aflojar tests**, en especial: las 8 reglas y el tope de 7, el
  describe de banca (equipo de 7), el −100 del planner, la barrida de
  78 combinaciones de nuevo ingreso.
- **No reintroducir**: el reloj ⏱ de la cabecera, el spinner grande,
  las 2 tablas de la derecha, una reducción preventiva de turnos,
  fondos de color por turno en las celdas, "—" como marcador de vacío,
  ni cabecera gris para el fin de semana, ni el feriado con cabecera
  blanca y borde rojo (reemplazado por la paleta champagne el 2026-11-17).
- Las capturas del panel del navegador a veces muestran un cuadro
  atrasado (a mitad de una animación): confirmar con estilos calculados
  antes de dar algo por roto.

## Tests (`npm test`, 98 en 10 archivos)

`engine` (reglas, regímenes, estado previo, nuevo ingreso, banca) ·
`recommendations` · `excel-export` · `drag-swap` · `team-editing` ·
`week-summary` · `table-style` · `nuevo-ingreso` (modal) · `week-header`
(semana actual y mes) · `skeleton`.
