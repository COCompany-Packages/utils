> **Idioma:** [English](./result.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

# Result (`@co-company/utils/patterns`)

Programación Orientada a Ferrocarril (*Railway-Oriented Programming*) con `Result<T, E = AppError>` para modelar éxitos (`OkResult<T>`) y fallos tipados (`ErrResult<E>`) como uniones discriminadas sin lanzar excepciones, acompañada de `ErrorMapperRegistry` para normalizar errores de frontera entre módulos (`"http"`, `"db"`, `"validation"`, etc.).

```ts
import {
    ok,
    err,
    Ok,
    Err,
    isOk,
    isErr,
    unwrapOr,
    map,
    flatMap,
    mapErr,
    match,
    fromPromise,
    tryCatch,
    all,
    createErrorMapperRegistry,
    type OkResult,
    type ErrResult,
    type Result,
    type ErrorMapperFn,
    type CreateErrorMapperRegistryOptions,
    type ErrorMapperRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Propósito y cuándo usarlo

En TypeScript las excepciones lanzadas con `throw` no están tipadas (`catch (error: unknown)`), no aparecen en la firma de las funciones y son fáciles de olvidar entre capas. El patrón **Result** hace explícitos los errores recuperables en el tipo de retorno (`Result<T, E>`), guiando al consumidor a manejar ambas ramas mediante combinadores (`map`, `flatMap`, `mapErr`, `match`, `unwrapOr`) o estrechamiento discriminado (`result.ok`).

Por defecto, el parámetro de error `E` es `AppError` (de `@co-company/utils/errors`), manteniendo códigos HTTP, códigos de dominio y causas consistentes en toda la plataforma.

### Cuándo usarlo

- **Validación de dominio y reglas de negocio:** Analizar entradas, comprobar invariantes y encadenar pasos que pueden fallar (`flatMap`, `all`) sin usar excepciones como control de flujo.
- **Fronteras de E/S (HTTP, base de datos, sistema de archivos, SDKs externos):** Envolver funciones síncronas (`tryCatch`) o promesas (`fromPromise`) en `Result<T, E>` tipados.
- **Mapeo consistente de errores entre archivos:** Registrar normalizadores una sola vez en `createErrorMapperRegistry` para traducir excepciones técnicas a `AppError` en cualquier servicio.
- **Flujos asíncronos encadenados:** Combinar directamente con [`ResultPipeline`](./pipeline.es.md) y [`retryResult`](./retry.es.md).

### Cuándo no usarlo

- No envuelvas errores de programación ni fallos fatales de arranque (por ejemplo, variables de entorno obligatorias ausentes) en un `Result` si el proceso debe detenerse inmediatamente.
- Para verificaciones simples sin carga útil de error, un booleano o `T | undefined` es más ligero.

---

## 2. Referencia completa de la API

### Interfaces y tipos

#### `OkResult<T>`

| Propiedad | Tipo | Descripción |
| :--- | :--- | :--- |
| `ok` | `readonly true` | Discriminante que indica éxito. |
| `value` | `readonly T` | Valor exitoso envuelto. |

#### `ErrResult<E>`

| Propiedad | Tipo | Descripción |
| :--- | :--- | :--- |
| `ok` | `readonly false` | Discriminante que indica error. |
| `error` | `readonly E` | Valor de error tipado envuelto. |

#### `Result<T, E = AppError>`

```ts
export type Result<T, E = AppError> = OkResult<T> | ErrResult<E>;
```

#### `ErrorMapperFn<E>`

```ts
export type ErrorMapperFn<E> = (reason: unknown) => E;
```

#### `CreateErrorMapperRegistryOptions<E>`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `fallback` | `ErrorMapperFn<E> \| undefined` | `undefined` | Mapeador de respaldo devuelto por `resolve()` (y usado por `map`, `tryCatch`, `fromPromise`) cuando una clave no está registrada. Si se omite, resolver una clave inexistente lanza error. |
| `allowOverwrite` | `boolean \| undefined` | `true` | Si es `false`, registrar una clave ya existente lanza `Error('Error mapper "<key>" is already registered')`. |

#### `ErrorMapperRegistry<TKey extends string, E = AppError>`

Registro entre archivos de mapeadores de error nombrados para normalizar excepciones en `Result<T, E>`.

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register` | `key: TKey`, `mapper: ErrorMapperFn<E>` | `ErrorMapperRegistry<TKey, E>` | Registra un mapeador bajo `key`. Retorna el registro para encadenamiento. Lanza error si `allowOverwrite === false` y `key` ya existe. |
| `unregister` | `key: TKey` | `boolean` | Elimina el mapeador de `key`. Retorna `true` si existía, `false` si no. |
| `has` | `key: string` | `key is TKey` | *Type guard* que devuelve `true` si `key` está registrada explícitamente (no cuenta `fallback`). |
| `keys` | *(ninguno)* | `readonly TKey[]` | Retorna un arreglo con las claves registradas. |
| `resolve` | `key: TKey` | `ErrorMapperFn<E>` | Retorna el mapeador de `key`, o `options.fallback`. Lanza `Error('No error mapper registered for key "<key>"')` si ninguno existe. |
| `map` | `key: TKey`, `reason: unknown` | `E` | Resuelve el mapeador para `key` y lo aplica a `reason`. |
| `tryCatch` | `key: TKey`, `fn: () => T` | `Result<T, E>` | Ejecuta `fn` de forma síncrona y convierte cualquier excepción usando `registry.resolve(key)`. |
| `fromPromise` | `key: TKey`, `promise: Promise<T>` | `Promise<Result<T, E>>` | Espera `promise` y convierte cualquier rechazo en `ErrResult<E>` usando `registry.resolve(key)`. |
| `clear` | *(ninguno)* | `void` | Elimina todos los mapeadores registrados. |

---

### Constantes y funciones

| Símbolo | Tipo | Firma | Valores por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ok` | `function` | `ok<T>(value: T)` | *(obligatorio)* | `OkResult<T>` | Construye `{ ok: true, value }`. |
| `err` | `function` | `err<E>(error: E)` | *(obligatorio)* | `ErrResult<E>` | Construye `{ ok: false, error }`. |
| `Ok` | `const` | `const Ok: typeof ok` | — | `OkResult<T>` | Alias PascalCase de fábrica que apunta a `ok`. |
| `Err` | `const` | `const Err: typeof err` | — | `ErrResult<E>` | Alias PascalCase de fábrica que apunta a `err`. |
| `isOk` | `function` | `isOk<T, E>(result: Result<T, E>)` | *(obligatorio)* | `result is OkResult<T>` | *Type guard* que devuelve `result.ok`. |
| `isErr` | `function` | `isErr<T, E>(result: Result<T, E>)` | *(obligatorio)* | `result is ErrResult<E>` | *Type guard* que devuelve `!result.ok`. |
| `unwrapOr` | `function` | `unwrapOr<T, E>(result: Result<T, E>, fallback: T)` | *(obligatorios)* | `T` | Retorna `result.value` si es `Ok`, o `fallback` si es `Err`. |
| `map` | `function` | `map<T, U, E>(result: Result<T, E>, fn: (value: T) => U)` | *(obligatorios)* | `Result<U, E>` | Aplica `fn` al valor exitoso; conserva `Err` sin cambios. |
| `flatMap` | `function` | `flatMap<T, U, E, E2 = E>(result: Result<T, E>, fn: (value: T) => Result<U, E2>)` | `E2 = E` | `Result<U, E \| E2>` | Encadena una operación que retorna `Result`; corta al encontrar `Err` y amplía el tipo de error a `E \| E2`. |
| `mapErr` | `function` | `mapErr<T, E, F>(result: Result<T, E>, fn: (error: E) => F)` | *(obligatorios)* | `Result<T, F>` | Transforma el error de `Err` mediante `fn`; conserva `Ok` sin cambios. |
| `match` | `function` | `match<T, E, R>(result: Result<T, E>, handlers: { readonly ok: (value: T) => R; readonly err: (error: E) => R })` | *(obligatorios)* | `R` | Evalúa exhaustivamente ambas ramas (`ok` y `err`) devolviendo `R`. |
| `fromPromise` | `function` | `fromPromise<T, E = unknown>(promise: Promise<T>, mapError?: (reason: unknown) => E)` | `E = unknown`, `mapError = undefined` | `Promise<Result<T, E>>` | Resuelve `promise` en `Ok<T>` o captura rechazos en `Err<E>` (usando `mapError` si se entrega, o `reason as E`). |
| `tryCatch` | `function` | `tryCatch<T, E = unknown>(fn: () => T, mapError?: (reason: unknown) => E)` | `E = unknown`, `mapError = undefined` | `Result<T, E>` | Ejecuta `fn` síncronamente capturando excepciones en `Err<E>` (usando `mapError` si se entrega, o `reason as E`). |
| `all` | `function` | `all<const TResults extends readonly Result<unknown, unknown>[]>(results: TResults)` | *(obligatorio)* | `Result<TuplaDeValores, UnionDeErrores>` | Combina una tupla o arreglo de `Result` preservando los tipos posicionales; falla de inmediato en el primer `Err`. |
| `createErrorMapperRegistry` | `function` | `createErrorMapperRegistry<TKey extends string, E = AppError>(initial?: Partial<Record<TKey, ErrorMapperFn<E>>>, options?: CreateErrorMapperRegistryOptions<E>)` | `E = AppError`, `initial = {}`, `options = {}` (`allowOverwrite = true`, `fallback = undefined`) | `ErrorMapperRegistry<TKey, E>` | Crea un registro entre archivos de mapeadores de error. Las entradas `undefined` en `initial` se ignoran. |

---

## 3. Ejemplo de uso independiente

Analiza y valida la vigencia de un cupón usando `tryCatch`, `flatMap`, `map`, `all` y `match` junto con `Temporal.PlainDate`.

```ts
import { AppError } from "@co-company/utils/errors";
import {
    all,
    err,
    flatMap,
    map,
    match,
    ok,
    tryCatch,
    type Result,
} from "@co-company/utils/patterns";

function parsePlainDate(raw: string): Result<Temporal.PlainDate, AppError> {
    return tryCatch(
        () => Temporal.PlainDate.from(raw),
        (reason) => AppError.validation(`Fecha ISO inválida "${raw}"`, { cause: reason }),
    );
}

function parsePercent(raw: number): Result<number, AppError> {
    if (!Number.isFinite(raw) || raw <= 0 || raw > 90) {
        return err(AppError.validation("El porcentaje de descuento debe estar entre 1 y 90"));
    }
    return ok(raw);
}

const validatedInputs = all([
    parsePlainDate("2026-06-01"),
    parsePlainDate("2026-06-30"),
    parsePercent(25),
]);

const couponResult = flatMap(validatedInputs, ([startsOn, endsOn, discountPercent]) => {
    if (Temporal.PlainDate.compare(endsOn, startsOn) < 0) {
        return err(AppError.badRequest("La fecha de fin debe ser igual o posterior a la de inicio"));
    }
    return map(ok({ startsOn, endsOn, discountPercent }), (coupon) => ({
        ...coupon,
        durationDays: coupon.startsOn.until(coupon.endsOn).days + 1,
    }));
});

const responseText = match(couponResult, {
    ok: (coupon) =>
        `Cupón activo por ${coupon.durationDays} días (${coupon.discountPercent}% de descuento)`,
    err: (error) => `[${error.statusCode} ${error.code}] ${error.message}`,
});
```

---

## 4. Ejemplo multiarchivo de registro y acceso

Centraliza normalizadores de errores de frontera con `createErrorMapperRegistry` para que adaptadores HTTP, repositorios de base de datos y analizadores conviertan excepciones en instancias `AppError` consistentes entre archivos.

### `registry.ts`

```ts
import { AppError, isAppError } from "@co-company/utils/errors";
import {
    createErrorMapperRegistry,
    createRegistry,
    createToken,
    type ErrorMapperRegistry,
} from "@co-company/utils/patterns";

export type BoundaryKey = "db" | "http" | "json";

// Registro compartido con respaldo seguro para fronteras no registradas explícitamente
export const errorMappers = createErrorMapperRegistry<BoundaryKey, AppError>(
    {},
    {
        allowOverwrite: false,
        fallback: (reason) =>
            isAppError(reason)
                ? reason
                : AppError.internal(
                      reason instanceof Error ? reason.message : "Fallo inesperado de frontera",
                      reason,
                  ),
    },
);

// Token opcional si la aplicación comparte registros mediante PatternRegistry
export const ERROR_MAPPERS_TOKEN = createToken<ErrorMapperRegistry<BoundaryKey, AppError>>(
    "core.errorMappers",
);

export const appPatternRegistry = createRegistry().register(ERROR_MAPPERS_TOKEN, errorMappers);
```

### `feature-a.ts` (Registro)

```ts
import { AppError, isAppError } from "@co-company/utils/errors";
import { errorMappers } from "./registry.js";

// El módulo de infraestructura registra los mapeadores especializados por frontera
errorMappers
    .register("db", (reason) => {
        if (isAppError(reason)) return reason;
        const code = (reason as { code?: string } | null)?.code;
        if (code === "23505") {
            return AppError.conflict("Registro duplicado en base de datos", { pgCode: code });
        }
        return AppError.serviceUnavailable("Falló la operación de base de datos");
    })
    .register("json", (reason) =>
        AppError.badRequest("Payload JSON mal formado", {
            cause: reason instanceof Error ? reason.message : String(reason),
        }),
    );
```

### `feature-b.ts` (Consumo)

```ts
import { isErr, unwrapOr } from "@co-company/utils/patterns";
import { appPatternRegistry, ERROR_MAPPERS_TOKEN } from "./registry.js";

interface UserPreferences {
    readonly theme: "light" | "dark";
}

export async function loadPreferences(
    rawJson: string,
    saveToDb: (prefs: UserPreferences) => Promise<void>,
) {
    const mappers = appPatternRegistry.resolve(ERROR_MAPPERS_TOKEN);

    // Frontera síncrona envuelta con el mapeador "json" registrado
    const parsed = mappers.tryCatch("json", () => JSON.parse(rawJson) as UserPreferences);
    const prefs = unwrapOr(parsed, { theme: "light" });

    // Frontera asíncrona envuelta con el mapeador "db" registrado
    const saved = await mappers.fromPromise("db", saveToDb(prefs));
    if (isErr(saved)) {
        // `saved.error` está fuertemente tipado como `AppError`
        return { saved: false, code: saved.error.code, statusCode: saved.error.statusCode };
    }

    return { saved: true, prefs };
}
```

---

## 5. Uso avanzado: `fromPromise`, `mapErr`, `isOk`, alias `Ok`/`Err` y `ErrorMapperRegistry`

Normaliza fallos asíncronos heterogéneos en un único `AppError` usando `fromPromise`, `mapErr` y una instancia dedicada de `ErrorMapperRegistry`.

```ts
import { AppError } from "@co-company/utils/errors";
import {
    Err,
    Ok,
    createErrorMapperRegistry,
    flatMap,
    fromPromise,
    isOk,
    mapErr,
    type Result,
} from "@co-company/utils/patterns";

const remoteMappers = createErrorMapperRegistry<"upstream" | "parse", AppError>({
    upstream: (reason) =>
        AppError.serviceUnavailable(
            reason instanceof Error ? reason.message : "Error de transporte remoto",
        ),
    parse: () => AppError.unprocessable("El servicio remoto devolvió un cuerpo inválido"),
});

interface PricingQuote {
    readonly sku: string;
    readonly priceCents: number;
    readonly fetchedAt: string;
}

async function fetchQuote(sku: string): Promise<Result<PricingQuote, AppError>> {
    const responseResult = await fromPromise(
        fetch(`https://pricing.co-company.com/quotes/${encodeURIComponent(sku)}`),
        (reason) => remoteMappers.map("upstream", reason),
    );

    if (!isOk(responseResult)) {
        return responseResult;
    }

    if (!responseResult.value.ok) {
        return Err(
            AppError.serviceUnavailable(
                `La API de precios respondió HTTP ${responseResult.value.status}`,
            ),
        );
    }

    const bodyResult = await remoteMappers.fromPromise(
        "parse",
        responseResult.value.json() as Promise<{ priceCents?: unknown }>,
    );

    // Enriquece el error con `mapErr` y valida el valor con `flatMap`
    const annotated = mapErr(bodyResult, (appErr) =>
        AppError.unprocessable(`${appErr.message} (sku=${sku})`),
    );

    return flatMap(annotated, (body) =>
        typeof body.priceCents === "number" && body.priceCents > 0
            ? Ok({
                  sku,
                  priceCents: body.priceCents,
                  fetchedAt: Temporal.Now.instant().toString(),
              })
            : Err(AppError.validation(`Falta priceCents positivo para ${sku}`)),
    );
}
```
