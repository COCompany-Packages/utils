> **Idioma:** [English](./visitor.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

# Visitor (`@co-company/utils/patterns`)

Utilidades de patrón Visitor exhaustivas en tiempo de compilación y de registro abierto para uniones discriminadas en TypeScript (`{ readonly type: string }`), incluyendo despacho puntual (`visitDiscriminated`), evaluación recursiva de ASTs/árboles (`createTreeVisitor`) y despacho extensible entre archivos (`createVisitorRegistry`).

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

## 1. Propósito y cuándo usarlo

El patrón **Visitor** desacopla las operaciones de las estructuras de datos sobre las que actúan. En TypeScript, los tipos algebraicos se modelan mediante uniones discriminadas (`{ readonly type: "..." }`). En lugar de repetir bloques `switch (node.type)` por toda la aplicación —o añadir métodos a DTOs planos—, este módulo ofrece tres herramientas complementarias:

- **Despacho cerrado y exhaustivo (`createVisitor` y `visitDiscriminated`):** Verificado en compilación para que agregar una nueva variante a la unión genere un error de TypeScript donde falte un manejador. La búsqueda en tiempo de ejecución usa `Object.hasOwn()` para evitar colisiones con la cadena de prototipos (como `"toString"` o `"constructor"`).
- **Recorrido recursivo de árboles/AST (`createTreeVisitor`):** Inyecta un callback tipado `visitChild(child)` en cada manejador para evaluar árboles de expresiones, consultas o bloques de documentos sin código repetitivo.
- **Despacho abierto entre archivos (`createVisitorRegistry`):** Permite que módulos independientes registren dinámicamente manejadores para sus propias variantes `node.type`, con un `fallback` opcional para variantes no registradas.

### Cuándo usarlo

- **Compiladores, constructores de consultas, motores de reglas y ASTs de documentos:** Evaluar, serializar, validar o renderizar nodos discriminados anidados.
- **Renderizado de eventos de dominio o notificaciones:** Agregar nuevos formatos de salida (HTML, Slack, texto plano, auditoría) sin modificar los tipos de los nodos.
- **Arquitecturas de plugins:** Usar `createVisitorRegistry` cuando cada módulo aporta manejadores para sus propios tipos de nodo.

### Cuándo no usarlo

- Si la unión tiene solo 2 variantes simples tratadas en un único lugar, un `if (node.type === ...)` directo es más sencillo.
- Si despachas por una clave de texto simple en vez de un objeto `{ type }`, prefiere `createStrategyRegistry`.

---

## 2. Referencia completa de la API

### Interfaces y tipos

#### `DiscriminatedNode<TType extends string = string>`

Restricción estructural base que deben cumplir todos los nodos manejados por este módulo.

| Propiedad | Tipo | Descripción |
| :--- | :--- | :--- |
| `type` | `readonly TType` | Literal de cadena discriminante que identifica la variante dentro de una unión discriminada. |

#### `VisitorHandlers<TNode extends DiscriminatedNode, TResult, TContext = void>`

Tabla mapeada y exhaustiva de manejadores indexada por cada literal de `TNode["type"]`.

```ts
export type VisitorHandlers<TNode extends DiscriminatedNode, TResult, TContext = void> = {
    readonly [K in TNode["type"]]: (
        node: Extract<TNode, { readonly type: K }>,
        context: TContext,
    ) => TResult;
};
```

#### `VisitorFn<TNode extends DiscriminatedNode, TResult, TContext = void>`

Tipo invocable devuelto por `createVisitor`. Omite el segundo argumento cuando `TContext` es `void`.

```ts
export type VisitorFn<TNode extends DiscriminatedNode, TResult, TContext = void> =
    TContext extends void
        ? (node: TNode) => TResult
        : (node: TNode, context: TContext) => TResult;
```

#### `RecursiveVisitorHandlers<TNode extends DiscriminatedNode, TResult>`

Tabla mapeada y exhaustiva para visitantes recursivos donde cada manejador recibe `visitChild`.

```ts
export type RecursiveVisitorHandlers<TNode extends DiscriminatedNode, TResult> = {
    readonly [K in TNode["type"]]: (
        node: Extract<TNode, { readonly type: K }>,
        visitChild: (child: TNode) => TResult,
    ) => TResult;
};
```

#### `CreateVisitorRegistryOptions<TNode extends DiscriminatedNode, TResult, TContext>`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | Si es `false`, registrar un `type` que ya tiene manejador lanza `Error('Visitor handler for node type "<type>" is already registered')`. |
| `fallback` | `((node: TNode, context: TContext) => TResult) \| undefined` | `undefined` | Manejador alternativo invocado por `visit()` cuando no existe manejador para `node.type`. Si se omite, `visit()` lanza `Error('No visitor handler registered for node type "<node.type>"')`. |

#### `VisitorRegistry<TNode extends DiscriminatedNode, TResult, TContext = void>`

Registro abierto y mutable entre archivos para visitantes.

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register` | `type: K`, `handler: (node: Extract<TNode, { readonly type: K }>, context: TContext) => TResult` | `VisitorRegistry<TNode, TResult, TContext>` | Registra un manejador fuertemente tipado para la variante `K`. Retorna el registro para encadenamiento. Lanza error si `allowOverwrite === false` y `type` ya existe. |
| `unregister` | `type: TNode["type"]` | `boolean` | Elimina el manejador de `type`. Retorna `true` si existía, `false` en caso contrario. |
| `has` | `type: string` | `type is TNode["type"]` | *Type guard* que indica si existe un manejador registrado para `type`. |
| `types` | *(ninguno)* | `readonly TNode["type"][]` | Retorna un arreglo con todos los `type` registrados actualmente. |
| `visit` | `node: TNode`, `...contextArg: TContext extends void ? [] : [context: TContext]` | `TResult` | Despacha `node` a su manejador registrado o a `options.fallback` si existe; de lo contrario lanza `Error('No visitor handler registered for node type "<node.type>"')`. |
| `clear` | *(ninguno)* | `void` | Elimina todos los manejadores registrados. |

---

### Funciones

| Función | Firma | Valores por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createVisitor` | `createVisitor<TNode extends DiscriminatedNode, TResult, TContext = void>(handlers: VisitorHandlers<TNode, TResult, TContext>)` | `TContext = void` | `VisitorFn<TNode, TResult, TContext>` | Crea una función visitante reutilizable y exhaustiva. Verifica `Object.hasOwn(handlers, node.type)` en tiempo de ejecución y lanza `Error('No visitor handler defined for node type "<key>"')` ante variantes desconocidas. |
| `visitDiscriminated` | `visitDiscriminated<TNode extends DiscriminatedNode, TResult, TContext = void>(node: TNode, handlers: VisitorHandlers<TNode, TResult, TContext>, ...contextArg: TContext extends void ? [] : [context: TContext])` | `TContext = void` | `TResult` | Despacho exhaustivo puntual sobre un único nodo sin construir un visitante reutilizable. Usa `Object.hasOwn()` y lanza `Error('No visitor handler defined for node type "<key>"')` si falta el manejador. |
| `createTreeVisitor` | `createTreeVisitor<TNode extends DiscriminatedNode, TResult>(handlers: RecursiveVisitorHandlers<TNode, TResult>)` | *(ninguno)* | `(node: TNode) => TResult` | Crea un visitante recursivo para árboles/ASTs anidados. Pasa `visitChild` a cada manejador. Usa `Object.hasOwn()` y lanza `Error('No tree visitor handler defined for node type "<key>"')` ante variantes desconocidas. |
| `createVisitorRegistry` | `createVisitorRegistry<TNode extends DiscriminatedNode, TResult, TContext = void>(options?: CreateVisitorRegistryOptions<TNode, TResult, TContext>)` | `options = {}` (`allowOverwrite = true`, `fallback = undefined`), `TContext = void` | `VisitorRegistry<TNode, TResult, TContext>` | Crea un registro abierto de visitantes entre archivos con registro dinámico y respaldo opcional. |

---

## 3. Ejemplo de uso independiente

Despacho exhaustivo sobre una unión de eventos de facturación usando `createVisitor` con un contexto tipado (incluyendo zona horaria para formatear `Temporal.Instant`).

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
        return `[${ctx.prefix}] Factura ${node.invoiceId} creada el ${localDate} ($${node.amountUsd.toFixed(2)})`;
    },
    "payment.settled": (node, ctx) =>
        `[${ctx.prefix}] Factura ${node.invoiceId} pagada (ref: ${node.transactionRef})`,
    "payment.failed": (node, ctx) =>
        `[${ctx.prefix}] Falló el pago de la factura ${node.invoiceId}: ${node.reason}`,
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

