# `@co-company/utils`

> **Idioma:** [English](./README.md) | **Español**

Librería centralizada de utilidades TypeScript para **C. O. Company**, sin dependencias de runtime y **100 % nativa en TC39 Temporal API**, con **24 Patrones de Diseño y Registros Multi-Archivo** funcionales y *tree-shakeables* (`@co-company/utils/patterns`), utilidades temporales, errores estructurados, paginación por cursor y offset, parsers de documentos (DOCX/XLSX/CSV), criptografía/JWT/almacenamiento para Node.js, webhooks HMAC y verificación OIDC JWKS.

- **Cero dependencias de runtime** y salida dual **ESM + CJS** con declaraciones `.d.ts`.
- **100 % TC39 `Temporal` API** (cero usos de `Date` legado).
- **Requisito de entorno:** `Node.js >= 26.0.0`.
- Compatibilidad opcional declarada con `@co-company/logger: "latest"`, `@angular/core: ">=22.0.0 <24.0.0"` y `@nestjs/common`.

---

## Instalación

```bash
npm install @co-company/utils
```

---

## Puntos de entrada (Subpath Exports)

| Subruta | Contenido |
| --- | --- |
| `@co-company/utils` | Punto de entrada isomórfico (seguro en navegador, SSR y Node.js — excluye módulos `node:*`) |
| `@co-company/utils/patterns` | 24 patrones de diseño funcionales con registros multi-archivo: `Registry`, `Mediator`, `Factory`, `Abstract Factory`, `Builder`, `Prototype`, `Singleton`, `Composite`, `Decorator`, `Flyweight`, `Proxy`, `Chain of Responsibility`, `Command`, `Async Iterator`, `Memento`, `Observer`, `Pub/Sub`, `State Machine`, `Strategy`, `Template Method`, `Visitor`, `Result`, `Pipeline` y `Retry` |
| `@co-company/utils/temporal` | Conversiones TC39 `Temporal`, aritmética, duraciones de calendario con DST, comparaciones y formateo |
| `@co-company/utils/errors` | `AppError`, `BaseErrorCode`, `isAppError` |
| `@co-company/utils/string` | `slugify`, `capitalize`, `toTitleCase`, `escapeHtml`, `isUuid`, `generateUuid`, `safeDecodeURIComponent` |
| `@co-company/utils/number` | `clamp`, `formatBytes`, `formatCentsAmount`, `formatTransferGb`, `formatNumberCount`, `parsePositiveInt` |
| `@co-company/utils/object` | `isPlainObject`, `asRecord`, `parseJsonRecord`, `stableSerialize` |
| `@co-company/utils/color` | `sanitizeHexColor`, `getAccessibleOnColor`, `sanitizeHttpUrl` |
| `@co-company/utils/pagination` | Paginación por página (`parsePaginationQuery`, `buildPaginationMeta`, `paginateArray`, `matchesSearch`) y por cursor (`encodeCursor`, `decodeCursor`, `paginateWithCursor`) |
| `@co-company/utils/http` | `extractBearerToken`, `parseBasicAuth`, `extractClientIp`, `isLoopbackIp`, `parseSafeQueryParams`, `fetchWithRetry` |
| `@co-company/utils/env` | `parsePort`, `parseBoolean`, `parseIntEnv`, `parseEnumEnv`, `parseCsvSet`, `toOrigin`, `isLocalOrExampleHost`, `deriveAllowedOrigins`, `createConfigStore` |
| `@co-company/utils/polling` | `AdaptivePoller` (sondeo adaptativo con backoff/reset y soporte de cancelación) |
| `@co-company/utils/documents` | Parsers sin dependencias: `parseDocxArrayBuffer`, `parseXlsxArrayBuffer`, `parseCsvText`, `extractZipEntries`, `detectDocumentPreviewKind` |
| `@co-company/utils/browser` | `downloadBlob`, `openBlobDocument` |
| `@co-company/utils/stores` | `InMemoryCacheClient`, `InMemoryRateLimitStore`, `InMemoryIdempotencyStore` |
| `@co-company/utils/node` | Seguridad y FS para Node.js: `hashPassword`/`verifyPassword` (scrypt), `encryptAesGcm`/`decryptAesGcm`, `signJwtHs256`/`verifyJwtHs256`, `timingSafeStringEqual`, `resolveSafeSubpath`, `detectFileMimeByMagicBytes`, `LocalFileStorage`, `InMemoryFileStorage`, `sanitizeIpAddress` |
| `@co-company/utils/webhooks` | Firma y verificación HMAC-SHA256 de webhooks (`signWebhookPayload`, `verifyWebhookSignature`) |
| `@co-company/utils/oidc` | Verificación asimétrica OIDC / JWKS (`JwksIdTokenVerifier`) |
| `@co-company/utils/nestjs` | Integración opcional con NestJS (`mapAppErrorToNestResponse`, `PaginationQueryPipe`) |
| `@co-company/utils/types` | Contratos compartidos (`IFileStorage`, `CacheClient`, `IRateLimitStore`, `IIdempotencyStore`, `IDatabaseClient`, `IUnitOfWork`, `IEmailService`) |

