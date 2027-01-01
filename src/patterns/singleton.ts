export interface SafeSingleton<T> {
    get(): T;
    peek(): T | undefined;
    isInitialized(): boolean;
    reset(): void;
}

export interface CreateSingletonOptions<T> {
    readonly onDispose?: (instance: T) => void;
}

/**
 * Lazy, re-entrancy-safe functional Singleton with explicit `.reset()` for clean test isolation.
 */
export function createSingleton<T>(
    factory: () => T,
    options: CreateSingletonOptions<T> = {},
): SafeSingleton<T> {
    let initialized = false;
    let initializing = false;
    let instance: T | undefined;

    return {
        get(): T {
            if (initialized) {
                return instance as T;
            }
            if (initializing) {
                throw new Error("Circular re-entrant initialization detected in singleton factory");
            }
            initializing = true;
            try {
                instance = factory();
                initialized = true;
                return instance;
            } finally {
                initializing = false;
            }
        },
        peek(): T | undefined {
            return initialized ? instance : undefined;
        },
        isInitialized(): boolean {
            return initialized;
        },
        reset(): void {
            if (initialized && options.onDispose) {
                options.onDispose(instance as T);
            }
            initialized = false;
            instance = undefined;
        },
    };
}

export type SingletonMap<T> = {
    readonly [K in keyof T]: unknown;
};

export interface CreateSingletonRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
}

export interface SingletonRegistry<TSingletons extends SingletonMap<TSingletons>> {
    register<K extends keyof TSingletons & string>(
        key: K,
        factory: () => TSingletons[K],
        options?: CreateSingletonOptions<TSingletons[K]>,
    ): SingletonRegistry<TSingletons>;
    get<K extends keyof TSingletons & string>(key: K): TSingletons[K];
    peek<K extends keyof TSingletons & string>(key: K): TSingletons[K] | undefined;
    isInitialized<K extends keyof TSingletons & string>(key: K): boolean;
    has<K extends keyof TSingletons & string>(key: K): boolean;
    keys(): readonly (keyof TSingletons & string)[];
    reset<K extends keyof TSingletons & string>(key?: K): void;
    unregister<K extends keyof TSingletons & string>(key: K): boolean;
    clear(): void;
}

/**
 * Cross-file registry of named lazy `SafeSingleton` instances with centralized `.reset()` for tests.
 */
export function createSingletonRegistry<TSingletons extends SingletonMap<TSingletons>>(
    options: CreateSingletonRegistryOptions = {},
): SingletonRegistry<TSingletons> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const singletons = new Map<string, SafeSingleton<unknown>>();

    const registry: SingletonRegistry<TSingletons> = {
        register<K extends keyof TSingletons & string>(
            key: K,
            factory: () => TSingletons[K],
            regOptions?: CreateSingletonOptions<TSingletons[K]>,
        ) {
            if (singletons.has(key)) {
                if (!allowOverwrite) {
                    throw new Error(`Singleton "${key}" is already registered`);
                }
                singletons.get(key)!.reset();
            }
            singletons.set(
                key,
                createSingleton(
                    factory as () => unknown,
                    regOptions as CreateSingletonOptions<unknown> | undefined,
                ),
            );
            return registry;
        },
        get<K extends keyof TSingletons & string>(key: K): TSingletons[K] {
            const entry = singletons.get(key);
            if (!entry) {
                throw new Error(`No singleton registered for key "${key}"`);
            }
            return entry.get() as TSingletons[K];
        },
        peek<K extends keyof TSingletons & string>(key: K): TSingletons[K] | undefined {
            return singletons.get(key)?.peek() as TSingletons[K] | undefined;
        },
        isInitialized<K extends keyof TSingletons & string>(key: K): boolean {
            return singletons.get(key)?.isInitialized() ?? false;
        },
        has<K extends keyof TSingletons & string>(key: K): boolean {
            return singletons.has(key);
        },
        keys(): readonly (keyof TSingletons & string)[] {
            return Array.from(singletons.keys()) as Array<keyof TSingletons & string>;
        },
        reset<K extends keyof TSingletons & string>(key?: K): void {
            if (key !== undefined) {
                singletons.get(key)?.reset();
                return;
            }
            for (const entry of singletons.values()) {
                entry.reset();
            }
        },
        unregister<K extends keyof TSingletons & string>(key: K): boolean {
            const entry = singletons.get(key);
            if (!entry) return false;
            entry.reset();
            return singletons.delete(key);
        },
        clear(): void {
            for (const entry of singletons.values()) {
                entry.reset();
            }
            singletons.clear();
        },
    };

    return registry;
}
