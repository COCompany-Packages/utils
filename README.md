# `@co-company/utils`

> **Language:** **English** | [Español](./README.es.md)

Centralized, zero-dependency, **TC39 Temporal-native** TypeScript utility library for **C. O. Company**, providing **24** tree-shakeable functional **Design Patterns & Cross-File Registries** (`@co-company/utils/patterns`), Temporal helpers, structured errors, cursor & offset pagination, document parsers (DOCX/XLSX/CSV), Node.js crypto/JWT/storage security helpers, HMAC webhooks, and OIDC JWKS verification.

- **Zero runtime dependencies** & dual **ESM + CJS** exports with `.d.ts` declarations.
- **100 % TC39 `Temporal` API** (zero legacy `Date`).
- **Node.js `>= 26.0.0`** runtime requirement.
- Optional peer compatibility with `@co-company/logger: "latest"`, `@angular/core: ">=22.0.0 <24.0.0"`, and `@nestjs/common`.

---

## Installation

```bash
npm install @co-company/utils
```

---

## Subpath Exports

| Subpath | Contents |
| --- | --- |
| `@co-company/utils` | Isomorphic root bundle (safe for browser, SSR, and Node.js — excludes `node:*` modules) |
| `@co-company/utils/patterns` | 24 functional, tree-shakeable design patterns with cross-file registries: `Registry`, `Mediator`, `Factory`, `Abstract Factory`, `Builder`, `Prototype`, `Singleton`, `Composite`, `Decorator`, `Flyweight`, `Proxy`, `Chain of Responsibility`, `Command`, `Async Iterator`, `Memento`, `Observer`, `Pub/Sub`, `State Machine`, `Strategy`, `Template Method`, `Visitor`, `Result`, `Pipeline`, `Retry` |
| `@co-company/utils/temporal` | TC39 `Temporal` conversions, arithmetic, DST-aware calendar durations, comparisons, and formatting |
| `@co-company/utils/errors` | `AppError`, `BaseErrorCode`, `isAppError` |
| `@co-company/utils/string` | `slugify`, `capitalize`, `toTitleCase`, `escapeHtml`, `isUuid`, `generateUuid`, `safeDecodeURIComponent` |
| `@co-company/utils/number` | `clamp`, `formatBytes`, `formatCentsAmount`, `formatTransferGb`, `formatNumberCount`, `parsePositiveInt` |
| `@co-company/utils/object` | `isPlainObject`, `asRecord`, `parseJsonRecord`, `stableSerialize` |
| `@co-company/utils/color` | `sanitizeHexColor`, `getAccessibleOnColor`, `sanitizeHttpUrl` |
| `@co-company/utils/pagination` | Offset pagination (`parsePaginationQuery`, `buildPaginationMeta`, `paginateArray`, `matchesSearch`) + Cursor pagination (`encodeCursor`, `decodeCursor`, `paginateWithCursor`) |
| `@co-company/utils/http` | `extractBearerToken`, `parseBasicAuth`, `extractClientIp`, `isLoopbackIp`, `parseSafeQueryParams`, `fetchWithRetry` |
| `@co-company/utils/env` | `parsePort`, `parseBoolean`, `parseIntEnv`, `parseEnumEnv`, `parseCsvSet`, `toOrigin`, `isLocalOrExampleHost`, `deriveAllowedOrigins`, `createConfigStore` |
| `@co-company/utils/polling` | `AdaptivePoller` (adaptive interval backoff/reset with visibility & abort support) |
| `@co-company/utils/documents` | Zero-dependency parsers: `parseDocxArrayBuffer`, `parseXlsxArrayBuffer`, `parseCsvText`, `extractZipEntries`, `detectDocumentPreviewKind` |
| `@co-company/utils/browser` | `downloadBlob`, `openBlobDocument` |
| `@co-company/utils/stores` | `InMemoryCacheClient`, `InMemoryRateLimitStore`, `InMemoryIdempotencyStore` |
| `@co-company/utils/node` | Node.js crypto & FS helpers: `hashPassword`/`verifyPassword` (scrypt), `encryptAesGcm`/`decryptAesGcm`, `signJwtHs256`/`verifyJwtHs256`, `timingSafeStringEqual`, `resolveSafeSubpath`, `detectFileMimeByMagicBytes`, `LocalFileStorage`, `InMemoryFileStorage`, `sanitizeIpAddress` |
| `@co-company/utils/webhooks` | HMAC-SHA256 webhook signing & verification (`signWebhookPayload`, `verifyWebhookSignature`) |
| `@co-company/utils/oidc` | OIDC / JWKS asymmetric JWT verification (`JwksIdTokenVerifier`) |
| `@co-company/utils/nestjs` | Optional NestJS integration (`mapAppErrorToNestResponse`, `PaginationQueryPipe`) |
| `@co-company/utils/types` | Shared domain contracts (`IFileStorage`, `CacheClient`, `IRateLimitStore`, `IIdempotencyStore`, `IDatabaseClient`, `IUnitOfWork`, `IEmailService`) |