---

## 1. Patrones de Diseño y Registros Multi-Archivo (`@co-company/utils/patterns`)

Los **24** patrones priorizan funciones puras, genéricos estrictos de TypeScript y *tree-shaking* — y cada patrón soporta tanto uso independiente como **registro y acceso entre archivos** mediante su registro propio (`create*Registry`), `createMediator` o el contenedor universal `createRegistry` + `createToken`.

Consulta el índice completo en [src/patterns/README.es.md](./src/patterns/README.es.md) y la guía detallada de cada patrón en [`docs/patterns/`](./docs/patterns/registry.es.md):

| Categoría | Patrones y guías detalladas |
| --- | --- |
| **Coordinación** | [Registry](./docs/patterns/registry.es.md) · [Mediator](./docs/patterns/mediator.es.md) |
| **Creacionales** | [Factory](./docs/patterns/factory.es.md) · [Abstract Factory](./docs/patterns/abstract-factory.es.md) · [Builder](./docs/patterns/builder.es.md) · [Prototype](./docs/patterns/prototype.es.md) · [Singleton](./docs/patterns/singleton.es.md) |
| **Estructurales** | [Composite](./docs/patterns/composite.es.md) · [Decorator](./docs/patterns/decorator.es.md) · [Flyweight](./docs/patterns/flyweight.es.md) · [Proxy](./docs/patterns/proxy.es.md) |
| **Comportamiento** | [Chain of Responsibility](./docs/patterns/chain-of-responsibility.es.md) · [Command](./docs/patterns/command.es.md) · [Async Iterator](./docs/patterns/iterator.es.md) · [Memento](./docs/patterns/memento.es.md) · [Observer](./docs/patterns/observer.es.md) · [Pub/Sub](./docs/patterns/pubsub.es.md) · [State Machine](./docs/patterns/state-machine.es.md) · [Strategy](./docs/patterns/strategy.es.md) · [Template Method](./docs/patterns/template-method.es.md) · [Visitor](./docs/patterns/visitor.es.md) |
| **Flujo y Resiliencia** | [Result](./docs/patterns/result.es.md) · [Pipeline](./docs/patterns/pipeline.es.md) · [Retry](./docs/patterns/retry.es.md) |

### Registro Multi-Archivo y Mediator (`createRegistry`, `createToken`, `createMediator`)
```ts
import { createMediator, createRegistry, createToken } from '@co-company/utils/patterns';

// Tokens y mediador compartidos (ej. src/app-registry.ts)
export const TAX_RATE = createToken<number>('tax-rate');
export const registry = createRegistry({ allowOverwrite: false });

interface Requests {
  'invoice.total': { request: { subtotal: number }; response: number };
}
interface Events {
  'invoice.calculated': { total: number };
}
export const mediator = createMediator<Requests, Events>();

// Archivo A: registrar una vez
registry.register(TAX_RATE, 0.19);
mediator.register('invoice.total', async ({ subtotal }) => {
  const total = subtotal * (1 + registry.resolve(TAX_RATE));
  await mediator.publish('invoice.calculated', { total });
  return total;
});

// Archivo B: consumir sin importar al Archivo A
const total = await mediator.send('invoice.total', { subtotal: 100 }); // 119
```

### Result (`Ok` / `Err`, `map`, `flatMap`, `match`, `fromPromise`, `all`, `createErrorMapperRegistry`)
```ts
import { ok, err, map, flatMap, match, fromPromise, all } from '@co-company/utils/patterns';

const parsed = flatMap(ok(21), (n) => (n > 0 ? ok(n * 2) : err('NEGATIVE')));
const doubled = map(parsed, (n) => n + 8);
const text = match(doubled, {
  ok: (value) => `Total: ${value}`, // "Total: 50"
  err: (code) => `Error: ${code}`,
});

const combined = all([ok(1), ok('listo')] as const); // Ok<[number, string]>
const safeFetch = await fromPromise(fetch('https://api.example.com/health'));
```

