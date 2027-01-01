> **Idioma:** [English](./temporal.md) | **Español** · [README del paquete](../../README.es.md)

# Utilidades Temporal (`@co-company/utils/temporal`)

Utilidades completas y sin dependencias para fechas, horas, zonas horarias y duraciones construidas exclusivamente sobre la API TC39 `Temporal`, con **cero soporte para el `Date` heredado**.

```ts
import {
    type InstantInput,
    type PlainDateInput,
    type PlainTimeInput,
    type DurationInput,
    nowInstant,
    nowEpochMs,
    nowEpochSeconds,
    nowZoned,
    todayPlainDate,
    nowPlainTime,
    toInstant,
    toNullableInstant,
    toZonedDateTime,
    toPlainDate,
    toPlainTime,
    toPlainDateTime,
    toDuration,
    toIsoInstant,
    addSeconds,
    addMinutes,
    addHours,
    addDays,
    addCalendarDuration,
    compareInstants,
    isExpired,
    isWithinInstantRange,
    elapsedDuration,
    elapsedMilliseconds,
    formatLocalDateTime,
    formatLocalTimeOnly,
    formatDuration,
    formatDateTime,
    formatTime,
} from "@co-company/utils/temporal";
```

> Estas utilidades también se reexportan desde el punto de entrada raíz `@co-company/utils`. Importa desde `@co-company/utils/temporal` para minimizar el tamaño del *bundle*.

## Descripción General y Cuándo Usarlo

Usa `@co-company/utils/temporal` en servicios backend, aplicaciones SSR y navegadores para manejar fechas y horas inmutables, sin ambigüedades y con precisión de nanosegundos:

- **Helpers de hora actual** (`nowInstant`, `nowEpochMs`, `nowEpochSeconds`, `nowZoned`, `todayPlainDate`, `nowPlainTime`) ofrecen envoltorios tipados sobre `Temporal.Now`.
- **Helpers de conversión** (`toInstant`, `toNullableInstant`, `toZonedDateTime`, `toPlainDate`, `toPlainTime`, `toPlainDateTime`, `toDuration`, `toIsoInstant`) normalizan cadenas ISO, milisegundos numéricos, nanosegundos `bigint` e instancias `Temporal`.
- **Helpers aritméticos** diferencian aritmética exacta en la línea temporal UTC (`addSeconds`, `addMinutes`, `addHours`, `addDays`) de aritmética de calendario consciente del horario de verano/DST (`addCalendarDuration`).
- **Helpers de comparación y tiempo transcurrido** (`compareInstants`, `isExpired`, `isWithinInstantRange`, `elapsedDuration`, `elapsedMilliseconds`) simplifican expiraciones, validación de ventanas y diferencias de tiempo.
- **Helpers de formato** (`formatLocalDateTime`, `formatLocalTimeOnly`, `formatDuration`, `formatDateTime`, `formatTime`) generan marcas aptas para *logs*, duraciones multimedia/temporizadores, etiquetas localizadas con `Intl.DateTimeFormat` y relojes de 12h/24h.