---

## 1. Design Patterns & Cross-File Registries (`@co-company/utils/patterns`)

All **24** patterns prefer pure functions, strict TypeScript generics, and tree-shaking — and every pattern supports both standalone use and **cross-file registration/lookup** via its dedicated `create*Registry`, `createMediator`, or universal `createRegistry` + `createToken`.

See the full index in [src/patterns/README.md](./src/patterns/README.md) and dedicated per-pattern API guides in [`docs/patterns/`](./docs/patterns/registry.md):

| Category | Patterns & Guides |
| --- | --- |
| **Coordination** | [Registry](./docs/patterns/registry.md) · [Mediator](./docs/patterns/mediator.md) |
| **Creational** | [Factory](./docs/patterns/factory.md) · [Abstract Factory](./docs/patterns/abstract-factory.md) · [Builder](./docs/patterns/builder.md) · [Prototype](./docs/patterns/prototype.md) · [Singleton](./docs/patterns/singleton.md) |
| **Structural** | [Composite](./docs/patterns/composite.md) · [Decorator](./docs/patterns/decorator.md) · [Flyweight](./docs/patterns/flyweight.md) · [Proxy](./docs/patterns/proxy.md) |
| **Behavioral** | [Chain of Responsibility](./docs/patterns/chain-of-responsibility.md) · [Command](./docs/patterns/command.md) · [Async Iterator](./docs/patterns/iterator.md) · [Memento](./docs/patterns/memento.md) · [Observer](./docs/patterns/observer.md) · [Pub/Sub](./docs/patterns/pubsub.md) · [State Machine](./docs/patterns/state-machine.md) · [Strategy](./docs/patterns/strategy.md) · [Template Method](./docs/patterns/template-method.md) · [Visitor](./docs/patterns/visitor.md) |
| **Flow & Resilience** | [Result](./docs/patterns/result.md) · [Pipeline](./docs/patterns/pipeline.md) · [Retry](./docs/patterns/retry.md) |

### Cross-File Registry & Mediator (`createRegistry`, `createToken`, `createMediator`)
```ts
import { createMediator, createRegistry, createToken } from '@co-company/utils/patterns';

// Shared tokens & mediator (e.g. src/app-registry.ts)
export const TAX_RATE = createToken<number>('tax-rate');
export const registry = createRegistry({ allowOverwrite: false });

interface Requests {
  'invoice.total': { request: { subtotal: number }; response: number };
}
interface Events {
  'invoice.calculated': { total: number };
}
export const mediator = createMediator<Requests, Events>();

// File A: register once
registry.register(TAX_RATE, 0.19);
mediator.register('invoice.total', async ({ subtotal }) => {
  const total = subtotal * (1 + registry.resolve(TAX_RATE));
  await mediator.publish('invoice.calculated', { total });
  return total;
});

// File B: invoke without importing File A
const total = await mediator.send('invoice.total', { subtotal: 100 }); // 119
```

### Result (`Ok` / `Err`, `map`, `flatMap`, `match`, `fromPromise`, `all`, `createErrorMapperRegistry`)
```ts
import { ok, err, map, flatMap, match, fromPromise, all } from '@co-company/utils/patterns';

const parsed = flatMap(ok(21), (n) => (n > 0 ? ok(n * 2) : err('NEGATIVE')));
const doubled = map(parsed, (n) => n + 8);
const text = match(doubled, {
  ok: (value) => `Total: ${value}`, // "Total: 50"
  err: (code) => `Failed: ${code}`,
});

const combined = all([ok(1), ok('ready')] as const); // Ok<[number, string]>
const safeFetch = await fromPromise(fetch('https://api.example.com/health'));
```

### Pipeline & Observable Pipeline (`createPipeline`, `executeObservablePipeline`, `ResultPipeline`, `createPipelineRegistry`)
```ts
import { createPipeline, executeObservablePipeline } from '@co-company/utils/patterns';

// Functional sequential pipeline:
const result = await createPipeline<number>()
  .pipe((n) => n + 10)
  .pipe(async (n) => n * 2)
  .execute(5); // 30

// Real-time observable pipeline (used by Angular's <co-pipeline>):
const run = await executeObservablePipeline(
  [
    { id: 'validate', label: 'Validate', run: (n) => (n as number) + 1 },
    { id: 'save', label: 'Save', run: (n) => (n as number) * 10 },
  ],
  4,
  { hooks: { onStepUpdate: (snapshot) => { /* pending -> running -> completed | error | skipped */ } } },
);
```

