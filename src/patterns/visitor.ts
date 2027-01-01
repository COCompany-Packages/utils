export interface DiscriminatedNode<TType extends string = string> {
    readonly type: TType;
}

export type VisitorHandlers<TNode extends DiscriminatedNode, TResult, TContext = void> = {
    readonly [K in TNode["type"]]: (
        node: Extract<TNode, { readonly type: K }>,
        context: TContext,
    ) => TResult;
};

export type VisitorFn<TNode extends DiscriminatedNode, TResult, TContext = void> =
    TContext extends void
        ? (node: TNode) => TResult
        : (node: TNode, context: TContext) => TResult;

/**
 * Exhaustive Visitor for discriminated unions (`{ type: "..." }`).
 * Compile-time checked so every variant in `TNode` must provide a handler.
 */
export function createVisitor<TNode extends DiscriminatedNode, TResult, TContext = void>(
    handlers: VisitorHandlers<TNode, TResult, TContext>,
): VisitorFn<TNode, TResult, TContext> {
    return ((node: TNode, context?: TContext): TResult => {
        const key = node.type as TNode["type"];
        if (!Object.hasOwn(handlers, key)) {
            throw new Error(`No visitor handler defined for node type "${String(key)}"`);
        }
        const handler = handlers[key] as (n: TNode, ctx: TContext) => TResult;
        return handler(node, context as TContext);
    }) as VisitorFn<TNode, TResult, TContext>;
}

/** One-shot exhaustive dispatch on a discriminated-union node. */
export function visitDiscriminated<TNode extends DiscriminatedNode, TResult, TContext = void>(
    node: TNode,
    handlers: VisitorHandlers<TNode, TResult, TContext>,
    ...contextArg: TContext extends void ? [] : [context: TContext]
): TResult {
    const key = node.type as TNode["type"];
    if (!Object.hasOwn(handlers, key)) {
        throw new Error(`No visitor handler defined for node type "${String(key)}"`);
    }
    const handler = handlers[key] as (n: TNode, ctx: TContext) => TResult;
    return handler(node, contextArg[0] as TContext);
}

export type RecursiveVisitorHandlers<TNode extends DiscriminatedNode, TResult> = {
    readonly [K in TNode["type"]]: (
        node: Extract<TNode, { readonly type: K }>,
        visitChild: (child: TNode) => TResult,
    ) => TResult;
};

/**
 * Recursive Visitor for ASTs / nested discriminated unions where each handler
 * receives `visitChild` to evaluate sub-nodes cleanly.
 */
export function createTreeVisitor<TNode extends DiscriminatedNode, TResult>(
    handlers: RecursiveVisitorHandlers<TNode, TResult>,
): (node: TNode) => TResult {
    const visit = (node: TNode): TResult => {
        const key = node.type as TNode["type"];
        if (!Object.hasOwn(handlers, key)) {
            throw new Error(`No tree visitor handler defined for node type "${String(key)}"`);
        }
        const handler = handlers[key] as (
            n: TNode,
            visitChild: (child: TNode) => TResult,
        ) => TResult;
        return handler(node, visit);
    };
    return visit;
}

export interface CreateVisitorRegistryOptions<TNode extends DiscriminatedNode, TResult, TContext> {
    readonly allowOverwrite?: boolean | undefined;
    readonly fallback?: ((node: TNode, context: TContext) => TResult) | undefined;
}

export interface VisitorRegistry<TNode extends DiscriminatedNode, TResult, TContext = void> {
    register<K extends TNode["type"]>(
        type: K,
        handler: (node: Extract<TNode, { readonly type: K }>, context: TContext) => TResult,
    ): VisitorRegistry<TNode, TResult, TContext>;
    unregister(type: TNode["type"]): boolean;
    has(type: string): type is TNode["type"];
    types(): readonly TNode["type"][];
    visit(
        node: TNode,
        ...contextArg: TContext extends void ? [] : [context: TContext]
    ): TResult;
    clear(): void;
}

/**
 * Open, cross-file Visitor registry allowing independent modules to register
 * handlers for specific node `type` variants dynamically.
 */
export function createVisitorRegistry<
    TNode extends DiscriminatedNode,
    TResult,
    TContext = void,
>(
    options: CreateVisitorRegistryOptions<TNode, TResult, TContext> = {},
): VisitorRegistry<TNode, TResult, TContext> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const handlers = new Map<
        TNode["type"],
        (node: TNode, context: TContext) => TResult
    >();

    const registry: VisitorRegistry<TNode, TResult, TContext> = {
        register(type, handler) {
            if (!allowOverwrite && handlers.has(type)) {
                throw new Error(`Visitor handler for node type "${type}" is already registered`);
            }
            handlers.set(type, handler as (node: TNode, context: TContext) => TResult);
            return registry;
        },
        unregister(type) {
            return handlers.delete(type);
        },
        has(type): type is TNode["type"] {
            return handlers.has(type as TNode["type"]);
        },
        types() {
            return Array.from(handlers.keys());
        },
        visit(node, ...contextArg) {
            const context = contextArg[0] as TContext;
            const handler = handlers.get(node.type as TNode["type"]);
            if (handler) {
                return handler(node, context);
            }
            if (options.fallback) {
                return options.fallback(node, context);
            }
            throw new Error(`No visitor handler registered for node type "${node.type}"`);
        },
        clear() {
            handlers.clear();
        },
    };

    return registry;
}
