> **Language:** **English** | [Español](./temporal.es.md) · [Package README](../../README.md)

# Temporal Utilities (`@co-company/utils/temporal`)

Comprehensive, zero-dependency date, time, time zone, and duration utilities built exclusively on the TC39 `Temporal` API — with **zero legacy `Date` support**.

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

> These utilities are also re-exported from the root `@co-company/utils` entrypoint. Import from `@co-company/utils/temporal` for minimal bundle size.

## Overview & When to Use

Use `@co-company/utils/temporal` across backend services, SSR apps, and browsers for unambiguous, immutable, nanosecond-capable date/time handling:

- **Current clock helpers** (`nowInstant`, `nowEpochMs`, `nowEpochSeconds`, `nowZoned`, `todayPlainDate`, `nowPlainTime`) give typed wrappers around `Temporal.Now`.
- **Conversion helpers** (`toInstant`, `toNullableInstant`, `toZonedDateTime`, `toPlainDate`, `toPlainTime`, `toPlainDateTime`, `toDuration`, `toIsoInstant`) normalize strings, epoch numbers, nanosecond `bigint`s, and `Temporal` instances.
- **Arithmetic helpers** distinguish exact UTC timeline math (`addSeconds`, `addMinutes`, `addHours`, `addDays`) from DST-aware calendar math (`addCalendarDuration`).
- **Comparison & elapsed helpers** (`compareInstants`, `isExpired`, `isWithinInstantRange`, `elapsedDuration`, `elapsedMilliseconds`) handle expiration checks, window validation, and timing deltas cleanly.
- **Formatting helpers** (`formatLocalDateTime`, `formatLocalTimeOnly`, `formatDuration`, `formatDateTime`, `formatTime`) output log-friendly timestamps, media/timer durations, localized `Intl.DateTimeFormat` labels, and 12h/24h clocks.

> **Runtime requirement:** Requires a global `Temporal` implementation (e.g., Node.js `>=26.0.0` or a polyfilled browser/edge runtime).

## API Reference

### Exported Types

| Type | Definition | Description |
| :--- | :--- | :--- |
| `InstantInput` | `Temporal.Instant \| Temporal.ZonedDateTime \| string \| number \| bigint` | Any exact point-in-time input: `Temporal.Instant`, `Temporal.ZonedDateTime`, ISO 8601 instant string, epoch milliseconds (`number`), or epoch nanoseconds (`bigint`). |
| `PlainDateInput` | `Temporal.PlainDate \| Temporal.PlainDateTime \| Temporal.ZonedDateTime \| string` | Any calendar date input without requiring instant semantics. |
| `PlainTimeInput` | `Temporal.PlainTime \| Temporal.PlainDateTime \| Temporal.ZonedDateTime \| string` | Any wall-clock time input without requiring instant semantics. |
| `DurationInput` | `Temporal.Duration \| Temporal.DurationLike \| string` | A `Temporal.Duration`, plain duration-like object (e.g. `{ minutes: 5 }`), or ISO 8601 duration string (e.g. `"PT5M"`). |

> `formatTime` accepts `TimeFormat` (`"12h" | "24h"`), defined in `@co-company/utils/types` and not re-exported from `@co-company/utils/temporal`.

---

### Current Time ("Now") Helpers

| Function | Parameters | Default | Return Type | Behavior & Throws |
| :--- | :--- | :--- | :--- | :--- |
| `nowInstant()` | — | — | `Temporal.Instant` | Returns `Temporal.Now.instant()` (current UTC instant). |
| `nowEpochMs()` | — | — | `number` | Returns `Temporal.Now.instant().epochMilliseconds`. |
| `nowEpochSeconds()` | — | — | `number` | Returns `Math.floor(Temporal.Now.instant().epochMilliseconds / 1000)` (integer epoch seconds). |
| `nowZoned(timeZone?)` | `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.ZonedDateTime` | Returns `Temporal.Now.zonedDateTimeISO(timeZone)`. Throws `RangeError` if `timeZone` is not a valid IANA time zone. |
| `todayPlainDate(timeZone?)` | `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.PlainDate` | Returns `Temporal.Now.plainDateISO(timeZone)`. Throws `RangeError` if `timeZone` is invalid. |
| `nowPlainTime(timeZone?)` | `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.PlainTime` | Returns `Temporal.Now.plainTimeISO(timeZone)`. Throws `RangeError` if `timeZone` is invalid. |

