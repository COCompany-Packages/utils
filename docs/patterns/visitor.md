> **Language:** **English** | [Español](./visitor.es.md) · [All Patterns](../../src/patterns/README.md)

# Visitor (`@co-company/utils/patterns`)

Compile-time exhaustive and open-registry Visitor helpers for TypeScript discriminated unions (`{ readonly type: string }`), including one-shot dispatch (`visitDiscriminated`), recursive AST/tree evaluation (`createTreeVisitor`), and cross-file open dispatch (`createVisitorRegistry`).

```ts
import {
    createVisitor,
    visitDiscriminated,
    createTreeVisitor,
    createVisitorRegistry,
    type DiscriminatedNode,
    type VisitorHandlers,
    type VisitorFn,
    type RecursiveVisitorHandlers,
    type CreateVisitorRegistryOptions,
    type VisitorRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Purpose & When to Use It

The **Visitor** pattern separates operations from the data structures they operate on. In TypeScript, algebraic data types are modeled as discriminated unions (`{ readonly type: "..." }`). Rather than scattering verbose `switch (node.type)` blocks across the codebase—or adding methods directly onto plain DTOs—this module gives you three complementary tools:

- **Closed exhaustive dispatch (`createVisitor` & `visitDiscriminated`):** Compile-time checked so adding a new union member immediately produces a TypeScript error wherever a handler is missing. Runtime lookup uses `Object.hasOwn()` to avoid prototype-chain spoofing (e.g. `"toString"` or `"constructor"`).
- **Recursive tree/AST traversal (`createTreeVisitor`):** Passes a typed `visitChild(child)` callback into every handler so nested expression trees, query ASTs, or document blocks fold cleanly without boilerplate.
- **Open cross-file dispatch (`createVisitorRegistry`):** Allows decoupled modules to register handlers for specific `node.type` variants dynamically, with an optional `fallback` handler for unknown or unmounted variants.

### When to Use It

- **Compilers, query builders, rule engines, and rich-text/document ASTs:** Evaluate, serialize, validate, or render nested discriminated nodes cleanly.
- **Domain event or notification rendering:** Add new output formats (HTML, Slack, plain text, audit records) without modifying the event/node shapes.
- **Plugin architectures:** Use `createVisitorRegistry` when feature modules contribute handlers for their own node types independently.

### When Not to Use It

- If your union only has 2 simple variants handled in one place, a plain `if (node.type === ...)` is simpler.
- If you are dispatching by a string key rather than a `{ type }` object, prefer `createStrategyRegistry`.

---

## 2. Complete API Reference

### Interfaces & Types

#### `DiscriminatedNode<TType extends string = string>`

Base structural constraint required for all nodes handled by this module.

| Property | Type | Description |
| :--- | :--- | :--- |
| `type` | `readonly TType` | Discriminant string literal identifying the variant of a discriminated union. |

#### `VisitorHandlers<TNode extends DiscriminatedNode, TResult, TContext = void>`

Exhaustive mapped handler table keyed by every literal in `TNode["type"]`.

```ts
export type VisitorHandlers<TNode extends DiscriminatedNode, TResult, TContext = void> = {
    readonly [K in TNode["type"]]: (
        node: Extract<TNode, { readonly type: K }>,
        context: TContext,
    ) => TResult;
};
```

#### `VisitorFn<TNode extends DiscriminatedNode, TResult, TContext = void>`

Callable return type of `createVisitor`. Omits the second parameter when `TContext` is `void`.

```ts
export type VisitorFn<TNode extends DiscriminatedNode, TResult, TContext = void> =
    TContext extends void
        ? (node: TNode) => TResult
        : (node: TNode, context: TContext) => TResult;