## 4. Ejemplo multiarchivo de registro y acceso

Utiliza `createVisitorRegistry` cuando módulos independientes administran variantes distintas de una unión discriminada compartida y registran sus manejadores al iniciar la aplicación.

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

// Registro compartido con fallback seguro para variantes aún no montadas
export const notificationRendererRegistry = createVisitorRegistry<
    NotificationNode,
    RenderedMessage,
    RenderOptions
>({
    allowOverwrite: false,
    fallback: (node) => ({
        title: "Notificación",
        body: `Tipo de notificación no manejado: ${node.type}`,
    }),
});
```

### `feature-a.ts` (Registro)

```ts
import { notificationRendererRegistry } from "./registry.js";

// El módulo de logística registra solo su variante; `node` se estrecha automáticamente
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

### `feature-b.ts` (Consumo)

```ts
import {
    notificationRendererRegistry,
    type NotificationNode,
    type RenderOptions,
} from "./registry.js";

export function renderUserNotification(node: NotificationNode, options: RenderOptions) {
    // Despacha al manejador registrado o invoca el fallback configurado
    return notificationRendererRegistry.visit(node, options);
}
```

---

## 5. Uso avanzado: ASTs recursivos (`createTreeVisitor`) y despacho puntual (`visitDiscriminated`)

`createTreeVisitor` pasa `visitChild` a cada manejador para que los árboles recursivos de expresiones se mantengan limpios, exhaustivos y fáciles de componer. Combínalo con `visitDiscriminated` para inspecciones puntuales en línea.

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

// Serializador recursivo de AST que transforma un FilterExpr anidado en una cláusula tipo SQL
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

// Despacho exhaustivo puntual sin crear una función visitante reutilizable
const rootKind = visitDiscriminated(queryAst, {
    eq: () => "hoja-igualdad",
    gt: () => "hoja-rango",
    not: () => "negacion-unaria",
    and: (node) => `conjuncion(${node.children.length})`,
});
// => "conjuncion(2)"
```
