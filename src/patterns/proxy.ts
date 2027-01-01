import { stableSerialize } from "../object/index.js";

/**
 * Creates a transparent lazy-initialization Proxy around `factory()`.
 * The underlying target is only created upon the first property access or method call.
 */
export function createLazyProxy<T extends object>(factory: () => T): T {
    let initialized = false;
    let instance: T | undefined;

    const resolve = (): T => {
        if (!initialized) {
            instance = factory();
            initialized = true;
        }
        return instance as T;
    };

    return new Proxy({} as T, {
        get(_target, prop) {
            const target = resolve();
            const value = Reflect.get(target, prop, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
        set(_target, prop, value) {
            return Reflect.set(resolve(), prop, value);
        },
        has(_target, prop) {
            return Reflect.has(resolve(), prop);
        },
        deleteProperty(_target, prop) {
            return Reflect.deleteProperty(resolve(), prop);
        },
        ownKeys() {
            return Reflect.ownKeys(resolve());
        },
        getOwnPropertyDescriptor(_target, prop) {
            const desc = Reflect.getOwnPropertyDescriptor(resolve(), prop);
            return desc ? { ...desc, configurable: true } : undefined;
        },
        getPrototypeOf() {
            return Reflect.getPrototypeOf(resolve());
        },
    });
}

export interface AccessProxyOptions<T extends object> {
    /** Block all writes and deletes (default: `false`). */
    readonly readOnly?: boolean | undefined;
    /** Optional predicate validating read access to a property; returning `false` throws. */
    readonly canRead?: ((prop: PropertyKey, target: T) => boolean) | undefined;
    /** Optional predicate validating write/delete access to a property; returning `false` throws. */
    readonly canWrite?: ((prop: PropertyKey, value: unknown, target: T) => boolean) | undefined;
    /** Optional audit hook called after a property is read. */
    readonly onRead?: ((prop: PropertyKey, value: unknown) => void) | undefined;
    /** Optional audit hook called after a property is mutated. */
    readonly onWrite?: ((prop: PropertyKey, value: unknown) => void) | undefined;
}

/**
 * Creates a Protection / Access-Control Proxy enforcing read-only mode,
 * per-property read/write guards, and audit hooks.
 */
export function createAccessProxy<T extends object>(
    target: T,
    options: AccessProxyOptions<T> = {},
): T {
    return new Proxy(target, {
        get(obj, prop) {
            if (options.canRead && !options.canRead(prop, obj)) {
                throw new Error(`Read access denied for property "${String(prop)}"`);
            }
            const value = Reflect.get(obj, prop, obj);
            options.onRead?.(prop, value);
            return typeof value === "function" ? value.bind(obj) : value;
        },
        set(obj, prop, value) {
            if (options.readOnly) {
                throw new TypeError(`Cannot modify property "${String(prop)}" on read-only proxy`);
            }
            if (options.canWrite && !options.canWrite(prop, value, obj)) {
                throw new Error(`Write access denied for property "${String(prop)}"`);
            }
            const ok = Reflect.set(obj, prop, value, obj);
            if (ok) {
                options.onWrite?.(prop, value);
            }
            return ok;
        },
        deleteProperty(obj, prop) {
            if (options.readOnly) {
                throw new TypeError(`Cannot delete property "${String(prop)}" on read-only proxy`);
            }
            if (options.canWrite && !options.canWrite(prop, undefined, obj)) {
                throw new Error(`Delete access denied for property "${String(prop)}"`);
            }
            return Reflect.deleteProperty(obj, prop);
        },
    });
}

export interface CachingProxyOptions<T extends object> {
    /** Method names whose results should be cached (defaults to all callable methods). */
    readonly methods?: readonly (keyof T & string)[] | undefined;
    /** Optional TTL in milliseconds computed via TC39 `Temporal.Now.instant()`. */
    readonly ttlMs?: number | undefined;
    /** Custom cache key serializer (defaults to `stableSerialize`). */
    readonly keyOf?: ((method: string, args: readonly unknown[]) => string) | undefined;
}

export interface CachingProxyHandle<T extends object> {
    readonly proxy: T;
    invalidate(method?: keyof T & string): void;
    clearCache(): void;
    readonly cacheSize: number;
}

/**
 * Creates a Caching Proxy that memoizes sync/async method calls on `target`
 * with optional TC39 `Temporal`-based TTL and rejected-promise eviction.
 */
export function createCachingProxy<T extends object>(
    target: T,
    options: CachingProxyOptions<T> = {},
): CachingProxyHandle<T> {
    const allowedMethods = options.methods ? new Set<PropertyKey>(options.methods) : null;
    const ttlMs =
        options.ttlMs !== undefined && Number.isFinite(options.ttlMs) && options.ttlMs > 0
            ? options.ttlMs
            : undefined;
    const keyOf =
        options.keyOf ?? ((method: string, args: readonly unknown[]) => `${method}:${stableSerialize(args)}`);

    interface CacheRecord {
        readonly method: string;
        readonly value: unknown;
        readonly expiresAtMs: number | undefined;
    }

    const cache = new Map<string, CacheRecord>();

    const isExpired = (record: CacheRecord): boolean =>
        record.expiresAtMs !== undefined &&
        Temporal.Now.instant().epochMilliseconds >= record.expiresAtMs;

    const proxy = new Proxy(target, {
        get(obj, prop) {
            const raw = Reflect.get(obj, prop, obj);
            if (typeof raw !== "function") {
                return raw;
            }
            if (allowedMethods && !allowedMethods.has(prop)) {
                return raw.bind(obj);
            }
            const methodName = String(prop);
            return (...args: unknown[]): unknown => {
                const key = keyOf(methodName, args);
                const cached = cache.get(key);
                if (cached && !isExpired(cached)) {
                    return cached.value;
                }
                if (cached) {
                    cache.delete(key);
                }
                const result = (raw as (...a: unknown[]) => unknown).apply(obj, args);
                const expiresAtMs =
                    ttlMs !== undefined
                        ? Temporal.Now.instant().epochMilliseconds + ttlMs
                        : undefined;
                cache.set(key, { method: methodName, value: result, expiresAtMs });
                if (result instanceof Promise) {
                    result.catch(() => {
                        if (cache.get(key)?.value === result) {
                            cache.delete(key);
                        }
                    });
                }
                return result;
            };
        },
    });

    return {
        proxy,
        invalidate(method?: keyof T & string): void {
            if (!method) {
                cache.clear();
                return;
            }
            for (const [k, rec] of cache.entries()) {
                if (rec.method === method) {
                    cache.delete(k);
                }
            }
        },
        clearCache(): void {
            cache.clear();
        },
        get cacheSize(): number {
            return cache.size;
        },
    };
}

export type ProxyWrapper<T extends object = object> = (target: T) => T;

export interface CreateProxyRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
}

export interface ProxyRegistry<TKey extends string> {
    register<T extends object>(key: TKey, wrapper: ProxyWrapper<T>): ProxyRegistry<TKey>;
    unregister(key: TKey): boolean;
    has(key: string): key is TKey;
    keys(): readonly TKey[];
    wrap<T extends object>(target: T, keyOrKeys: TKey | readonly TKey[]): T;
    clear(): void;
}

/**
 * Cross-file registry of reusable Proxy wrappers (access control, logging, caching, lazy)
 * that can be composed in order onto any target object.
 */
export function createProxyRegistry<TKey extends string>(
    initial: Partial<Record<TKey, ProxyWrapper>> = {},
    options: CreateProxyRegistryOptions = {},
): ProxyRegistry<TKey> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const wrappers = new Map<TKey, ProxyWrapper>();

    for (const [k, fn] of Object.entries(initial) as Array<[TKey, ProxyWrapper | undefined]>) {
        if (fn) {
            wrappers.set(k, fn);
        }
    }

    const registry: ProxyRegistry<TKey> = {
        register<T extends object>(key: TKey, wrapper: ProxyWrapper<T>) {
            if (!allowOverwrite && wrappers.has(key)) {
                throw new Error(`Proxy wrapper "${key}" is already registered`);
            }
            wrappers.set(key, wrapper as unknown as ProxyWrapper);
            return registry;
        },
        unregister(key) {
            return wrappers.delete(key);
        },
        has(key): key is TKey {
            return wrappers.has(key as TKey);
        },
        keys() {
            return Array.from(wrappers.keys());
        },
        wrap<T extends object>(target: T, keyOrKeys: TKey | readonly TKey[]): T {
            const keys = Array.isArray(keyOrKeys) ? (keyOrKeys as readonly TKey[]) : [keyOrKeys as TKey];
            let current: object = target;
            for (const key of keys) {
                const wrapper = wrappers.get(key);
                if (!wrapper) {
                    throw new Error(`No proxy wrapper registered for key "${key}"`);
                }
                current = wrapper(current);
            }
            return current as T;
        },
        clear() {
            wrappers.clear();
        },
    };

    return registry;
}
