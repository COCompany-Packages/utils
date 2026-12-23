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
