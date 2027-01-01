# Design Patterns (`@co-company/utils/patterns`)

> **Language:** **English** | [Español](./README.es.md) · [Package README](../../README.md)

Complete catalog of **24 functional, strictly-typed, tree-shakeable design patterns** for TypeScript (`Node.js >= 26`, TC39 `Temporal` API, zero runtime dependencies).

Every pattern supports **both**:
1. **Standalone usage** (pure local instance with zero boilerplate).
2. **Cross-file registration & lookup** through its own typed registry (`create*Registry`), a decoupled **`Mediator`** (`createMediator`), or the universal **`PatternRegistry`** (`createRegistry` + `createToken<T>()`).

---

## Using Patterns Across Multiple Files

Choose the coordination mechanism that best fits your module boundaries:

| Approach | When to use | Primary API |
| :--- | :--- | :--- |
| **Per-pattern Registry** | Multiple files register items of the same pattern (strategies, factories, handlers, retry policies, templates, commands, visitors, FSM blueprints). | `createStrategyRegistry`, `createFactory`, `createChainRegistry`, `createCommandRegistry`, `createStateMachineRegistry`, etc. |
| **Mediator** | Completely decoupled request/response (1-to-1) and domain events (1-to-N) between feature files, with optional middleware. | `createMediator` |
| **Universal Typed Registry** | Share any pattern instance (or lazy/transient factory) across files via strongly-typed tokens, with `createScope()` for SSR / per-request isolation. | `createRegistry`, `createToken` |

### Quick Multi-File Blueprint

```ts
// 1. src/patterns/app-registry.ts
import { createMediator, createRegistry, createToken, createStrategyRegistry } from "@co-company/utils/patterns";

export interface AppRequests {
    "pricing.calculate": { request: { tier: "std" | "vip"; amount: number }; response: number };
}
export interface AppEvents {
    "pricing.quoted": { tier: string; total: number };
}

export const PRICING_STRATEGIES = createToken<ReturnType<typeof createStrategyRegistry<"std" | "vip", number, number>>>("pricing-strategies");
export const appRegistry = createRegistry({ allowOverwrite: false });
export const appMediator = createMediator<AppRequests, AppEvents>();
```

```ts
// 2. src/features/pricing/register.ts
import { createStrategyRegistry } from "@co-company/utils/patterns";
import { appMediator, appRegistry, PRICING_STRATEGIES } from "../../patterns/app-registry.js";

const pricing = createStrategyRegistry<"std" | "vip", number, number>(
    { std: (n) => n, vip: (n) => n * 0.8 },
    { allowOverwrite: false },
);

appRegistry.register(PRICING_STRATEGIES, pricing);
appMediator.register("pricing.calculate", async ({ tier, amount }) => {
    const total = appRegistry.resolve(PRICING_STRATEGIES).execute(tier, amount);
    await appMediator.publish("pricing.quoted", { tier, total });
    return total;
});
```

```ts
// 3. src/features/checkout/checkout.service.ts
import { appMediator } from "../../patterns/app-registry.js";

export async function quoteOrder(tier: "std" | "vip", amount: number): Promise<number> {
    return appMediator.send("pricing.calculate", { tier, amount });
}
```

---

## Complete Catalog (24 Modules)

### Cross-File Coordination & Registry (2)

| Pattern | Source | Primary API | Registry API | Detailed Guide |
| :--- | :--- | :--- | :--- | :--- |
| **Pattern Registry** | `registry.ts` | `createToken`, `createRegistry` | Built-in (`createScope`, `register`, `registerFactory`, `resolve`) | [registry.md](../../docs/patterns/registry.md) |
| **Mediator** | `mediator.ts` | `createMediator` | Built-in (`register`, `send`, `use`, `on`, `publish`) | [mediator.md](../../docs/patterns/mediator.md) |

### Creational GoF Patterns (5)

| Pattern | Source | Primary API | Cross-File Registry API | Detailed Guide |
| :--- | :--- | :--- | :--- | :--- |
| **Factory Method** | `factory.ts` | `createFactory` | `FactoryRegistry` (`register`, `unregister`, `allowOverwrite`, `clear`) | [factory.md](../../docs/patterns/factory.md) |
| **Abstract Factory** | `abstract-factory.ts` | `createAbstractFactory` | `AbstractFactoryRegistry` (`registerFamily`, `create`, `unregisterFamily`) | [abstract-factory.md](../../docs/patterns/abstract-factory.md) |
| **Builder** | `builder.ts` | `createBuilder` | `createBuilderRegistry` (`register`, `use`, `unregister`) | [builder.md](../../docs/patterns/builder.md) |
| **Prototype** | `prototype.ts` | `createPrototypeRegistry` | `PrototypeRegistry` (`register`, `clone`, `peek`, `unregister`) | [prototype.md](../../docs/patterns/prototype.md) |
| **Singleton** | `singleton.ts` | `createSingleton` | `createSingletonRegistry` (`register`, `get`, `peek`, `reset`) | [singleton.md](../../docs/patterns/singleton.md) |