---

### Conversion Helpers

| Function | Parameters | Default | Return Type | Behavior & Throws |
| :--- | :--- | :--- | :--- | :--- |
| `toInstant(value)` | `value: InstantInput` | — | `Temporal.Instant` | Converts `Instant` (pass-through), `ZonedDateTime` (`.toInstant()`), ISO `string` (`Temporal.Instant.from`), `bigint` (`fromEpochNanoseconds`), or `number` (`fromEpochMilliseconds(Math.trunc(value))`). **Throws** `RangeError("Invalid epoch millisecond timestamp: <value>")` for non-finite numbers (`NaN`, `Infinity`, `-Infinity`), `TypeError("Unsupported Temporal instant input.")` for unsupported runtime types, and native `Temporal` errors for invalid strings or out-of-range bigints. |
| `toNullableInstant(value)` | `value: InstantInput \| null \| undefined` | — | `Temporal.Instant \| null` | Returns `null` for `null` or `undefined`; otherwise delegates to `toInstant(value)`. Can throw the same errors as `toInstant`. |
| `toZonedDateTime(value, timeZone?)` | `value: InstantInput`, `timeZone: string` | `Temporal.Now.timeZoneId()` | `Temporal.ZonedDateTime` | If `value` is already a `Temporal.ZonedDateTime`, calls `value.withTimeZone(timeZone)`. Otherwise calls `toInstant(value).toZonedDateTimeISO(timeZone)`. Throws on invalid `value` or `timeZone`. |
| `toPlainDate(value)` | `value: PlainDateInput` | — | `Temporal.PlainDate` | Pass-through for `PlainDate`; calls `.toPlainDate()` on `PlainDateTime`/`ZonedDateTime`; calls `Temporal.PlainDate.from(value)` for strings. Throws on invalid strings. |
| `toPlainTime(value)` | `value: PlainTimeInput` | — | `Temporal.PlainTime` | Pass-through for `PlainTime`; calls `.toPlainTime()` on `PlainDateTime`/`ZonedDateTime`; calls `Temporal.PlainTime.from(value)` for strings. Throws on invalid strings. |
| `toPlainDateTime(value)` | `value: Temporal.PlainDateTime \| Temporal.ZonedDateTime \| Temporal.PlainDate \| string` | — | `Temporal.PlainDateTime` | Pass-through for `PlainDateTime`; calls `.toPlainDateTime()` on `ZonedDateTime` and `PlainDate` (defaults to midnight); calls `Temporal.PlainDateTime.from(value)` for strings. Throws on invalid strings. |
| `toDuration(value)` | `value: DurationInput` | — | `Temporal.Duration` | Pass-through for `Temporal.Duration`; otherwise calls `Temporal.Duration.from(value)`. Throws on invalid duration inputs. |
| `toIsoInstant(value)` | `value: InstantInput \| null \| undefined` | — | `string \| null` | Returns `null` for `null` or `undefined`; otherwise returns `toInstant(value).toString()`. Can throw the same errors as `toInstant`. |

---

### Arithmetic Helpers

| Function | Parameters | Default | Return Type | Behavior & Throws |
| :--- | :--- | :--- | :--- | :--- |
| `addSeconds(base, seconds)` | `base: InstantInput`, `seconds: number` | — | `Temporal.Instant` | Returns `toInstant(base).add({ seconds })`. Negative values subtract. |
| `addMinutes(base, minutes)` | `base: InstantInput`, `minutes: number` | — | `Temporal.Instant` | Returns `toInstant(base).add({ minutes })`. |
| `addHours(base, hours)` | `base: InstantInput`, `hours: number` | — | `Temporal.Instant` | Returns `toInstant(base).add({ hours })`. |
| `addDays(base, days)` | `base: InstantInput`, `days: number` | — | `Temporal.Instant` | Returns `toInstant(base).add({ hours: days * 24 })`. Always adds **exact 24-hour intervals** (not DST-aware calendar days). |
| `addCalendarDuration(zdt, duration)` | `zdt: Temporal.ZonedDateTime`, `duration: DurationInput` | — | `Temporal.ZonedDateTime` | Returns `zdt.add(toDuration(duration))`. **DST-aware** — preserves wall-clock time across daylight saving transitions (e.g. a spring-forward day adds 23 real hours). |