### Pipeline y Pipeline observable (`createPipeline`, `executeObservablePipeline`, `ResultPipeline`, `createPipelineRegistry`)
```ts
import { createPipeline, executeObservablePipeline } from '@co-company/utils/patterns';

// Pipeline secuencial funcional:
const result = await createPipeline<number>()
  .pipe((n) => n + 10)
  .pipe(async (n) => n * 2)
  .execute(5); // 30

// Pipeline observable en tiempo real (usado por `<co-pipeline>` en Angular):
const run = await executeObservablePipeline(
  [
    { id: 'validate', label: 'Validar', run: (n) => (n as number) + 1 },
    { id: 'save', label: 'Guardar', run: (n) => (n as number) * 10 },
  ],
  4,
  { hooks: { onStepUpdate: (snapshot) => { /* pending -> running -> completed | error | skipped */ } } },
);
```

### Observer y Pub/Sub tipado (`createObservable`, `createEventEmitter`, `createObservableRegistry`, `createEventBusRegistry`)
```ts
import { createObservable, createEventEmitter } from '@co-company/utils/patterns';

const stream = createObservable<number>();
const stop = stream.filter((n) => n > 0).map((n) => n * 2).subscribe((v) => { /* 8 */ });
stream.next(4);
stop();

interface AppEvents {
  'user:created': { id: string; email: string };
  'invoice:paid': { invoiceId: string; total: number };
}
const bus = createEventEmitter<AppEvents>();
const off = bus.on('user:created', (e) => { /* payload tipado */ });
bus.emit('user:created', { id: 'u1', email: 'ana@example.com' });
off();
```

### Creacionales: Strategy, Factory, Abstract Factory, Builder, Prototype y Singleton seguro
```ts
import {
  createStrategyRegistry,
  createFactory,
  createAbstractFactory,
  createBuilder,
  createPrototypeRegistry,
  createSingleton,
} from '@co-company/utils/patterns';

// Strategy
const pricing = createStrategyRegistry<'standard' | 'vip', number, number>({
  standard: (amount) => amount,
  vip: (amount) => amount * 0.8,
});
const finalPrice = pricing.execute('vip', 100); // 80

// Factory
const parserFactory = createFactory<'json' | 'text', [string], unknown>({
  json: (raw) => JSON.parse(raw),
  text: (raw) => raw.trim(),
});
const parsedObj = parserFactory.create('json', '{"ok":true}');

// Abstract Factory
const cloud = createAbstractFactory<'aws' | 'local', { storage: (b: string) => string }>({
  aws: { storage: (b) => `s3://${b}` },
  local: { storage: (b) => `file://${b}` },
});
const bucketUri = cloud.create('aws', 'storage', 'uploads'); // "s3://uploads"

// Builder (inmutable) y Prototype
const query = createBuilder({ table: 'users', limit: 20 }).with('limit', 50).build();
const roles = createPrototypeRegistry({ admin: { name: 'Admin', perms: ['read', 'write'] } });
const customAdmin = roles.clone('admin', { name: 'Owner' });

// Singleton seguro (perezoso y reiniciable en tests)
const dbPool = createSingleton(() => ({ connectedAt: Temporal.Now.instant() }));
const instance = dbPool.get();
```

### Estructurales y Comportamiento: Composite, Flyweight, Proxy, Command, Memento, FSM, Chain, Decorator, Template Method, Visitor, Async Iterator y Retry
```ts
import {
  createCommandInvoker,
  createMementoCaretaker,
  createStateMachine,
  createChainRegistry,
  createFlyweightPool,
  createLazyProxy,
  createTemplateMethod,
  createVisitor,
  decorate,
  withMemoize,
  retry,
} from '@co-company/utils/patterns';

// Command con Undo/Redo y Memento
let count = 0;
const invoker = createCommandInvoker();
await invoker.execute({ execute: () => { count += 1; }, undo: () => { count -= 1; } });
await invoker.undo(); // count === 0

const drafts = createMementoCaretaker({ title: 'v1' });
drafts.save({ title: 'v2' });
drafts.undo(); // { title: 'v1' }