### Structural GoF Patterns (4)

| Pattern | Source | Primary API | Cross-File Registry API | Detailed Guide |
| :--- | :--- | :--- | :--- | :--- |
| **Composite** | `composite.ts` | `createTreeNode`, `walkTree`, `mapTree`, `filterTree`, `findTreeNode`, `reduceTree`, `flattenTree`, `spec`, `andSpec`, `orSpec`, `notSpec` | `createSpecificationRegistry` (`register`, `allOf`, `anyOf`, `evaluate`) | [composite.md](../../docs/patterns/composite.md) |
| **Decorator** | `decorator.ts` | `decorate`, `withBeforeAfter`, `withMemoize`, `withTiming` + Stage 3 types | `createDecoratorRegistry` (`register`, `apply`, `resolve`) | [decorator.md](../../docs/patterns/decorator.md) |
| **Flyweight** | `flyweight.ts` | `createFlyweightPool` | `FlyweightPool` (`get`, `has`, `delete`, `maxSize` LRU, `stats`) | [flyweight.md](../../docs/patterns/flyweight.md) |
| **Proxy** | `proxy.ts` | `createLazyProxy`, `createAccessProxy`, `createCachingProxy` | `createProxyRegistry` (`register`, `wrap`) | [proxy.md](../../docs/patterns/proxy.md) |

### Behavioral GoF Patterns (10)

| Pattern | Source | Primary API | Cross-File Registry API | Detailed Guide |
| :--- | :--- | :--- | :--- | :--- |
| **Chain of Responsibility** | `chain-of-responsibility.ts` | `createChain` | `createChainRegistry` (`register` with `priority`, `execute`) | [chain-of-responsibility.md](../../docs/patterns/chain-of-responsibility.md) |
| **Command** | `command.ts` | `createCommandInvoker` | `createCommandRegistry` (`register`, `create`, `execute`) | [command.md](../../docs/patterns/command.md) |
| **Async Iterator** | `iterator.ts` | `chunkAsync`, `mapAsync`, `filterAsync`, `takeAsync`, `collectAsync`, `paginateAsync` | `createAsyncIteratorRegistry` (`register`, `iterate`) | [iterator.md](../../docs/patterns/iterator.md) |
| **Memento** | `memento.ts` | `createMementoCaretaker` | `createMementoRegistry` (`getOrCreate`, `get`, `unregister`) | [memento.md](../../docs/patterns/memento.md) |
| **Observer** | `observer.ts` | `createObservable` | `createObservableRegistry` (`register`, `get`, `subscribe`, `next`) | [observer.md](../../docs/patterns/observer.md) |
| **Pub/Sub** | `pubsub.ts` | `createEventEmitter`, `BaseEvent`, `InMemoryEventBus` | `createEventBusRegistry` (`register`, `get`, `unregister`) | [pubsub.md](../../docs/patterns/pubsub.md) |
| **State Machine** | `state-machine.ts` | `createStateMachine` | `createStateMachineRegistry` (`register`, `create`) | [state-machine.md](../../docs/patterns/state-machine.md) |
| **Strategy** | `strategy.ts` | `createStrategyRegistry` | `StrategyRegistry` (`register`, `execute`, `unregister`, `fallback`) | [strategy.md](../../docs/patterns/strategy.md) |
| **Template Method** | `template-method.ts` | `createTemplateMethod` | `createTemplateRegistry` (`register`, `run`, `resolve`) | [template-method.md](../../docs/patterns/template-method.md) |
| **Visitor** | `visitor.ts` | `createVisitor`, `visitDiscriminated`, `createTreeVisitor` | `createVisitorRegistry` (`register`, `visit`, `fallback`) | [visitor.md](../../docs/patterns/visitor.md) |

### Functional Flow & Resilience Patterns (3)

| Pattern | Source | Primary API | Cross-File Registry API | Detailed Guide |
| :--- | :--- | :--- | :--- | :--- |
| **Result** | `result.ts` | `ok`, `err`, `Ok`, `Err`, `map`, `flatMap`, `mapErr`, `match`, `tryCatch`, `fromPromise`, `all` | `createErrorMapperRegistry` (`register`, `map`, `tryCatch`, `fromPromise`) | [result.md](../../docs/patterns/result.md) |
| **Pipeline & Middleware** | `pipeline.ts` | `Pipeline`, `createPipeline`, `ResultPipeline`, `createResultPipeline`, `executeObservablePipeline`, `runParallel`, `compose` | `createPipelineRegistry` (`register`, `get`, `execute`) | [pipeline.md](../../docs/patterns/pipeline.md) |
| **Retry** | `retry.ts` | `retry`, `retryResult` | `createRetryPolicyRegistry` (`register`, `get`, `run`, `runResult`) | [retry.md](../../docs/patterns/retry.md) |
