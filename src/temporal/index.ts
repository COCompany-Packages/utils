import type { TimeFormat } from "../types/index.js";

/**
 * Any Temporal-compatible input accepted by `@co-company/utils/temporal`.
 * Uses exclusively the TC39 Temporal API (zero legacy `Date` support).
 */
export type InstantInput =
    | Temporal.Instant
    | Temporal.ZonedDateTime
    | string
    | number
    | bigint;

export type PlainDateInput =
    | Temporal.PlainDate
    | Temporal.PlainDateTime
    | Temporal.ZonedDateTime
    | string;

export type PlainTimeInput =
    | Temporal.PlainTime
    | Temporal.PlainDateTime
    | Temporal.ZonedDateTime
    | string;

export type DurationInput = Temporal.Duration | Temporal.DurationLike | string;

/** Returns the current UTC `Temporal.Instant`. */
export function nowInstant(): Temporal.Instant {
    return Temporal.Now.instant();
}

/** Returns current epoch milliseconds from `Temporal.Now.instant()`. */
export function nowEpochMs(): number {
    return Temporal.Now.instant().epochMilliseconds;
}

/** Returns current epoch seconds (integer) from `Temporal.Now.instant()`. */
export function nowEpochSeconds(): number {
    return Math.floor(Temporal.Now.instant().epochMilliseconds / 1000);
}

/** Returns the current local `Temporal.ZonedDateTime` for the given (or system) IANA time zone. */
export function nowZoned(timeZone: string = Temporal.Now.timeZoneId()): Temporal.ZonedDateTime {
    return Temporal.Now.zonedDateTimeISO(timeZone);
}

/** Returns the current `Temporal.PlainDate` for the given (or system) IANA time zone. */
export function todayPlainDate(timeZone: string = Temporal.Now.timeZoneId()): Temporal.PlainDate {
    return Temporal.Now.plainDateISO(timeZone);
}

/** Returns the current `Temporal.PlainTime` for the given (or system) IANA time zone. */
export function nowPlainTime(timeZone: string = Temporal.Now.timeZoneId()): Temporal.PlainTime {
    return Temporal.Now.plainTimeISO(timeZone);
}

/** Converts an `InstantInput` (ISO string, epoch ms number, epoch ns bigint, ZonedDateTime, or Instant) to `Temporal.Instant`. */
export function toInstant(value: InstantInput): Temporal.Instant {
    if (value instanceof Temporal.Instant) {
        return value;
    }
    if (value instanceof Temporal.ZonedDateTime) {
        return value.toInstant();
    }
    if (typeof value === "string") {
        return Temporal.Instant.from(value);
    }
    if (typeof value === "bigint") {
        return Temporal.Instant.fromEpochNanoseconds(value);
    }
    if (typeof value === "number") {
        if (!Number.isFinite(value)) {
            throw new RangeError(`Invalid epoch millisecond timestamp: ${value}`);
        }
        return Temporal.Instant.fromEpochMilliseconds(Math.trunc(value));
    }
    throw new TypeError("Unsupported Temporal instant input.");
}

export function toNullableInstant(value: InstantInput | null | undefined): Temporal.Instant | null {
    if (value === null || value === undefined) {
        return null;
    }
    return toInstant(value);
}

export function toZonedDateTime(
    value: InstantInput,
    timeZone: string = Temporal.Now.timeZoneId(),
): Temporal.ZonedDateTime {
    if (value instanceof Temporal.ZonedDateTime) {
        return value.withTimeZone(timeZone);
    }
    return toInstant(value).toZonedDateTimeISO(timeZone);
}

export function toPlainDate(value: PlainDateInput): Temporal.PlainDate {
    if (value instanceof Temporal.PlainDate) return value;
    if (value instanceof Temporal.PlainDateTime) return value.toPlainDate();
    if (value instanceof Temporal.ZonedDateTime) return value.toPlainDate();
    return Temporal.PlainDate.from(value);
}

export function toPlainTime(value: PlainTimeInput): Temporal.PlainTime {
    if (value instanceof Temporal.PlainTime) return value;
    if (value instanceof Temporal.PlainDateTime) return value.toPlainTime();
    if (value instanceof Temporal.ZonedDateTime) return value.toPlainTime();
    return Temporal.PlainTime.from(value);
}

