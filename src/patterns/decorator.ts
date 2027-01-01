/**
 * Functional Decorator combinators + TC39 Stage 3 Decorator type helpers.
 */

export type FunctionDecorator<TArgs extends readonly unknown[], TResult> = (
    fn: (...args: TArgs) => TResult,
) => (...args: TArgs) => TResult;

/** Applies one or more functional decorators around `fn` from left to right (outermost last). */
export function decorate<TArgs extends readonly unknown[], TResult>(
    fn: (...args: TArgs) => TResult,
    ...decorators: readonly FunctionDecorator<TArgs, TResult>[]
): (...args: TArgs) => TResult {
    return decorators.reduce((wrapped, decorator) => decorator(wrapped), fn);
}

/** Wraps a function with `before` and `after` hooks. */
export function withBeforeAfter<TArgs extends readonly unknown[], TResult>(hooks: {
    readonly before?: (...args: TArgs) => void;
    readonly after?: (result: TResult, ...args: TArgs) => void;
}): FunctionDecorator<TArgs, TResult> {
    return (fn) =>
        (...args: TArgs): TResult => {
            hooks.before?.(...args);
            const result = fn(...args);
            hooks.after?.(result, ...args);
            return result;
        };
}

const refIds = new WeakMap<object, number>();
let nextRefId = 1;

function getObjectRefId(obj: object): number {
    let id = refIds.get(obj);
    if (id === undefined) {
        id = nextRefId;
        nextRefId += 1;
        refIds.set(obj, id);
    }
    return id;
}

function serializeMemoArg(value: unknown, seen: WeakSet<object>): string {
    if (value === undefined) return "u:";
    if (value === null) return "null:";
    switch (typeof value) {
        case "number":
            if (Number.isNaN(value)) return "n:NaN";
            if (Object.is(value, -0)) return "n:-0";
            if (value === Infinity) return "n:Inf";
            if (value === -Infinity) return "n:-Inf";
            return `n:${value}`;
        case "bigint":
            return `bi:${value.toString()}`;
        case "boolean":
            return `b:${value}`;
        case "string":
            return `s:${JSON.stringify(value)}`;
        case "symbol":
            return `sym:${String(value)}`;
        case "function":
            return `fn:${getObjectRefId(value)}`;
        case "object": {
            if (seen.has(value)) {
                return `cyc:${getObjectRefId(value)}`;
            }
            seen.add(value);
            try {
                if (Array.isArray(value)) {
                    return `a:[${value.map((item) => serializeMemoArg(item, seen)).join(",")}]`;
                }
                const toJson = (value as { toJSON?: unknown }).toJSON;
                if (typeof toJson === "function") {
                    return `j:${serializeMemoArg(toJson.call(value), seen)}`;
                }
                const proto = Object.getPrototypeOf(value) as unknown;
                if (proto !== Object.prototype && proto !== null) {
                    return `obj:${getObjectRefId(value)}`;
                }
                const record = value as Record<string, unknown>;
                const keys = Object.keys(record).sort();
                return `o:{${keys.map((k) => `${JSON.stringify(k)}:${serializeMemoArg(record[k], seen)}`).join(",")}}`;
            } finally {
                seen.delete(value);
            }
        }
        default:
            return `other:${String(value)}`;
    }
}

function defaultMemoKey(args: readonly unknown[]): string {
    const seen = new WeakSet<object>();
    return args.map((arg) => serializeMemoArg(arg, seen)).join("|");
}

/** Memoizes a pure function using an optional custom cache key serializer. */
export function withMemoize<TArgs extends readonly unknown[], TResult>(
    keyOf: (...args: TArgs) => string = (...args) => defaultMemoKey(args),
): FunctionDecorator<TArgs, TResult> {
    return (fn) => {
        const cache = new Map<string, TResult>();
        return (...args: TArgs): TResult => {
            const key = keyOf(...args);
            if (cache.has(key)) {
                return cache.get(key) as TResult;
            }
            const computed = fn(...args);
            cache.set(key, computed);
            return computed;
        };
    };
}

/** Measures function execution duration using TC39 `Temporal.Now.instant()` (zero `Date`). */
export function withTiming<TArgs extends readonly unknown[], TResult>(
    onMeasured: (durationMs: number, ...args: TArgs) => void,
): FunctionDecorator<TArgs, TResult> {
    return (fn) =>
        (...args: TArgs): TResult => {
            const start = Temporal.Now.instant().epochNanoseconds;
            const measure = (): void => {
                const elapsed =
                    Number(Temporal.Now.instant().epochNanoseconds - start) / 1_000_000;
                onMeasured(elapsed, ...args);
            };
            let isAsync = false;
            try {
                const result = fn(...args);
                if (result instanceof Promise) {
                    isAsync = true;
                    return result.finally(measure) as TResult;
                }
                return result;
            } finally {
                if (!isAsync) {
                    measure();
                }
            }
        };
}

