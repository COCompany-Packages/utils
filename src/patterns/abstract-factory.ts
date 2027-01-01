export type ProductCreator<TArgs extends readonly unknown[] = readonly unknown[], TProduct = unknown> = (
    ...args: TArgs
) => TProduct;

export type ProductFactoryMap<TProducts> = {
    readonly [K in keyof TProducts]: ProductCreator<never, unknown>;
};

export type ProductArgs<TCreator> = TCreator extends (...args: infer TArgs) => unknown
    ? TArgs
    : never;

export type ProductReturn<TCreator> = TCreator extends (...args: never[]) => infer TResult
    ? TResult
    : never;

export interface CreateAbstractFactoryOptions {
    /**
     * When `false`, registering a family key that already exists throws an error.
     * Defaults to `true`.
     */
    readonly allowOverwrite?: boolean | undefined;
}

export interface AbstractFactoryRegistry<
    TFamily extends string,
    TProducts extends Record<keyof TProducts, (...args: never[]) => unknown>,
> {
    registerFamily(
        family: TFamily,
        creators: TProducts,
    ): AbstractFactoryRegistry<TFamily, TProducts>;
    unregisterFamily(family: TFamily): boolean;
    hasFamily(family: string): family is TFamily;
    families(): readonly TFamily[];
    getFamily(family: TFamily): Readonly<TProducts>;
    create<K extends keyof TProducts & string>(
        family: TFamily,
        product: K,
        ...args: ProductArgs<TProducts[K]>
    ): ProductReturn<TProducts[K]>;
    clear(): void;
}

/**
 * Strongly-typed Abstract Factory registry for grouping coherent families of
 * product creators (for example `"aws"` vs `"local"` providing `{ storage, queue, mailer }`).
 */
export function createAbstractFactory<
    TFamily extends string,
    TProducts extends Record<keyof TProducts, (...args: never[]) => unknown>,
>(
    initial: Partial<Record<TFamily, TProducts>> = {},
    options: CreateAbstractFactoryOptions = {},
): AbstractFactoryRegistry<TFamily, TProducts> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const familiesMap = new Map<TFamily, Readonly<TProducts>>();

    for (const [family, creators] of Object.entries(initial) as Array<
        [TFamily, TProducts | undefined]
    >) {
        if (creators) {
            familiesMap.set(family, Object.freeze({ ...creators }));
        }
    }

    const registry: AbstractFactoryRegistry<TFamily, TProducts> = {
        registerFamily(family, creators) {
            if (!allowOverwrite && familiesMap.has(family)) {
                throw new Error(`Abstract factory family "${family}" is already registered`);
            }
            familiesMap.set(family, Object.freeze({ ...creators }));
            return registry;
        },
        unregisterFamily(family) {
            return familiesMap.delete(family);
        },
        hasFamily(family): family is TFamily {
            return familiesMap.has(family as TFamily);
        },
        families() {
            return Array.from(familiesMap.keys());
        },
        getFamily(family) {
            const found = familiesMap.get(family);
            if (!found) {
                throw new Error(`No abstract factory family registered for "${family}"`);
            }
            return found;
        },
        create(family, product, ...args) {
            const creators = registry.getFamily(family);
            const creator = creators[product] as unknown as ((...a: unknown[]) => unknown) | undefined;
            if (typeof creator !== "function") {
                throw new Error(
                    `No product creator "${product}" found in abstract factory family "${family}"`,
                );
            }
            return creator(...args) as ProductReturn<TProducts[typeof product]>;
        },
        clear() {
            familiesMap.clear();
        },
    };

    return registry;
}
