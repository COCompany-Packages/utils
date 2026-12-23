# `@co-company/utils`

> **Idioma:** [English](./README.md) | **Español**

Librería centralizada de utilidades TypeScript para **C. O. Company**, sin dependencias de runtime y **100 % nativa en TC39 Temporal API**, con 13 **Patrones de Diseño** funcionales y *tree-shakeables* (`@co-company/utils/patterns`), utilidades temporales, errores estructurados, paginación por cursor y offset, parsers de documentos (DOCX/XLSX/CSV), criptografía/JWT/almacenamiento para Node.js, webhooks HMAC y verificación OIDC JWKS.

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
| `@co-company/utils/patterns` | 13 patrones de diseño funcionales (*tree-shakeables*): `Result`, `Pipeline`, `Observer`, `Pub/Sub`, `Strategy`, `Factory`, `Builder`, `Singleton`, `Command`, `State Machine`, `Chain of Responsibility`, `Decorator` y `Retry` |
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

## 1. Patrones de Diseño (`@co-company/utils/patterns`)

Los 13 patrones priorizan funciones puras y genéricos estrictos de TypeScript. Ver también [src/patterns/README.es.md](./src/patterns/README.es.md).

### Result (`Ok` / `Err`, `map`, `flatMap`, `match`, `fromPromise`, `all`)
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

### Pipeline y Pipeline observable (`createPipeline`, `executeObservablePipeline`, `ResultPipeline`)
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

### Observer y Pub/Sub tipado (`createObservable`, `createEventEmitter`)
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

### Strategy, Factory, Builder y Singleton seguro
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

// Builder (inmutable)
interface QuerySpec { table: string; limit: number }
const query = createBuilder<QuerySpec>({ table: 'users', limit: 20 })
  .with('limit', 50)
  .build();

// Singleton seguro (perezoso y reiniciable en tests)
const dbPool = createSingleton(() => ({ connectedAt: Temporal.Now.instant() }));
const instance = dbPool.get();
```

### Command (Undo/Redo), State Machine, Chain of Responsibility, Decorator y Retry
```ts
import {
  createCommandInvoker,
  createStateMachine,
  createChain,
  decorate,
  withMemoize,
  retry,
} from '@co-company/utils/patterns';

// Command con Undo/Redo
let count = 0;
const invoker = createCommandInvoker();
invoker.execute({ execute: () => { count += 1; }, undo: () => { count -= 1; } });
invoker.undo(); // count === 0

// Máquina de estados finitos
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

// Decoradores funcionales
const fastFn = decorate((n: number) => n * n, withMemoize());

// Retry con backoff Temporal y jitter
const payload = await retry(
  async () => fetch('https://api.example.com/status').then((r) => r.json()),
  { maxAttempts: 3, baseDelayMs: 100, jitter: true },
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
