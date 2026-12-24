# `@co-company/utils/temporal`

Módulo de fecha, hora y duraciones basado **exclusivamente en la API estándar TC39 `Temporal`** (cero soporte ni uso de la API heredada `Date`). Proporciona utilidades de lectura del reloj actual, conversión entre tipos `Temporal`, aritmética segura (incluida aritmética de calendario consciente de horario de verano/DST), comparación, rangos, medición de tiempo transcurrido y formateo localizado con `Intl.DateTimeFormat`.

## Importación

```ts
import {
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
    type InstantInput,
    type PlainDateInput,
    type PlainTimeInput,
    type DurationInput,
} from "@co-company/utils/temporal";
```

---

## Tipos exportados

| Nombre | Definición | Qué hace |
| :--- | :--- | :--- |
| `InstantInput` | `Temporal.Instant \| Temporal.ZonedDateTime \| string \| number \| bigint` | Cualquier entrada convertible a `Temporal.Instant` (instante, fecha con zona, cadena ISO con offset/Z, milisegundos `number` o nanosegundos `bigint`). |
| `PlainDateInput` | `Temporal.PlainDate \| Temporal.PlainDateTime \| Temporal.ZonedDateTime \| string` | Entrada convertible a `Temporal.PlainDate` (fecha calendario sin zona horaria). |
| `PlainTimeInput` | `Temporal.PlainTime \| Temporal.PlainDateTime \| Temporal.ZonedDateTime \| string` | Entrada convertible a `Temporal.PlainTime` (hora de reloj sin fecha). |
| `DurationInput` | `Temporal.Duration \| Temporal.DurationLike \| string` | Entrada convertible a `Temporal.Duration` (instancia, objeto como `{ minutes: 15 }` o cadena ISO 8601 `"PT15M"`). |

---

## Reloj actual (`now*` / `today*`)

| Función | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `nowInstant()` | *(ninguno)* | — | `Temporal.Instant` | Devuelve el instante UTC actual (`Temporal.Now.instant()`). |
| `nowEpochMs()` | *(ninguno)* | — | `number` | Devuelve los milisegundos Unix actuales. |
| `nowEpochSeconds()` | *(ninguno)* | — | `number` | Devuelve los segundos Unix enteros actuales (`Math.floor(ms / 1000)`). |
| `nowZoned(timeZone?)` | `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.ZonedDateTime` | Devuelve la fecha y hora local actual en la zona horaria IANA indicada. |
| `todayPlainDate(timeZone?)` | `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.PlainDate` | Devuelve la fecha calendario actual (`YYYY-MM-DD`) en la zona horaria indicada. |
| `nowPlainTime(timeZone?)` | `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.PlainTime` | Devuelve la hora local actual en la zona horaria indicada. |

#### Ejemplo práctico

```ts
import {
    nowInstant,
    nowEpochMs,
    nowEpochSeconds,
    nowZoned,
    todayPlainDate,
    nowPlainTime,
} from "@co-company/utils/temporal";

const utcNow = nowInstant(); // Instante exacto en UTC
const epochMs = nowEpochMs(); // Milisegundos Unix para métricas o TTL
const epochSec = nowEpochSeconds(); // Segundos Unix para claims JWT (iat/exp)
const bogotaNow = nowZoned("America/Bogota"); // Fecha y hora actual en Bogotá
const todayMadrid = todayPlainDate("Europe/Madrid"); // Fecha de calendario en Madrid
const localClock = nowPlainTime("America/Bogota"); // Solo la hora actual en Bogotá
```

---

## Conversiones (`to*`)

### `toInstant(value)` y `toNullableInstant(value)`

Convierte un `InstantInput` a `Temporal.Instant`. Si `value` es `number` se interpreta como milisegundos Unix (lanza `RangeError` si no es finito); si es `bigint`, como nanosegundos Unix. `toNullableInstant` devuelve `null` ante `null` o `undefined`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` *(en `toInstant`)* | `InstantInput` | *(obligatorio)* | Valor a normalizar a `Temporal.Instant`. |
| `value` *(en `toNullableInstant`)* | `InstantInput \| null \| undefined` | *(obligatorio)* | Valor opcional; devuelve `null` si es nulo o indefinido. |

### `toZonedDateTime(value, timeZone?)`

Convierte un `InstantInput` a `Temporal.ZonedDateTime` en la zona horaria IANA indicada (si ya era `ZonedDateTime`, proyecta su zona mediante `.withTimeZone(timeZone)`).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `InstantInput` | *(obligatorio)* | Instante o `ZonedDateTime` origen. |
| `timeZone` | `string` | `Temporal.Now.timeZoneId()` | Zona horaria IANA de destino (ej. `"America/Mexico_City"`). |

### `toPlainDate(value)`, `toPlainTime(value)`, `toPlainDateTime(value)`, `toDuration(value)`, `toIsoInstant(value)`

| Función | Parámetro `value` | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `toPlainDate(value)` | `PlainDateInput` | *(obligatorio)* | `Temporal.PlainDate` | Extrae o analiza la fecha calendario sin zona horaria. |
| `toPlainTime(value)` | `PlainTimeInput` | *(obligatorio)* | `Temporal.PlainTime` | Extrae o analiza la hora del día sin fecha. |
| `toPlainDateTime(value)` | `Temporal.PlainDateTime \| Temporal.ZonedDateTime \| Temporal.PlainDate \| string` | *(obligatorio)* | `Temporal.PlainDateTime` | Convierte a fecha y hora sin zona horaria. |
| `toDuration(value)` | `DurationInput` | *(obligatorio)* | `Temporal.Duration` | Convierte un objeto `DurationLike` o cadena ISO (`"PT2H"`) en `Temporal.Duration`. |
| `toIsoInstant(value)` | `InstantInput \| null \| undefined` | *(obligatorio)* | `string \| null` | Devuelve la cadena ISO 8601 UTC (`"2026-..."`) o `null` si la entrada es nula/indefinida. |

#### Ejemplo práctico

```ts
import {
    toInstant,
    toNullableInstant,
    toZonedDateTime,
    toPlainDate,
    toPlainTime,
    toPlainDateTime,
    toDuration,
    toIsoInstant,
} from "@co-company/utils/temporal";

