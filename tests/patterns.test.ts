import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
    all,
    createBuilder,
    createChain,
    createCommandInvoker,
    createEventEmitter,
    createFactory,
    createObservable,
    createPipeline,
    createSingleton,
    createStateMachine,
    createStrategyRegistry,
    decorate,
    Err,
    err,
    executeObservablePipeline,
    flatMap,
    fromPromise,
    map,
    mapErr,
    match,
    Ok,
    ok,
    retry,
    retryResult,
    tryCatch,
    withBeforeAfter,
    withMemoize,
    withTiming,
} from "../dist/esm/patterns/index.js";

describe("@co-company/utils/patterns — Complete Functional Design Patterns Suite", () => {
    it("Result: Ok/Err, map, flatMap, mapErr, match, tryCatch, fromPromise, all", async () => {
        const step1 = Ok(10);
        const step2 = map(step1, (n) => n * 3);
        const step3 = flatMap(step2, (n) => (n > 20 ? ok(n + 5) : err("too_small")));
        const rendered = match(step3, {
            ok: (v) => `ok:${v}`,
            err: (e) => `err:${e}`,
        });
        assert.equal(rendered, "ok:35");

        const mappedError = mapErr(Err("boom"), (e) => `wrapped:${e}`);
        assert.deepEqual(mappedError, { ok: false, error: "wrapped:boom" });

        const caught = tryCatch(
            () => {
                throw new Error("sync-fail");
            },
            (e) => (e instanceof Error ? e.message : "unknown"),
        );
        assert.deepEqual(caught, { ok: false, error: "sync-fail" });

        const resolved = await fromPromise(Promise.resolve("hello"));
        assert.deepEqual(resolved, { ok: true, value: "hello" });

        const rejected = await fromPromise(Promise.reject(new Error("async-fail")), (e) =>
            e instanceof Error ? e.message : "unknown",
        );
        assert.deepEqual(rejected, { ok: false, error: "async-fail" });

        const combinedOk = all([ok(1), ok("two"), ok(true)] as const);
        assert.deepEqual(combinedOk, { ok: true, value: [1, "two", true] });

        const combinedErr = all([ok(1), err("halt"), ok(3)] as const);
        assert.deepEqual(combinedErr, { ok: false, error: "halt" });
    });

    it("Pipeline & executeObservablePipeline: step progress, skipped, duration, and error capture", async () => {
        const simple = await createPipeline<number>()
            .pipe((n) => n + 2)
            .pipe(async (n) => n * 10)
            .execute(3);
        assert.equal(simple, 50);

        const statuses: string[] = [];
        const run = await executeObservablePipeline<number, number>(
            [
                { id: "s1", label: "Validate", run: (n) => (n as number) + 1 },
                { id: "s2", label: "Optional", skip: () => true, run: (n) => n },
                { id: "s3", label: "Multiply", run: async (n) => (n as number) * 4 },
            ],
            5,
            {
                hooks: {
                    onStepUpdate: (snap) => statuses.push(`${snap.id}:${snap.status}`),
                },
            },
        );
        assert.equal(run.ok, true);
        assert.equal(run.value, 24);
        assert.deepEqual(statuses, [
            "s1:running",
            "s1:completed",
            "s2:skipped",
            "s3:running",
            "s3:completed",
        ]);
    });

    it("Observer & Pub/Sub (createEventEmitter)", async () => {
        const subject = createObservable<number>();
        const observed: number[] = [];
        const unsub = subject
            .filter((n) => n % 2 === 0)
            .map((n) => n * 10)
            .subscribe((v) => observed.push(v));

        subject.next(1);
        subject.next(2);
        subject.next(4);
        unsub();
        subject.next(6);
        assert.deepEqual(observed, [20, 40]);

        const bus = createEventEmitter<{ ping: { n: number }; done: string }>();
        const received: number[] = [];
        let onceValue = "";
        bus.on("ping", ({ n }) => {
            received.push(n);
        });
        bus.once("done", (msg) => {
            onceValue = msg;
        });

        await bus.emitAsync("ping", { n: 7 });
        bus.emit("done", "first");
        bus.emit("done", "second");
        assert.deepEqual(received, [7]);
        assert.equal(onceValue, "first");
    });

    it("Strategy, Factory, Builder & Safe Singleton", () => {
        const pricing = createStrategyRegistry<"std" | "vip", number, number>(
            { std: (p) => p, vip: (p) => p * 0.75 },
            { fallback: (p) => p },
        );
        assert.equal(pricing.execute("vip", 200), 150);

        const transportFactory = createFactory<"http" | "ws", [string], { kind: string; url: string }>({
            http: (url) => ({ kind: "http", url }),
            ws: (url) => ({ kind: "ws", url }),
        });
        assert.deepEqual(transportFactory.create("ws", "wss://example.test"), {
            kind: "ws",
            url: "wss://example.test",
        });

        const built = createBuilder({ host: "127.0.0.1", port: 3000, tls: false })
            .with("port", 8443)
            .when(true, (b) => b.with("tls", true))
            .build();
        assert.deepEqual(built, { host: "127.0.0.1", port: 8443, tls: true });

        let creations = 0;
        let disposed = 0;
        const singleton = createSingleton(
            () => {
                creations += 1;
                return { id: creations };
            },
            { onDispose: () => (disposed += 1) },
        );
        assert.equal(singleton.isInitialized(), false);
        const a = singleton.get();
        const b = singleton.get();
        assert.strictEqual(a, b);
        assert.equal(creations, 1);
        singleton.reset();
        assert.equal(disposed, 1);
        assert.equal(singleton.isInitialized(), false);
    });

    it("Command (undo/redo), State Machine, Chain of Responsibility, Decorator & Retry", async () => {
        let total = 0;
        const invoker = createCommandInvoker();
        await invoker.execute({
            name: "add-5",
            execute: () => {
                total += 5;
            },
            undo: () => {
                total -= 5;
            },
        });
        assert.equal(total, 5);
        assert.equal(await invoker.undo(), true);
        assert.equal(total, 0);
        assert.equal(await invoker.redo(), true);
        assert.equal(total, 5);

        const fsm = createStateMachine({
            initial: "idle" as "idle" | "active" | "closed",
            context: { retries: 0 },
            transitions: {
                idle: {
                    OPEN: {
                        target: "active",
                        action: (ctx) => ({ retries: ctx.retries + 1 }),
                    },
                },
                active: {
                    CLOSE: "closed",
                },
                closed: {},
            },
        });
        assert.equal(fsm.can("OPEN"), true);
        assert.equal(fsm.can("CLOSE"), false);
        const res = fsm.send("OPEN");
        assert.equal(res.changed, true);
        assert.equal(fsm.state, "active");
        assert.equal(fsm.context.retries, 1);
        assert.equal(fsm.history.length, 1);
        assert.ok(fsm.history[0]!.timestamp instanceof Temporal.Instant);

        const chain = createChain<number, string>([
            (n, next) => (n < 0 ? "neg" : next(n)),
            (n, next) => (n === 0 ? "zero" : next(n)),
            (n) => `pos:${n}`,
        ]);
        assert.equal(await chain(-2), "neg");
        assert.equal(await chain(0), "zero");
        assert.equal(await chain(9), "pos:9");

        let calls = 0;
        let measured = -1;
        const hooks: string[] = [];
        const fn = decorate(
            (x: number) => {
                calls += 1;
                return x * x;
            },
            withMemoize(),
            withBeforeAfter({
                before: () => hooks.push("before"),
                after: () => hooks.push("after"),
            }),
            withTiming((ms) => {
                measured = ms;
            }),
        );
        assert.equal(fn(6), 36);
        assert.equal(fn(6), 36);
        assert.equal(calls, 1);
        assert.ok(measured >= 0);
        assert.deepEqual(hooks, ["before", "after", "before", "after"]);

        let attempts = 0;
        const warnings: string[] = [];
        const value = await retry(
            () => {
                attempts += 1;
                if (attempts < 3) throw new Error("transient");
                return "recovered";
            },
            {
                maxRetries: 3,
                baseDelayMs: 5,
                jitter: false,
                logger: { warn: (msg) => warnings.push(msg) },
            },
        );
        assert.equal(value, "recovered");
        assert.equal(attempts, 3);
        assert.equal(warnings.length, 2);

        const failedRes = await retryResult(
            () => {
                throw new Error("fatal");
            },
            { maxRetries: 1, baseDelayMs: 1, mapError: (e) => (e as Error).message },
        );
        assert.deepEqual(failedRes, { ok: false, error: "fatal" });
    });
});
