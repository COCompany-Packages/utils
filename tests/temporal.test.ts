import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppError } from "../dist/esm/errors/index.js";
import { mapAppErrorToNestResponse, PaginationQueryPipe } from "../dist/esm/nestjs/index.js";
import {
    addCalendarDuration,
    addDays,
    addHours,
    addMinutes,
    addSeconds,
    compareInstants,
    elapsedDuration,
    elapsedMilliseconds,
    formatDateTime,
    formatDuration,
    formatLocalDateTime,
    formatLocalTimeOnly,
    formatTime,
    isExpired,
    isWithinInstantRange,
    nowEpochMs,
    nowEpochSeconds,
    nowInstant,
    nowPlainTime,
    nowZoned,
    todayPlainDate,
    toDuration,
    toInstant,
    toIsoInstant,
    toNullableInstant,
    toPlainDate,
    toPlainDateTime,
    toPlainTime,
    toZonedDateTime,
} from "../dist/esm/temporal/index.js";

describe("@co-company/utils/temporal — Full TC39 Temporal API Suite", () => {
    it("converts between Instant, ZonedDateTime, PlainDate, PlainTime, PlainDateTime, and Duration", () => {
        const iso = "2026-07-15T18:30:45.125Z";
        const inst = toInstant(iso);
        assert.equal(inst.toString(), iso);
        assert.equal(toIsoInstant(inst), iso);
        assert.equal(toNullableInstant(null), null);
        assert.equal(toInstant(inst.epochMilliseconds).toString(), iso);
        assert.equal(toInstant(inst.epochNanoseconds).toString(), iso);

        const bogota = toZonedDateTime(inst, "America/Bogota");
        assert.equal(bogota.hour, 13);
        assert.equal(bogota.minute, 30);
        assert.equal(toInstant(bogota).toString(), iso);

        const plainDate = toPlainDate(bogota);
        assert.equal(plainDate.toString(), "2026-07-15");
        assert.equal(toPlainDate("2024-02-29").day, 29); // leap year edge case

        const plainTime = toPlainTime(bogota);
        assert.equal(plainTime.toString(), "13:30:45.125");

        const pdt = toPlainDateTime(bogota);
        assert.equal(pdt.toString(), "2026-07-15T13:30:45.125");

        const dur = toDuration({ minutes: 2, seconds: 5 });
        assert.equal(formatDuration(dur), "02:05");
        assert.equal(formatDuration(3661), "01:01:01");
        assert.equal(formatDuration(-5), "00:00");
    });

    it("handles arithmetic, comparisons, ranges, elapsed time, and DST transitions accurately", () => {
        const base = toInstant("2026-01-01T00:00:00Z");
        assert.equal(addSeconds(base, 30).toString(), "2026-01-01T00:00:30Z");
        assert.equal(addMinutes(base, 15).toString(), "2026-01-01T00:15:00Z");
        assert.equal(addHours(base, 2).toString(), "2026-01-01T02:00:00Z");
        assert.equal(addDays(base, 1).toString(), "2026-01-02T00:00:00Z");

        assert.equal(compareInstants(base, addSeconds(base, 1)), -1);
        assert.equal(compareInstants(base, base), 0);
        assert.equal(isExpired(base, addSeconds(base, 1)), true);
        assert.equal(isExpired(addSeconds(base, 10), base), false);
        assert.equal(isWithinInstantRange(addHours(base, 1), base, addHours(base, 2)), true);
        assert.equal(isWithinInstantRange(addHours(base, 3), base, addHours(base, 2)), false);

        const elapsed = elapsedDuration(base, addMinutes(base, 90));
        assert.equal(elapsed.hours, 1);
        assert.equal(elapsed.minutes, 30);
        assert.equal(elapsedMilliseconds(base, addSeconds(base, 2)), 2000);

        // DST Spring Forward in America/New_York: 2026-03-08 02:00 jumps to 03:00 (23-hour day)
        const beforeDst = Temporal.ZonedDateTime.from("2026-03-08T01:30:00[America/New_York]");
        const afterOneDay = addCalendarDuration(beforeDst, { days: 1 });
        assert.equal(afterOneDay.toPlainDateTime().toString(), "2026-03-09T01:30:00");
        assert.equal(elapsedMilliseconds(beforeDst, afterOneDay), 23 * 3_600_000);
    });

    it("formats local timestamps, 12h/24h clocks, and Intl outputs across time zones", () => {
        const inst = toInstant("2026-12-19T16:05:09.007Z");
        assert.equal(formatLocalDateTime(inst, "UTC"), "2026-12-19 16:05:09.007");
        assert.equal(formatLocalTimeOnly(inst, "America/Bogota"), "11:05:09.007");
        assert.equal(formatTime("00:05:09", "12h", true), "12:05:09 AM");
        assert.equal(formatTime("14:05:09", "24h", false), "14:05");

        const formattedUtc = formatDateTime(inst, { locale: "en-US", timeZone: "UTC" });
        assert.ok(formattedUtc.includes("2026"));
        assert.equal(formatDateTime("not-a-timestamp", { fallback: "N/A" }), "N/A");

        assert.ok(nowInstant() instanceof Temporal.Instant);
        assert.ok(nowEpochMs() > 0);
        assert.ok(nowEpochSeconds() > 0);
        assert.ok(nowZoned("UTC") instanceof Temporal.ZonedDateTime);
        assert.ok(todayPlainDate("UTC") instanceof Temporal.PlainDate);
        assert.ok(nowPlainTime("UTC") instanceof Temporal.PlainTime);
    });

    it("provides NestJS error mapping and pagination pipe in @co-company/utils/nestjs", () => {
        const mapped = mapAppErrorToNestResponse(AppError.notFound("Record missing"), {
            correlationId: "corr-1",
        });
        assert.deepEqual(mapped, {
            statusCode: 404,
            error: "NOT_FOUND",
            message: "Record missing",
            correlationId: "corr-1",
        });

        const pipe = new PaginationQueryPipe({ defaultLimit: 10, maxLimit: 50 });
        assert.deepEqual(pipe.transform({ page: "2", limit: "20" }), {
            page: 2,
            limit: 20,
            offset: 20,
        });
    });
});
