# Motor: reglas de negocio y decisiones de diseño

Detalle completo de `src/core/*.ts`, movido tal cual desde CLAUDE.md el
2026-11-16 para no cargarlo en cada sesión. **Leer la sección que
corresponda antes de tocar el motor.** Las frases "sección de arriba" o
"de abajo" vienen del archivo original y pueden referirse a otra sección
de este archivo o de `docs/interfaz.md`.

## Reglas de descanso y cobertura (confirmado 2026-11-14 — REEMPLAZAN toda regla anterior de descanso)

Definidas por el usuario después de discutir dos veces el conflicto con
el antiguo tope de 6 días seguidos (lo conoce y lo acepta):

1. **Descanso rotativo**, solo Viernes/Sábado/Domingo, hacia adelante:
   Vie (sem 1) → Sáb (sem 2) → Dom (sem 3) → Vie (sem 4)…
2. Nadie descansa de Lunes a Jueves.
3. Quien tiene **Madrugada** una semana descansa **siempre el Domingo**
   de esa semana (sin correrlo hacia atrás por feriado/vacaciones: si
   el domingo es feriado y la persona es Fape, el día cuenta como
   descanso).
4. Los turnos rotan de forma **ascendente** semana a semana (Mañana →
   Intermedio si existe → Tarde → Madrugada → Mañana), sin repetir el
   turno anterior. Madrugada rota entre **todo** el equipo (ya no hay
   un sub-grupo "elegible").
5. Mañana: siempre 2 personas de Lunes a Jueves.
6. Intermedio (si existe): 1 persona de Lunes a Sábado.
7. Tarde: siempre 2 personas de Lunes a Jueves.
8. Madrugada: siempre 1 persona de Lunes a Sábado.

**Consecuencia aceptada: el tope pasa de 6 a 7 días seguidos.** Rotar
el descanso un día más tarde (Vie→Sáb, Sáb→Dom) deja 7 días de trabajo
entre ambos descansos; es matemáticamente inevitable con esta regla, no
un bug. Lo que SÍ sería un bug es llegar a 8 (ver diseño abajo).

**Diseño en `engine.ts` (no rehacer sin releer esto):**

- El descanso es **por estado**, no por día fijo: `restByWeek[p][c]` =
  Domingo si esa semana tiene Madrugada; si no, el siguiente de
  Vie→Sáb→Dom→Vie respecto a la semana anterior (la semana 1 usa el día
  de arranque).
- **Dos pasadas**: primero se planifican los turnos de las 5 semanas
  (`cyclePlan`), y recién después se elige el día de arranque de cada
  persona para que su primera semana de Madrugada caiga *naturalmente*
  en Domingo (índice `(2 - c1) mod 3`). Así la regla 3 nunca "salta" la
  rotación de la regla 1; sin esto, entrar a Madrugada viniendo de un
  descanso en Viernes daría 8 días seguidos. El planner además
  penaliza repetir Madrugada a una distancia que no sea múltiplo de 3
  semanas, por la misma razón.
- `Employee.dia_descanso` (lo fija el host) ahora es el descanso de la
  **semana 1**, punto de partida de la rotación — no un día fijo del
  mes. Si choca con la semana de Madrugada, gana la regla 3 y se loguea.
- `CyclePlanner` es un solo backtracking sobre todos los turnos
  (puntaje: +10 siguiente turno canónico, +4 saltarse uno, equidad por
  historial, banca rotativa). Los saltos son necesarios: de Mañana
  salen 2 personas y a Intermedio solo entra 1; de Tarde salen 2 y a
  Madrugada solo entra 1.
- El resultado expone `rest_days` (descanso de la semana 1),
  `rest_days_by_week` y `shift_by_week`. La hoja Excel "Horario"
  muestra el descanso de cada semana.
- Las reglas 5–8 se cumplen "solas" porque los descansos solo caen
  Vie–Dom y el préstamo reactivo de cero huecos cubre a los turnos de 1
  persona. **Límite conocido**: un feriado (Fape) o vacación de Lunes a
  Jueves deja Mañana/Tarde en 1 ese día si no hay nadie de quien tomar;
  el motor no usa a la banca para rellenar. No está pedido resolverlo.
