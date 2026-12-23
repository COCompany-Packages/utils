# `@co-company/utils`

> **Language:** **English** | [Español](./README.es.md)

Centralized, zero-dependency, **TC39 Temporal-native** TypeScript utility library for **C. O. Company**, providing 13 tree-shakeable functional **Design Patterns** (`@co-company/utils/patterns`), Temporal helpers, structured errors, cursor & offset pagination, document parsers (DOCX/XLSX/CSV), Node.js crypto/JWT/storage security helpers, HMAC webhooks, and OIDC JWKS verification.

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
| `@co-company/utils/patterns` | 13 functional, tree-shakeable design patterns (`Result`, `Pipeline`, `Observer`, `Pub/Sub`, `Strategy`, `Factory`, `Builder`, `Singleton`, `Command`, `State Machine`, `Chain of Responsibility`, `Decorator`, `Retry`) |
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

## 1. Design Patterns (`@co-company/utils/patterns`)

All 13 patterns prefer pure functions and strict TypeScript generics for maximum tree-shaking. See also [src/patterns/README.md](./src/patterns/README.md).

### Result (`Ok` / `Err`, `map`, `flatMap`, `match`, `fromPromise`, `all`)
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

### Pipeline & Observable Pipeline (`createPipeline`, `executeObservablePipeline`, `ResultPipeline`)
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

### Observer & Typed Pub/Sub (`createObservable`, `createEventEmitter`)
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

### Strategy, Factory, Builder & Safe Singleton
```ts
import {
  createStrategyRegistry,
  createFactory,
  createBuilder,
  createSingleton,
} from '@co-company/utils/patterns';

// Strategy
const pricing = createStrategyRegistry<'standard' | 'vip', number, number>({
  standard: (amount) => amount,
  vip: (amount) => amount * 0.8,
});
const finalPrice = pricing.execute('vip', 100); // 80

// Factory
const parserFactory = createFactory<'json' | 'text', string, unknown>({
  json: (raw) => JSON.parse(raw),
  text: (raw) => raw.trim(),
});
const parsedObj = parserFactory.create('json', '{"ok":true}');

// Builder (immutable)
interface QuerySpec { table: string; limit: number }
const query = createBuilder<QuerySpec>({ table: 'users', limit: 20 })
  .with('limit', 50)
  .build();

// Safe Singleton (lazy, resettable in tests)
const dbPool = createSingleton(() => ({ connectedAt: Temporal.Now.instant() }));
const instance = dbPool.get();
```

### Command (with Undo/Redo), State Machine, Chain of Responsibility, Decorator & Retry
```ts
import {
  createCommandInvoker,
  createStateMachine,
  createChain,
  decorate,
  withMemoize,
  withTiming,
  retry,
} from '@co-company/utils/patterns';

// Command with Undo/Redo
let count = 0;
const invoker = createCommandInvoker();
invoker.execute({ execute: () => { count += 1; }, undo: () => { count -= 1; } });
invoker.undo(); // count === 0

// Finite State Machine
const orderSm = createStateMachine<'draft' | 'paid' | 'shipped', 'pay' | 'ship'>({
  initial: 'draft',
  transitions: {
    draft: { pay: 'paid' },
    paid: { ship: 'shipped' },
  },
});
orderSm.send('pay'); // 'paid'

// Chain of Responsibility
const authChain = createChain<string, string>()
  .use((req, next) => (req.startsWith('Bearer ') ? req.slice(7) : next(req)))
  .use(() => 'anonymous');
const token = await authChain.execute('Bearer abc123'); // 'abc123'

// Function Decorators
const fastFn = decorate((n: number) => n * n, withMemoize());

// Retry with Temporal backoff & jitter
const payload = await retry(
  async () => fetch('https://api.example.com/status').then((r) => r.json()),
  { maxAttempts: 3, baseDelayMs: 100, jitter: true },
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
