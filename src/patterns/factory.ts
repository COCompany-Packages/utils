export type FactoryCreator<TArgs extends readonly unknown[], TResult> = (
    ...args: TArgs
) => TResult;

export interface CreateFactoryOptions {
    /**
     * When `false`, registering an already-registered key throws an error.
     * Defaults to `true`.
     */
    readonly allowOverwrite?: boolean | undefined;
}

export interface FactoryRegistry<
    TKey extends string,
    TArgs extends readonly unknown[],
    TResult,
> {
    register(
        key: TKey,
        creator: FactoryCreator<TArgs, TResult>,
    ): FactoryRegistry<TKey, TArgs, TResult>;
    unregister(key: TKey): boolean;
    has(key: string): key is TKey;
    keys(): readonly TKey[];
    create(key: TKey, ...args: TArgs): TResult;
    clear(): void;
}

/**
 * Functional typed Factory registry for decoupling object instantiation from consumers.
 */
export function createFactory<
    TKey extends string,
    TArgs extends readonly unknown[],
    TResult,
>(
    initial: Partial<Record<TKey, FactoryCreator<TArgs, TResult>>> = {},
    options: CreateFactoryOptions = {},
): FactoryRegistry<TKey, TArgs, TResult> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const creators = new Map<TKey, FactoryCreator<TArgs, TResult>>();
    for (const [k, fn] of Object.entries(initial) as Array<
        [TKey, FactoryCreator<TArgs, TResult> | undefined]
    >) {
        if (fn) {
            creators.set(k, fn);
        }
    }

    const factory: FactoryRegistry<TKey, TArgs, TResult> = {
        register(key, creator) {
            if (!allowOverwrite && creators.has(key)) {
                throw new Error(`Factory creator "${key}" is already registered`);
            }
            creators.set(key, creator);
            return factory;
        },
        unregister(key) {
            return creators.delete(key);
        },
        has(key): key is TKey {
            return creators.has(key as TKey);
        },
        keys() {
            return Array.from(creators.keys());
        },
        create(key, ...args) {
            const creator = creators.get(key);
            if (!creator) {
                throw new Error(`No factory creator registered for key "${key}"`);
            }
            return creator(...args);
        },
        clear() {
            creators.clear();
        },
    };

    return factory;
}