> **Requisito de ejecución:** Requiere una implementación global de `Temporal` (p. ej. Node.js `>=26.0.0` o un *polyfill* en navegadores/*edge runtimes* antiguos).

## Referencia de la API

### Tipos Exportados

| Tipo | Definición | Descripción |
| :--- | :--- | :--- |
| `InstantInput` | `Temporal.Instant \| Temporal.ZonedDateTime \| string \| number \| bigint` | Cualquier entrada exacta en el tiempo: `Temporal.Instant`, `Temporal.ZonedDateTime`, cadena ISO 8601 de instante, milisegundos epoch (`number`) o nanosegundos epoch (`bigint`). |
| `PlainDateInput` | `Temporal.PlainDate \| Temporal.PlainDateTime \| Temporal.ZonedDateTime \| string` | Cualquier entrada de fecha calendario sin requerir instante. |
| `PlainTimeInput` | `Temporal.PlainTime \| Temporal.PlainDateTime \| Temporal.ZonedDateTime \| string` | Cualquier entrada de hora local de reloj sin requerir instante. |
| `DurationInput` | `Temporal.Duration \| Temporal.DurationLike \| string` | Un `Temporal.Duration`, objeto similar a duración (p. ej. `{ minutes: 5 }`) o cadena de duración ISO 8601 (p. ej. `"PT5M"`). |

> `formatTime` acepta `TimeFormat` (`"12h" | "24h"`), definido en `@co-company/utils/types` y no reexportado desde `@co-company/utils/temporal`.

---

### Helpers de Hora Actual ("Now")

| Función | Parámetros | Valor por defecto | Tipo de retorno | Comportamiento y Excepciones |
| :--- | :--- | :--- | :--- | :--- |
| `nowInstant()` | — | — | `Temporal.Instant` | Devuelve `Temporal.Now.instant()` (instante UTC actual). |
| `nowEpochMs()` | — | — | `number` | Devuelve `Temporal.Now.instant().epochMilliseconds`. |
| `nowEpochSeconds()` | — | — | `number` | Devuelve `Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` (segundos epoch enteros). |
| `nowZoned(timeZone?)` | `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.ZonedDateTime` | Devuelve `Temporal.Now.zonedDateTimeISO(timeZone)`. Lanza `RangeError` si `timeZone` no es una zona IANA válida. |
| `todayPlainDate(timeZone?)` | `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.PlainDate` | Devuelve `Temporal.Now.plainDateISO(timeZone)`. Lanza `RangeError` si `timeZone` es inválida. |
| `nowPlainTime(timeZone?)` | `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.PlainTime` | Devuelve `Temporal.Now.plainTimeISO(timeZone)`. Lanza `RangeError` si `timeZone` es inválida. |

---

### Helpers de Conversión

| Función | Parámetros | Valor por defecto | Tipo de retorno | Comportamiento y Excepciones |
| :--- | :--- | :--- | :--- | :--- |
| `toInstant(value)` | `value: InstantInput` | — | `Temporal.Instant` | Convierte `Instant` (sin cambios), `ZonedDateTime` (`.toInstant()`), `string` ISO (`Temporal.Instant.from`), `bigint` (`fromEpochNanoseconds`) o `number` (`fromEpochMilliseconds(Math.trunc(value))`). **Lanza** `RangeError("Invalid epoch millisecond timestamp: <value>")` para números no finitos (`NaN`, `Infinity`, `-Infinity`), `TypeError("Unsupported Temporal instant input.")` para tipos no soportados en tiempo de ejecución y errores nativos de `Temporal` para cadenas inválidas o `bigint` fuera de rango. |
| `toNullableInstant(value)` | `value: InstantInput \| null \| undefined` | — | `Temporal.Instant \| null` | Devuelve `null` para `null` o `undefined`; en caso contrario delega en `toInstant(value)`. Puede lanzar los mismos errores que `toInstant`. |
| `toZonedDateTime(value, timeZone?)` | `value: InstantInput`, `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.ZonedDateTime` | Si `value` ya es `Temporal.ZonedDateTime`, llama a `value.withTimeZone(timeZone)`. De lo contrario llama a `toInstant(value).toZonedDateTimeISO(timeZone)`. Lanza error si `value` o `timeZone` son inválidos. |
| `toPlainDate(value)` | `value: PlainDateInput` | — | `Temporal.PlainDate` | Devuelve `PlainDate` tal cual; llama a `.toPlainDate()` en `PlainDateTime`/`ZonedDateTime`; llama a `Temporal.PlainDate.from(value)` para cadenas. Lanza error en cadenas inválidas. |
| `toPlainTime(value)` | `value: PlainTimeInput` | — | `Temporal.PlainTime` | Devuelve `PlainTime` tal cual; llama a `.toPlainTime()` en `PlainDateTime`/`ZonedDateTime`; llama a `Temporal.PlainTime.from(value)` para cadenas. Lanza error en cadenas inválidas. |
| `toPlainDateTime(value)` | `value: Temporal.PlainDateTime \| Temporal.ZonedDateTime \| Temporal.PlainDate \| string` | — | `Temporal.PlainDateTime` | Devuelve `PlainDateTime` tal cual; llama a `.toPlainDateTime()` en `ZonedDateTime` y `PlainDate` (asume medianoche); llama a `Temporal.PlainDateTime.from(value)` para cadenas. Lanza error en cadenas inválidas. |
| `toDuration(value)` | `value: DurationInput` | — | `Temporal.Duration` | Devuelve `Temporal.Duration` tal cual; en caso contrario llama a `Temporal.Duration.from(value)`. Lanza error en entradas inválidas. |
| `toIsoInstant(value)` | `value: InstantInput \| null \| undefined` | — | `string \| null` | Devuelve `null` para `null` o `undefined`; de lo contrario devuelve `toInstant(value).toString()`. Puede lanzar los mismos errores que `toInstant`. |

---

### Helpers Aritméticos

| Función | Parámetros | Valor por defecto | Tipo de retorno | Comportamiento y Excepciones |
| :--- | :--- | :--- | :--- | :--- |
| `addSeconds(base, seconds)` | `base: InstantInput`, `seconds: number` | — | `Temporal.Instant` | Devuelve `toInstant(base).add({ seconds })`. Valores negativos restan. |
| `addMinutes(base, minutes)` | `base: InstantInput`, `minutes: number` | — | `Temporal.Instant` | Devuelve `toInstant(base).add({ minutes })`. |
| `addHours(base, hours)` | `base: InstantInput`, `hours: number` | — | `Temporal.Instant` | Devuelve `toInstant(base).add({ hours })`. |
| `addDays(base, days)` | `base: InstantInput`, `days: number` | — | `Temporal.Instant` | Devuelve `toInstant(base).add({ hours: days * 24 })`. Suma siempre **intervalos exactos de 24 horas** (no días de calendario con DST). |
| `addCalendarDuration(zdt, duration)` | `zdt: Temporal.ZonedDateTime`, `duration: DurationInput` | — | `Temporal.ZonedDateTime` | Devuelve `zdt.add(toDuration(duration))`. **Consciente de DST**: preserva la hora local en transiciones de horario de verano (p. ej. un día de cambio adelantado suma 23 horas reales). |

---

### Helpers de Comparación, Rango y Tiempo Transcurrido

| Función | Parámetros | Valor por defecto | Tipo de retorno | Comportamiento y Excepciones |
| :--- | :--- | :--- | :--- | :--- |
| `compareInstants(a, b)` | `a: InstantInput`, `b: InstantInput` | — | `-1 \| 0 \| 1` | Devuelve `Temporal.Instant.compare(toInstant(a), toInstant(b))`: `-1` si `a < b`, `0` si son iguales, `1` si `a > b`. |
| `isExpired(expiresAt, reference?)` | `expiresAt: InstantInput`, `reference: InstantInput` | `Temporal.Now.instant()` | `boolean` | Devuelve `true` cuando `expiresAt <= reference` (la igualdad exacta cuenta como expirado). |
| `isWithinInstantRange(target, from?, to?)` | `target: InstantInput`, `from?: InstantInput \| null`, `to?: InstantInput \| null` | `undefined` / `undefined` | `boolean` | Comprobación inclusiva (`from <= target <= to`). Pasar `null` o `undefined` deja ese extremo abierto. |
| `elapsedDuration(start, end?)` | `start: InstantInput`, `end: InstantInput` | `Temporal.Now.instant()` | `Temporal.Duration` | Devuelve `toInstant(start).until(toInstant(end), { largestUnit: "hours" })`. Negativo si `end < start`. |
| `elapsedMilliseconds(start, end?)` | `start: InstantInput`, `end: InstantInput` | `Temporal.Now.instant()` | `number` | Devuelve `toInstant(end).epochMilliseconds - toInstant(start).epochMilliseconds`. |

---

### Helpers de Formato

| Función | Parámetros | Valor por defecto | Tipo de retorno | Comportamiento y Notas |
| :--- | :--- | :--- | :--- | :--- |
| `formatLocalDateTime(value, timeZone?)` | `value: InstantInput`, `timeZone: string` | `Temporal.Now.timeZoneId()` | `string` | Formatea como `YYYY-MM-DD HH:mm:ss.SSS` en `timeZone`. |
| `formatLocalTimeOnly(value, timeZone?)` | `value: InstantInput`, `timeZone: string` | `Temporal.Now.timeZoneId()` | `string` | Formatea como `HH:mm:ss.SSS` en `timeZone`. |
| `formatDuration(input)` | `input: number \| Temporal.Duration \| null \| undefined` | — | `string` | Formatea segundos (`number`) o `Temporal.Duration` como `MM:SS` o `HH:MM:SS` (si horas > 0). Devuelve `"00:00"` para `null`, `undefined`, valores/duraciones negativos o números no finitos. Si `Temporal.Duration` tiene `years`, `months` o `weeks` distintos de cero, antepone los tokens `Xy`, `Xmo`, `Xw`, `Xd` separados por espacios antes del segmento `MM:SS`/`HH:MM:SS` (omitido solo si es 0 y existe al menos una parte de calendario). |
| `formatDateTime(value, options?)` | `value: InstantInput \| Temporal.PlainDate \| Temporal.PlainDateTime \| null \| undefined`, `options?` | `{}` | `string` | Formatea usando `Intl.DateTimeFormat` con soporte nativo para `Temporal`. Nunca lanza errores; devuelve `options.fallback` para `null`, `undefined`, `""` o ante errores de parseo/formato. |
| `formatTime(value, format?, includeSeconds?)` | `value: PlainTimeInput`, `format: TimeFormat`, `includeSeconds: boolean` | `format = "24h"`, `includeSeconds = false` | `string` | `"24h"` produce `HH:mm` o `HH:mm:ss`. `"12h"` produce `hh:mm AM\|PM` o `hh:mm:ss AM\|PM` con relleno de dos dígitos (`00:05:09` → `"12:05:09 AM"`). |

#### Opciones de `formatDateTime`

| Opción | Tipo | Valor por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `includeTime` | `boolean` | `true` | Incluye `{ hour: "2-digit", minute: "2-digit" }` cuando es `true`. Se ignora para `Temporal.PlainDate`. |
| `locale` | `string` | `"en-US"` | Configuración regional BCP 47 pasada a `Intl.DateTimeFormat`. |
| `timeZone` | `string` | `value.timeZoneId` si `value` es `Temporal.ZonedDateTime`, si no `Temporal.Now.timeZoneId()` | Zona horaria IANA de destino. Se ignora para `Temporal.PlainDate` y `Temporal.PlainDateTime`. |
| `fallback` | `string` | `"—"` | Valor devuelto cuando `value` es `null`, `undefined`, `""` o falla el parseo/formato. |

## Ejemplos

### Inicio Rápido: Conversiones, Comparaciones y Formato

```ts
import {
    nowInstant,
    toInstant,
    toZonedDateTime,
    toPlainDate,
    toIsoInstant,
    addMinutes,
    isExpired,
    formatLocalDateTime,
    formatDateTime,
    formatDuration,
    formatTime,
} from "@co-company/utils/temporal";

const startedAt = nowInstant();
const expiresAt = addMinutes(startedAt, 15);
console.log(toIsoInstant(expiresAt)); // Cadena UTC ISO 8601
console.log(isExpired(expiresAt)); // false

// Convertir un instante entre zonas horarias sin mutación
const meeting = toInstant("2026-07-15T18:30:45.125Z");
const bogota = toZonedDateTime(meeting, "America/Bogota");
console.log(formatLocalDateTime(bogota, "America/Bogota")); // "2026-07-15 13:30:45.125"
console.log(toPlainDate(bogota).toString()); // "2026-07-15"

// Formato legible para usuarios
console.log(formatDateTime(meeting, { locale: "es-CO", timeZone: "America/Bogota" }));
console.log(formatTime("14:05:09", "12h", true)); // "02:05:09 PM"
console.log(formatDuration(3665)); // "01:01:05"
```

### Aritmética de Calendario con DST vs. 24 Horas Fijas

```ts
import {
    addCalendarDuration,
    addDays,
    elapsedMilliseconds,
} from "@co-company/utils/temporal";

// Cambio de horario (Spring Forward) en America/New_York: 2026-03-08 02:00 salta a 03:00 (día de 23 h)
const beforeDst = Temporal.ZonedDateTime.from("2026-03-08T01:30:00[America/New_York]");

// Consciente de calendario: mantiene la hora local 01:30 el día siguiente (23 horas reales)
const nextCalendarDay = addCalendarDuration(beforeDst, { days: 1 });
console.log(nextCalendarDay.toPlainDateTime().toString()); // "2026-03-09T01:30:00"
console.log(elapsedMilliseconds(beforeDst, nextCalendarDay) / 3_600_000); // 23

// Suma fija en la línea temporal UTC: agrega exactamente 24 horas (02:30 local el día siguiente)
const plus24h = addDays(beforeDst, 1);
console.log(plus24h.toZonedDateTimeISO("America/New_York").toPlainDateTime().toString());
// "2026-03-09T02:30:00"
```

### Manejo de Errores y Valores Alternativos Seguros

```ts
import {
    toInstant,
    toNullableInstant,
    formatDateTime,
    formatDuration,
} from "@co-company/utils/temporal";

// toInstant lanza RangeError ante NaN / Infinity
try {
    toInstant(Number.NaN);
} catch (error) {
    if (error instanceof RangeError) {
        console.error(error.message); // "Invalid epoch millisecond timestamp: NaN"
    }
}

// El helper anulable devuelve null para null/undefined
console.log(toNullableInstant(undefined)); // null

// Los helpers de formato nunca lanzan errores ante datos faltantes o inválidos
console.log(formatDateTime(null)); // "—"
console.log(formatDateTime("no-es-fecha", { fallback: "N/D" })); // "N/D"
console.log(formatDuration(-10)); // "00:00"
console.log(formatDuration(Temporal.Duration.from({ years: 1, months: 2, seconds: 5 })));
// "1y 2mo 00:05"
```

### Composición: Auditoría de Ventana de Sesión y Duración

```ts
import {
    nowInstant,
    addHours,
    isWithinInstantRange,
    elapsedDuration,
    formatLocalTimeOnly,
    formatDuration,
} from "@co-company/utils/temporal";

interface SessionWindow {
    readonly id: string;
    readonly startsAt: string;
    readonly endsAt: string;
    readonly timeZone: string;
}

function summarizeSession(window: SessionWindow) {
    const now = nowInstant();
    const active = isWithinInstantRange(now, window.startsAt, window.endsAt);
    const total = elapsedDuration(window.startsAt, window.endsAt);

    return {
        id: window.id,
        active,
        opensLocal: formatLocalTimeOnly(window.startsAt, window.timeZone),
        closesLocal: formatLocalTimeOnly(window.endsAt, window.timeZone),
        durationLabel: formatDuration(total),
        previewEnd: addHours(window.startsAt, 1).toString(),
    };
}
```

## Notas de Ejecución y SSR

- **Cero `Date` heredado:** Todos los helpers usan exclusivamente TC39 `Temporal`. Asegúrate de contar con Node.js `>=26.0.0` (o un *polyfill* conforme a la especificación en navegadores/workers antiguos).
- **Formato SSR determinista:** Pasa siempre una opción `timeZone` explícita a `formatDateTime`, `formatLocalDateTime` y `formatLocalTimeOnly` durante SSR para que servidor y cliente rendericen la misma cadena sin importar la zona horaria del sistema.
- **Preservación de `ZonedDateTime`:** Al pasar un `Temporal.ZonedDateTime` a `formatDateTime` sin `options.timeZone`, se conserva automáticamente su `timeZoneId` embebido en lugar de recurrir a la zona del sistema.