export function toPlainDateTime(
    value: Temporal.PlainDateTime | Temporal.ZonedDateTime | Temporal.PlainDate | string,
): Temporal.PlainDateTime {
    if (value instanceof Temporal.PlainDateTime) return value;
    if (value instanceof Temporal.ZonedDateTime) return value.toPlainDateTime();
    if (value instanceof Temporal.PlainDate) return value.toPlainDateTime();
    return Temporal.PlainDateTime.from(value);
}

export function toDuration(value: DurationInput): Temporal.Duration {
    return value instanceof Temporal.Duration ? value : Temporal.Duration.from(value);
}

export function toIsoInstant(value: InstantInput | null | undefined): string | null {
    if (value === null || value === undefined) {
        return null;
    }
    return toInstant(value).toString();
}

export function addSeconds(base: InstantInput, seconds: number): Temporal.Instant {
    return toInstant(base).add({ seconds });
}

export function addMinutes(base: InstantInput, minutes: number): Temporal.Instant {
    return toInstant(base).add({ minutes });
}

export function addHours(base: InstantInput, hours: number): Temporal.Instant {
    return toInstant(base).add({ hours });
}

export function addDays(base: InstantInput, days: number): Temporal.Instant {
    return toInstant(base).add({ hours: days * 24 });
}

/**
 * Adds a calendar duration to a `Temporal.ZonedDateTime` (DST-aware).
 */
export function addCalendarDuration(
    zdt: Temporal.ZonedDateTime,
    duration: DurationInput,
): Temporal.ZonedDateTime {
    return zdt.add(toDuration(duration));
}

export function compareInstants(a: InstantInput, b: InstantInput): -1 | 0 | 1 {
    return Temporal.Instant.compare(toInstant(a), toInstant(b)) as -1 | 0 | 1;
}

export function isExpired(
    expiresAt: InstantInput,
    reference: InstantInput = Temporal.Now.instant(),
): boolean {
    return Temporal.Instant.compare(toInstant(expiresAt), toInstant(reference)) <= 0;
}

export function isWithinInstantRange(
    target: InstantInput,
    from?: InstantInput | null,
    to?: InstantInput | null,
): boolean {
    const inst = toInstant(target);
    if (from !== undefined && from !== null && Temporal.Instant.compare(inst, toInstant(from)) < 0) {
        return false;
    }
    if (to !== undefined && to !== null && Temporal.Instant.compare(inst, toInstant(to)) > 0) {
        return false;
    }
    return true;
}

/**
 * Computes the elapsed `Temporal.Duration` between `start` and `end`.
 */
export function elapsedDuration(
    start: InstantInput,
    end: InstantInput = Temporal.Now.instant(),
): Temporal.Duration {
    return toInstant(start).until(toInstant(end), { largestUnit: "hours" });
}

/**
 * Computes elapsed milliseconds between two `Temporal.Instant` points.
 */
export function elapsedMilliseconds(
    start: InstantInput,
    end: InstantInput = Temporal.Now.instant(),
): number {
    return toInstant(end).epochMilliseconds - toInstant(start).epochMilliseconds;
}

function pad2(n: number): string {
    return String(n).padStart(2, "0");
}

function pad3(n: number): string {
    return String(n).padStart(3, "0");
}

/**
 * Formats a `Temporal.Instant` or `Temporal.ZonedDateTime` as `YYYY-MM-DD HH:mm:ss.SSS` in the target time zone.
 */
export function formatLocalDateTime(
    value: InstantInput,
    timeZone: string = Temporal.Now.timeZoneId(),
): string {
    const zdt = toZonedDateTime(value, timeZone);
    return `${zdt.year}-${pad2(zdt.month)}-${pad2(zdt.day)} ${pad2(zdt.hour)}:${pad2(zdt.minute)}:${pad2(zdt.second)}.${pad3(zdt.millisecond)}`;
}

/**
 * Formats a `Temporal.Instant` or `Temporal.ZonedDateTime` as `HH:mm:ss.SSS` in the target time zone.
 */
export function formatLocalTimeOnly(
    value: InstantInput,
    timeZone: string = Temporal.Now.timeZoneId(),
): string {
    const zdt = toZonedDateTime(value, timeZone);
    return `${pad2(zdt.hour)}:${pad2(zdt.minute)}:${pad2(zdt.second)}.${pad3(zdt.millisecond)}`;
}

