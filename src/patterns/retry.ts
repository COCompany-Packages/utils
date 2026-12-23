import { err, ok, type Result } from "./result.js";

export interface RetryLoggerLike {
    warn?(message: string, context?: Record<string, unknown>): void;
}

export interface RetryOptions {
    /** Maximum number of retry attempts after the initial call (default: 3). */
    readonly maxRetries?: number | undefined;
    /** Base delay in milliseconds for exponential backoff (default: 100). */
    readonly baseDelayMs?: number | undefined;
    /** Upper cap for backoff delay in milliseconds (default: 5000). */
    readonly maxDelayMs?: number | undefined;
    /** Apply jitter to prevent synchronized retry storms (default: true). */
    readonly jitter?: boolean | undefined;
    /** Optional cancellation signal. */
    readonly signal?: AbortSignal | undefined;
    /** Predicate deciding whether an error is retryable (default: always true). */
    readonly shouldRetry?: ((error: unknown, attempt: number) => boolean) | undefined;
    /** Callback invoked before sleeping for each retry attempt. */
    readonly onRetry?: ((info: { readonly attempt: number; readonly delayMs: number; readonly error: unknown }) => void) | undefined;
    /** Optional structured logger (compatible with `@co-company/logger`). */
    readonly logger?: RetryLoggerLike | undefined;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
    if (ms <= 0) {
        return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(signal.reason ?? new Error("Retry aborted"));
            return;
        }
        const onAbort = () => {
            clearTimeout(timer);
            reject(signal?.reason ?? new Error("Retry aborted"));
        };
        const timer = setTimeout(() => {
            signal?.removeEventListener("abort", onAbort);
            resolve();
        }, ms);
        signal?.addEventListener("abort", onAbort, { once: true });
    });
}

function computeDelay(attempt: number, baseDelayMs: number, maxDelayMs: number, jitter: boolean): number {
    const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
    return jitter ? Math.round(exp * (0.5 + Math.random() * 0.5)) : exp;
}

/**
 * Retries an async operation with exponential backoff, optional jitter, `AbortSignal`,
 * and structured `@co-company/logger` notifications.
 */
export async function retry<T>(
    operation: (attempt: number) => Promise<T> | T,
    options: RetryOptions = {},
): Promise<T> {
    const maxRetries = Math.max(0, options.maxRetries ?? 3);
    const baseDelayMs = Math.max(0, options.baseDelayMs ?? 100);
    const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 5000);
    const jitter = options.jitter ?? true;

    let attempt = 0;
    while (true) {
        if (options.signal?.aborted) {
            throw options.signal.reason ?? new Error("Retry aborted");
        }
        try {
            return await operation(attempt);
        } catch (error) {
            const canRetry =
                attempt < maxRetries &&
                !options.signal?.aborted &&
                (options.shouldRetry ? options.shouldRetry(error, attempt) : true);
            if (!canRetry) {
                throw error;
            }
            const delayMs = computeDelay(attempt, baseDelayMs, maxDelayMs, jitter);
            options.onRetry?.({ attempt: attempt + 1, delayMs, error });
            options.logger?.warn?.("Retrying failed operation", {
                attempt: attempt + 1,
                maxRetries,
                delayMs,
                error: error instanceof Error ? error.message : String(error),
            });
            await sleep(delayMs, options.signal);
            attempt += 1;
        }
    }
}

/**
 * Like `retry`, but returns a `Result<T, E>` instead of throwing.
 */
export async function retryResult<T, E = unknown>(
    operation: (attempt: number) => Promise<T> | T,
    options: RetryOptions & { readonly mapError?: (error: unknown) => E } = {},
): Promise<Result<T, E>> {
    try {
        return ok(await retry(operation, options));
    } catch (error) {
        return err(options.mapError ? options.mapError(error) : (error as E));
    }
}