### Observer & Typed Pub/Sub (`createObservable`, `createEventEmitter`, `createObservableRegistry`, `createEventBusRegistry`)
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
const off = bus.on('user:created', (e) => { /* typed payload */ });
bus.emit('user:created', { id: 'u1', email: 'ana@example.com' });
off();
```

### Creational: Strategy, Factory, Abstract Factory, Builder, Prototype & Safe Singleton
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

// Builder (immutable) & Prototype
const query = createBuilder({ table: 'users', limit: 20 }).with('limit', 50).build();
const roles = createPrototypeRegistry({ admin: { name: 'Admin', perms: ['read', 'write'] } });
const customAdmin = roles.clone('admin', { name: 'Owner' });

// Safe Singleton (lazy, resettable in tests)
const dbPool = createSingleton(() => ({ connectedAt: Temporal.Now.instant() }));
const instance = dbPool.get();
```

### Structural & Behavioral: Composite, Flyweight, Proxy, Command, Memento, FSM, Chain, Decorator, Template Method, Visitor, Async Iterator & Retry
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

// Command with Undo/Redo & Memento snapshots
let count = 0;
const invoker = createCommandInvoker();
await invoker.execute({ execute: () => { count += 1; }, undo: () => { count -= 1; } });
await invoker.undo(); // count === 0

const drafts = createMementoCaretaker({ title: 'v1' });
drafts.save({ title: 'v2' });
drafts.undo(); // { title: 'v1' }

// Finite State Machine
const orderSm = createStateMachine<'draft' | 'paid' | 'shipped', 'pay' | 'ship'>({
  initial: 'draft',
  transitions: { draft: { pay: 'paid' }, paid: { ship: 'shipped' }, shipped: {} },
});
orderSm.send('pay'); // { changed: true, state: 'paid', ... }

// Priority Chain of Responsibility Registry
const authChain = createChainRegistry<string, string>({ fallback: () => 'anonymous' });
authChain.register('bearer', (req, next) => (req.startsWith('Bearer ') ? req.slice(7) : next(req)), { priority: 1 });
const token = await authChain.execute('Bearer abc123'); // 'abc123'

// Flyweight, Lazy Proxy, Decorator, Template Method, Visitor & Retry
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

## 2. TC39 Temporal Helpers (`@co-company/utils/temporal`)

Zero legacy `Date` — works exclusively with `Temporal.Instant`, `Temporal.ZonedDateTime`, `Temporal.PlainDate`, `Temporal.PlainTime`, `Temporal.PlainDateTime`, and `Temporal.Duration`.

```ts
import {
  nowInstant,
  addMinutes,
  addCalendarDuration,
  isExpired,
  elapsedDuration,
  formatDateTime,
  formatDuration,
  formatTime,
  toZonedDateTime,
} from '@co-company/utils/temporal';

const expiresAt = addMinutes(nowInstant(), 15);
const expired = isExpired(expiresAt); // false

// DST-safe calendar arithmetic
const bogota = toZonedDateTime(nowInstant(), 'America/Bogota');
const nextMonth = addCalendarDuration(bogota, { months: 1 });

// Human formatting
formatDuration(Temporal.Duration.from({ minutes: 3, seconds: 7 })); // "03:07"
formatTime('14:30:00', '12h');                                      // "02:30 PM"
formatDateTime(nowInstant(), { locale: 'en-US', timeZone: 'UTC' });
```

---

## 3. Structured Errors (`@co-company/utils/errors`)

```ts
import { AppError, isAppError } from '@co-company/utils/errors';

throw new AppError({
  code: 'NOT_FOUND',
  message: 'Channel not found',
  statusCode: 404,
  details: { channelId: 'ch_99' },
});
```

---

## 4. Pagination, Strings, Numbers, Objects & Colors

```ts
import { paginateWithCursor, encodeCursor, decodeCursor, paginateArray } from '@co-company/utils/pagination';
import { slugify, isUuid, generateUuid, escapeHtml } from '@co-company/utils/string';
import { clamp, formatBytes, formatCentsAmount } from '@co-company/utils/number';
import { stableSerialize, parseJsonRecord } from '@co-company/utils/object';
import { sanitizeHexColor, getAccessibleOnColor } from '@co-company/utils/color';

// Cursor pagination
const page = paginateWithCursor(items, { limit: 20, getCursor: (item) => ({ id: item.id }) });

slugify('Café & Streaming 2026!');       // "cafe-streaming-2026"
formatBytes(1_536);                      // "1.5 KB"
formatCentsAmount(1999, 'USD');          // "$19.99"
getAccessibleOnColor('#0f6b57');         // "#ffffff"
```

---

## 5. Environment, Origins & Adaptive Polling (`env`, `polling`, `documents`)

