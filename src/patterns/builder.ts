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
