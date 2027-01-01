# Patrones de Diseño (`@co-company/utils/patterns`)

> **Idioma:** [English](./README.md) | **Español** · [README del paquete](../../README.es.md)

Catálogo completo de **24 patrones de diseño funcionales**, estrictamente tipados y compatibles con *tree-shaking* para TypeScript (`Node.js >= 26`, TC39 `Temporal` API y cero dependencias de runtime).

Todos los patrones soportan **ambos modos de uso**:
1. **Uso directo/local** (instancia aislada sin boilerplate).
2. **Registro y acceso entre múltiples archivos** mediante su propio registro tipado (`create*Registry`), el **Mediator** (`createMediator`) o el registro universal **`PatternRegistry`** (`createRegistry` + `createToken<T>()`).

---

## Cómo registrar y acceder a patrones entre archivos

Elige el mecanismo de coordinación según el acoplamiento deseado:

| Enfoque | Cuándo usarlo | API principal |
| :--- | :--- | :--- |
| **Registro propio del patrón** | Varios archivos registran elementos del mismo patrón (estrategias, fábricas, handlers, políticas de retry, plantillas, comandos, visitors, planos FSM). | `createStrategyRegistry`, `createFactory`, `createChainRegistry`, `createCommandRegistry`, `createStateMachineRegistry`, etc. |
| **Mediator** | Comunicación completamente desacoplada petición/respuesta (1-a-1) y eventos de dominio (1-a-N) entre módulos, con middlewares opcionales. | `createMediator` |
| **Registro universal tipado** | Compartir cualquier instancia de patrón (o fábrica perezosa/transitoria) entre archivos mediante tokens tipados, con `createScope()` para aislamiento SSR / por petición. | `createRegistry`, `createToken` |

### Arquitectura rápida multi-archivo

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

## Catálogo completo (24 módulos)

### Coordinación y Registro Multi-Archivo (2)

| Patrón | Archivo | API principal | API de registro | Guía detallada |
| :--- | :--- | :--- | :--- | :--- |
| **Pattern Registry** | `registry.ts` | `createToken`, `createRegistry` | Integrado (`createScope`, `register`, `registerFactory`, `resolve`) | [registry.es.md](../../docs/patterns/registry.es.md) |
| **Mediator** | `mediator.ts` | `createMediator` | Integrado (`register`, `send`, `use`, `on`, `publish`) | [mediator.es.md](../../docs/patterns/mediator.es.md) |

### Patrones Creacionales GoF (5)

| Patrón | Archivo | API principal | API de registro multi-archivo | Guía detallada |
| :--- | :--- | :--- | :--- | :--- |
| **Factory Method** | `factory.ts` | `createFactory` | `FactoryRegistry` (`register`, `unregister`, `allowOverwrite`, `clear`) | [factory.es.md](../../docs/patterns/factory.es.md) |
| **Abstract Factory** | `abstract-factory.ts` | `createAbstractFactory` | `AbstractFactoryRegistry` (`registerFamily`, `create`, `unregisterFamily`) | [abstract-factory.es.md](../../docs/patterns/abstract-factory.es.md) |
| **Builder** | `builder.ts` | `createBuilder` | `createBuilderRegistry` (`register`, `use`, `unregister`) | [builder.es.md](../../docs/patterns/builder.es.md) |
| **Prototype** | `prototype.ts` | `createPrototypeRegistry` | `PrototypeRegistry` (`register`, `clone`, `peek`, `unregister`) | [prototype.es.md](../../docs/patterns/prototype.es.md) |
| **Singleton** | `singleton.ts` | `createSingleton` | `createSingletonRegistry` (`register`, `get`, `peek`, `reset`) | [singleton.es.md](../../docs/patterns/singleton.es.md) |

### Patrones Estructurales GoF (4)

