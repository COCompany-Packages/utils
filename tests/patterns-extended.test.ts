import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
    andSpec,
    chunkAsync,
    collectAsync,
    createAbstractFactory,
    createAccessProxy,
    createAsyncIteratorRegistry,
    createBuilder,
    createBuilderRegistry,
    createCachingProxy,
    createChainRegistry,
    createCommandInvoker,
    createCommandRegistry,
    createDecoratorRegistry,
    createErrorMapperRegistry,
    createEventBusRegistry,
    createFactory,
    createFlyweightPool,
    createLazyProxy,
    createMediator,
    createMementoCaretaker,
    createMementoRegistry,
    createObservableRegistry,
    createPipeline,
    createPipelineRegistry,
    createPrototypeRegistry,
    createProxyRegistry,
    createRegistry,
    createRetryPolicyRegistry,
    createSingletonRegistry,
    createSpecificationRegistry,
    createStateMachineRegistry,
    createStrategyRegistry,
    createTemplateMethod,
    createTemplateRegistry,
    createToken,
    createTreeNode,
    createTreeVisitor,
    createVisitor,
    createVisitorRegistry,
    filterAsync,
    filterTree,
    findTreeNode,
    flattenTree,
    mapAsync,
    mapTree,
    notSpec,
    orSpec,
    paginateAsync,
    reduceTree,
    spec,
    takeAsync,
    visitDiscriminated,
    walkTree,
    withBeforeAfter,
    withMemoize,
} from "../dist/esm/patterns/index.js";