- `recommendations.ts` sigue validando 6 días seguidos al proponer
  levantar un feriado/vacación (criterio conservador, no se tocó).
- `test/engine.test.ts` tiene un describe que verifica las 8 reglas y
  el tope de 7 — no aflojarlo.

## Regla de domingo para Madrugada + estado de la semana anterior (confirmado 2026-11-14)

Dos pedidos del usuario, agregados **sin tocar** las 8 reglas de arriba.

**1. Quien descansa el Sábado se considera para Madrugada del Domingo
de esa semana.** Vive en el paso 3 del bucle diario de `engine.ts` (el
préstamo de cero huecos), solo cuando el día es Domingo y el hueco es
Madrugada:

- Candidatos: quienes descansaron el Sábado esa semana y están
  presentes el Domingo. Orden: primero quien puede salir de su turno sin
  dejarlo vacío ("directo"), luego quien tiene Madrugada la semana
  siguiente, luego menos días acumulados.
- Si el elegido está **solo** en su turno (incluye Intermedio), pasa
  igual a Madrugada y su turno entra a la lista de huecos para que lo
  cubra el préstamo normal — pero solo si sobra gente para rellenar
  (`spare >= huecos restantes + 1`), para no mover ni crear alertas. Si
  no, se usa el camino normal de siempre.
- No cambia quién trabaja ni quién descansa cada día, solo en qué
  turno: el tope de 7 y las reglas 5–8 no se ven afectados. Efecto
  buscado: como Sáb→Dom es la rotación natural hacia la semana de
  Madrugada, esa persona suele hacer Madrugada de domingo a sábado
  seguido (7 días).

**2. Estado previo (`previousState`)** — base para generar las
siguientes 5 semanas continuando la rotación.

- Tipo `PreviousState = Record<nombre, { turno?, descanso? }>`
  (`types.ts`): último turno y último día de descanso de la semana
  ANTERIOR al horario. Es el 5º parámetro opcional de
  `generateSchedule` y una propiedad pública del componente
  (`previousState`, con copia interna `_previousState`).
- Motor: `turno` inicializa `prevShift` del planner (la semana 1 avanza
  al siguiente turno, nunca repite); `descanso` fija el arranque de la
  rotación en el día siguiente (tiene precedencia sobre
  `Employee.dia_descanso`). Si el turno anterior es Madrugada, el
  descanso anterior se toma como Domingo.
- **El planner rastrea el descanso conocido** (`lastRest`) de quien
  trae estado previo o `dia_descanso` fijo, y penaliza darle Madrugada
  a quien NO viene de descansar un Sábado: −1000 si viene de Viernes
  (serían 8 días seguidos) y −100 si viene de Domingo (se sumaría un
  tercer descanso ese domingo y faltaría gente: caso real que daba 2–5
  alertas, cubierto por un test — no quitar el −100). Es decir: con
  estado conocido, Madrugada le toca a quien la rotación ya llevaba a
  Domingo, aunque eso le haga saltarse el orden ascendente de turnos.
  **Límite conocido**: si el estado capturado viene desbalanceado (ej. 3
  personas con el mismo último descanso), puede haber turnos sin
  cobertura en fin de semana; el modal no lo valida. Quien no trae dato sigue con el ancla de dos pasadas de
  siempre; no se le empieza a rastrear a mitad de camino, a propósito,
  para que el flujo sin estado previo dé exactamente el mismo resultado
  que antes.
- UI: el botón "▶ Generar Horario" ya no genera directo; abre el modal
  "Estado de la semana anterior" (`_renderPrevStateModal`): una fila por
  colaborador disponible con 2 `<select>` (último turno, último
  descanso; ambos con "Sin dato"), y los botones Cancelar / "Usar última
  semana del horario actual" (rellena desde la semana 5 de `_result`) /
  "▶ Generar horario" (captura y genera). El select de descanso lista
  solo Viernes/Sábado/Domingo (regla 2: nadie descansa Lun–Jue).
