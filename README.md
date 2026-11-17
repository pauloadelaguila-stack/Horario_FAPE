# horarios-fape

Web Component (`<horarios-fape>`, construido con [Lit](https://lit.dev)) que
genera el horario mensual del equipo de TI. **Standalone: sin backend.**
Toda la lógica de negocio (motor de reglas, recomendaciones, export a
Excel) vive dentro del propio componente — se ejecuta 100% en el
navegador del usuario final, sin servidor propio y sin conexión a
internet.

Es el reemplazo, como componente embebible, de la app Python/Flask
original (`Generador_Horarios_TI/app`). El motor de reglas se está
portando de ese proyecto a TypeScript — ver "Estado" más abajo.

## Por qué existe

La app original es una aplicación Flask + HTML/JS completa (servidor
propio, UI propia). Este repo la convierte en un **componente** que se
puede instalar como dependencia en cualquier aplicación host —
actualmente una app en **PHP**— e insertar con su tag personalizado,
sin que la app host necesite backend ni build de JS propios.

## Contrato público del componente

```html
<script type="module" src="/ruta/a/horarios-fape.js"></script>
<horarios-fape id="horario"></horarios-fape>
<script type="module">
  const el = document.getElementById('horario');
  // Las propiedades complejas (arrays/objetos) SIEMPRE por JS, nunca
  // como atributo HTML plano (no serializan bien como texto).
  el.team = [
    { nombre: 'Junior', tipo: 'Fape', disponible: true, correo: '...' },
    // ...
  ];
  el.holidays = [{ fecha: '2026-11-01', nombre: 'Día de Todos los Santos' }];
  // Opcional; si se omite, usa el lunes más cercano a hoy.
  el.startDate = '2026-10-26';
</script>
```

| Propiedad | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `team` | `Employee[]` | Sí | El equipo. Ver `src/core/models.ts` para la forma exacta. La opción Vacaciones del menú Configuración le agrega rangos a un colaborador sobre una copia local (`_team`), nunca sobre esta propiedad — ver `CLAUDE.md`. |
| `holidays` | `{fecha, nombre}[]` | No (default `[]`) | Feriados del año, usados por la regla de Fape. |
| `cyberDays` | `{fecha, nombre?}[]` | No (default `[]`) | Días promocionales (CyberDay/Black Friday, etc.). Puramente visual: resalta la cabecera de ese día en amarillo, no afecta ninguna regla de negocio. |
| `startDate` / atributo `start-date` | `string` ISO | No | Fecha de inicio del horario de 5 semanas (35 días). |
| `allowTeamEditing` / atributo `allow-team-editing` | `boolean` | No (default `false`) | Flag de **desarrollo**: agrega la opción "Equipo" (bajo el rótulo "Desarrollo") al menú Configuración, para agregar/quitar colaboradores sin host. No persiste — se pierde si se reasigna `team` o al recargar. Pensado solo para probar el componente antes de tener la app host armada; ver `CLAUDE.md`. |
| `previousState` | `{ [nombre]: { turno?, descanso? } }` | No | Estado de la semana anterior, para que la app host lo precargue. `turno` es el último turno (de los activos según el tamaño del equipo) y `descanso` el último día de descanso (`Viernes`, `Sábado` o `Domingo`). Cualquiera de los dos puede omitirse ("Sin dato"). Si `turno` es `Madrugada`, el descanso queda fijo en `Domingo`; si es `Intermedio`, queda fijo en `Viernes`. Si viene `descanso`, tiene precedencia sobre `Employee.dia_descanso`. Ver "Estado de la semana anterior" más abajo. |
| `tableStyle` / atributo `table-style` | `'modern' \| 'original'` | No (default `'modern'`) | Vista inicial de la tabla del horario. `'modern'` usa el tema corporativo Soft UI (ver "Vista moderna" más abajo); `'original'` conserva la vista anterior. Un valor inválido se trata como `'modern'`. El usuario puede alternarla luego desde Configuración. |

El componente es **controlado**: no tiene panel de edición de equipo
persistente — si la app host necesita que el usuario edite el equipo, esa
UI vive en la app host, que reasigna `el.team = [...]` cuando cambie
algo. `allowTeamEditing` no es una excepción a esto: es una herramienta
de desarrollo no persistente, apagada por defecto (ver arriba).

El resultado calculado (horario generado, alertas, dashboard) es **estado
interno** del componente, no una propiedad de entrada — eso no rompe el
principio de "controlado", porque no es configuración, es derivado.

Evento emitido al terminar de generar: `schedule-generated`
(`detail: { data: ScheduleResult }`, ver `src/core/types.ts`).

Métodos públicos: `generate()` — fuerza una regeneración (útil si se
muta `team`/`holidays` in-place y la igualdad de referencia no dispara a
Lit solo).

## Desarrollo

```bash
npm install
npm run dev      # harness de prueba en dev/index.html, con datos de ejemplo
npm test         # vitest
npm run build    # genera dist/horarios-fape.js (un solo archivo)
```

## Cómo se entrega a producción (app host PHP, sin build de JS propio)

La app PHP **nunca** instala estas dependencias ni corre `npm`. El build
se hace una vez (en una máquina de desarrollo o CI), y el único artefacto
que le importa a PHP es el archivo final `dist/horarios-fape.js`
—autocontenido: Lit + ExcelJS + toda la lógica de negocio ya adentro—.

1. `npm run build` → `dist/horarios-fape.js`.
2. Copiar ese archivo a los assets estáticos de la app PHP (ej.
   `public/js/horarios-fape/horarios-fape.js`).
3. Deploy normal de PHP (FTP/SSH) — es un archivo estático más.
4. En la vista PHP:
   ```php
   <script type="module" src="/js/horarios-fape/horarios-fape.js?v=<?= $version ?>"></script>
   ```
   El `?v=` evita que el navegador sirva una versión vieja en caché tras
   actualizar.

## Estructura

```
src/
  core/            lógica de negocio (porteada de core/*.py)
    models.ts       tipos y constantes (de models.py)
    engine.ts       motor de reglas (de engine.py) — port real, ver Estado
    recommendations.ts  alertas/recomendaciones (de recommendations.py) — port real
    excel-export.ts export .xlsx con ExcelJS (de excel_export.py) — port real, 8 hojas
    types.ts        forma del resultado (ScheduleResult, etc.)
  components/
    horarios-fape.ts  el custom element raíz (5 pestañas: Hoy/Horario/Por
                    turno/Dashboard/Alertas, port de templates/index.html +
                    static/app.js)
  styles/
    shared-styles.ts  CSS portado de static/style.css (como `css` de Lit)
test/
  engine.test.ts    validaciones automáticas sobre el motor real: las 8 reglas
                    de descanso y cobertura (ver "Reglas de descanso y
                    cobertura"), el tope de 7 días seguidos, cero huecos,
                    capacidad y Fape/feriado
  recommendations.test.ts  escenario propio (ya no es paridad con el motor
                    Python, que usa las reglas de descanso anteriores):
                    alerta/conflicto/recomendaciones sobre un equipo fijo.
  excel-export.test.ts  smoke test del workbook: las 8 hojas en el orden
                    correcto, con contenido consistente con el resultado real.
dev/
  index.html        harness para probar el componente solo, con datos de ejemplo
data/
  feriados_2026.json  mismos feriados de Perú 2026 usados por test/engine.test.ts
```

## Reglas de descanso y cobertura (2026-11-14)

Estas reglas reemplazan a las de descanso anteriores (descanso fijo de
Vie/Sáb/Dom para todo el mes, tope de 6 días seguidos, y Madrugada solo
para quien descansaba domingo todo el mes).

> Estas reglas rigen para equipos de **5 o menos** personas. Con el turno
> Intermedio activo (6 o más) rige la sección "Descanso por turno con
> Intermedio (2026-11-14)", más abajo.

1. El descanso rota entre Viernes, Sábado y Domingo: quien descansa
   Viernes la semana 1 descansa Sábado la semana 2, Domingo la semana 3, y
   la semana 4 vuelve a Viernes.
2. Nadie descansa de Lunes a Jueves.
3. Quien tiene turno Madrugada una semana descansa siempre el Domingo de
   esa semana (las semanas empiezan en lunes). Madrugada rota entre todo
   el equipo.
4. Cada persona rota de turno de forma ascendente semana a semana: Mañana
   → Intermedio (si existe) → Tarde → Madrugada → Mañana, sin repetir el
   turno de la semana anterior.
5. Mañana tiene siempre 2 personas de Lunes a Jueves.
6. Intermedio (si existe, equipos de más de 5 personas) tiene 1 persona de
   Lunes a Sábado.
7. Tarde tiene siempre 2 personas de Lunes a Jueves.
8. Madrugada tiene siempre 1 persona de Lunes a Sábado.

**Consecuencia aceptada**: al rotar el descanso hacia adelante (Vie→Sáb,
Sáb→Dom) una persona puede trabajar hasta 7 días seguidos. Antes el tope
era 6.

**Regla de domingo para Madrugada (2026-11-14)**: el titular de Madrugada
descansa siempre el Domingo de su semana, así que ese domingo necesita
a alguien que lo cubra. El primer candidato es quien descansa el Sábado
de esa misma semana. Si hay más de un candidato, se prefiere en este
orden:

1. Quien puede salir de su turno sin dejarlo vacío.
2. Quien tendrá Madrugada la semana siguiente.
3. Quien lleva menos días trabajados.

Si el candidato queda solo en su turno ese domingo, pasa igual a
Madrugada y su turno se cubre con un préstamo normal, siempre que eso no
genere una alerta nueva. La regla no cambia quién trabaja ni quién
descansa cada día: solo cambia en qué turno trabaja ese domingo. El tope
de 7 días seguidos se mantiene.

**Estado de la semana anterior (2026-11-14)**: al apretar "▶ Generar
Horario" se abre un modal "Estado de la semana anterior" con los
colaboradores disponibles. Cada uno tiene dos listas desplegables:

- **Último turno**: los turnos activos según el tamaño del equipo.
- **Último día de descanso**: Viernes, Sábado o Domingo.

Ambas admiten "Sin dato", que deja la decisión al generador. Si el último
turno es Madrugada, el descanso queda fijo en Domingo. Si el último turno
es Intermedio, el descanso queda fijo en Viernes.

El modal tiene tres botones:

- **Cancelar**: cierra sin generar.
- **Usar última semana del horario actual**: rellena el modal con el
  estado de la semana 5 del horario que está en pantalla.
- **▶ Generar horario**: captura los datos del modal y genera.

Con esos datos el nuevo horario continúa la rotación:

- El turno de la semana 1 es el siguiente al último turno indicado (nunca
  se repite).
- El descanso de la semana 1 es el siguiente de Viernes → Sábado → Domingo
  (equipos de 5 o menos; con Intermedio activo, ver la sección nueva).
- El generador evita además poner en Madrugada a quien viene de descansar
  un Viernes, porque serían 8 días seguidos.

El modal solo aparece con el botón. Las regeneraciones automáticas (cambio
de equipo, vacaciones, feriados) reutilizan el último estado capturado. El
estado no persiste al recargar la página.

**API**: la propiedad `previousState` del componente (ver el contrato
público arriba) permite a la app host precargar el estado sin pasar por el
modal. En el motor, `generateSchedule(startDate, employees, holidays,
scheduleLength?, previousState?)` recibe el mismo objeto como 5º parámetro
opcional. Los tipos `PreviousAssignment` y `PreviousState` están en
`src/core/types.ts`. Si `previousState[nombre].descanso` viene informado,
tiene precedencia sobre `Employee.dia_descanso`.

## Descanso por turno con Intermedio (2026-11-14)

Este régimen reemplaza al descanso rotativo **solo cuando el turno
Intermedio está activo** (equipo disponible de 6 o más). Con 5 o menos
personas sigue vigente el descanso rotativo de "Reglas de descanso y
cobertura". Son dos caminos separados en `engine.ts`.

El descanso lo define el turno de la semana, no la persona:

| Día | Madrugada | Mañana | Intermedio | Tarde | Descansan |
|---|---|---|---|---|---|
| Lun–Jue | 1 | 2 | 1 | 2 | nadie |
| Viernes | 1 | 2 | no existe | 2 | quien tiene Intermedio |
| Sábado | 1 | 1 | 1 | 1 | 1 de Mañana + 1 de Tarde |
| Domingo | 1 | 1 | no existe | 1 | Madrugada + el otro de Mañana + el otro de Tarde |

- Madrugada descansa el Domingo; Intermedio descansa el Viernes; en cada
  pareja de Mañana y Tarde, uno descansa el Sábado y el otro el Domingo.
- Mañana y Tarde tienen 2 personas de Lunes a Viernes.
- **Domingo**: quien de Tarde descansó el Sábado cubre Madrugada (regla de
  domingo); quien de Mañana descansó el Sábado trabaja en Mañana; y quien
  tiene Intermedio (sin turno ese día) cubre el hueco de Tarde como
  "floater". Así todos trabajan 6 días y descansan 1.
- **Restricción dura**: quien descansó el Viernes debe descansar el
  **Sábado** de la semana siguiente; Domingo o Madrugada serían 8 días
  seguidos. El motor la fuerza.
- El campo `ScheduleResult.day_shifts[iso]` lista los turnos que existen
  ese día. `shiftActiveOn()` (`src/core/types.ts`) consulta si un turno
  existe en una fecha.
- Un turno que no existe **no es un hueco**: no genera alerta y se muestra
  como `********` (web y Excel). El drag and drop no permite soltar
  personas en un turno inexistente.
- En el modal de estado previo, Intermedio fija el último descanso en
  Viernes (ver "Estado de la semana anterior").

**Límites conocidos**:

- Sábado y domingo quedan con exactamente 1 persona por turno: una
  vacación o feriado en esos días deja un turno sin cobertura.
- Una misma persona puede descansar domingo varias semanas seguidas.
- Equipos de 7 o más (con banca) usan este régimen, pero no se simularon
  a mano.

Detalle y justificación en `CLAUDE.md`.

## Estado de carga

Mientras el horario se genera (2026-11-16):

- El botón "Generar horario" queda deshabilitado, muestra un spinner pequeño
  dentro y el texto "Generando…"; conserva su color y su ancho. El menú
  "Exportar" también se deshabilita.
- En lugar del horario se muestra un skeleton: una tarjeta por semana con la
  misma estructura que la tabla real (columna de turnos, 7 días, píldoras por
  puesto, sábado y domingo con su tinte). Ocupa exactamente el mismo espacio,
  para que nada salte al terminar. Funciona en las dos vistas (moderna y
  original).
- El tiempo mínimo de carga es de 1000 ms (`MIN_PROCESSING_MS`), bajado desde
  3000 ms; la generación en sí es casi instantánea.
- Accesibilidad: el contenedor lleva `aria-busy`, hay un texto "Generando
  horario…" para lectores de pantalla, y la animación se desactiva con
  `prefers-reduced-motion`.

## Estado

El motor de reglas (`src/core/engine.ts`) es el **port real** de
`core/engine.py`, pero con las reglas de descanso y cobertura de la
sección anterior en lugar de las del original (descanso fijo, tope de 6
días). El resto (cero huecos, capacidad, regla de sábado, etc.) se
conserva; no es una versión simplificada. `test/engine.test.ts` verifica
las 8 reglas, el tope de 7 días seguidos, cero huecos, capacidad y
Fape/feriado sobre este motor.

`src/core/recommendations.ts` también es el **port real** de
`core/recommendations.py`: la regla automática de sábado
(`autoResolveSaturdayGaps`), la explicación de conflictos y las
recomendaciones manuales (`buildRecommendations`), y aplicar una acción
sobre una copia del resultado (`applyRecommendation`). El componente
(`horarios-fape.ts`) ya encadena ambas igual que `app.py`: primero
`autoResolveSaturdayGaps`, luego `buildRecommendations` sobre lo que
quede. `test/recommendations.test.ts` verifica un escenario propio (texto en
español incluido), ya no paridad con el motor Python, que sigue con las
reglas de descanso anteriores.

Diferencia deliberada frente al Python original: el motor no muta los
objetos `Employee` recibidos (`dia_descanso` se resuelve en un mapa
local), porque el componente es controlado y no debe escribir de vuelta
en las props que le pasa el padre. Además, desde 2026-11-14
`Employee.dia_descanso` es solo el descanso de la semana 1 (punto de
partida de la rotación), no un día fijo; el resultado expone
`rest_days_by_week` y `shift_by_week`.

`src/core/excel-export.ts` también es el **port real** de
`core/excel_export.py`: las 8 hojas (Hoy, Horario, Por Turno, Dashboard,
Alertas, Ausencias, Feriados, Leyenda), mismos colores, mismo criterio de
semanas apiladas hacia abajo. La hoja Horario muestra una columna "Día de
descanso" por semana. `test/excel-export.test.ts` verifica que el
workbook tiene las 8 hojas en el orden correcto y contenido consistente
con el resultado real del motor.

Con esto, **toda la lógica de negocio (`src/core/*.ts`) ya está
implementada** — no quedan placeholders en motor, recomendaciones ni
export. El motor es un port de `engine.py` salvo en las reglas de descanso
(ver sección anterior).

La UI del componente (`horarios-fape.ts`) tiene las 5 vistas portadas de
`templates/index.html` + `static/app.js` (Hoy, Horario, Por turno,
Dashboard, Alertas), pero **el rediseño actual (2026-10-23) solo muestra
"Por turno"**: se quitó la barra de tabs a propósito. Las otras 4 vistas
siguen como métodos privados sin UI que las muestre, listas para
reactivarse si hiciera falta (ver `CLAUDE.md`).

**Orden de turnos**: Madrugada aparece primero (en la tabla "Por turno",
el Dashboard, la hoja Excel "Por Turno" y la leyenda) — cambio de
`active_shifts`/`CANONICAL_ORDER` confirmado como puramente de
visualización, no de rotación (ver nota técnica en `CLAUDE.md` sobre por
qué reordenar un ciclo circular no cambia a qué turno pasa cada quien).

Lo único deliberadamente NO portado nunca fue el panel de edición del
equipo (tabla editable + botón "+ Agregar colaborador" de
`templates/index.html`): el componente es controlado, esa UI vive en la
app host, que reasigna `el.team = [...]`.

**Celdas sin color de fondo**: la tabla "Por turno" ya no pinta el fondo
de las celdas de datos (solo el texto queda coloreado por turno/estado);
el color de fondo se reserva para la cabecera.

**Drag and drop**: se puede arrastrar el nombre de cualquier celda y
soltarlo sobre cualquier otra celda de la tabla — intercambia (swap) los
dos nombres. Es una edición manual libre: solo bloquea, con un aviso, un
swap que deje un turno sin cobertura, a alguien con 2 turnos el mismo día,
o que pise un descanso, vacaciones o feriado. No valida otras reglas de
negocio ni queda registrada en ningún log (a diferencia de las
recomendaciones de Alertas). Ver `CLAUDE.md` para el detalle de la
implementación.

**Fecha de inicio + botón Generar**: visibles arriba de la tabla (se
habían omitido al portar la UI). **Modal de CyberDays**: la opción
"CyberDays" del menú Configuración abre un calendario con las fechas del horario
generado, agrupado por semana, para seleccionar una o más y marcarlas —
edita `cyberDays` localmente (ver `CLAUDE.md`).

**Validación del drag, feedback visual y anchos homologados**: la tabla
del horario de cada semana ocupa todo el ancho. Debajo de cada una, el
botón "Resumen de la semana" abre (y cierra) un panel plegable con una
tarjeta por colaborador: turnos de la semana, día de descanso, y
vacaciones o feriados si los hay. Está oculto por defecto; el menú
Configuración tiene "Resúmenes semanales" para abrir o cerrar los de todas
las semanas a la vez. Un swap que dejaría a alguien con 2 turnos el mismo
día, o que dejaría un turno sin ninguna persona asignada, se bloquea con
un aviso; arrastrar resalta la celda destino y soltar hace un destello
breve; las 5 tablas semanales miden exactamente lo mismo (columnas en px
fijos, con scroll horizontal propio si no caben).

**Vacaciones y CyberDays con calendario reutilizable**: la opción
"Vacaciones" del menú Configuración abre un modal (colaborador + desde/hasta + el mismo
calendario del modal CyberDays) para agregarle un rango de vacaciones a
un colaborador — sí afecta al motor (a diferencia de `cyberDays`, que es
puramente visual). El calendario de ambos modales comparte la misma
mecánica: clic en una fecha de inicio y luego en una de fin rellena el
rango completo automáticamente (con una animación breve marcando los
días rellenados). No se puede marcar vacaciones sobre un día CyberDay.

**Nuevo ingreso (curva de aprendizaje)**: opción "Nuevo ingreso" del menú
Configuración.

- Abre un modal para elegir un colaborador disponible y un rango de fechas
  (inputs Desde/Hasta, o clic en el calendario: primer clic inicio, segundo fin).
- Durante el rango la persona trabaja de lunes a sábado solo en el turno
  Intermedio y descansa el domingo. Al terminar el rango vuelve al régimen normal.
- Se aplica por semana completa: toda semana del horario que toque el rango
  (de lunes a sábado) cuenta como semana de aprendizaje.
- En esas semanas el turno Intermedio sí existe el viernes, y Tarde queda con
  1 persona ese viernes (un compañero de Tarde descansa el viernes en vez del
  domingo), para que todos sigan con 6 días de trabajo y 1 de descanso.
- Requiere el turno Intermedio activo (6 o más colaboradores disponibles) y solo
  puede haber un nuevo ingreso a la vez: los rangos de dos personas no pueden
  compartir semana. El modal lista los ingresos registrados y permite quitarlos.
- El dato vive en `Employee.nuevo_ingreso = { inicio, fin }` (fechas ISO,
  inclusive); la app host puede enviarlo ya cargado dentro de `team`. Como las
  vacaciones, lo que se captura en el modal no persiste al recargar.

**Excel con la misma paleta que la web**: las 8 hojas de la exportación
(`excel-export.ts`) usan ahora los mismos colores que la tabla "Por
turno" — fondo blanco, cabecera de día en azul claro, feriado en rojo y
negrita, y sin color de fondo en las celdas de datos (solo texto
coloreado); las alertas conservan su tarjeta de fondo rosado, igual que
en la web. Misma información que antes, solo cambió el diseño.

**Bug corregido**: arrastrar a alguien hacia un día donde ya tenía
descanso, vacaciones o feriado sobrescribía ese estado en
silencio — por eso las tarjetas del resumen semanal parecían no
actualizarse bien. Ahora ese movimiento se bloquea con un aviso, igual
que las otras 2 validaciones del drag and drop.

**Botonera**: la barra de controles tiene la fecha de inicio y el botón
"Generar horario" (en la vista original, relleno con el celeste de la cabecera de la tabla y texto azul oscuro; en la moderna, relleno rojo en cápsula). Los menús "Configuración"
(CyberDays, Vacaciones, Resúmenes semanales, Vista de la tabla y, en modo desarrollo, Equipo)
y "Exportar" (Excel e Imagen) son flotantes: están fijos en la esquina inferior derecha de la pantalla y se ven al hacer scroll. Se abren hacia arriba. "Imagen" captura el contenido de la pestaña
activa como PNG, conservando colores y diseño.

**Vista moderna: Soft UI corporativo (2026-11-16)**: es la vista por defecto
y se alterna con la original en Configuración → "Vista de la tabla". Es solo
marcado y CSS: no cambió la lógica de generación, el arrastrar y soltar, la
configuración ni la exportación, así que esos funcionan igual en ambas vistas.
El Excel conserva su propia paleta.

- **Paleta**: rojo corporativo `#E51E26` (acciones y cabecera de lunes a
  viernes), rojo profundo `#B71919`, rojo suave `#FFE8E8`, coral `#FFF5F1` para
  sábado y domingo, fondo general `#F4F5FA`, tarjetas blancas, gris perla
  `#F0F2F6` para las píldoras de nombres y texto azul oscuro `#172B4D`.
- **Encabezado**: logo, título, subtítulo y estado "Listo" en una cápsula
  verde con punto. El logo de Farmacias Peruanas va a la izquierda del título
  en ambas vistas (en lugar del antiguo ícono del reloj). Va embebido en
  `src/assets/logo-fp.ts` (sin recursos externos) a partir de una captura de
  baja resolución; conviene reemplazarlo por el logo oficial cuando esté
  disponible.
- **Panel de controles**: tarjeta blanca con la fecha de inicio (con ícono de
  calendario), el botón "Generar horario" relleno en rojo en cápsula, y los
  menús Configuración y Exportar en cápsula.
- **Semanas**: cada semana es una tarjeta con su encabezado (rango de la
  semana y mes en una cápsula). La celda de esquina de la tabla dice "Turno".
- **Semana actual**: se calcula con la fecha de hoy. La tarjeta que la contiene
  lleva la etiqueta "Semana actual", un acento rojo a la izquierda y una sombra
  más marcada. Si ninguna semana contiene hoy, no se muestra la etiqueta.
- **Columna de turnos**: ícono circular (luna, amanecer, sol), nombre y horario.
- **Cabecera de días**: lunes a viernes en rojo con texto blanco; sábado y
  domingo en coral con un ícono pequeño. La columna completa de sábado y
  domingo va en coral tenue, y sus píldoras en un tono cálido. Un feriado
  entre semana reemplaza el rojo por una paleta "champagne" suave (fondo y
  celdas claras, ícono de calendario); un feriado en sábado o domingo
  conserva el coral y solo agrega un punto champagne como indicador.
- **Celdas**: nombres en píldoras. Los `********` (turno que no existe ese día
  o puesto vacío) se ven en gris tenue; "SIN COBERTURA" se sigue viendo como
  alerta.
- **Ancho**: la tabla ocupa el 100% del ancho, con los días en partes iguales.
  Entra sin desplazamiento desde unos 1280 px de ventana; por debajo se
  desplaza horizontalmente con la columna de turnos fija.
- **Modales**: toman el mismo tema (esquinas amplias, botón principal rojo).

Ver `CLAUDE.md` para el detalle completo de cada pieza.