// ─── TC39 Stage 3 Decorator Types ────────────────────────────────────

export type ClassDecoratorFn<T extends abstract new (...args: never[]) => unknown> = (
    target: T,
    context: ClassDecoratorContext<T>,
) => T | void;

export type MethodDecoratorFn<
    This = unknown,
    Args extends unknown[] = unknown[],
    Return = unknown,
> = (
    target: (this: This, ...args: Args) => Return,
    context: ClassMethodDecoratorContext<This, (this: This, ...args: Args) => Return>,
) => ((this: This, ...args: Args) => Return) | void;

export type FieldDecoratorFn<This = unknown, Value = unknown> = (
    target: undefined,
    context: ClassFieldDecoratorContext<This, Value>,
) => ((this: This, initialValue: Value) => Value) | void;

export type GetterDecoratorFn<This = unknown, Value = unknown> = (
    target: (this: This) => Value,
    context: ClassGetterDecoratorContext<This, Value>,
) => ((this: This) => Value) | void;

export type SetterDecoratorFn<This = unknown, Value = unknown> = (
    target: (this: This, value: Value) => void,
    context: ClassSetterDecoratorContext<This, Value>,
) => ((this: This, value: Value) => void) | void;

export type AccessorDecoratorFn<This = unknown, Value = unknown> = (
    target: ClassAccessorDecoratorTarget<This, Value>,
    context: ClassAccessorDecoratorContext<This, Value>,
) => ClassAccessorDecoratorResult<This, Value> | void;

export type DecoratorFactory<TArgs extends unknown[], TDecorator> = (...args: TArgs) => TDecorator;
export type DecoratorMetadata = Record<PropertyKey, unknown>;
export type AnyDecoratorContext =
    | ClassDecoratorContext
    | ClassMethodDecoratorContext
    | ClassFieldDecoratorContext
    | ClassGetterDecoratorContext
    | ClassSetterDecoratorContext
    | ClassAccessorDecoratorContext;

export type AnyFunctionDecorator = FunctionDecorator<readonly unknown[], unknown>;

export interface CreateDecoratorRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
}

export interface DecoratorRegistry<TKey extends string> {
    register<TArgs extends readonly unknown[], TResult>(
        key: TKey,
        decorator: FunctionDecorator<TArgs, TResult>,
    ): DecoratorRegistry<TKey>;
    unregister(key: TKey): boolean;
    has(key: string): key is TKey;
    keys(): readonly TKey[];
    resolve(key: TKey): AnyFunctionDecorator;
    apply<TArgs extends readonly unknown[], TResult>(
        fn: (...args: TArgs) => TResult,
        keys: readonly TKey[],
    ): (...args: TArgs) => TResult;
    clear(): void;
}

/**
 * Cross-file registry of named functional decorators (e.g. `"memoize"`, `"timing"`, `"audit"`)
 * that can be composed in order onto any function via `.apply(fn, ["memoize", "timing"])`.
 */
export function createDecoratorRegistry<TKey extends string>(
    initial: Partial<Record<TKey, AnyFunctionDecorator>> = {},
    options: CreateDecoratorRegistryOptions = {},
): DecoratorRegistry<TKey> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const decoratorsMap = new Map<TKey, AnyFunctionDecorator>();

    for (const [k, dec] of Object.entries(initial) as Array<
        [TKey, AnyFunctionDecorator | undefined]
    >) {
        if (dec) {
            decoratorsMap.set(k, dec);
        }
    }

    const registry: DecoratorRegistry<TKey> = {
        register<TArgs extends readonly unknown[], TResult>(
            key: TKey,
            decorator: FunctionDecorator<TArgs, TResult>,
        ) {
            if (!allowOverwrite && decoratorsMap.has(key)) {
                throw new Error(`Decorator "${key}" is already registered`);
            }
            decoratorsMap.set(key, decorator as unknown as AnyFunctionDecorator);
            return registry;
        },
        unregister(key) {
            return decoratorsMap.delete(key);
        },
        has(key): key is TKey {
            return decoratorsMap.has(key as TKey);
        },
        keys() {
            return Array.from(decoratorsMap.keys());
        },
        resolve(key) {
            const found = decoratorsMap.get(key);
            if (!found) {
                throw new Error(`No decorator registered for key "${key}"`);
            }
            return found;
        },
        apply<TArgs extends readonly unknown[], TResult>(
            fn: (...args: TArgs) => TResult,
            keys: readonly TKey[],
        ): (...args: TArgs) => TResult {
            const resolved = keys.map(
                (key) => registry.resolve(key) as unknown as FunctionDecorator<TArgs, TResult>,
            );
            return decorate(fn, ...resolved);
        },
        clear() {
            decoratorsMap.clear();
        },
    };

    return registry;
}
