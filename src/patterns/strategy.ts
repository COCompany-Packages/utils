export type StrategyFn<TInput, TOutput> = (input: TInput) => TOutput;

export interface CreateStrategyRegistryOptions<TInput, TOutput> {
    readonly fallback?: StrategyFn<TInput, TOutput> | undefined;
    /**
     * When `false`, registering an already-registered key throws an error.
     * Defaults to `true`.
     */
    readonly allowOverwrite?: boolean | undefined;
}

export interface StrategyRegistry<TKey extends string, TInput, TOutput> {
    register(key: TKey, strategy: StrategyFn<TInput, TOutput>): StrategyRegistry<TKey, TInput, TOutput>;
    unregister(key: TKey): boolean;
    has(key: string): key is TKey;
    keys(): readonly TKey[];
    resolve(key: TKey): StrategyFn<TInput, TOutput>;
    execute(key: TKey, input: TInput): TOutput;
    clear(): void;
}

/**
 * Functional Strategy registry with optional fallback strategy.
 */
export function createStrategyRegistry<TKey extends string, TInput, TOutput>(
    initial: Partial<Record<TKey, StrategyFn<TInput, TOutput>>> = {},
    options: CreateStrategyRegistryOptions<TInput, TOutput> = {},
): StrategyRegistry<TKey, TInput, TOutput> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const strategies = new Map<TKey, StrategyFn<TInput, TOutput>>();
    for (const [k, fn] of Object.entries(initial) as Array<[TKey, StrategyFn<TInput, TOutput> | undefined]>) {
        if (fn) {
            strategies.set(k, fn);
        }
    }

    const registry: StrategyRegistry<TKey, TInput, TOutput> = {
        register(key, strategy) {
            if (!allowOverwrite && strategies.has(key)) {
                throw new Error(`Strategy "${key}" is already registered`);
            }
            strategies.set(key, strategy);
            return registry;
        },
        unregister(key) {
            return strategies.delete(key);
        },
        has(key): key is TKey {
            return strategies.has(key as TKey);
        },
        keys() {
            return Array.from(strategies.keys());
        },
        resolve(key) {
            const found = strategies.get(key) ?? options.fallback;
            if (!found) {
                throw new Error(`No strategy registered for key "${key}"`);
            }
            return found;
        },
        execute(key, input) {
            return registry.resolve(key)(input);
        },
        clear() {
            strategies.clear();
        },
    };

    return registry;
}
