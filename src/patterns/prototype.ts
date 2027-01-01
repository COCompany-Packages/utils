export type PrototypeCloner<T> = (prototype: Readonly<T>) => T;

export interface CreatePrototypeRegistryOptions<T> {
    /** Custom cloning function (defaults to `structuredClone`). */
    readonly clone?: PrototypeCloner<T> | undefined;
    /**
     * When `false`, registering a duplicate key throws an error.
     * Defaults to `true`.
     */
    readonly allowOverwrite?: boolean | undefined;
}

export interface PrototypeRegistry<TKey extends string, T> {
    register(key: TKey, prototype: T): PrototypeRegistry<TKey, T>;
    unregister(key: TKey): boolean;
    has(key: string): key is TKey;
    keys(): readonly TKey[];
    peek(key: TKey): Readonly<T> | undefined;
    clone(key: TKey, overrides?: Partial<T>): T;
    clear(): void;
}

function defaultClone<T>(value: Readonly<T>): T {
    return structuredClone(value) as T;
}

/**
 * Strongly-typed Prototype registry that stores reusable template instances by key
 * and produces isolated deep clones with optional partial overrides.
 */
export function createPrototypeRegistry<TKey extends string, T extends object>(
    initial: Partial<Record<TKey, T>> = {},
    options: CreatePrototypeRegistryOptions<T> = {},
): PrototypeRegistry<TKey, T> {
    const cloner: PrototypeCloner<T> = options.clone ?? defaultClone;
    const allowOverwrite = options.allowOverwrite ?? true;
    const prototypes = new Map<TKey, T>();

    for (const [key, proto] of Object.entries(initial) as Array<[TKey, T | undefined]>) {
        if (proto !== undefined) {
            prototypes.set(key, cloner(proto));
        }
    }

    const registry: PrototypeRegistry<TKey, T> = {
        register(key, prototype) {
            if (!allowOverwrite && prototypes.has(key)) {
                throw new Error(`Prototype "${key}" is already registered`);
            }
            prototypes.set(key, cloner(prototype));
            return registry;
        },
        unregister(key) {
            return prototypes.delete(key);
        },
        has(key): key is TKey {
            return prototypes.has(key as TKey);
        },
        keys() {
            return Array.from(prototypes.keys());
        },
        peek(key) {
            return prototypes.get(key);
        },
        clone(key, overrides) {
            const proto = prototypes.get(key);
            if (!proto) {
                throw new Error(`No prototype registered for key "${key}"`);
            }
            const copy = cloner(proto);
            if (overrides) {
                return Object.assign(copy, overrides);
            }
            return copy;
        },
        clear() {
            prototypes.clear();
        },
    };

    return registry;
}