// Máquina de estados finitos
const orderSm = createStateMachine<'draft' | 'paid' | 'shipped', 'pay' | 'ship'>({
  initial: 'draft',
  transitions: { draft: { pay: 'paid' }, paid: { ship: 'shipped' }, shipped: {} },
});
orderSm.send('pay'); // { changed: true, state: 'paid', ... }

// Chain of Responsibility con registro y prioridades
const authChain = createChainRegistry<string, string>({ fallback: () => 'anonymous' });
authChain.register('bearer', (req, next) => (req.startsWith('Bearer ') ? req.slice(7) : next(req)), { priority: 1 });
const token = await authChain.execute('Bearer abc123'); // 'abc123'

// Flyweight, Lazy Proxy, Decorator, Template Method, Visitor y Retry
const styles = createFlyweightPool((s: { font: string; size: number }) => ({ ...s }), { maxSize: 100 });
const heavy = createLazyProxy(() => ({ ready: true }));
const fastFn = decorate((n: number) => n * n, withMemoize());
const slugFlow = createTemplateMethod<string, string>({ prepare: (s) => s.trim(), execute: (s) => s.toLowerCase() });
const evalNode = createVisitor<{ type: 'a'; n: number } | { type: 'b'; s: string }, string>({
  a: ({ n }) => `#${n}`,
  b: ({ s }) => s,
});
const payload = await retry(
  async () => fetch('https://api.example.com/status').then((r) => r.json()),
  { maxRetries: 3, baseDelayMs: 100, jitter: true },
);
```

---

## 2. Utilidades TC39 Temporal (`@co-company/utils/temporal`)

Cero `Date` legado: trabaja exclusivamente con `Temporal.Instant`, `Temporal.ZonedDateTime`, `Temporal.PlainDate`, `Temporal.PlainTime`, `Temporal.PlainDateTime` y `Temporal.Duration`.

```ts
import {
  nowInstant,
  addMinutes,
  addCalendarDuration,
  isExpired,
  formatDateTime,
  formatDuration,
  formatTime,
  toZonedDateTime,
} from '@co-company/utils/temporal';

const expiresAt = addMinutes(nowInstant(), 15);
const expired = isExpired(expiresAt); // false

// Aritmética de calendario consciente de cambios de horario (DST)
const bogota = toZonedDateTime(nowInstant(), 'America/Bogota');
const nextMonth = addCalendarDuration(bogota, { months: 1 });

// Formateo legible
formatDuration(Temporal.Duration.from({ minutes: 3, seconds: 7 })); // "03:07"
formatTime('14:30:00', '12h');                                      // "02:30 PM"
formatDateTime(nowInstant(), { locale: 'es-CO', timeZone: 'America/Bogota' });
```

---

## 3. Errores estructurados (`@co-company/utils/errors`)

```ts
import { AppError } from '@co-company/utils/errors';

throw new AppError({
  code: 'NOT_FOUND',
  message: 'Canal no encontrado',
  statusCode: 404,
  details: { channelId: 'ch_99' },
});
```

---

## 4. Paginación, texto, números, objetos y color

```ts
import { paginateWithCursor } from '@co-company/utils/pagination';
import { slugify } from '@co-company/utils/string';
import { formatBytes, formatCentsAmount } from '@co-company/utils/number';
import { getAccessibleOnColor } from '@co-company/utils/color';

const page = paginateWithCursor(items, { limit: 20, getCursor: (item) => ({ id: item.id }) });
slugify('Café & Streaming 2026!'); // "cafe-streaming-2026"
formatBytes(1_536);                // "1.5 KB"
formatCentsAmount(1999, 'USD');    // "$19.99"
getAccessibleOnColor('#0f6b57');   // "#ffffff"
```

---

## 5. Entorno, orígenes, polling adaptativo y documentos (`env`, `polling`, `documents`)

```ts
import { parsePort, deriveAllowedOrigins } from '@co-company/utils/env';
import { AdaptivePoller } from '@co-company/utils/polling';
import { parseCsvText, parseDocxArrayBuffer, parseXlsxArrayBuffer } from '@co-company/utils/documents';

const port = parsePort(process.env.PORT, 3000);
const origins = deriveAllowedOrigins({
  explicit: process.env.CORS_ORIGINS,
  frontendUrl: 'https://app.co-company.example',
});

