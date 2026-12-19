# `@co-company/utils`

> **Language:** **English** | [Español](./README.es.md)

Centralized, zero-dependency, **Temporal-native** TypeScript utility library for **C. O. Company** backend, frontend, and full-stack projects.

- **Runtime requirement:** `Node.js >= 26.0.0` (native TC39 `Temporal` API — **zero legacy `Date` usage**).
- **Zero runtime dependencies** (`dependencies: {}`).
- **Dual ESM + CommonJS + `.d.ts` build** with strict TypeScript (`strict: true`, `sideEffects: false`) and 21 tree-shakeable subpath exports.
- **Isomorphic root + explicit Node.js & NestJS entry points** so browser bundles never pull `node:crypto` or `node:fs`.

---

## Installation

```bash
npm install @co-company/utils
```

---

## Subpath Exports

| Subpath | Environment | Highlights |
| --- | --- | --- |
| `@co-company/utils` | Isomorphic | Re-exports all isomorphic modules (excludes `/node` and `/nestjs`) |
| `@co-company/utils/temporal` | Isomorphic (TC39 Temporal) | `nowInstant`, `nowZonedDateTime`, `nowPlainDate`, `nowPlainDateTime`, `toInstant`, `toZonedDateTime`, `toPlainDate`, `toPlainDateTime`, `toDuration`, `addDuration`, `subtractDuration`, `diffInstants`, `compareInstants`, `isInstantBefore`, `isInstantAfter`, `isWithinRange`, `formatDuration`, `formatDateTime`, `formatRelativeFromNow`, `isValidTimeZone` |
| `@co-company/utils/errors` | Isomorphic | `AppError<TCode>`, `HttpErrorFactories`, `isAppError`, `toAppError` |
| `@co-company/utils/result` | Isomorphic | `Result<T, E>`, `ok`, `err`, `isOk`, `isErr`, `mapResult`, `flatMapResult`, `tryCatchAsync` |
| `@co-company/utils/pipeline` | Isomorphic | `Pipeline`, `ResultPipeline`, `ParallelStage`, `composeMiddleware` |
| `@co-company/utils/decorators` | Isomorphic | Stage-3 / legacy TypeScript utility decorators |
| `@co-company/utils/string` | Isomorphic | `slugify`, `truncate`, `normalizeWhitespace`, `asOptionalString`, `safeDecodeURIComponent`, `isUuid`, `generateUuid` |
| `@co-company/utils/number` | Isomorphic | `formatBytes`, `clamp`, `roundTo`, `formatPercent` |
| `@co-company/utils/object` | Isomorphic | `asRecord`, `parseJsonRecord`, `pick`, `omit`, `deepFreeze` |
| `@co-company/utils/color` | Isomorphic | `sanitizeHexColor`, `getAccessibleOnColor`, `sanitizeHttpUrl` |
| `@co-company/utils/pagination` | Isomorphic | `parsePaginationQuery`, `buildPaginationMeta`, `paginateArray`, `matchesSearch` |
| `@co-company/utils/http` | Isomorphic | `fetchWithRetry`, `extractBearerToken`, `extractClientIp`, `isLoopbackIp` |
| `@co-company/utils/env` | Isomorphic | `parsePort`, `parseBoolean`, `parseCsvSet`, `normalizeBaseUrl` |
| `@co-company/utils/polling` | Isomorphic | `AdaptivePoller` (visibility-aware adaptive backoff) |
| `@co-company/utils/documents` | Isomorphic | Zero-dependency OOXML (`docx`/`xlsx`) & CSV parser |
| `@co-company/utils/events` | Isomorphic | Typed `DomainEvent` + `InMemoryEventBus` (Temporal timestamps) |
| `@co-company/utils/browser` | Browser | `downloadBlob`, `openBlobDocument` |
| `@co-company/utils/stores` | Isomorphic | `InMemoryCacheClient`, `InMemoryRateLimiter`, `InMemoryIdempotencyStore` (Temporal TTLs) |
| `@co-company/utils/node` | Node.js >=26 | `timingSafeStringEqual`, `hashPassword`/`verifyPassword` (`scrypt`), `signJwtHs256`/`verifyJwtHs256`, `encryptAesGcm`/`decryptAesGcm`, `deriveAes256Key`, `detectFileMimeByMagicBytes`, `resolveSafeSubpath`, `sanitizeIpAddress`, `LocalFileStorage`, `InMemoryFileStorage` |
| `@co-company/utils/nestjs` | Node.js + NestJS (optional) | `mapAppErrorToNestResponse`, `PaginationQueryPipe` |
| `@co-company/utils/types` | Isomorphic | Shared contracts (`CacheClient`, `FileStorage`, `ServiceHealthStatus`, etc.) |

---

## Temporal API Quick Example

```ts
import {
  nowInstant,
  toZonedDateTime,
  addDuration,
  formatDateTime,
  formatDuration,
} from '@co-company/utils/temporal';

const start = nowInstant();
const shifted = addDuration(start, { hours: 2, minutes: 30 });
const bogota = toZonedDateTime(shifted, 'America/Bogota');

console.log(formatDateTime(bogota, { locale: 'en-US' }));
console.log(formatDuration(Temporal.Duration.from({ minutes: 5, seconds: 12 }))); // "05:12"
```

---

## Scripts

```bash
npm run typecheck
npm run build
npm test
npm run prepublishOnly
```