---

### Comparison, Range & Elapsed Helpers

| Function | Parameters | Default | Return Type | Behavior & Throws |
| :--- | :--- | :--- | :--- | :--- |
| `compareInstants(a, b)` | `a: InstantInput`, `b: InstantInput` | — | `-1 \| 0 \| 1` | Returns `Temporal.Instant.compare(toInstant(a), toInstant(b))`: `-1` if `a < b`, `0` if equal, `1` if `a > b`. |
| `isExpired(expiresAt, reference?)` | `expiresAt: InstantInput`, `reference: InstantInput` | `Temporal.Now.instant()` | `boolean` | Returns `true` when `expiresAt <= reference` (exact equality counts as expired). |
| `isWithinInstantRange(target, from?, to?)` | `target: InstantInput`, `from?: InstantInput \| null`, `to?: InstantInput \| null` | `undefined` / `undefined` | `boolean` | Inclusive check (`from <= target <= to`). Passing `null` or `undefined` leaves that bound open. |
| `elapsedDuration(start, end?)` | `start: InstantInput`, `end: InstantInput` | `Temporal.Now.instant()` | `Temporal.Duration` | Returns `toInstant(start).until(toInstant(end), { largestUnit: "hours" })`. Negative if `end < start`. |
| `elapsedMilliseconds(start, end?)` | `start: InstantInput`, `end: InstantInput` | `Temporal.Now.instant()` | `number` | Returns `toInstant(end).epochMilliseconds - toInstant(start).epochMilliseconds`. |

---

### Formatting Helpers

| Function | Parameters | Default | Return Type | Behavior & Notes |
| :--- | :--- | :--- | :--- | :--- |
| `formatLocalDateTime(value, timeZone?)` | `value: InstantInput`, `timeZone: string` | `Temporal.Now.timeZoneId()` | `string` | Formats as `YYYY-MM-DD HH:mm:ss.SSS` in `timeZone`. |
| `formatLocalTimeOnly(value, timeZone?)` | `value: InstantInput`, `timeZone: string` | `Temporal.Now.timeZoneId()` | `string` | Formats as `HH:mm:ss.SSS` in `timeZone`. |
| `formatDuration(input)` | `input: number \| Temporal.Duration \| null \| undefined` | — | `string` | Formats seconds (`number`) or `Temporal.Duration` as `MM:SS` or `HH:MM:SS` (when hours > 0). Returns `"00:00"` for `null`, `undefined`, negative values/durations, or non-finite numbers. When a `Temporal.Duration` has non-zero `years`, `months`, or `weeks`, prefixes space-separated `Xy`, `Xmo`, `Xw`, `Xd` parts before the sub-day `MM:SS`/`HH:MM:SS` segment (omitting sub-day only if it equals 0 and at least one calendar part is present). |
| `formatDateTime(value, options?)` | `value: InstantInput \| Temporal.PlainDate \| Temporal.PlainDateTime \| null \| undefined`, `options?` | `{}` | `string` | Formats using `Intl.DateTimeFormat` with native Temporal support. Never throws; returns `options.fallback` for `null`, `undefined`, `""`, or on parse/format error. |
| `formatTime(value, format?, includeSeconds?)` | `value: PlainTimeInput`, `format: TimeFormat`, `includeSeconds: boolean` | `format = "24h"`, `includeSeconds = false` | `string` | `"24h"` outputs `HH:mm` or `HH:mm:ss`. `"12h"` outputs `hh:mm AM\|PM` or `hh:mm:ss AM\|PM` with zero-padded 12-hour clock (`00:05:09` → `"12:05:09 AM"`). |