```

#### `RecursiveVisitorHandlers<TNode extends DiscriminatedNode, TResult>`

Exhaustive mapped handler table for recursive tree/AST visitors where each handler receives `visitChild`.

```ts
export type RecursiveVisitorHandlers<TNode extends DiscriminatedNode, TResult> = {
    readonly [K in TNode["type"]]: (
        node: Extract<TNode, { readonly type: K }>,
        visitChild: (child: TNode) => TResult,
    ) => TResult;
};
```

#### `CreateVisitorRegistryOptions<TNode extends DiscriminatedNode, TResult, TContext>`

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | When `false`, registering a `type` that already has a handler throws `Error('Visitor handler for node type "<type>" is already registered')`. |
| `fallback` | `((node: TNode, context: TContext) => TResult) \| undefined` | `undefined` | Optional fallback invoked by `visit()` when no handler is registered for `node.type`. If omitted, `visit()` throws `Error('No visitor handler registered for node type "<node.type>"')`. |

#### `VisitorRegistry<TNode extends DiscriminatedNode, TResult, TContext = void>`

Open, mutable cross-file visitor registry.

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register` | `type: K`, `handler: (node: Extract<TNode, { readonly type: K }>, context: TContext) => TResult` | `VisitorRegistry<TNode, TResult, TContext>` | Registers a strongly-typed handler for variant `K`. Returns the registry for chaining. Throws when `allowOverwrite === false` and `type` is already registered. |
| `unregister` | `type: TNode["type"]` | `boolean` | Deletes the handler for `type`. Returns `true` if removed, `false` if not present. |
| `has` | `type: string` | `type is TNode["type"]` | Type guard checking whether a handler is registered for `type`. |
| `types` | *(none)* | `readonly TNode["type"][]` | Returns a snapshot array of all registered node `type` keys. |
| `visit` | `node: TNode`, `...contextArg: TContext extends void ? [] : [context: TContext]` | `TResult` | Dispatches `node` to its registered handler, or `options.fallback` if provided; otherwise throws `Error('No visitor handler registered for node type "<node.type>"')`. |
| `clear` | *(none)* | `void` | Removes all registered handlers. |

---

### Functions

| Function | Signature | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createVisitor` | `createVisitor<TNode extends DiscriminatedNode, TResult, TContext = void>(handlers: VisitorHandlers<TNode, TResult, TContext>)` | `TContext = void` | `VisitorFn<TNode, TResult, TContext>` | Builds a reusable exhaustive visitor function. Checks `Object.hasOwn(handlers, node.type)` at runtime and throws `Error('No visitor handler defined for node type "<key>"')` on unknown variants. |
| `visitDiscriminated` | `visitDiscriminated<TNode extends DiscriminatedNode, TResult, TContext = void>(node: TNode, handlers: VisitorHandlers<TNode, TResult, TContext>, ...contextArg: TContext extends void ? [] : [context: TContext])` | `TContext = void` | `TResult` | One-shot exhaustive dispatch on a single node without allocating a reusable visitor wrapper. Uses `Object.hasOwn()` and throws `Error('No visitor handler defined for node type "<key>"')` if no handler exists. |
| `createTreeVisitor` | `createTreeVisitor<TNode extends DiscriminatedNode, TResult>(handlers: RecursiveVisitorHandlers<TNode, TResult>)` | *(none)* | `(node: TNode) => TResult` | Creates a recursive visitor for nested trees/ASTs. Passes `visitChild` into every handler. Uses `Object.hasOwn()` and throws `Error('No tree visitor handler defined for node type "<key>"')` on unknown variants. |
| `createVisitorRegistry` | `createVisitorRegistry<TNode extends DiscriminatedNode, TResult, TContext = void>(options?: CreateVisitorRegistryOptions<TNode, TResult, TContext>)` | `options = {}` (`allowOverwrite = true`, `fallback = undefined`), `TContext = void` | `VisitorRegistry<TNode, TResult, TContext>` | Creates an open cross-file visitor registry supporting dynamic registration and optional fallback handling. |

---

## 3. Standalone Usage Example

Exhaustive dispatch over a billing event union using `createVisitor` with a typed rendering context (carrying a `Temporal.TimeZoneLike` identifier for formatting).

```ts
import { createVisitor, type DiscriminatedNode } from "@co-company/utils/patterns";

type BillingEvent =
    | (DiscriminatedNode<"invoice.created"> & {
          readonly invoiceId: string;
          readonly amountUsd: number;
          readonly occurredAt: Temporal.Instant;
      })
    | (DiscriminatedNode<"payment.settled"> & {
          readonly invoiceId: string;
          readonly transactionRef: string;
      })
    | (DiscriminatedNode<"payment.failed"> & {
          readonly invoiceId: string;
          readonly reason: string;
      });

interface FormatContext {
    readonly timeZone: string;
    readonly prefix: string;
}

const formatBillingAuditLine = createVisitor<BillingEvent, string, FormatContext>({
    "invoice.created": (node, ctx) => {
        const localDate = node.occurredAt.toZonedDateTimeISO(ctx.timeZone).toPlainDate().toString();
        return `[${ctx.prefix}] Invoice ${node.invoiceId} created on ${localDate} ($${node.amountUsd.toFixed(2)})`;
    },
    "payment.settled": (node, ctx) =>
        `[${ctx.prefix}] Invoice ${node.invoiceId} paid (ref: ${node.transactionRef})`,
    "payment.failed": (node, ctx) =>
        `[${ctx.prefix}] Invoice ${node.invoiceId} payment failed: ${node.reason}`,
});

