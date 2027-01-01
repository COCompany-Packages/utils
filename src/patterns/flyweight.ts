import { toFinitePositiveInt } from "../internal/index.js";
import { stableSerialize } from "../object/index.js";

export interface FlyweightPoolStats {
    readonly size: number;
    readonly hits: number;
    readonly misses: number;
    readonly evictions: number;
}

export interface CreateFlyweightPoolOptions<TState, TInstance> {
    /** Custom key serializer (defaults to deterministic `stableSerialize`). */
    readonly keyOf?: ((state: TState) => string) | undefined;
    /** Optional LRU capacity cap; when exceeded, the least-recently-used entry is evicted. */
    readonly maxSize?: number | undefined;
    /** Freeze created object instances to protect shared intrinsic state (default: `true`). */
    readonly freeze?: boolean | undefined;
    /** Optional hook called when an instance is evicted, deleted, or cleared. */
    readonly onEvict?: ((instance: TInstance, key: string) => void) | undefined;
}

export interface FlyweightPool<TState, TInstance> {
    get(state: TState): TInstance;
    has(state: TState): boolean;
    delete(state: TState): boolean;
    clear(): void;
    keys(): readonly string[];
    readonly size: number;
    readonly stats: FlyweightPoolStats;
}

/**
 * Strongly-typed Flyweight pool sharing immutable intrinsic instances by canonical state key,
 * with optional bounded LRU eviction and hit/miss metrics.
 */
export function createFlyweightPool<TState, TInstance>(
    factory: (state: TState) => TInstance,
    options: CreateFlyweightPoolOptions<TState, TInstance> = {},
): FlyweightPool<TState, TInstance> {
    const keyOf = options.keyOf ?? ((state: TState) => stableSerialize(state));
    const maxSize =
        options.maxSize !== undefined
            ? toFinitePositiveInt(options.maxSize, Number.MAX_SAFE_INTEGER)
            : undefined;
    const shouldFreeze = options.freeze ?? true;

    const pool = new Map<string, TInstance>();
    let hits = 0;
    let misses = 0;
    let evictions = 0;

    return {
        get(state: TState): TInstance {
            const key = keyOf(state);
            if (pool.has(key)) {
                hits += 1;
                const existing = pool.get(key) as TInstance;
                // Refresh LRU recency
                pool.delete(key);
                pool.set(key, existing);
                return existing;
            }
            misses += 1;
            const created = factory(state);
            if (shouldFreeze && created !== null && typeof created === "object") {
                Object.freeze(created);
            }
            pool.set(key, created);
            if (maxSize !== undefined && pool.size > maxSize) {
                const oldestKey = pool.keys().next().value;
                if (oldestKey !== undefined) {
                    const evicted = pool.get(oldestKey) as TInstance;
                    pool.delete(oldestKey);
                    evictions += 1;
                    options.onEvict?.(evicted, oldestKey);
                }
            }
            return created;
        },
        has(state: TState): boolean {
            return pool.has(keyOf(state));
        },
        delete(state: TState): boolean {
            const key = keyOf(state);
            if (!pool.has(key)) {
                return false;
            }
            const existing = pool.get(key) as TInstance;
            pool.delete(key);
            options.onEvict?.(existing, key);
            return true;
        },
        clear(): void {
            if (options.onEvict) {
                for (const [key, instance] of pool.entries()) {
                    options.onEvict(instance, key);
                }
            }
            pool.clear();
        },
        keys(): readonly string[] {
            return Array.from(pool.keys());
        },
        get size(): number {
            return pool.size;
        },
        get stats(): FlyweightPoolStats {
            return {
                size: pool.size,
                hits,
                misses,
                evictions,
            };
        },
    };
}
