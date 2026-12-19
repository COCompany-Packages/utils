# `@co-company/utils`

> **Idioma:** [English](./README.md) | **Español**

Librería centralizada de utilidades TypeScript sin dependencias de ejecución y **nativa en Temporal API** para proyectos backend, frontend y full-stack de **C. O. Company**.

- **Requisito de ejecución:** `Node.js >= 26.0.0` (API TC39 `Temporal` nativa — **cero uso de `Date` legado**).
- **Cero dependencias de producción** (`dependencies: {}`).
- **Compilación dual ESM + CommonJS + `.d.ts`** con TypeScript estricto (`strict: true`, `sideEffects: false`) y 21 *subpath exports* preparados para *tree-shaking*.
- **Raíz isomórfica + puntos de entrada explícitos para Node.js y NestJS**, evitando que bundles del navegador arrastren `node:crypto` o `node:fs`.

---

## Instalación

```bash
npm install @co-company/utils
```

---

## Subpath Exports

| Subpath | Entorno | Funcionalidades principales |
| --- | --- | --- |
| `@co-company/utils` | Isomórfico | Re-exporta todos los módulos isomórficos (excluye `/node` y `/nestjs`) |
| `@co-company/utils/temporal` | Isomórfico (TC39 Temporal) | `nowInstant`, `nowZonedDateTime`, `nowPlainDate`, `nowPlainDateTime`, `toInstant`, `toZonedDateTime`, `toPlainDate`, `toPlainDateTime`, `toDuration`, `addDuration`, `subtractDuration`, `diffInstants`, `compareInstants`, `isInstantBefore`, `isInstantAfter`, `isWithinRange`, `formatDuration`, `formatDateTime`, `formatRelativeFromNow`, `isValidTimeZone` |
| `@co-company/utils/errors` | Isomórfico | `AppError<TCode>`, `HttpErrorFactories`, `isAppError`, `toAppError` |
| `@co-company/utils/result` | Isomórfico | `Result<T, E>`, `ok`, `err`, `isOk`, `isErr`, `mapResult`, `flatMapResult`, `tryCatchAsync` |
| `@co-company/utils/pipeline` | Isomórfico | `Pipeline`, `ResultPipeline`, `ParallelStage`, `composeMiddleware` |
| `@co-company/utils/decorators` | Isomórfico | Decorators reutilizables de TypeScript independientes de frameworks |
| `@co-company/utils/string` | Isomórfico | `slugify`, `truncate`, `normalizeWhitespace`, `asOptionalString`, `safeDecodeURIComponent`, `isUuid`, `generateUuid` |
| `@co-company/utils/number` | Isomórfico | `formatBytes`, `clamp`, `roundTo`, `formatPercent` |
| `@co-company/utils/object` | Isomórfico | `asRecord`, `parseJsonRecord`, `pick`, `omit`, `deepFreeze` |
| `@co-company/utils/color` | Isomórfico | `sanitizeHexColor`, `getAccessibleOnColor`, `sanitizeHttpUrl` |
| `@co-company/utils/pagination` | Isomórfico | `parsePaginationQuery`, `buildPaginationMeta`, `paginateArray`, `matchesSearch` |
| `@co-company/utils/http` | Isomórfico | `fetchWithRetry`, `extractBearerToken`, `extractClientIp`, `isLoopbackIp` |
| `@co-company/utils/env` | Isomórfico | `parsePort`, `parseBoolean`, `parseCsvSet`, `normalizeBaseUrl` |
| `@co-company/utils/polling` | Isomórfico | `AdaptivePoller` (backoff adaptativo sensible a visibilidad de pestaña) |
| `@co-company/utils/documents` | Isomórfico | Parser OOXML (`docx`/`xlsx`) y CSV sin dependencias externas |
| `@co-company/utils/events` | Isomórfico | `DomainEvent` tipado + `InMemoryEventBus` (timestamps Temporal) |
| `@co-company/utils/browser` | Navegador | `downloadBlob`, `openBlobDocument` |
| `@co-company/utils/stores` | Isomórfico | `InMemoryCacheClient`, `InMemoryRateLimiter`, `InMemoryIdempotencyStore` (TTLs con Temporal) |
| `@co-company/utils/node` | Node.js >=26 | `timingSafeStringEqual`, `hashPassword`/`verifyPassword` (`scrypt`), `signJwtHs256`/`verifyJwtHs256`, `encryptAesGcm`/`decryptAesGcm`, `deriveAes256Key`, `detectFileMimeByMagicBytes`, `resolveSafeSubpath`, `sanitizeIpAddress`, `LocalFileStorage`, `InMemoryFileStorage` |
| `@co-company/utils/nestjs` | Node.js + NestJS (opcional) | `mapAppErrorToNestResponse`, `PaginationQueryPipe` |
| `@co-company/utils/types` | Isomórfico | Contratos compartidos (`CacheClient`, `FileStorage`, `ServiceHealthStatus`, etc.) |

---

## Ejemplo rápido con Temporal API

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

## Comandos

```bash
npm run typecheck
npm run build
npm test
npm run prepublishOnly
```