const inst = toInstant("2026-12-24T18:00:00Z"); // Desde cadena ISO -> Temporal.Instant
const maybeInst = toNullableInstant(undefined); // -> null
const zdt = toZonedDateTime(inst, "America/Bogota"); // Proyecta el instante a hora de Bogotá
const dateOnly = toPlainDate(zdt); // Extrae Temporal.PlainDate ("2026-12-24")
const timeOnly = toPlainTime("14:30:00"); // Analiza Temporal.PlainTime
const plainDt = toPlainDateTime(zdt); // Extrae Temporal.PlainDateTime sin zona
const duration = toDuration({ hours: 1, minutes: 30 }); // Crea Temporal.Duration PT1H30M
const iso = toIsoInstant(zdt); // -> "2026-12-24T18:00:00Z"
```

---

## Aritmética, comparación y tiempo transcurrido

### `addSeconds`, `addMinutes`, `addHours`, `addDays`, `addCalendarDuration`

| Función | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `addSeconds(base, seconds)` | `base: InstantInput`, `seconds: number` | *(obligatorios)* | `Temporal.Instant` | Suma (o resta si es negativo) `seconds` exactos al instante base. |
| `addMinutes(base, minutes)` | `base: InstantInput`, `minutes: number` | *(obligatorios)* | `Temporal.Instant` | Suma `minutes` exactos al instante base. |
| `addHours(base, hours)` | `base: InstantInput`, `hours: number` | *(obligatorios)* | `Temporal.Instant` | Suma `hours` exactas al instante base. |
| `addDays(base, days)` | `base: InstantInput`, `days: number` | *(obligatorios)* | `Temporal.Instant` | Suma `days * 24` horas exactas al instante base. |
| `addCalendarDuration(zdt, duration)` | `zdt: Temporal.ZonedDateTime`, `duration: DurationInput` | *(obligatorios)* | `Temporal.ZonedDateTime` | Suma una duración de calendario (`{ months: 1 }`, `{ days: 7 }`, etc.) respetando transiciones de horario de verano (DST). |

### `compareInstants`, `isExpired`, `isWithinInstantRange`, `elapsedDuration`, `elapsedMilliseconds`

| Función | Parámetros | Por defecto | Retorno | Qué hace |
| :--- | :--- | :--- | :--- | :--- |
| `compareInstants(a, b)` | `a: InstantInput`, `b: InstantInput` | *(obligatorios)* | `-1 \| 0 \| 1` | Compara dos instantes (`-1` si `a < b`, `0` si son iguales, `1` si `a > b`). |
| `isExpired(expiresAt, reference?)` | `expiresAt: InstantInput`, `reference?: InstantInput` | `reference = Temporal.Now.instant()` | `boolean` | Devuelve `true` si `expiresAt <= reference`. |
| `isWithinInstantRange(target, from?, to?)` | `target: InstantInput`, `from?: InstantInput \| null`, `to?: InstantInput \| null` | `from = undefined`, `to = undefined` | `boolean` | Comprueba si `target` está dentro del intervalo cerrado `[from, to]` (cualquier extremo omitido o `null` queda abierto). |
| `elapsedDuration(start, end?)` | `start: InstantInput`, `end?: InstantInput` | `end = Temporal.Now.instant()` | `Temporal.Duration` | Calcula la duración transcurrida entre `start` y `end` con `largestUnit: "hours"`. |
| `elapsedMilliseconds(start, end?)` | `start: InstantInput`, `end?: InstantInput` | `end = Temporal.Now.instant()` | `number` | Devuelve `end.epochMilliseconds - start.epochMilliseconds`. |

#### Ejemplo práctico

```ts
import {
    nowInstant,
    nowZoned,
    addMinutes,
    addDays,
    addCalendarDuration,
    compareInstants,
    isExpired,
    isWithinInstantRange,
    elapsedDuration,
    elapsedMilliseconds,
} from "@co-company/utils/temporal";

