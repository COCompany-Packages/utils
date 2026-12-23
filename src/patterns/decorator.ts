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

/** Memoizes a pure function using an optional custom cache key serializer. */
export function withMemoize<TArgs extends readonly unknown[], TResult>(
    keyOf: (...args: TArgs) => string = (...args) => JSON.stringify(args),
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
            const result = fn(...args);
            if (result instanceof Promise) {
                return result.finally(() => {
                    const elapsed = Number(Temporal.Now.instant().epochNanoseconds - start) / 1_000_000;
                    onMeasured(elapsed, ...args);
                }) as TResult;
            }
            const elapsed = Number(Temporal.Now.instant().epochNanoseconds - start) / 1_000_000;
            onMeasured(elapsed, ...args);
            return result;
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
