import type { AppError } from "../errors/index.js";

export interface OkResult<T> {
    readonly ok: true;
    readonly value: T;
}

export interface ErrResult<E> {
    readonly ok: false;
    readonly error: E;
}

export type Result<T, E = AppError> = OkResult<T> | ErrResult<E>;

/** Creates a successful `Result`. */
export function ok<T>(value: T): OkResult<T> {
    return { ok: true, value };
}

/** Creates a failed `Result`. */
export function err<E>(error: E): ErrResult<E> {
    return { ok: false, error };
}

/** PascalCase factory alias for `ok`. */
export const Ok = ok;

/** PascalCase factory alias for `err`. */
export const Err = err;

export function isOk<T, E>(result: Result<T, E>): result is OkResult<T> {
    return result.ok;
}

export function isErr<T, E>(result: Result<T, E>): result is ErrResult<E> {
    return !result.ok;
}

export function unwrapOr<T, E>(result: Result<T, E>, fallback: T): T {
    return result.ok ? result.value : fallback;
}

/** Transforms the success value while preserving errors unchanged. */
export function map<T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> {
    return result.ok ? ok(fn(result.value)) : result;
}

/** Chains a computation that itself returns a `Result`. */
export function flatMap<T, U, E, E2 = E>(
    result: Result<T, E>,
    fn: (value: T) => Result<U, E2>,
): Result<U, E | E2> {
    return result.ok ? fn(result.value) : result;
}

/** Transforms the error value while preserving successes unchanged. */
export function mapErr<T, E, F>(result: Result<T, E>, fn: (error: E) => F): Result<T, F> {
    return result.ok ? result : err(fn(result.error));
}

/** Pattern-matches exhaustively over `Ok` and `Err` branches. */
export function match<T, E, R>(
    result: Result<T, E>,
    handlers: {
        readonly ok: (value: T) => R;
        readonly err: (error: E) => R;
    },
): R {
    return result.ok ? handlers.ok(result.value) : handlers.err(result.error);
}

/** Wraps a `Promise` into a `Promise<Result<T, E>>` without rejecting. */
export async function fromPromise<T, E = unknown>(
    promise: Promise<T>,
    mapError?: (reason: unknown) => E,
): Promise<Result<T, E>> {
    try {
        return ok(await promise);
    } catch (reason) {
        return err(mapError ? mapError(reason) : (reason as E));
    }
}

/** Executes a synchronous function catching exceptions into `Err`. */
export function tryCatch<T, E = unknown>(
    fn: () => T,
    mapError?: (reason: unknown) => E,
): Result<T, E> {
    try {
        return ok(fn());
    } catch (reason) {
        return err(mapError ? mapError(reason) : (reason as E));
    }
}

/** Combines a tuple/array of `Result` values into a single `Result` of values, failing on the first `Err`. */
export function all<const TResults extends readonly Result<unknown, unknown>[]>(
    results: TResults,
): Result<
    { [K in keyof TResults]: TResults[K] extends Result<infer V, unknown> ? V : never },
    TResults[number] extends Result<unknown, infer E> ? E : never
> {
    const values: unknown[] = [];
    for (const item of results) {
        if (!item.ok) {
            return item as ErrResult<
                TResults[number] extends Result<unknown, infer E> ? E : never
            >;
        }
        values.push(item.value);
    }
    return ok(
        values as {
            [K in keyof TResults]: TResults[K] extends Result<infer V, unknown> ? V : never;
        },
    );
}

export type ErrorMapperFn<E> = (reason: unknown) => E;

export interface CreateErrorMapperRegistryOptions<E> {
    readonly fallback?: ErrorMapperFn<E> | undefined;
    readonly allowOverwrite?: boolean | undefined;
}

export interface ErrorMapperRegistry<TKey extends string, E = AppError> {
    register(key: TKey, mapper: ErrorMapperFn<E>): ErrorMapperRegistry<TKey, E>;
    unregister(key: TKey): boolean;
    has(key: string): key is TKey;
    keys(): readonly TKey[];
    resolve(key: TKey): ErrorMapperFn<E>;
    map(key: TKey, reason: unknown): E;
    tryCatch<T>(key: TKey, fn: () => T): Result<T, E>;
    fromPromise<T>(key: TKey, promise: Promise<T>): Promise<Result<T, E>>;
    clear(): void;
}

/**
 * Cross-file registry of named error mappers for normalizing exceptions into typed
 * `Result<T, E>` errors across domain boundaries (`"http"`, `"db"`, `"validation"`, etc.).
 */
export function createErrorMapperRegistry<TKey extends string, E = AppError>(
    initial: Partial<Record<TKey, ErrorMapperFn<E>>> = {},
    options: CreateErrorMapperRegistryOptions<E> = {},
): ErrorMapperRegistry<TKey, E> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const mappers = new Map<TKey, ErrorMapperFn<E>>();

    for (const [k, fn] of Object.entries(initial) as Array<[TKey, ErrorMapperFn<E> | undefined]>) {
        if (fn) {
            mappers.set(k, fn);
        }
    }

    const registry: ErrorMapperRegistry<TKey, E> = {
        register(key, mapper) {
            if (!allowOverwrite && mappers.has(key)) {
                throw new Error(`Error mapper "${key}" is already registered`);
            }
            mappers.set(key, mapper);
            return registry;
        },
        unregister(key) {
            return mappers.delete(key);
        },
        has(key): key is TKey {
            return mappers.has(key as TKey);
        },
        keys() {
            return Array.from(mappers.keys());
        },
        resolve(key) {
            const found = mappers.get(key) ?? options.fallback;
            if (!found) {
                throw new Error(`No error mapper registered for key "${key}"`);
            }
            return found;
        },
        map(key, reason) {
            return registry.resolve(key)(reason);
        },
        tryCatch<T>(key: TKey, fn: () => T): Result<T, E> {
            return tryCatch(fn, registry.resolve(key));
        },
        fromPromise<T>(key: TKey, promise: Promise<T>): Promise<Result<T, E>> {
            return fromPromise(promise, registry.resolve(key));
        },
        clear() {
            mappers.clear();
        },
    };

    return registry;
}
