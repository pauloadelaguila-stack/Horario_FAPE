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
| `team` | `Employee[]` | Sí | El equipo. Ver `src/core/models.ts` para la forma exacta. El modal "🌴 Vacaciones" le agrega rangos a un colaborador sobre una copia local (`_team`), nunca sobre esta propiedad — ver `CLAUDE.md`. |
| `holidays` | `{fecha, nombre}[]` | No (default `[]`) | Feriados del año, usados por la regla de Fape. |
| `cyberDays` | `{fecha, nombre?}[]` | No (default `[]`) | Días promocionales (CyberDay/Black Friday, etc.). Puramente visual: resalta la cabecera de ese día en amarillo, no afecta ninguna regla de negocio. |
| `startDate` / atributo `start-date` | `string` ISO | No | Fecha de inicio del horario de 5 semanas (35 días). |
| `allowTeamEditing` / atributo `allow-team-editing` | `boolean` | No (default `false`) | Flag de **desarrollo**: muestra un botón "👤 Equipo (dev)" para agregar/quitar colaboradores sin host. No persiste — se pierde si se reasigna `team` o al recargar. Pensado solo para probar el componente antes de tener la app host armada; ver `CLAUDE.md`. |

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
  engine.test.ts    port de test_engine.py: las mismas 5 validaciones automáticas
                    sobre el motor real (6 días seguidos, 1 descanso/semana,
                    cero huecos, capacidad, Fape/feriado)
  recommendations.test.ts  parity test: misma alerta/conflicto/recomendaciones
                    que el motor Python original, byte a byte (texto en
                    español incluido), para el mismo equipo/feriados.
  excel-export.test.ts  smoke test del workbook: las 8 hojas en el orden
                    correcto, con contenido consistente con el resultado real.
dev/
  index.html        harness para probar el componente solo, con datos de ejemplo
data/
  feriados_2026.json  mismos feriados de Perú 2026 usados por test/engine.test.ts
```

## Estado

El motor de reglas (`src/core/engine.ts`) ya es el **port real** de
`core/engine.py` — las 11 reglas del docstring original (6 días seguidos,
1 descanso/semana, cero huecos, Madrugada, regla de sábado, etc.), no una
versión simplificada. `test/engine.test.ts` corre las mismas 5
validaciones automáticas de `test_engine.py` sobre este motor y todas
pasan con el equipo de ejemplo.

`src/core/recommendations.ts` también es el **port real** de
`core/recommendations.py`: la regla automática de sábado
(`autoResolveSaturdayGaps`), la explicación de conflictos y las
recomendaciones manuales (`buildRecommendations`), y aplicar una acción
sobre una copia del resultado (`applyRecommendation`). El componente
(`horarios-fape.ts`) ya encadena ambas igual que `app.py`: primero
`autoResolveSaturdayGaps`, luego `buildRecommendations` sobre lo que
quede. `test/recommendations.test.ts` verifica paridad byte a byte (texto
en español incluido) contra una corrida real del motor Python original
con el mismo equipo/feriados/fecha de inicio.

Única diferencia deliberada frente al Python original en todo el port: el
motor no muta los objetos `Employee` recibidos (`dia_descanso` se
resuelve en un mapa local), porque el componente es controlado y no debe
escribir de vuelta en las props que le pasa el padre.

`src/core/excel-export.ts` también es el **port real** de
`core/excel_export.py`: las 8 hojas (Hoy, Horario, Por Turno, Dashboard,
Alertas, Ausencias, Feriados, Leyenda), mismos colores, mismo criterio de
semanas apiladas hacia abajo. `test/excel-export.test.ts` verifica que el
workbook tiene las 8 hojas en el orden correcto y contenido consistente
con el resultado real del motor.

Con esto, **toda la lógica de negocio (`src/core/*.ts`) ya es el port
real** — no quedan placeholders en motor, recomendaciones ni export.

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
habían omitido al portar la UI). **Modal de CyberDays**: el botón
"📅 Marcar CyberDays" abre un calendario con las fechas del horario
generado, agrupado por semana, para seleccionar una o más y marcarlas —
edita `cyberDays` localmente (ver `CLAUDE.md`).

**Resumen semanal (3 columnas), validación del drag, feedback visual y
anchos homologados**: cada semana se ve como 3 columnas en la misma
fila — la tabla principal, "Turnos asignados" y "Descanso y
vacaciones". Esta última separa claramente descanso de vacaciones (nunca
mezclados en la misma fila): descanso sigue siendo 1 fila por día ("Sábado
01: Luis, Pepe"), y vacaciones es 1 fila por tramo contiguo dentro de esa
semana ("Lunes 26 - Viernes 30: Luis (vac. 5 días)") bajo su propio
sub-encabezado "VACACIONES" — si la vacación cruza de una semana a la
siguiente, cada semana muestra solo su propio tramo. El encabezado dice
"Descanso y vacaciones" solo si esa semana tiene alguna vacación, si no
simplemente "Descanso". Un swap que dejaría a alguien con 2 turnos el
mismo día, o que dejaría un turno sin ninguna persona asignada, se
bloquea con un aviso; arrastrar resalta la celda destino y soltar hace un
destello breve; las 3 columnas de cada semana miden exactamente lo mismo
entre las 5 semanas (columnas en px fijos, con scroll horizontal propio
si no caben) y quedan alineadas en altura entre sí (responsive: se
apilan en pantallas angostas).

**Vacaciones y CyberDays con calendario reutilizable**: el botón
"🌴 Vacaciones" abre un modal (colaborador + desde/hasta + el mismo
calendario del modal CyberDays) para agregarle un rango de vacaciones a
un colaborador — sí afecta al motor (a diferencia de `cyberDays`, que es
puramente visual). El calendario de ambos modales comparte la misma
mecánica: clic en una fecha de inicio y luego en una de fin rellena el
rango completo automáticamente (con una animación breve marcando los
días rellenados). No se puede marcar vacaciones sobre un día CyberDay.

**Excel con la misma paleta que la web**: las 8 hojas de la exportación
(`excel-export.ts`) usan ahora los mismos colores que la tabla "Por
turno" — fondo blanco, cabecera de día en azul claro, feriado en rojo y
negrita, y sin color de fondo en las celdas de datos (solo texto
coloreado); las alertas conservan su tarjeta de fondo rosado, igual que
en la web. Misma información que antes, solo cambió el diseño.

**Bug corregido**: arrastrar a alguien hacia un día donde ya tenía
descanso fijo, vacaciones o feriado sobrescribía ese estado en
silencio — por eso la tabla "Descanso y vacaciones" parecía no
actualizarse bien. Ahora ese movimiento se bloquea con un aviso, igual
que las otras 2 validaciones del drag and drop.

**Botón "Descargar"**: captura el contenido de la pestaña activa como
imagen PNG (conserva colores y diseño), y la botonera se modernizó —
"Exportar a Excel" bajó del encabezado a la fila de botones, que ahora
es una tarjeta propia con separadores entre grupos de acciones.

Ver `CLAUDE.md` para el detalle completo de cada pieza.