- El modal solo aparece con el botón. Las regeneraciones automáticas
  (`willUpdate`: equipo, vacaciones, feriados, fecha) reutilizan el
  último estado capturado sin preguntar. No persiste; cuando exista la
  app host, lo precarga con la propiedad `previousState`.
- **Interpretación asumida** (el usuario escribió "la primera debe
  listar los turnos"): el primer select es el turno de la semana
  ANTERIOR, igual que el segundo es el ÚLTIMO descanso. Si el usuario
  aclara que quería el turno con el que ARRANCA la semana 1, es un
  cambio chico en la normalización del motor, no un rediseño.

## Descanso por turno cuando hay Intermedio (confirmado 2026-11-14 — REEMPLAZA el descanso rotativo para equipos de 6+)

El usuario pegó una semana real de ejemplo (Dic 01–07) y pidió
replicar ese patrón las 5 semanas. Se validó con una simulación antes
de tocar código (12 semanas: sin huecos, 6 días trabajados por semana,
máximo 7 seguidos). **Solo aplica cuando el turno Intermedio está
activo (equipo disponible >= 6). Con <= 5 personas sigue vigente, sin
cambios, el descanso rotativo Vie→Sáb→Dom de la sección de arriba** (el
patrón no cabe con 5: descansarían 3 el domingo y quedarían 2 personas
para 3 turnos). Son dos regímenes en `engine.ts`; no unificarlos sin
que el usuario defina el patrón de 5.

| Día | Madrugada | Mañana | Intermedio | Tarde | Descansan |
|---|---|---|---|---|---|
| Lun–Jue | 1 | 2 | 1 | 2 | nadie |
| Viernes | 1 | 2 | no existe | 2 | quien tiene Intermedio |
| Sábado | 1 | 1 | 1 | 1 | 1 de Mañana + 1 de Tarde |
| Domingo | 1 | 1 | no existe | 1 | Madrugada + el otro de Mañana + el otro de Tarde |

- **El descanso lo define el turno de la semana**, ya no rota por
  persona: Madrugada → Domingo, Intermedio → Viernes, y en cada pareja
  (Mañana, Tarde) uno Sábado y el otro Domingo. Mañana y Tarde tienen 2
  de Lunes a **Viernes** (antes Lun–Jue).
- **Domingo**: el de Tarde que descansó sábado cubre Madrugada (regla
  de domingo, sigue igual), el de Mañana que descansó sábado hace
  Mañana, y quien tiene Intermedio —sin turno ese día— cubre el hueco
  que queda (Tarde) como "floater". Así todos trabajan 6 días y
  descansan 1; el usuario lo confirmó con su ejemplo (Junior, de
  Intermedio, aparece en Tarde el domingo).
- **Única restricción dura**: quien descansó Viernes (viene de
  Intermedio) debe descansar **Sábado** la semana siguiente; Domingo o
  Madrugada serían 8 días seguidos. El planner penaliza con −1000
  Intermedio→Madrugada y la asignación de cupos le da el Sábado
  obligatoriamente.
- **Quién recibe el Sábado en cada pareja** (decisión del orquestador,
  el ejemplo no lo define): obligatorio quien viene de Viernes; luego,
  en Tarde quien tendrá Madrugada la semana siguiente y en Mañana quien
  tendrá Intermedio; luego equidad. Por eso el planner calcula una
  semana extra de lookahead que no sale en el resultado.
- **Desempate "de rueda" en el planner** (+2, solo en este régimen):
  de los 2 de Tarde pasa a Madrugada quien venía de Intermedio, y de
  los 2 de Mañana pasa a Intermedio quien venía de Tarde
  (`prevPrevShift`). Con eso el equipo de 6 entra en el ciclo de 6
  semanas simulado (Mañ/Sáb → Int/Vie → Tar/Sáb → Mad/Dom → Mañ/Dom →
  Tar/Dom) y nadie descansa domingo más de 3 semanas seguidas. Sin ese
  desempate una persona descansaba domingo las 5 semanas (se vio en el
  navegador) — no quitarlo.
- En la regla de domingo, entre quienes descansaron sábado se prefiere
  al de Tarde para cubrir Madrugada (así el de Mañana se queda en
  Mañana y el floater de Intermedio cubre Tarde, como en el ejemplo).
- `ScheduleResult.day_shifts[iso]` = turnos que existen ese día;
  `shiftActiveOn()` (types.ts) es la forma de consultarlo. Un turno que
  no existe NO es un hueco: sin alerta, se muestra `********`
  (`cell-empty`) en web y Excel —igual que en el ejemplo del usuario—,
  y el drag and drop no deja soltar ahí.
- En el modal de estado previo, Intermedio fija el último descanso en
  Viernes (como Madrugada lo fija en Domingo).
- **Límites conocidos**: sábado y domingo quedan con exactamente 1
  persona por turno (una vacación/feriado ahí deja un turno sin
  cobertura); una misma persona puede descansar domingo varias semanas
  seguidas; equipos de 7+ (banca) usan este régimen pero no se
  simularon a mano.

## Nuevo ingreso: curva de aprendizaje solo en Intermedio (confirmado 2026-11-16)

Pedido del usuario: un modal "Nuevo Ingreso" en Configuración para
elegir a una persona y un rango de fechas; durante ese rango el
personal nuevo tiene **solo Intermedio**. Se le preguntó qué pasaba el
domingo (Intermedio no existe ese día) y respondió literal: es una
regla única y temporal; "debe laborar de lunes a sábado en el horario
intermedio con descanso domingo", y al terminar el rango vuelve al
régimen ya establecido. **No toca el régimen normal**: sin
`nuevo_ingreso` el motor da exactamente el mismo resultado que antes.

- Dato: `Employee.nuevo_ingreso?: { inicio, fin } | null` (ISO,
  inclusive; `models.ts`). Vive en el empleado, como `vacaciones`, así
  el host puede mandarlo dentro de `team` y el modal lo escribe en
  `_team` (regenera solo por `willUpdate`; no persiste).
- **Se aplica por semana completa** (decisión del orquestador, avisada
  al usuario): una semana es "de aprendizaje" si el rango intersecta su
  tramo Lunes–Sábado. `onboardByWeek[c]` en `engine.ts` (incluye la
  semana de lookahead).
- En una semana de aprendizaje:
  - el planner fija a esa persona en Intermedio (`assignCycle(c,
    pinned, pinnedNext)`), sin aplicarle "no repetir turno";
  - **Intermedio SÍ existe el Viernes** (`shiftsForDay(wname,
    weekIdx)`); el Domingo sigue sin existir y la persona descansa;
  - **la pareja de Tarde descansa Sábado + Viernes** (no Sábado +
    Domingo). Es inevitable, no un bug: con el nuevo ingreso
    descansando Domingo hacen falta 37 puestos-día y 6 personas × 6
    días dan 36, así que un turno baja a 1 el Viernes. Se eligió Tarde
    porque así el Domingo quedan presentes los 2 de Tarde y la regla de
    domingo manda a Madrugada al que descansó Sábado como donante
    directo, sin préstamos extra. **Consecuencia aceptable: Tarde con 1
    persona los viernes de aprendizaje** (Mañana sigue con 2).
  - el Viernes de Tarde NO se le da a quien tiene Madrugada la semana
    siguiente ni a quien será el nuevo ingreso fijado la semana
    siguiente (serían 8 días seguidos).
- `cameFromFriday` ahora mira el descanso REAL de la semana anterior
  (`restByWeek[p][c-1] === 'Viernes'`), no "tuvo Intermedio": el nuevo
  ingreso (Intermedio, descansó Domingo) no cuenta, y sí cuenta quien
  descansó Viernes desde Tarde. No volver a la versión por turno.
- `pinnedNext`: quien será fijado la semana siguiente no recibe
  Intermedio normal esta semana (descansaría Viernes y luego Domingo).
- Con Intermedio inactivo (<= 5 disponibles) el campo se ignora con un
  log; si dos personas coinciden en una semana gana la primera del
  equipo, con log. El modal valida ambas cosas antes de guardar
  (`_onboardConflict` compara a semanas completas): **solo un nuevo
  ingreso a la vez**, porque Intermedio tiene 1 cupo.
- UI: `_renderOnboardModal`, casi un calco del modal de Vacaciones
  (mismo `_renderCalendarGrid`, 1er clic inicio / 2do clic fin), sin
  ninguna restricción de CyberDay, más la lista "Ingresos registrados"
  con ✕ para quitar. Ítem "Nuevo ingreso" del menú Configuración.
- Tests: describe "nuevo ingreso (curva de aprendizaje)" en
  `test/engine.test.ts` (incluye una barrida de 78 combinaciones
  persona × ventana: sin alertas y tope de 7 — no aflojarla) y
  `test/nuevo-ingreso.test.ts` para el modal.
- **Límites conocidos**: no se simuló con banca (7+) más allá de los
  tests genéricos; la tabla no marca visualmente quién es el nuevo
  ingreso. En el modal de estado previo, "Usar última semana del horario
  actual" copia el descanso real (Domingo para el nuevo ingreso, Viernes
  para el de Tarde) y el motor lo respeta — se revisó en el código, no
  se probó en pantalla; elegir Intermedio A MANO sí fuerza Viernes.

