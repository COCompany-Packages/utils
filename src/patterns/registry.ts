declare const PATTERN_TOKEN_BRAND: unique symbol;

/**
 * Strongly-typed unique token used to register and resolve pattern instances across files.
 */
export interface PatternToken<T> {
    readonly id: symbol;
    readonly name: string;
    readonly [PATTERN_TOKEN_BRAND]?: (value: T) => T;
}

export interface PatternRegistryOptions {
    /**
     * When `false`, registering a token already registered in the same scope throws an error.
     * Defaults to `true`.
     */
    readonly allowOverwrite?: boolean | undefined;
}

export interface PatternValueRegistrationOptions<T> {
    /** Optional cleanup hook invoked when the token is unregistered, overwritten, or cleared. */
    readonly onDispose?: ((value: T) => void) | undefined;
}

export interface PatternFactoryRegistrationOptions<T> extends PatternValueRegistrationOptions<T> {
    /**
     * When `true` (default), the factory runs lazily once per scope and caches the instance.
     * When `false`, a fresh instance is created on every `resolve()` call (transient).
     */
    readonly singleton?: boolean | undefined;
}

export type PatternFactoryFn<T> = (registry: PatternRegistry) => T;

export interface PatternRegistry {
    register<T>(
        token: PatternToken<T>,
        value: T,
        options?: PatternValueRegistrationOptions<T>,
    ): PatternRegistry;
    registerFactory<T>(
        token: PatternToken<T>,
        factory: PatternFactoryFn<T>,
        options?: PatternFactoryRegistrationOptions<T>,
    ): PatternRegistry;
    resolve<T>(token: PatternToken<T>): T;
    tryResolve<T>(token: PatternToken<T>): T | undefined;
    has(token: PatternToken<unknown>): boolean;
    hasOwn(token: PatternToken<unknown>): boolean;
    unregister(token: PatternToken<unknown>): boolean;
    tokens(): readonly PatternToken<unknown>[];
    createScope(options?: PatternRegistryOptions): PatternRegistry;
    clear(): void;
    dispose(): void;
}

interface StoredEntry {
    readonly token: PatternToken<unknown>;
    readonly kind: "value" | "factory";
    readonly factory?: PatternFactoryFn<unknown> | undefined;
    readonly singleton: boolean;
    readonly onDispose?: ((value: unknown) => void) | undefined;
    initialized: boolean;
    initializing: boolean;
    value: unknown;
}

/**
 * Creates a strongly-typed unique token for cross-file registration in a `PatternRegistry`.
 */
export function createToken<T>(name: string): PatternToken<T> {
    const trimmed = name.trim();
    const label = trimmed.length > 0 ? trimmed : "anonymous";
    return Object.freeze({
        id: Symbol(label),
        name: label,
    });
}

function buildRegistry(
    options: PatternRegistryOptions,
    parent?: {
        readonly entries: Map<symbol, StoredEntry>;
        readonly registry: PatternRegistry;
    },
): PatternRegistry {
    const allowOverwrite = options.allowOverwrite ?? true;
    const entries = new Map<symbol, StoredEntry>();

    const disposeEntry = (entry: StoredEntry): void => {
        if (entry.initialized && entry.onDispose) {
            entry.onDispose(entry.value);
        }
        entry.initialized = false;
        entry.value = undefined;
    };

    const assertWritable = (token: PatternToken<unknown>): void => {
        if (entries.has(token.id)) {
            if (!allowOverwrite) {
                throw new Error(
                    `Pattern token "${token.name}" is already registered in this registry`,
                );
            }
            const existing = entries.get(token.id)!;
            disposeEntry(existing);
        }
    };

    const resolveEntry = <T>(entry: StoredEntry, activeRegistry: PatternRegistry): T => {
        if (entry.kind === "value") {
            return entry.value as T;
        }
        if (entry.singleton && entry.initialized) {
            return entry.value as T;
        }
        if (entry.initializing) {
            throw new Error(
                `Circular dependency detected while resolving pattern token "${entry.token.name}"`,
            );
        }
        entry.initializing = true;
        try {
            const created = entry.factory!(activeRegistry);
            if (entry.singleton) {
                entry.value = created;
                entry.initialized = true;
            }
            return created as T;
        } finally {
            entry.initializing = false;
        }
    };

    const registry: PatternRegistry = {
        register<T>(
            token: PatternToken<T>,
            value: T,
            regOptions: PatternValueRegistrationOptions<T> = {},
        ): PatternRegistry {
            assertWritable(token as PatternToken<unknown>);
            entries.set(token.id, {
                token: token as PatternToken<unknown>,
                kind: "value",
                singleton: true,
                onDispose: regOptions.onDispose as ((v: unknown) => void) | undefined,
                initialized: true,
                initializing: false,
                value,
            });
            return registry;
        },
        registerFactory<T>(
            token: PatternToken<T>,
            factory: PatternFactoryFn<T>,
            regOptions: PatternFactoryRegistrationOptions<T> = {},
        ): PatternRegistry {
            assertWritable(token as PatternToken<unknown>);
            entries.set(token.id, {
                token: token as PatternToken<unknown>,
                kind: "factory",
                factory: factory as PatternFactoryFn<unknown>,
                singleton: regOptions.singleton ?? true,
                onDispose: regOptions.onDispose as ((v: unknown) => void) | undefined,
                initialized: false,
                initializing: false,
                value: undefined,
            });
            return registry;
        },
        resolve<T>(token: PatternToken<T>): T {
            const own = entries.get(token.id);
            if (own) {
                return resolveEntry<T>(own, registry);
            }
            if (parent) {
                return parent.registry.resolve(token);
            }
            throw new Error(`No pattern registered for token "${token.name}"`);
        },
        tryResolve<T>(token: PatternToken<T>): T | undefined {
            if (!registry.has(token as PatternToken<unknown>)) {
                return undefined;
            }
            return registry.resolve(token);
        },
        has(token: PatternToken<unknown>): boolean {
            return entries.has(token.id) || (parent ? parent.registry.has(token) : false);
        },
        hasOwn(token: PatternToken<unknown>): boolean {
            return entries.has(token.id);
        },
        unregister(token: PatternToken<unknown>): boolean {
            const existing = entries.get(token.id);
            if (!existing) {
                return false;
            }
            disposeEntry(existing);
            entries.delete(token.id);
            return true;
        },
        tokens(): readonly PatternToken<unknown>[] {
            const seen = new Set<symbol>();
            const list: PatternToken<unknown>[] = [];
            for (const entry of entries.values()) {
                seen.add(entry.token.id);
                list.push(entry.token);
            }
            if (parent) {
                for (const token of parent.registry.tokens()) {
                    if (!seen.has(token.id)) {
                        seen.add(token.id);
                        list.push(token);
                    }
                }
            }
            return list;
        },
        createScope(scopeOptions: PatternRegistryOptions = {}): PatternRegistry {
            return buildRegistry(
                { allowOverwrite: scopeOptions.allowOverwrite ?? allowOverwrite },
                { entries, registry },
            );
        },
        clear(): void {
            for (const entry of Array.from(entries.values()).reverse()) {
                disposeEntry(entry);
            }
            entries.clear();
        },
        dispose(): void {
            registry.clear();
        },
    };

    return registry;
}

/**
 * Creates a strongly-typed cross-file registry/container for sharing any pattern
 * instance or lazy factory across modules, with optional child scopes for SSR/per-request isolation.
 */
export function createRegistry(options: PatternRegistryOptions = {}): PatternRegistry {
    return buildRegistry(options);
}
