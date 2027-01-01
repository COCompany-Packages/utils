import { toFiniteNonNegativeInt, toFinitePositiveInt } from "../internal/index.js";

/** Groups items from an `AsyncIterable` into fixed-size batches. */
export async function* chunkAsync<T>(
    source: AsyncIterable<T> | Iterable<T>,
    size: number,
): AsyncGenerator<T[], void, undefined> {
    const batchSize = toFinitePositiveInt(size, 1);
    let batch: T[] = [];
    for await (const item of source) {
        batch.push(item);
        if (batch.length >= batchSize) {
            yield batch;
            batch = [];
        }
    }
    if (batch.length > 0) {
        yield batch;
    }
}

/** Transforms each item emitted by an `AsyncIterable` lazily. */
export async function* mapAsync<T, U>(
    source: AsyncIterable<T> | Iterable<T>,
    project: (item: T, index: number) => Promise<U> | U,
): AsyncGenerator<U, void, undefined> {
    let index = 0;
    for await (const item of source) {
        yield await project(item, index);
        index += 1;
    }
}

/** Filters items emitted by an `AsyncIterable` lazily. */
export async function* filterAsync<T>(
    source: AsyncIterable<T> | Iterable<T>,
    predicate: (item: T, index: number) => Promise<boolean> | boolean,
): AsyncGenerator<T, void, undefined> {
    let index = 0;
    for await (const item of source) {
        if (await predicate(item, index)) {
            yield item;
        }
        index += 1;
    }
}

/** Yields at most `limit` items from an `AsyncIterable` and cleanly closes the upstream iterator. */
export async function* takeAsync<T>(
    source: AsyncIterable<T> | Iterable<T>,
    limit: number,
): AsyncGenerator<T, void, undefined> {
    const maxItems = toFiniteNonNegativeInt(limit, 0);
    if (maxItems === 0) {
        return;
    }
    let taken = 0;
    for await (const item of source) {
        yield item;
        taken += 1;
        if (taken >= maxItems) {
            return;
        }
    }
}

/** Materializes all items of an `AsyncIterable` into an array. */
export async function collectAsync<T>(
    source: AsyncIterable<T> | Iterable<T>,
): Promise<T[]> {
    const result: T[] = [];
    for await (const item of source) {
        result.push(item);
    }
    return result;
}

export interface AsyncPageResult<TItem, TCursor> {
    readonly items: readonly TItem[];
    readonly nextCursor?: TCursor | null | undefined;
}

export interface PaginateAsyncOptions<TCursor> {
    readonly initialCursor?: TCursor | undefined;
    readonly maxPages?: number | undefined;
    readonly signal?: AbortSignal | undefined;
}

/**
 * Turns any cursor/token-based paginated API into a lazy `AsyncGenerator` yielding items one by one.
 */
export async function* paginateAsync<TItem, TCursor = string>(
    fetchPage: (cursor: TCursor | undefined) => Promise<AsyncPageResult<TItem, TCursor>>,
    options: PaginateAsyncOptions<TCursor> = {},
): AsyncGenerator<TItem, void, undefined> {
    const maxPages =
        options.maxPages !== undefined
            ? toFinitePositiveInt(options.maxPages, Number.MAX_SAFE_INTEGER)
            : Number.MAX_SAFE_INTEGER;
    let cursor: TCursor | undefined = options.initialCursor;
    let pagesFetched = 0;

    while (pagesFetched < maxPages) {
        if (options.signal?.aborted) {
            throw options.signal.reason ?? new Error("Async pagination aborted");
        }
        const page = await fetchPage(cursor);
        pagesFetched += 1;
        for (const item of page.items) {
            if (options.signal?.aborted) {
                throw options.signal.reason ?? new Error("Async pagination aborted");
            }
            yield item;
        }
        if (page.nextCursor === undefined || page.nextCursor === null) {
            return;
        }
        cursor = page.nextCursor;
    }
}

export type AsyncIteratorFactory<TArgs extends readonly unknown[], TItem> = (
    ...args: TArgs
) => AsyncIterable<TItem>;

export interface CreateAsyncIteratorRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
}

export interface AsyncIteratorRegistry<
    TKey extends string,
    TArgs extends readonly unknown[],
    TItem,
> {
    register(
        key: TKey,
        factory: AsyncIteratorFactory<TArgs, TItem>,
    ): AsyncIteratorRegistry<TKey, TArgs, TItem>;
    unregister(key: TKey): boolean;
    has(key: string): key is TKey;
    keys(): readonly TKey[];
    iterate(key: TKey, ...args: TArgs): AsyncIterable<TItem>;
    clear(): void;
}

/**
 * Cross-file registry of named `AsyncIterable` factories (e.g. paginated feeds,
 * batched database readers, or streaming exporters).
 */
export function createAsyncIteratorRegistry<
    TKey extends string,
    TArgs extends readonly unknown[],
    TItem,
>(
    initial: Partial<Record<TKey, AsyncIteratorFactory<TArgs, TItem>>> = {},
    options: CreateAsyncIteratorRegistryOptions = {},
): AsyncIteratorRegistry<TKey, TArgs, TItem> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const factories = new Map<TKey, AsyncIteratorFactory<TArgs, TItem>>();

    for (const [key, fn] of Object.entries(initial) as Array<
        [TKey, AsyncIteratorFactory<TArgs, TItem> | undefined]
    >) {
        if (fn) {
            factories.set(key, fn);
        }
    }

    const registry: AsyncIteratorRegistry<TKey, TArgs, TItem> = {
        register(key, factory) {
            if (!allowOverwrite && factories.has(key)) {
                throw new Error(`Async iterator "${key}" is already registered`);
            }
            factories.set(key, factory);
            return registry;
        },
        unregister(key) {
            return factories.delete(key);
        },
        has(key): key is TKey {
            return factories.has(key as TKey);
        },
        keys() {
            return Array.from(factories.keys());
        },
        iterate(key, ...args) {
            const factory = factories.get(key);
            if (!factory) {
                throw new Error(`No async iterator registered for key "${key}"`);
            }
            return factory(...args);
        },
        clear() {
            factories.clear();
        },
    };

    return registry;
}