/**
 * Formats a duration (in seconds or `Temporal.Duration`) into `MM:SS` or `HH:MM:SS`.
 */
export function formatDuration(input: number | Temporal.Duration | null | undefined): string {
    if (input === null || input === undefined) {
        return "00:00";
    }
    let totalSeconds: number;
    if (input instanceof Temporal.Duration) {
        if (input.sign < 0) {
            return "00:00";
        }
        if (input.years !== 0 || input.months !== 0 || input.weeks !== 0) {
            const parts: string[] = [];
            if (input.years > 0) parts.push(`${input.years}y`);
            if (input.months > 0) parts.push(`${input.months}mo`);
            if (input.weeks > 0) parts.push(`${input.weeks}w`);
            if (input.days > 0) parts.push(`${input.days}d`);
            const subDay = Temporal.Duration.from({
                hours: input.hours,
                minutes: input.minutes,
                seconds: input.seconds,
                milliseconds: input.milliseconds,
                microseconds: input.microseconds,
                nanoseconds: input.nanoseconds,
            });
            const subDaySec = Math.floor(subDay.total({ unit: "seconds" }));
            if (subDaySec > 0 || parts.length === 0) {
                const hrs = Math.floor(subDaySec / 3600);
                const mins = Math.floor((subDaySec % 3600) / 60);
                const secs = subDaySec % 60;
                parts.push(
                    hrs > 0 ? `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}` : `${pad2(mins)}:${pad2(secs)}`,
                );
            }
            return parts.join(" ");
        }
        totalSeconds = Math.floor(input.total({ unit: "seconds" }));
    } else {
        if (!Number.isFinite(input) || input < 0) {
            return "00:00";
        }
        totalSeconds = Math.floor(input);
    }
    if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
        return "00:00";
    }
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return hrs > 0 ? `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}` : `${pad2(mins)}:${pad2(secs)}`;
}

/**
 * Formats an instant, plain date, or plain date-time using `Intl.DateTimeFormat` with native Temporal support.
 */
export function formatDateTime(
    value: InstantInput | Temporal.PlainDate | Temporal.PlainDateTime | null | undefined,
    options: {
        readonly includeTime?: boolean;
        readonly locale?: string;
        readonly timeZone?: string;
        readonly fallback?: string;
    } = {},
): string {
    const fallback = options.fallback ?? "—";
    if (value === null || value === undefined || value === "") {
        return fallback;
    }
    const includeTime = options.includeTime ?? true;
    const locale = options.locale ?? "en-US";
    const timeZone =
        options.timeZone ??
        (value instanceof Temporal.ZonedDateTime ? value.timeZoneId : Temporal.Now.timeZoneId());

    try {
        if (value instanceof Temporal.PlainDate) {
            return new Intl.DateTimeFormat(locale, {
                year: "numeric",
                month: "short",
                day: "2-digit",
            }).format(value);
        }
        if (value instanceof Temporal.PlainDateTime) {
            return new Intl.DateTimeFormat(locale, {
                year: "numeric",
                month: "short",
                day: "2-digit",
                ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
            }).format(value);
        }
        const instant = toInstant(value);
        return new Intl.DateTimeFormat(locale, {
            year: "numeric",
            month: "short",
            day: "2-digit",
            timeZone,
            ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
        }).format(instant);
    } catch {
        return fallback;
    }
}

/**
 * Formats a `Temporal.PlainTime` / `Temporal.PlainDateTime` / `Temporal.ZonedDateTime` into 12h or 24h clock format.
 */
export function formatTime(
    value: PlainTimeInput,
    format: TimeFormat = "24h",
    includeSeconds = false,
): string {
    const time = toPlainTime(value);
    const hours = time.hour;
    const minutes = pad2(time.minute);
    const seconds = includeSeconds ? `:${pad2(time.second)}` : "";

    if (format === "24h") {
        return `${pad2(hours)}:${minutes}${seconds}`;
    }
    const period = hours >= 12 ? "PM" : "AM";
    const hours12 = hours % 12 || 12;
    return `${pad2(hours12)}:${minutes}${seconds} ${period}`;
}