const line = formatBillingAuditLine(
    {
        type: "invoice.created",
        invoiceId: "INV-9001",
        amountUsd: 149.99,
        occurredAt: Temporal.Now.instant(),
    },
    { timeZone: "America/Bogota", prefix: "BILLING" },
);
```

---

## 4. Multi-File Registration & Access Example

Use `createVisitorRegistry` when independent feature modules own different variants of a shared discriminated union and register their handlers at startup.

### `registry.ts`

```ts
import {
    createVisitorRegistry,
    type DiscriminatedNode,
} from "@co-company/utils/patterns";

export type NotificationNode =
    | (DiscriminatedNode<"order.shipped"> & {
          readonly orderId: string;
          readonly trackingCode: string;
      })
    | (DiscriminatedNode<"security.mfa_enabled"> & {
          readonly userId: string;
          readonly enabledAt: Temporal.Instant;
      });

export interface RenderOptions {
    readonly locale: "en" | "es";
}

export interface RenderedMessage {
    readonly title: string;
    readonly body: string;
}

// Shared open visitor registry with a safe fallback for unmounted variants
export const notificationRendererRegistry = createVisitorRegistry<
    NotificationNode,
    RenderedMessage,
    RenderOptions
>({
    allowOverwrite: false,
    fallback: (node) => ({
        title: "Notification",
        body: `Unhandled notification type: ${node.type}`,
    }),
});
```

### `feature-a.ts` (Registering)

```ts
import { notificationRendererRegistry } from "./registry.js";

// Logistics module registers only the variant it owns; `node` is narrowed automatically
notificationRendererRegistry.register("order.shipped", (node, opts) =>
    opts.locale === "es"
        ? {
              title: `Pedido ${node.orderId} enviado`,
              body: `Código de rastreo: ${node.trackingCode}`,
          }
        : {
              title: `Order ${node.orderId} shipped`,
              body: `Tracking code: ${node.trackingCode}`,
          },
);
```

### `feature-b.ts` (Consuming)

```ts
import {
    notificationRendererRegistry,
    type NotificationNode,
    type RenderOptions,
} from "./registry.js";

export function renderUserNotification(node: NotificationNode, options: RenderOptions) {
    // Dispatches to the registered handler or invokes the configured fallback
    return notificationRendererRegistry.visit(node, options);
}
```

---

## 5. Advanced Usage: Recursive ASTs (`createTreeVisitor`) & One-Shot Dispatch (`visitDiscriminated`)

`createTreeVisitor` threads `visitChild` into every branch handler so recursive expression trees stay flat, exhaustive, and easy to compose. Combine with `visitDiscriminated` for quick inline inspections.

```ts
import {
    createTreeVisitor,
    visitDiscriminated,
    type DiscriminatedNode,
} from "@co-company/utils/patterns";

type FilterExpr =
    | (DiscriminatedNode<"eq"> & { readonly field: string; readonly value: string | number })
    | (DiscriminatedNode<"gt"> & { readonly field: string; readonly value: number })
    | (DiscriminatedNode<"not"> & { readonly operand: FilterExpr })
    | (DiscriminatedNode<"and"> & { readonly children: readonly FilterExpr[] });

// Recursive AST serializer converting a nested FilterExpr tree to a SQL-like predicate
const serializeFilter = createTreeVisitor<FilterExpr, string>({
    eq: (node) =>
        `${node.field} = ${typeof node.value === "string" ? `'${node.value}'` : node.value}`,
    gt: (node) => `${node.field} > ${node.value}`,
    not: (node, visitChild) => `NOT (${visitChild(node.operand)})`,
    and: (node, visitChild) => `(${node.children.map(visitChild).join(" AND ")})`,
});

const queryAst: FilterExpr = {
    type: "and",
    children: [
        { type: "eq", field: "status", value: "active" },
        { type: "not", operand: { type: "gt", field: "risk_score", value: 80 } },
    ],
};

const clause = serializeFilter(queryAst);
// => "(status = 'active' AND NOT (risk_score > 80))"

// One-shot exhaustive dispatch without creating a reusable visitor function
const rootKind = visitDiscriminated(queryAst, {
    eq: () => "leaf-equality",
    gt: () => "leaf-range",
    not: () => "unary-negation",
    and: (node) => `conjunction(${node.children.length})`,
});
// => "conjunction(2)"
```
