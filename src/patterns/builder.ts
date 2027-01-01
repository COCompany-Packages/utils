export interface FluentBuilder<T extends Record<string, unknown>> {
    with<K extends keyof T>(key: K, value: T[K]): FluentBuilder<T>;
    merge(patch: Partial<T>): FluentBuilder<T>;
    when(condition: boolean, apply: (builder: FluentBuilder<T>) => FluentBuilder<T>): FluentBuilder<T>;
    build(): Readonly<T>;
}

/**
 * Immutable functional fluent Builder with optional validation on `.build()`.
 */
export function createBuilder<T extends Record<string, unknown>>(
    defaults: T,
    validate?: (value: T) => void,
): FluentBuilder<T> {
    const make = (state: T): FluentBuilder<T> => ({
        with(key, value) {
            return make({ ...state, [key]: value });
        },
        merge(patch) {
            return make({ ...state, ...patch });
        },
        when(condition, apply) {
            return condition ? apply(make(state)) : make(state);
        },
        build() {
            const result = { ...state };
            validate?.(result);
            return Object.freeze(result);
        },
    });

    return make({ ...defaults });
}

export type BuilderMap<T> = {
    readonly [K in keyof T]: Record<string, unknown>;
};

export interface CreateBuilderRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
}

export interface BuilderRegistry<TBuilders extends BuilderMap<TBuilders>> {
    register<K extends keyof TBuilders & string>(
        key: K,
        factory: () => FluentBuilder<TBuilders[K]>,
    ): BuilderRegistry<TBuilders>;
    unregister<K extends keyof TBuilders & string>(key: K): boolean;
    has<K extends keyof TBuilders & string>(key: K): boolean;
    keys(): readonly (keyof TBuilders & string)[];
    use<K extends keyof TBuilders & string>(key: K): FluentBuilder<TBuilders[K]>;
    clear(): void;
}

/**
 * Cross-file registry of named `FluentBuilder` presets so any module can start
 * building from shared defaults and validation rules.
 */
export function createBuilderRegistry<TBuilders extends BuilderMap<TBuilders>>(
    options: CreateBuilderRegistryOptions = {},
): BuilderRegistry<TBuilders> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const builders = new Map<string, () => FluentBuilder<Record<string, unknown>>>();

    const registry: BuilderRegistry<TBuilders> = {
        register<K extends keyof TBuilders & string>(
            key: K,
            factory: () => FluentBuilder<TBuilders[K]>,
        ) {
            if (!allowOverwrite && builders.has(key)) {
                throw new Error(`Builder "${key}" is already registered`);
            }
            builders.set(key, factory as () => FluentBuilder<Record<string, unknown>>);
            return registry;
        },
        unregister<K extends keyof TBuilders & string>(key: K): boolean {
            return builders.delete(key);
        },
        has<K extends keyof TBuilders & string>(key: K): boolean {
            return builders.has(key);
        },
        keys(): readonly (keyof TBuilders & string)[] {
            return Array.from(builders.keys()) as Array<keyof TBuilders & string>;
        },
        use<K extends keyof TBuilders & string>(key: K): FluentBuilder<TBuilders[K]> {
            const factory = builders.get(key);
            if (!factory) {
                throw new Error(`No builder registered for key "${key}"`);
            }
            return factory() as FluentBuilder<TBuilders[K]>;
        },
        clear(): void {
            builders.clear();
        },
    };

    return registry;
}
