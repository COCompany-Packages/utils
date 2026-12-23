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