## Estado actual

`engine.ts` nació como **port real** de `core/engine.py` y
`test/engine.test.ts` porta las validaciones de `test_engine.py`. Desde
2026-11-14 **diverge a propósito del Python** en descansos y rotación
de turnos (ver "Reglas de descanso y cobertura" arriba): para esas
reglas la referencia es este archivo, no el proyecto Python.
Única diferencia deliberada: no muta los `Employee` recibidos por props
(usa un mapa local para `dia_descanso` en vez de `emp.dia_descanso = ...`
como hace Python), porque el componente es controlado.

`recommendations.ts` también es el **port real** de
`core/recommendations.py` (regla automática de sábado,
`build_recommendations`, `apply_recommendation`), con
`test/recommendations.test.ts` fijando los textos exactos en español.
Desde 2026-11-14 ese test ya no compara contra una corrida del motor
Python: usa un escenario propio (feriado de prueba el miércoles
2026-10-28 + 2 personas de vacaciones ese día), porque con el descanso
rotativo el equipo por defecto ya no genera ninguna alerta. El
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
- **Descanso**: ya NO es un día fijo por persona — ver "Reglas de
  descanso y cobertura (confirmado 2026-11-14)" arriba, que reemplaza
  la regla original del descanso fijo y el tope de 6 días seguidos.
- **Nadie puede tener 2 descansos en la misma semana.** Por eso, en
  Vie/Sáb/Dom, un turno de 2 personas baja a 1 trabajando **solo** el
  día que coincide con el descanso real de uno de los 2 esa semana — el
  otro día de fin de semana que no es descanso de ninguno, ambos
  trabajan normal. **No reintroducir** una reducción preventiva "por si
  acaso": ese fue el bug original del doble descanso.
- **Ningún turno puede quedar en 0 personas, nunca.** Si el titular
  falta (descanso, feriado de un Fape, vacaciones), se cubre prestando a
  quien menos cargado esté de otro turno con más de 1 persona presente
  ese día, bajándolo un puesto — nunca a 0. Quien presta termina
  **trabajando**, no descansando (para no chocar con la regla anterior).
- Personal **Fape** no labora feriados (se cubre vía la regla de cero
  huecos).
- Vacaciones (por rango de fechas): la persona no trabaja esos días (se
  cubre vía cero huecos si hiciera falta).
- **Madrugada trabaja Lunes a Sábado y descansa SIEMPRE Domingo.** Desde
  2026-11-14 rota entre todo el equipo (antes solo entre quienes tenían
  Domingo fijo) — ver la sección de reglas de descanso arriba.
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