describe("@co-company/utils/patterns — Cross-file Registries & Extended GoF Patterns", () => {
    it("Registry: typed tokens, lazy factories, transient factories, circular guard, scopes, disposal", () => {
        const CONFIG = createToken<{ readonly env: string }>("config");
        const COUNTER = createToken<{ count: number }>("counter");
        const TRANSIENT = createToken<{ readonly seq: number }>("transient");
        const CYCLE_A = createToken<unknown>("cycle-a");
        const CYCLE_B = createToken<unknown>("cycle-b");

        const disposed: string[] = [];
        const root = createRegistry({ allowOverwrite: false });
        root.register(CONFIG, { env: "prod" }, { onDispose: () => disposed.push("config") });

        let createdCount = 0;
        root.registerFactory(
            COUNTER,
            () => {
                createdCount += 1;
                return { count: createdCount };
            },
            { onDispose: () => disposed.push("counter") },
        );

        let seq = 0;
        root.registerFactory(
            TRANSIENT,
            () => {
                seq += 1;
                return { seq };
            },
            { singleton: false },
        );

        assert.throws(() => root.register(CONFIG, { env: "dup" }), /already registered/i);
        assert.equal(root.resolve(CONFIG).env, "prod");
        assert.strictEqual(root.resolve(COUNTER), root.resolve(COUNTER));
        assert.equal(createdCount, 1);

        assert.equal(root.resolve(TRANSIENT).seq, 1);
        assert.equal(root.resolve(TRANSIENT).seq, 2);

        // Child scope overrides locally without mutating parent
        const reqScope = root.createScope({ allowOverwrite: true });
        reqScope.register(CONFIG, { env: "req-1" }, { onDispose: () => disposed.push("req-config") });
        assert.equal(reqScope.resolve(CONFIG).env, "req-1");
        assert.equal(reqScope.resolve(COUNTER).count, 1);
        assert.equal(root.resolve(CONFIG).env, "prod");
        assert.equal(reqScope.hasOwn(CONFIG), true);
        assert.equal(reqScope.hasOwn(COUNTER), false);
        assert.equal(reqScope.has(COUNTER), true);

        reqScope.dispose();
        assert.deepEqual(disposed, ["req-config"]);
        assert.equal(root.resolve(CONFIG).env, "prod");

        // Circular dependency detection
        root.registerFactory(CYCLE_A, (r) => r.resolve(CYCLE_B));
        root.registerFactory(CYCLE_B, (r) => r.resolve(CYCLE_A));
        assert.throws(() => root.resolve(CYCLE_A), /Circular dependency/i);

        // tryResolve returns undefined for unregistered tokens
        const MISSING = createToken<string>("missing");
        assert.equal(root.tryResolve(MISSING), undefined);
        assert.throws(() => root.resolve(MISSING), /No pattern registered/i);

        root.clear();
        assert.deepEqual(disposed, ["req-config", "counter", "config"]);
    });

    it("Mediator: 1-to-1 requests, middleware order, duplicate guards, 1-to-N events", async () => {
        interface AppRequests {
            "order.create": { request: { sku: string; qty: number }; response: { id: string; total: number } };
            "stock.check": { request: { sku: string }; response: number };
        }
        interface AppEvents {
            "order.created": { id: string };
        }

        const eventErrors: string[] = [];
        const mediator = createMediator<AppRequests, AppEvents>({
            onEventError: (_err, name) => eventErrors.push(name),
        });

        const trace: string[] = [];
        const removeMw = mediator.use(async (ctx, _req, next) => {
            trace.push(`before:${ctx.key}`);
            const res = await next();
            trace.push(`after:${ctx.key}`);
            return res;
        });

        mediator.register("stock.check", ({ sku }) => (sku === "A1" ? 10 : 0));
        const unregOrder = mediator.register("order.create", async ({ sku, qty }, ctx) => {
            assert.ok(ctx.timestamp instanceof Temporal.Instant);
            const available = await mediator.send("stock.check", { sku }, { correlationId: ctx.correlationId });
            if (available < qty) throw new Error("out-of-stock");
            const result = { id: `ord-${ctx.correlationId}`, total: qty * 25 };
            await mediator.publish("order.created", { id: result.id });
            return result;
        });

        assert.throws(() => mediator.register("stock.check", () => 1), /already registered/i);

        const notified: string[] = [];
        mediator.on("order.created", ({ id }) => {
            notified.push(id);
        });
        mediator.on("order.created", () => {
            throw new Error("listener-crash");
        });

        const created = await mediator.send("order.create", { sku: "A1", qty: 3 }, { correlationId: "c1" });
        assert.deepEqual(created, { id: "ord-c1", total: 75 });
        assert.deepEqual(notified, ["ord-c1"]);
        assert.deepEqual(eventErrors, ["order.created"]);
        assert.deepEqual(trace, [
            "before:order.create",
            "before:stock.check",
            "after:stock.check",
            "after:order.create",
        ]);

        removeMw();
        unregOrder();
        assert.equal(mediator.has("order.create"), false);
        await assert.rejects(() => mediator.send("order.create", { sku: "A1", qty: 1 }), /No mediator handler/i);
    });

    it("Abstract Factory: registers coherent product families and enforces allowOverwrite", () => {
        interface CloudProducts {
            readonly storage: (bucket: string) => { readonly kind: string; readonly bucket: string };
            readonly queue: (name: string) => { readonly kind: string; readonly name: string };
        }

        const cloud = createAbstractFactory<"aws" | "local", CloudProducts>(
            {
                local: {
                    storage: (bucket) => ({ kind: "fs", bucket }),
                    queue: (name) => ({ kind: "mem", name }),
                },
            },
            { allowOverwrite: false },
        );

        cloud.registerFamily("aws", {
            storage: (bucket) => ({ kind: "s3", bucket }),
            queue: (name) => ({ kind: "sqs", name }),
        });

        assert.throws(
            () =>
                cloud.registerFamily("aws", {
                    storage: (bucket) => ({ kind: "dup", bucket }),
                    queue: (name) => ({ kind: "dup", name }),
                }),
            /already registered/i,
        );

        assert.deepEqual(cloud.create("aws", "storage", "uploads"), { kind: "s3", bucket: "uploads" });
        assert.deepEqual(cloud.create("local", "queue", "emails"), { kind: "mem", name: "emails" });
        assert.equal(cloud.unregisterFamily("local"), true);
        assert.equal(cloud.hasFamily("local"), false);
    });

    it("Prototype: isolated deep clones with overrides and unregister", () => {
        interface RoleTemplate {
            name: string;
            permissions: string[];
            active: boolean;
        }

        const roles = createPrototypeRegistry<"admin" | "viewer", RoleTemplate>(
            {
                viewer: { name: "Viewer", permissions: ["read"], active: true },
            },
            { allowOverwrite: false },
        );

        roles.register("admin", { name: "Admin", permissions: ["read", "write"], active: true });

        const a = roles.clone("admin", { name: "Super Admin" });
        a.permissions.push("delete");
        const b = roles.clone("admin");

        assert.equal(a.name, "Super Admin");
        assert.deepEqual(a.permissions, ["read", "write", "delete"]);
        assert.deepEqual(b.permissions, ["read", "write"]);
        assert.equal(roles.unregister("viewer"), true);
        assert.throws(() => roles.clone("viewer"), /No prototype registered/i);
    });

    it("Composite: immutable tree operations & SpecificationRegistry", () => {
        const tree = createTreeNode("root", [
            createTreeNode("a", [createTreeNode("a1"), createTreeNode("a2")]),
            createTreeNode("b", [createTreeNode("b1")]),
        ]);

        assert.deepEqual(flattenTree(tree, "pre-order"), ["root", "a", "a1", "a2", "b", "b1"]);
        assert.deepEqual(flattenTree(tree, "post-order"), ["a1", "a2", "a", "b1", "b", "root"]);

        const depths: string[] = [];
        walkTree(tree, (n, d) => depths.push(`${n.value}:${d}`));
        assert.deepEqual(depths, ["root:0", "a:1", "a1:2", "a2:2", "b:1", "b1:2"]);

        const upper = mapTree(tree, (v) => v.toUpperCase());
        assert.equal(findTreeNode(upper, (v) => v === "A2")?.value, "A2");

        const filtered = filterTree(tree, (v) => v === "b1");
        assert.deepEqual(filtered ? flattenTree(filtered) : [], ["root", "b", "b1"]);
        assert.equal(reduceTree(tree, (acc) => acc + 1, 0), 6);

        interface User {
            readonly age: number;
            readonly verified: boolean;
            readonly banned: boolean;
        }
        const rules = createSpecificationRegistry<"adult" | "verified" | "banned", User>({
            adult: (u) => u.age >= 18,
            verified: spec((u) => u.verified, "verified"),
            banned: (u) => u.banned,
        });

        const canPublish = andSpec(rules.allOf(["adult", "verified"]), notSpec(rules.resolve("banned")));
        assert.equal(canPublish.isSatisfiedBy({ age: 25, verified: true, banned: false }), true);
        assert.equal(canPublish.isSatisfiedBy({ age: 25, verified: true, banned: true }), false);
        const either = orSpec(rules.resolve("adult"), rules.resolve("verified"));
        assert.equal(either.isSatisfiedBy({ age: 15, verified: true, banned: false }), true);
    });

    it("Flyweight: shared frozen instances, LRU eviction, and metrics", () => {
        const evicted: string[] = [];
        const pool = createFlyweightPool(
            (s: { readonly font: string; readonly size: number }) => ({
                label: `${s.font}-${s.size}`,
            }),
            { maxSize: 2, onEvict: (_inst, key) => evicted.push(key) },
        );

        const a1 = pool.get({ font: "Inter", size: 14 });
        const a2 = pool.get({ size: 14, font: "Inter" }); // Different key order -> same canonical key!
        assert.strictEqual(a1, a2);
        assert.equal(Object.isFrozen(a1), true);

        pool.get({ font: "Mono", size: 12 });
        pool.get({ font: "Inter", size: 14 }); // Refresh Inter as MRU
        pool.get({ font: "Serif", size: 16 }); // Evicts Mono (LRU)

        assert.equal(pool.size, 2);
        assert.equal(pool.has({ font: "Mono", size: 12 }), false);
        assert.equal(pool.has({ font: "Inter", size: 14 }), true);
        assert.equal(evicted.length, 1);
        assert.deepEqual(pool.stats, { size: 2, hits: 2, misses: 3, evictions: 1 });
    });

    it("Proxy: lazy proxy, access proxy, caching proxy with TTL & rejection eviction, and ProxyRegistry", async () => {
        let lazyCreated = 0;
        const lazy = createLazyProxy(() => {
            lazyCreated += 1;
            return { value: 42, double() { return this.value * 2; } };
        });
        assert.equal(lazyCreated, 0);
        assert.equal(lazy.double(), 84);
        assert.equal(lazyCreated, 1);

        const audits: string[] = [];
        const secured = createAccessProxy(
            { publicKey: "pk", secret: "shh", count: 1 },
            {
                canRead: (prop) => prop !== "secret",
                canWrite: (prop) => prop === "count",
                onWrite: (prop, val) => audits.push(`${String(prop)}=${String(val)}`),
            },
        );
        assert.equal(secured.publicKey, "pk");
        assert.throws(() => secured.secret, /Read access denied/i);
        secured.count = 5;
        assert.deepEqual(audits, ["count=5"]);
        assert.throws(() => {
            secured.publicKey = "hack";
        }, /Write access denied/i);

        const readOnly = createAccessProxy({ a: 1 }, { readOnly: true });
        assert.throws(() => {
            readOnly.a = 2;
        }, TypeError);

        let calls = 0;
        const repo = {
            async fetch(id: string): Promise<string> {
                calls += 1;
                if (id === "fail") throw new Error("boom");
                return `item:${id}:${calls}`;
            },
        };
        const cached = createCachingProxy(repo, { methods: ["fetch"], ttlMs: 5000 });
        assert.equal(await cached.proxy.fetch("1"), "item:1:1");
        assert.equal(await cached.proxy.fetch("1"), "item:1:1");
        assert.equal(calls, 1);

        // Rejected promises are evicted so retries work
        await assert.rejects(() => cached.proxy.fetch("fail"), /boom/);
        assert.equal(cached.cacheSize, 1);
        cached.invalidate("fetch");
        assert.equal(cached.cacheSize, 0);

        const proxyReg = createProxyRegistry<"readonly" | "audit">();
        const writes: string[] = [];
        proxyReg.register("audit", (t) => createAccessProxy(t, { onRead: (p) => writes.push(String(p)) }));
        proxyReg.register("readonly", (t) => createAccessProxy(t, { readOnly: true }));
        const wrapped = proxyReg.wrap({ x: 10 }, ["audit", "readonly"]);
        assert.equal(wrapped.x, 10);
        assert.deepEqual(writes, ["x"]);
        assert.throws(() => {
            wrapped.x = 20;
        }, TypeError);
    });

    it("Memento: snapshots with Temporal timestamps, undo/redo/restore, branch truncation & MementoRegistry", () => {
        const caretaker = createMementoCaretaker({ text: "v1" }, { maxHistory: 3 });
        caretaker.save({ text: "v2" }, "edit-1");
        caretaker.save({ text: "v3" }, "edit-2");

        assert.equal(caretaker.history.length, 3);
        assert.ok(caretaker.history[0]!.timestamp instanceof Temporal.Instant);
        assert.deepEqual(caretaker.undo(), { text: "v2" });
        assert.deepEqual(caretaker.undo(), { text: "v1" });
        assert.equal(caretaker.canUndo, false);
        assert.deepEqual(caretaker.redo(), { text: "v2" });

        // Saving after undo drops old redo branch
        caretaker.save({ text: "v2b" }, "branch");
        assert.equal(caretaker.canRedo, false);
        assert.deepEqual(caretaker.restore(0), { text: "v1" });

        const reg = createMementoRegistry<{ step: number }>({ maxHistory: 10 });
        const formHistory = reg.getOrCreate("wizard-1", { step: 1 });
        formHistory.save({ step: 2 });
        assert.deepEqual(reg.get("wizard-1")?.current, { step: 2 });
        assert.equal(reg.unregister("wizard-1"), true);
    });

    it("Template Method: fixed lifecycle skeleton, .extend() overrides & TemplateRegistry", async () => {
        const events: string[] = [];
        const base = createTemplateMethod<string, string, string, number>({
            prepare: (raw) => raw.trim(),
            validate: (clean) => {
                if (!clean) throw new Error("empty");
            },
            execute: (clean) => clean.length,
            format: (len, clean) => `${clean}:${len}`,
            onError: (e) => `recovered:${(e as Error).message}`,
            after: () => {
                events.push("after");
            },
        });

        assert.equal(await base.run("  hola  "), "hola:4");
        assert.equal(await base.run("   "), "recovered:empty");
        assert.deepEqual(events, ["after", "after"]);

        const doubled = base.extend({ execute: (clean) => clean.length * 2 });
        const reg = createTemplateRegistry<"base" | "doubled", string, string>({ base });
        reg.register("doubled", doubled);
        assert.equal(await reg.run("doubled", " abc "), "abc:6");
    });

    it("Visitor: exhaustive union visitor, tree visitor & open VisitorRegistry", () => {
        type Expr =
            | { readonly type: "lit"; readonly value: number }
            | { readonly type: "add"; readonly left: Expr; readonly right: Expr }
            | { readonly type: "mul"; readonly left: Expr; readonly right: Expr };

        const describeOne = createVisitor<Expr, string>({
            lit: (n) => String(n.value),
            add: () => "+",
            mul: () => "*",
        });
        assert.equal(describeOne({ type: "lit", value: 7 }), "7");
        assert.equal(
            visitDiscriminated(
                { type: "lit", value: 3 } as Expr,
                { lit: (n) => n.value * 2, add: () => 0, mul: () => 0 },
            ),
            6,
        );

        const evaluate = createTreeVisitor<Expr, number>({
            lit: (n) => n.value,
            add: (n, visit) => visit(n.left) + visit(n.right),
            mul: (n, visit) => visit(n.left) * visit(n.right),
        });
        const expr: Expr = {
            type: "mul",
            left: { type: "add", left: { type: "lit", value: 2 }, right: { type: "lit", value: 3 } },
            right: { type: "lit", value: 4 },
        };
        assert.equal(evaluate(expr), 20);

        const openVisitor = createVisitorRegistry<Expr, string>({
            fallback: (n) => `unknown:${n.type}`,
        });
        openVisitor.register("lit", (n) => `lit(${n.value})`);
        assert.equal(openVisitor.visit({ type: "lit", value: 9 }), "lit(9)");
        assert.equal(openVisitor.visit({ type: "add", left: expr, right: expr }), "unknown:add");
    });

    it("Async Iterator: chunk, map, filter, take, collect, paginateAsync & AsyncIteratorRegistry", async () => {
        async function* numbers(): AsyncGenerator<number> {
            for (let i = 1; i <= 10; i += 1) {
                yield i;
            }
        }

        const batches = await collectAsync(
            chunkAsync(
                takeAsync(
                    mapAsync(
                        filterAsync(numbers(), (n) => n % 2 === 0),
                        (n) => n * 10,
                    ),
                    4,
                ),
                2,
            ),
        );
        assert.deepEqual(batches, [
            [20, 40],
            [60, 80],
        ]);

        const pages: Record<string, { items: string[]; nextCursor?: string }> = {
            start: { items: ["a", "b"], nextCursor: "p2" },
            p2: { items: ["c"] },
        };
        const paged = await collectAsync(
            paginateAsync((cursor) => Promise.resolve(pages[cursor ?? "start"]!)),
        );
        assert.deepEqual(paged, ["a", "b", "c"]);

        const streams = createAsyncIteratorRegistry<"pages", [string?], string>({
            pages: (initial) =>
                paginateAsync((cursor) => Promise.resolve(pages[cursor ?? "start"]!), {
                    initialCursor: initial,
                }),
        });
        assert.deepEqual(await collectAsync(streams.iterate("pages", "p2")), ["c"]);
    });

    it("Existing pattern registries: Factory, Strategy, Chain, Command, Builder, Singleton, Observer, PubSub, FSM, Decorator, Pipeline, Retry, ErrorMapper", async () => {
        // Factory + Strategy unregister & allowOverwrite
        const fac = createFactory<"a", [], number>({ a: () => 1 }, { allowOverwrite: false });
        assert.throws(() => fac.register("a", () => 2), /already registered/i);
        assert.equal(fac.unregister("a"), true);

        const strat = createStrategyRegistry<"s", number, number>({ s: (x) => x + 1 }, { allowOverwrite: false });
        assert.throws(() => strat.register("s", (x) => x), /already registered/i);
        assert.equal(strat.unregister("s"), true);

        // ChainRegistry with priority ordering
        const chainReg = createChainRegistry<number, string>({ fallback: (n) => `fallback:${n}` });
        chainReg.register("low", (n, next) => (n > 10 ? `big:${n}` : next(n)), { priority: 20 });
        chainReg.register("high", (n, next) => (n < 0 ? "neg" : next(n)), { priority: 5 });
        assert.deepEqual(chainReg.keys(), ["high", "low"]);
        assert.equal(await chainReg.execute(-3), "neg");
        assert.equal(await chainReg.execute(5), "fallback:5");

        // CommandRegistry with shared invoker
        let state = 0;
        const invoker = createCommandInvoker();
        const cmdReg = createCommandRegistry<{ add: { payload: number; result: number } }>({ invoker });
        cmdReg.register("add", (delta) => ({
            execute: () => {
                state += delta;
                return state;
            },
            undo: () => {
                state -= delta;
            },
        }));
        assert.equal(await cmdReg.execute("add", 10), 10);
        await invoker.undo();
        assert.equal(state, 0);

        // BuilderRegistry
        const builderReg = createBuilderRegistry<{ http: { host: string; port: number } }>();
        builderReg.register("http", () => createBuilder({ host: "localhost", port: 80 }));
        assert.deepEqual(builderReg.use("http").with("port", 443).build(), { host: "localhost", port: 443 });

        // SingletonRegistry
        let inits = 0;
        const singleReg = createSingletonRegistry<{ db: { id: number } }>();
        singleReg.register("db", () => ({ id: ++inits }));
        assert.equal(singleReg.isInitialized("db"), false);
        assert.strictEqual(singleReg.get("db"), singleReg.get("db"));
        singleReg.reset("db");
        assert.equal(singleReg.isInitialized("db"), false);

        // ObservableRegistry
        const obsReg = createObservableRegistry<{ alerts: string }>();
        const alerts: string[] = [];
        obsReg.subscribe("alerts", (msg) => alerts.push(msg));
        obsReg.next("alerts", "cpu-high");
        assert.deepEqual(alerts, ["cpu-high"]);
        obsReg.clear();

        // EventBusRegistry
        const busReg = createEventBusRegistry<{ auth: { login: { userId: string } } }>();
        const logins: string[] = [];
        busReg.get("auth").on("login", ({ userId }) => {
            logins.push(userId);
        });
        await busReg.get("auth").emitAsync("login", { userId: "u-1" });
        assert.deepEqual(logins, ["u-1"]);

        // StateMachineRegistry
        const fsmReg = createStateMachineRegistry<{
            job: { state: "queued" | "done"; event: "FINISH"; context: { id: string } };
        }>();
        fsmReg.register("job", {
            initial: "queued",
            context: { id: "default" },
            transitions: { queued: { FINISH: "done" }, done: {} },
        });
        const job1 = fsmReg.create("job", { context: { id: "j-1" } });
        job1.send("FINISH");
        assert.equal(job1.state, "done");
        assert.equal(job1.context.id, "j-1");

        // DecoratorRegistry
        const decReg = createDecoratorRegistry<"memo" | "trace">();
        const decTrace: string[] = [];
        decReg.register("memo", withMemoize());
        decReg.register("trace", withBeforeAfter({ before: () => decTrace.push("run") }));
        let fnRuns = 0;
        const decorated = decReg.apply(
            (n: number) => {
                fnRuns += 1;
                return n * 2;
            },
            ["memo", "trace"],
        );
        assert.equal(decorated(4), 8);
        assert.equal(decorated(4), 8);
        assert.equal(fnRuns, 1);
        assert.deepEqual(decTrace, ["run", "run"]);

        // PipelineRegistry
        const pipeReg = createPipelineRegistry<{ normalize: { input: string; output: string } }>();
        pipeReg.register(
            "normalize",
            createPipeline<string>()
                .pipe((s) => s.trim())
                .pipe((s) => s.toLowerCase()),
        );
        assert.equal(await pipeReg.execute("normalize", "  HELLO  "), "hello");

        // RetryPolicyRegistry
        const retryReg = createRetryPolicyRegistry<"fast">({
            fast: { maxRetries: 2, baseDelayMs: 1, jitter: false },
        });
        let tries = 0;
        const out = await retryReg.run("fast", () => {
            tries += 1;
            if (tries < 2) throw new Error("retry-me");
            return "ok";
        });
        assert.equal(out, "ok");

        // ErrorMapperRegistry
        const errReg = createErrorMapperRegistry<"http", { code: string; detail: string }>({
            http: (e) => ({ code: "HTTP_ERR", detail: e instanceof Error ? e.message : String(e) }),
        });
        const mapped = errReg.tryCatch("http", () => {
            throw new Error("timeout");
        });
        assert.deepEqual(mapped, { ok: false, error: { code: "HTTP_ERR", detail: "timeout" } });
    });
});
