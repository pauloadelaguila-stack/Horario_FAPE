# Historial: decisiones reemplazadas y bugs ya corregidos

Se conserva solo para entender por qué las cosas están como están.
Nada de aquí es una regla vigente por sí mismo (lo vigente está en
CLAUDE.md y en `docs/motor.md` / `docs/interfaz.md`).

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

## Descanso incluye vacaciones, 3 columnas, alturas alineadas (confirmado 2026-10-23, ajustado 2026-10-24)

> **Reemplazado el 2026-11-15** por las tarjetas por persona (sección
> de arriba). Se conserva como historia de por qué descanso y
> vacaciones se muestran separados y por tramo.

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
