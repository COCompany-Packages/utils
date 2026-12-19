import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    AppError,
    asOptionalString,
    asRecord,
    BaseEvent,
    buildPaginationMeta,
    capitalize,
    clamp,
    compose,
    err,
    escapeHtml,
    flatMapResult,
    formatBytes,
    formatCentsAmount,
    formatDateTime,
    formatDuration,
    formatNumberCount,
    formatTime,
    formatTransferGb,
    generateUuid,
    getAccessibleOnColor,
    InMemoryCacheClient,
    InMemoryEventBus,
    InMemoryIdempotencyStore,
    InMemoryRateLimitStore,
    isAppError,
    isErr,
    isExpired,
    isOk,
    isPlainObject,
    isUuid,
    isWithinInstantRange,
    mapResult,
    matchesSearch,
    ok,
    paginateArray,
    parseJsonRecord,
    parsePaginationQuery,
    Pipeline,
    ResultPipeline,
    runParallel,
    safeDecodeURIComponent,
    sanitizeHexColor,
    sanitizeHttpUrl,
    slugify,
    stableSerialize,
    toTitleCase,
    unwrapOr,
} from "../dist/esm/index.js";

describe("@co-company/utils — Errors, Result, Pipeline, Events & Stores", () => {
    it("creates structured AppErrors and maps Result monads", () => {
        const notFound = AppError.notFound("Item missing");
        assert.equal(isAppError(notFound), true);
        assert.equal(notFound.code, "NOT_FOUND");
        assert.equal(notFound.statusCode, 404);

        const r1 = ok(10);
        const r2 = mapResult(r1, (v) => v * 2);
        const r3 = flatMapResult(r2, (v) => (v > 15 ? ok(v + 1) : err(AppError.badRequest("small"))));
        assert.equal(isOk(r3), true);
        assert.equal(unwrapOr(r3, 0), 21);

        const failed = err(AppError.conflict("Duplicate"));
        assert.equal(isErr(failed), true);
        assert.equal(unwrapOr(failed, 99), 99);
    });

    it("executes Pipeline, ResultPipeline, runParallel, and compose onion middleware", async () => {
        const pipe = Pipeline.create<number>()
            .pipe((n) => n + 5)
            .pipe(async (n) => `val:${n * 2}`);
        assert.equal(await pipe.execute(3), "val:16");

        let reachedThird = false;
        const rPipe = ResultPipeline.create<number>()
            .pipe((n) => ok(n + 1))
            .pipe(() => err(AppError.unprocessable("stopped")))
            .pipe((n) => {
                reachedThird = true;
                return ok(n);
            });
        const outcome = await rPipe.execute(1);
        assert.equal(outcome.ok, false);
        assert.equal(reachedThird, false);

        const [doubled, text] = await runParallel(4, [
            (n) => n * 2,
            async (n) => `#${n}`,
        ] as const);
        assert.equal(doubled, 8);
        assert.equal(text, "#4");

        const trace: string[] = [];
        const stack = compose<{ value: number }>([
            async (ctx, next) => {
                trace.push("a:before");
                ctx.value += 1;
                await next();
                trace.push("a:after");
            },
            async (ctx, next) => {
                trace.push("b:before");
                ctx.value *= 10;
                await next();
                trace.push("b:after");
            },
        ]);
        const ctx = { value: 2 };
        await stack(ctx, async () => {
            trace.push("core");
        });
        assert.equal(ctx.value, 30);
        assert.deepEqual(trace, ["a:before", "b:before", "core", "b:after", "a:after"]);
    });

    it("handles string, number, object, temporal, color, and pagination utilities", () => {
        const uuid = generateUuid();
        assert.equal(isUuid(uuid), true);
        assert.equal(isUuid("not-a-uuid"), false);
        assert.equal(capitalize("hELLo"), "Hello");
        assert.equal(toTitleCase("co company logger"), "Co Company Logger");
        assert.equal(slugify("Café & Live Stream #1!"), "cafe-live-stream-1");
        assert.equal(escapeHtml('<script>"x"</script>'), "&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
        assert.equal(asOptionalString("  hi  "), "hi");
        assert.equal(asOptionalString("   "), undefined);
        assert.equal(safeDecodeURIComponent("%E0%A4%A"), "%E0%A4%A");

        assert.equal(clamp(15, 0, 10), 10);
        assert.equal(formatBytes(0), "0 B");
        assert.equal(formatBytes(1536), "1.5 KB");
        assert.equal(formatCentsAmount(1999), "$19.99");
        assert.equal(formatTransferGb(2500), "2.5 TB");
        assert.ok(formatNumberCount(1200, "en-US").includes("1,200"));

        assert.equal(isPlainObject({ a: 1 }), true);
        assert.equal(isPlainObject([1, 2]), false);
        assert.deepEqual(asRecord([1, 2]), {});
        assert.deepEqual(parseJsonRecord('{"b":2,"a":1}'), { b: 2, a: 1 });
        assert.equal(stableSerialize({ b: 2, a: { d: 4, c: 3 } }), '{"a":{"c":3,"d":4},"b":2}');

        assert.equal(formatDuration(3665), "01:01:05");
        assert.equal(formatDuration(65), "01:05");
        assert.equal(formatTime(Temporal.PlainTime.from("14:05:09"), "12h", true), "02:05:09 PM");
        assert.equal(formatDateTime(null), "—");
        assert.equal(isExpired(Temporal.Now.instant().subtract({ seconds: 1 })), true);
        assert.equal(
            isWithinInstantRange(
                "2026-06-15T00:00:00Z",
                "2026-01-01T00:00:00Z",
                "2026-12-31T00:00:00Z",
            ),
            true,
        );

        assert.equal(sanitizeHexColor("#0f6"), "#00FF66");
        assert.equal(sanitizeHexColor("red"), null);
        assert.equal(getAccessibleOnColor("#FFFFFF"), "#1D1D1B");
        assert.equal(getAccessibleOnColor("#0F6B57"), "#F6F6F6");
        assert.equal(sanitizeHttpUrl("javascript:alert(1)"), null);
        assert.equal(sanitizeHttpUrl("https://cocompany.tech/logo.png"), "https://cocompany.tech/logo.png");
        assert.equal(
            sanitizeHttpUrl("/api/uploads/a.png", [/^\/api\/uploads\/.+$/]),
            "/api/uploads/a.png",
        );

        const params = parsePaginationQuery({ page: "2", limit: "5" });
        assert.deepEqual(params, { page: 2, limit: 5, offset: 5 });
        const paged = paginateArray([1, 2, 3, 4, 5, 6, 7], params);
        assert.deepEqual(paged.items, [6, 7]);
        assert.deepEqual(paged.pagination, buildPaginationMeta(7, 2, 5));
        assert.equal(matchesSearch("stream", ["My Stream", 123]), true);
        assert.equal(matchesSearch("missing", ["My Stream", null]), false);
    });

    it("supports InMemoryEventBus and in-memory Cache/RateLimit/Idempotency stores", async () => {
        class TestEvent extends BaseEvent<{ readonly id: string }> {
            readonly eventName = "test.created";
        }
        const errors: unknown[] = [];
        const received: string[] = [];
        const bus = new InMemoryEventBus({ onError: (e) => errors.push(e) });
        bus.subscribe<{ id: string }>("test.created", () => {
            throw new Error("handler boom");
        });
        bus.subscribe<{ id: string }>("test.created", (ev) => {
            received.push(ev.payload.id);
        });
        await bus.publish(new TestEvent({ id: "ev-1" }));
        assert.deepEqual(received, ["ev-1"]);
        assert.equal(errors.length, 1);

        const cache = new InMemoryCacheClient();
        await cache.setData("k1", { ok: true }, 60);
        assert.deepEqual(await cache.getData("k1"), { ok: true });
        await cache.deleteKey("k1");
        assert.equal(await cache.existKey("k1"), false);

        const rl = new InMemoryRateLimitStore();
        assert.equal((await rl.consume("ip:1", 2, 60)).allowed, true);
        assert.equal((await rl.consume("ip:1", 2, 60)).allowed, true);
        assert.equal((await rl.consume("ip:1", 2, 60)).allowed, false);

        const idem = new InMemoryIdempotencyStore();
        const now = Temporal.Now.instant().epochMilliseconds;
        const created1 = await idem.createIfNotExists({
            key: "id-1",
            requestHash: "abc",
            status: "processing",
            createdAtMs: now,
            expiresAtMs: now + 10_000,
        });
        const created2 = await idem.createIfNotExists({
            key: "id-1",
            requestHash: "abc",
            status: "processing",
            createdAtMs: now,
            expiresAtMs: now + 10_000,
        });
        assert.equal(created1, true);
        assert.equal(created2, false);
    });
});