const poller = new AdaptivePoller(
  async (signal) => {
    const res = await fetch('/api/status', { signal });
    return { changed: res.status === 200 };
  },
  { baseIntervalMs: 2_000, maxIntervalMs: 30_000 },
);
poller.start();
```

---

## 6. Seguridad Node.js, criptografía, webhooks y OIDC (`node`, `webhooks`, `oidc`)

```ts
import {
  hashPassword,
  verifyPassword,
  deriveAes256Key,
  encryptAesGcm,
  decryptAesGcm,
  resolveSafeSubpath,
} from '@co-company/utils/node';
import { signWebhookPayload, verifyWebhookSignature } from '@co-company/utils/webhooks';
import { JwksIdTokenVerifier } from '@co-company/utils/oidc';

// Contraseñas con scrypt
const hash = await hashPassword('s3cr3t!');
const okPwd = await verifyPassword('s3cr3t!', hash);

// Cifrado autenticado AES-256-GCM
const key = deriveAes256Key(process.env.ENCRYPTION_KEY!);
const cipher = encryptAesGcm('datos-sensibles', key);
const plain = decryptAesGcm(cipher, key);

// Webhooks HMAC-SHA256
const sig = signWebhookPayload('{"event":"order.paid"}', 'whsec_123');
const valid = verifyWebhookSignature('{"event":"order.paid"}', sig, 'whsec_123');

// Protección contra path traversal
const safePath = resolveSafeSubpath('/var/uploads', 'avatars', 'user-1.png');
```

---

## Documentación detallada (`docs/`)

Cada módulo cuenta con una guía bilingüe dedicada con tablas completas de tipos/interfaces/funciones y múltiples ejemplos concretos:

| Carpeta | Guías |
| --- | --- |
| **`docs/core/`** | [types](./docs/core/types.es.md) · [errors](./docs/core/errors.es.md) · [string](./docs/core/string.es.md) · [number](./docs/core/number.es.md) · [object](./docs/core/object.es.md) · [color](./docs/core/color.es.md) · [temporal](./docs/core/temporal.es.md) |
| **`docs/data/`** | [pagination](./docs/data/pagination.es.md) · [documents](./docs/data/documents.es.md) · [stores](./docs/data/stores.es.md) |
| **`docs/web/`** | [http](./docs/web/http.es.md) · [env](./docs/web/env.es.md) · [polling](./docs/web/polling.es.md) · [browser](./docs/web/browser.es.md) |
| **`docs/server/`** | [node](./docs/server/node.es.md) · [webhooks](./docs/server/webhooks.es.md) · [oidc](./docs/server/oidc.es.md) · [nestjs](./docs/server/nestjs.es.md) |
| **`docs/patterns/`** | [registry](./docs/patterns/registry.es.md) · [mediator](./docs/patterns/mediator.es.md) · [factory](./docs/patterns/factory.es.md) · [abstract-factory](./docs/patterns/abstract-factory.es.md) · [builder](./docs/patterns/builder.es.md) · [prototype](./docs/patterns/prototype.es.md) · [singleton](./docs/patterns/singleton.es.md) · [composite](./docs/patterns/composite.es.md) · [decorator](./docs/patterns/decorator.es.md) · [flyweight](./docs/patterns/flyweight.es.md) · [proxy](./docs/patterns/proxy.es.md) · [chain-of-responsibility](./docs/patterns/chain-of-responsibility.es.md) · [command](./docs/patterns/command.es.md) · [iterator](./docs/patterns/iterator.es.md) · [memento](./docs/patterns/memento.es.md) · [observer](./docs/patterns/observer.es.md) · [pubsub](./docs/patterns/pubsub.es.md) · [state-machine](./docs/patterns/state-machine.es.md) · [strategy](./docs/patterns/strategy.es.md) · [template-method](./docs/patterns/template-method.es.md) · [visitor](./docs/patterns/visitor.es.md) · [result](./docs/patterns/result.es.md) · [pipeline](./docs/patterns/pipeline.es.md) · [retry](./docs/patterns/retry.es.md) |

---

## Comandos

```bash
npm run check:policy     # Verifica Node >= 26, solo Temporal (cero Date) y docs bilingües
npm run typecheck        # Chequeo estricto de TypeScript
npm run lint             # ESLint (no-console: error)
npm run build            # Compilación dual ESM + CJS + DTS
npm test                 # Suite de pruebas Vitest
npm run test:integration # Prueba smoke ESM/CJS y empaquetado npm
npm run docs:api         # Genera documentación HTML con TypeDoc en docs/api/
```