```ts
import { parsePort, parseBoolean, deriveAllowedOrigins, createConfigStore } from '@co-company/utils/env';
import { AdaptivePoller } from '@co-company/utils/polling';
import { parseCsvText, parseDocxArrayBuffer, parseXlsxArrayBuffer } from '@co-company/utils/documents';

const port = parsePort(process.env.PORT, 3000);
const origins = deriveAllowedOrigins({
  explicit: process.env.CORS_ORIGINS,
  frontendUrl: 'https://app.co-company.example',
});

// Adaptive polling (backs off automatically when unchanged, resets when data changes)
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

## 6. Node.js Security, Crypto, Webhooks & OIDC (`node`, `webhooks`, `oidc`)

```ts
import {
  hashPassword,
  verifyPassword,
  deriveAes256Key,
  encryptAesGcm,
  decryptAesGcm,
  signJwtHs256,
  verifyJwtHs256,
  resolveSafeSubpath,
  detectFileMimeByMagicBytes,
  LocalFileStorage,
} from '@co-company/utils/node';
import { signWebhookPayload, verifyWebhookSignature } from '@co-company/utils/webhooks';
import { JwksIdTokenVerifier } from '@co-company/utils/oidc';

// Password hashing (scrypt)
const hash = await hashPassword('s3cr3t!');
const okPwd = await verifyPassword('s3cr3t!', hash);

// AES-256-GCM authenticated encryption
const key = deriveAes256Key(process.env.ENCRYPTION_KEY!);
const cipher = encryptAesGcm('sensitive-data', key);
const plain = decryptAesGcm(cipher, key);

// HMAC-SHA256 webhooks
const sig = signWebhookPayload('{"event":"order.paid"}', 'whsec_123');
const valid = verifyWebhookSignature('{"event":"order.paid"}', sig, 'whsec_123');

// Safe file path guard (prevents path traversal)
const safePath = resolveSafeSubpath('/var/uploads', 'avatars', 'user-1.png');
```

---

## Detailed Documentation (`docs/`)

Every module has a dedicated bilingual API guide with full type/interface/function reference tables and multiple concrete examples:

| Folder | Guides |
| --- | --- |
| **`docs/core/`** | [types](./docs/core/types.md) · [errors](./docs/core/errors.md) · [string](./docs/core/string.md) · [number](./docs/core/number.md) · [object](./docs/core/object.md) · [color](./docs/core/color.md) · [temporal](./docs/core/temporal.md) |
| **`docs/data/`** | [pagination](./docs/data/pagination.md) · [documents](./docs/data/documents.md) · [stores](./docs/data/stores.md) |
| **`docs/web/`** | [http](./docs/web/http.md) · [env](./docs/web/env.md) · [polling](./docs/web/polling.md) · [browser](./docs/web/browser.md) |
| **`docs/server/`** | [node](./docs/server/node.md) · [webhooks](./docs/server/webhooks.md) · [oidc](./docs/server/oidc.md) · [nestjs](./docs/server/nestjs.md) |
| **`docs/patterns/`** | [registry](./docs/patterns/registry.md) · [mediator](./docs/patterns/mediator.md) · [factory](./docs/patterns/factory.md) · [abstract-factory](./docs/patterns/abstract-factory.md) · [builder](./docs/patterns/builder.md) · [prototype](./docs/patterns/prototype.md) · [singleton](./docs/patterns/singleton.md) · [composite](./docs/patterns/composite.md) · [decorator](./docs/patterns/decorator.md) · [flyweight](./docs/patterns/flyweight.md) · [proxy](./docs/patterns/proxy.md) · [chain-of-responsibility](./docs/patterns/chain-of-responsibility.md) · [command](./docs/patterns/command.md) · [iterator](./docs/patterns/iterator.md) · [memento](./docs/patterns/memento.md) · [observer](./docs/patterns/observer.md) · [pubsub](./docs/patterns/pubsub.md) · [state-machine](./docs/patterns/state-machine.md) · [strategy](./docs/patterns/strategy.md) · [template-method](./docs/patterns/template-method.md) · [visitor](./docs/patterns/visitor.md) · [result](./docs/patterns/result.md) · [pipeline](./docs/patterns/pipeline.md) · [retry](./docs/patterns/retry.md) |

---

## Scripts

```bash
npm run check:policy     # Verify Node >= 26, Temporal-only (zero Date), bilingual docs
npm run typecheck        # Strict TypeScript check
npm run lint             # ESLint (no-console: error)
npm run build            # Dual ESM + CJS + DTS build
npm test                 # Vitest suite
npm run test:integration # Dual ESM/CJS & tarball smoke test
npm run docs:api         # Generate TypeDoc HTML documentation in docs/api/
```
