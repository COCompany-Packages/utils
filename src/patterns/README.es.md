# Patrones de Diseño (`@co-company/utils/patterns`)

> **Idioma:** [English](./README.md) | **Español**

Patrones de diseño funcionales, estrictamente tipados y compatibles con *tree-shaking* para TypeScript (`Node.js >= 26`, TC39 `Temporal` API).

```ts
import {
  ok, err, map, flatMap, match, fromPromise, all,
  createPipeline, createObservable, createEventEmitter,
  createStrategyRegistry, createFactory, createBuilder,
  createSingleton, createCommandInvoker, createStateMachine,
  createChain, decorate, retry,
} from '@co-company/utils/patterns';
```

## 1. Result (`Ok` / `Err`)
```ts
const parsed = flatMap(ok(21), (n) => (n > 0 ? ok(n * 2) : err('negative')));
const label = match(parsed, { ok: (v) => `Valor=${v}`, err: (e) => `Error=${e}` });
const combined = all([ok(1), ok('a')] as const);
const safeAsync = await fromPromise(fetch('/api/health'));
```

## 2. Pipeline y Middleware
```ts
const total = await createPipeline<number>()
  .pipe((n) => n + 10)
  .pipe(async (n) => n * 2)
  .execute(5); // 30
```

## 3. Observer
```ts
const stream = createObservable<number>();
const doubled = stream.filter((n) => n > 0).map((n) => n * 2);
const off = doubled.subscribe((v) => values.push(v));
stream.next(4);
off();
```

## 4. Pub/Sub (`createEventEmitter` e `InMemoryEventBus`)
```ts
const bus = createEventEmitter<{ 'user.created': { id: string } }>();
bus.on('user.created', ({ id }) => audit.push(id));
await bus.emitAsync('user.created', { id: 'u_1' });
```

## 5. Strategy
```ts
const discount = createStrategyRegistry<'vip' | 'regular', number, number>({
  vip: (price) => price * 0.8,
  regular: (price) => price,
});
discount.execute('vip', 100); // 80
```

## 6. Factory
```ts
const clients = createFactory<'rest' | 'mock', [string], { baseUrl: string }>({
  rest: (baseUrl) => ({ baseUrl }),
  mock: (baseUrl) => ({ baseUrl: `${baseUrl}/mock` }),
});
const client = clients.create('rest', 'https://api.example.org');
```

## 7. Builder
```ts
const config = createBuilder({ host: 'localhost', port: 3000, tls: false })
  .with('port', 8080)
  .when(true, (b) => b.with('tls', true))
  .build();
```

## 8. Singleton seguro
```ts
const cache = createSingleton(() => new Map<string, string>());
cache.get().set('k', 'v');
cache.reset(); // Limpieza segura entre pruebas
```

## 9. Command (con Undo/Redo)
```ts
let count = 0;
const invoker = createCommandInvoker();
await invoker.execute({ execute: () => (count += 1), undo: () => (count -= 1) });
await invoker.undo();
await invoker.redo();
```

## 10. State Machine
```ts
const fsm = createStateMachine({
  initial: 'idle',
  transitions: {
    idle: { START: 'running' },
    running: { FINISH: 'done', FAIL: 'error' },
    done: {},
    error: { RETRY: 'running' },
  },
});
fsm.send('START'); // { changed: true, state: 'running', ... }
```

## 11. Chain of Responsibility
```ts
const handle = createChain<number, string>([
  (n, next) => (n < 0 ? 'negative' : next(n)),
  (n) => `positive:${n}`,
]);
await handle(-5); // 'negative'
```

## 12. Decorator
```ts
const compute = decorate((n: number) => n * 2, withMemoize());
compute(21); // 42 (cacheado en la segunda llamada)
```

## 13. Retry
```ts
const data = await retry(() => fetchUpstream(), {
  maxRetries: 3,
  baseDelayMs: 100,
  jitter: true,
});
```
