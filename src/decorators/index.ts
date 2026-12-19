/**
 * Pure TypeScript type utilities for native TC39 Stage 3 Decorators (framework-agnostic).
 */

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