| Patrón | Archivo | API principal | API de registro multi-archivo | Guía detallada |
| :--- | :--- | :--- | :--- | :--- |
| **Composite** | `composite.ts` | `createTreeNode`, `walkTree`, `mapTree`, `filterTree`, `findTreeNode`, `reduceTree`, `flattenTree`, `spec`, `andSpec`, `orSpec`, `notSpec` | `createSpecificationRegistry` (`register`, `allOf`, `anyOf`, `evaluate`) | [composite.es.md](../../docs/patterns/composite.es.md) |
| **Decorator** | `decorator.ts` | `decorate`, `withBeforeAfter`, `withMemoize`, `withTiming` + tipos Stage 3 | `createDecoratorRegistry` (`register`, `apply`, `resolve`) | [decorator.es.md](../../docs/patterns/decorator.es.md) |
| **Flyweight** | `flyweight.ts` | `createFlyweightPool` | `FlyweightPool` (`get`, `has`, `delete`, `maxSize` LRU, `stats`) | [flyweight.es.md](../../docs/patterns/flyweight.es.md) |
| **Proxy** | `proxy.ts` | `createLazyProxy`, `createAccessProxy`, `createCachingProxy` | `createProxyRegistry` (`register`, `wrap`) | [proxy.es.md](../../docs/patterns/proxy.es.md) |

### Patrones de Comportamiento GoF (10)

| Patrón | Archivo | API principal | API de registro multi-archivo | Guía detallada |
| :--- | :--- | :--- | :--- | :--- |
| **Chain of Responsibility** | `chain-of-responsibility.ts` | `createChain` | `createChainRegistry` (`register` con `priority`, `execute`) | [chain-of-responsibility.es.md](../../docs/patterns/chain-of-responsibility.es.md) |
| **Command** | `command.ts` | `createCommandInvoker` | `createCommandRegistry` (`register`, `create`, `execute`) | [command.es.md](../../docs/patterns/command.es.md) |
| **Async Iterator** | `iterator.ts` | `chunkAsync`, `mapAsync`, `filterAsync`, `takeAsync`, `collectAsync`, `paginateAsync` | `createAsyncIteratorRegistry` (`register`, `iterate`) | [iterator.es.md](../../docs/patterns/iterator.es.md) |
| **Memento** | `memento.ts` | `createMementoCaretaker` | `createMementoRegistry` (`getOrCreate`, `get`, `unregister`) | [memento.es.md](../../docs/patterns/memento.es.md) |
| **Observer** | `observer.ts` | `createObservable` | `createObservableRegistry` (`register`, `get`, `subscribe`, `next`) | [observer.es.md](../../docs/patterns/observer.es.md) |
| **Pub/Sub** | `pubsub.ts` | `createEventEmitter`, `BaseEvent`, `InMemoryEventBus` | `createEventBusRegistry` (`register`, `get`, `unregister`) | [pubsub.es.md](../../docs/patterns/pubsub.es.md) |
| **State Machine** | `state-machine.ts` | `createStateMachine` | `createStateMachineRegistry` (`register`, `create`) | [state-machine.es.md](../../docs/patterns/state-machine.es.md) |
| **Strategy** | `strategy.ts` | `createStrategyRegistry` | `StrategyRegistry` (`register`, `execute`, `unregister`, `fallback`) | [strategy.es.md](../../docs/patterns/strategy.es.md) |
| **Template Method** | `template-method.ts` | `createTemplateMethod` | `createTemplateRegistry` (`register`, `run`, `resolve`) | [template-method.es.md](../../docs/patterns/template-method.es.md) |
| **Visitor** | `visitor.ts` | `createVisitor`, `visitDiscriminated`, `createTreeVisitor` | `createVisitorRegistry` (`register`, `visit`, `fallback`) | [visitor.es.md](../../docs/patterns/visitor.es.md) |

### Patrones Funcionales de Flujo y Resiliencia (3)

| Patrón | Archivo | API principal | API de registro multi-archivo | Guía detallada |
| :--- | :--- | :--- | :--- | :--- |
| **Result** | `result.ts` | `ok`, `err`, `Ok`, `Err`, `map`, `flatMap`, `mapErr`, `match`, `tryCatch`, `fromPromise`, `all` | `createErrorMapperRegistry` (`register`, `map`, `tryCatch`, `fromPromise`) | [result.es.md](../../docs/patterns/result.es.md) |
| **Pipeline y Middleware** | `pipeline.ts` | `Pipeline`, `createPipeline`, `ResultPipeline`, `createResultPipeline`, `executeObservablePipeline`, `runParallel`, `compose` | `createPipelineRegistry` (`register`, `get`, `execute`) | [pipeline.es.md](../../docs/patterns/pipeline.es.md) |
| **Retry** | `retry.ts` | `retry`, `retryResult` | `createRetryPolicyRegistry` (`register`, `get`, `run`, `runResult`) | [retry.es.md](../../docs/patterns/retry.es.md) |