const start = nowInstant();
const tokenExp = addMinutes(start, 15); // Token válido por 15 minutos
const nextWeek = addDays(start, 7); // 7 * 24 horas exactas después
const nextBilling = addCalendarDuration(
    nowZoned("America/New_York"), // Fecha con zona horaria (consciente de DST)
    { months: 1 }, // Suma exactamente un mes calendario
);

compareInstants(start, tokenExp); // -> -1
isExpired(tokenExp, start); // -> false
isWithinInstantRange(tokenExp, start, nextWeek); // -> true

const diffDur = elapsedDuration(start, tokenExp); // PT0H15M -> 15 minutos
const diffMs = elapsedMilliseconds(start, tokenExp); // -> 900000
```

---

## Formateo (`format*`)

### `formatLocalDateTime(value, timeZone?)` y `formatLocalTimeOnly(value, timeZone?)`

Formatean un `InstantInput` en la zona horaria destino como `"YYYY-MM-DD HH:mm:ss.SSS"` y `"HH:mm:ss.SSS"`, respectivamente (muy útiles para registros técnicos y trazas).

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `InstantInput` | *(obligatorio)* | Instante o fecha con zona a formatear. |
| `timeZone` | `string` | `Temporal.Now.timeZoneId()` | Zona horaria IANA utilizada para proyectar el reloj local. |

### `formatDuration(input)`

Formatea una duración en segundos (`number`) o `Temporal.Duration` como `"MM:SS"` (o `"HH:MM:SS"` si alcanza 1 hora o más). Devuelve `"00:00"` para valores nulos, indefinidos, negativos o no finitos.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `input` | `number \| Temporal.Duration \| null \| undefined` | *(obligatorio)* | Cantidad total de segundos o instancia de `Temporal.Duration`. |

### `formatDateTime(value, options?)`

Formatea un `InstantInput`, `Temporal.PlainDate` o `Temporal.PlainDateTime` utilizando `Intl.DateTimeFormat` con soporte nativo para `Temporal`. Si el valor es nulo, vacío o inválido, devuelve `options.fallback`.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `InstantInput \| Temporal.PlainDate \| Temporal.PlainDateTime \| null \| undefined` | *(obligatorio)* | Valor temporal a presentar al usuario. |
| `options` | `{ readonly includeTime?: boolean; readonly locale?: string; readonly timeZone?: string; readonly fallback?: string }` | `{}` | Opciones de presentación localizada. |
| `options.includeTime` | `boolean` | `true` | Si es `true`, incluye hora y minuto (`2-digit`) cuando el valor no es `PlainDate`. |
| `options.locale` | `string` | `"en-US"` | Configuración regional BCP 47 para `Intl.DateTimeFormat`. |
| `options.timeZone` | `string` | `Temporal.Now.timeZoneId()` | Zona horaria IANA aplicada al formatear instantes. |
| `options.fallback` | `string` | `"—"` | Texto devuelto cuando `value` está vacío o no se puede analizar. |

### `formatTime(value, format?, includeSeconds?)`

Formatea un `PlainTimeInput` en reloj de 24 horas (`"14:05"`) o 12 horas (`"02:05 PM"`), con segundos opcionales.

| Nombre | Tipo | Por defecto | Qué hace |
| :--- | :--- | :--- | :--- |
| `value` | `PlainTimeInput` | *(obligatorio)* | Hora a formatear (`PlainTime`, `PlainDateTime`, `ZonedDateTime` o cadena). |
| `format` | `TimeFormat` (`"12h" \| "24h"`) | `"24h"` | Estilo de reloj deseado. |
| `includeSeconds` | `boolean` | `false` | Si es `true`, incluye `:SS` en la salida. |

#### Ejemplo práctico

```ts
import {
    formatLocalDateTime,
    formatLocalTimeOnly,
    formatDuration,
    formatDateTime,
    formatTime,
} from "@co-company/utils/temporal";

const instant = Temporal.Instant.from("2026-12-24T19:05:09.042Z");

formatLocalDateTime(instant, "UTC"); // -> "2026-12-24 19:05:09.042"
formatLocalTimeOnly(instant, "UTC"); // -> "19:05:09.042"
formatDuration(3725); // -> "01:02:05"
formatDuration(Temporal.Duration.from({ minutes: 4, seconds: 9 })); // -> "04:09"

formatDateTime(
    instant, // Instante UTC a presentar
    {
        includeTime: true, // Incluye hora y minutos
        locale: "es-CO", // Idioma y formato colombiano
        timeZone: "America/Bogota", // Convierte de UTC a hora de Bogotá
        fallback: "Sin fecha", // Texto si el valor fuera null o inválido
    },
);

formatTime(
    "14:30:05", // Hora de entrada
    "12h", // Formato 12 horas con AM/PM
    true, // Incluye segundos -> "02:30:05 PM"
);
```