#### `formatDateTime` Options

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `includeTime` | `boolean` | `true` | Includes `{ hour: "2-digit", minute: "2-digit" }` when `true`. Ignored for `Temporal.PlainDate`. |
| `locale` | `string` | `"en-US"` | BCP 47 locale passed to `Intl.DateTimeFormat`. |
| `timeZone` | `string` | `value.timeZoneId` if `value` is a `Temporal.ZonedDateTime`, else `Temporal.Now.timeZoneId()` | Target IANA time zone. Ignored for `Temporal.PlainDate` and `Temporal.PlainDateTime`. |
| `fallback` | `string` | `"—"` | Returned when `value` is `null`, `undefined`, `""`, or fails parsing/formatting. |

## Examples

### Quick Start: Conversions, Comparisons, and Formatting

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
console.log(toIsoInstant(expiresAt)); // ISO 8601 UTC string
console.log(isExpired(expiresAt)); // false

// Convert an instant across time zones without mutation
const meeting = toInstant("2026-07-15T18:30:45.125Z");
const bogota = toZonedDateTime(meeting, "America/Bogota");
console.log(formatLocalDateTime(bogota, "America/Bogota")); // "2026-07-15 13:30:45.125"
console.log(toPlainDate(bogota).toString()); // "2026-07-15"

// Human-friendly formatting
console.log(formatDateTime(meeting, { locale: "es-CO", timeZone: "America/Bogota" }));
console.log(formatTime("14:05:09", "12h", true)); // "02:05:09 PM"
console.log(formatDuration(3665)); // "01:01:05"
```

### DST-Aware Calendar Math vs. Fixed 24-Hour Math

```ts
import {
    addCalendarDuration,
    addDays,
    elapsedMilliseconds,
} from "@co-company/utils/temporal";

// Spring Forward in America/New_York: 2026-03-08 02:00 jumps to 03:00 (23-hour day)
const beforeDst = Temporal.ZonedDateTime.from("2026-03-08T01:30:00[America/New_York]");

// Calendar-aware: stays at 01:30 local time the next day (23 real hours elapsed)
const nextCalendarDay = addCalendarDuration(beforeDst, { days: 1 });
console.log(nextCalendarDay.toPlainDateTime().toString()); // "2026-03-09T01:30:00"
console.log(elapsedMilliseconds(beforeDst, nextCalendarDay) / 3_600_000); // 23

// Fixed UTC instant math: adds exactly 24 hours (02:30 local time the next day)
const plus24h = addDays(beforeDst, 1);
console.log(plus24h.toZonedDateTimeISO("America/New_York").toPlainDateTime().toString());
// "2026-03-09T02:30:00"
```

### Error Handling & Safe Fallbacks

```ts
import {
    toInstant,
    toNullableInstant,
    formatDateTime,
    formatDuration,
} from "@co-company/utils/temporal";

// toInstant throws RangeError on NaN / Infinity
try {
    toInstant(Number.NaN);
} catch (error) {
    if (error instanceof RangeError) {
        console.error(error.message); // "Invalid epoch millisecond timestamp: NaN"
    }
}

// Nullable helper passes null/undefined through safely
console.log(toNullableInstant(undefined)); // null

// Formatting helpers never throw on missing or malformed values
console.log(formatDateTime(null)); // "—"
console.log(formatDateTime("not-a-timestamp", { fallback: "N/A" })); // "N/A"
console.log(formatDuration(-10)); // "00:00"
console.log(formatDuration(Temporal.Duration.from({ years: 1, months: 2, seconds: 5 })));
// "1y 2mo 00:05"
```

### Composition: Session Window & Elapsed Duration Audit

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

## Runtime & SSR Notes

- **Zero legacy `Date`:** All helpers use TC39 `Temporal` exclusively. Ensure Node.js `>=26.0.0` (or a spec-compliant `Temporal` polyfill in older browsers/workers).
- **Deterministic SSR formatting:** Always pass an explicit `timeZone` option to `formatDateTime`, `formatLocalDateTime`, and `formatLocalTimeOnly` during SSR so server and client render identical strings regardless of the host machine's system time zone.
- **`ZonedDateTime` preservation:** When passing a `Temporal.ZonedDateTime` to `formatDateTime` without `options.timeZone`, its embedded `timeZoneId` is preserved automatically instead of falling back to the system time zone.
