# Patrón Composite (`composite.ts`)

> **Idioma:** [English](./composite.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Árboles jerárquicos inmutables (`createTreeNode`, `walkTree`, `mapTree`, `filterTree`, `findTreeNode`, `reduceTree`, `flattenTree`) y reglas de negocio componibles **Composite Specification** (`spec`, `andSpec`, `orSpec`, `notSpec`, `createSpecificationRegistry`) para tratar elementos individuales y composiciones anidadas de forma uniforme.

---

## Propósito y cuándo usarlo

El patrón Composite permite que el código cliente trate nodos hoja y composiciones anidadas mediante exactamente la misma interfaz. `composite.ts` ofrece dos implementaciones funcionales complementarias:

1. **Árboles Composite inmutables (`TreeNode<T>`)** — Nodos congelados con operaciones puras de recorrido, transformación, filtrado que preserva rutas, búsqueda, reducción y aplanado. Ideal para organigramas, menús de navegación, jerarquías de carpetas, taxonomías de categorías y árboles de permisos.
2. **Especificaciones Composite (`Specification<T>` + `SpecificationRegistry`)** — Reglas booleanas de negocio componibles con `.and()`, `.or()`, `.not()`, combinadores variádicos (`andSpec`, `orSpec`, `notSpec`) y composición dinámica entre archivos mediante `.allOf(keys)` y `.anyOf(keys)`. Ideal para validaciones de elegibilidad, banderas de funcionalidad, reglas de evaluación de riesgo y filtros de consulta.

**Usa este patrón cuando:**
- Tu dominio modele jerarquías recursivas parte-todo donde hojas y ramas comparten operaciones uniformes.
- Tus políticas de negocio o autorización se construyan a partir de reglas booleanas pequeñas y reutilizables combinadas dinámicamente entre módulos.

**Evítalo o combínalo con alternativas cuando:**
- Necesites despacho doble especializado para tipos heterogéneos de nodo — considera el patrón Visitor (`visitor.ts`).
- Tus reglas deban cortocircuitar devolviendo un resultado transformado en lugar de un booleano — considera [`Chain of Responsibility`](./chain-of-responsibility.es.md).

---

## Importación

```ts
import {
    // Árbol Composite
    createTreeNode,
    walkTree,
    mapTree,
    filterTree,
    findTreeNode,
    reduceTree,
    flattenTree,
    type TreeNode,
    type TreeWalkOrder,
    // Composite Specification
    spec,
    andSpec,
    orSpec,
    notSpec,
    createSpecificationRegistry,
    type SpecificationPredicate,
    type Specification,
    type CreateSpecificationRegistryOptions,
    type SpecificationRegistry,
} from "@co-company/utils/patterns";
```

---

## Referencia de la API

### Tipos e interfaces exportados

| Símbolo | Definición / Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `TreeNode<T>` | `{ readonly value: T; readonly children: readonly TreeNode<T>[] }` | — | Nodo inmutable que almacena un valor y sus nodos hijos ordenados. |
| `TreeWalkOrder` | `"pre-order" \| "post-order"` | `"pre-order"` | Orden de recorrido para `walkTree` y `flattenTree`. |
| `SpecificationPredicate<T>` | `(candidate: T) => boolean` | — | Función predicado pura que evalúa si `candidate` cumple una regla. |
| `Specification<T>` | `{ readonly name?: string \| undefined; isSatisfiedBy(candidate: T): boolean; and(other): Specification<T>; or(other): Specification<T>; not(): Specification<T> }` | — | Regla booleana componible con métodos fluidos `.and()`, `.or()` y `.not()`. |
| `CreateSpecificationRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `{}` (`allowOverwrite = true`) | Configuración del registro que controla el comportamiento ante claves duplicadas. |
| `SpecificationRegistry<TKey, TCandidate>` | Registro entre archivos de reglas `Specification<TCandidate>` con nombre | — | Almacena, resuelve, evalúa y compone dinámicamente reglas mediante `.allOf()` y `.anyOf()`. |

### Funciones exportadas de árbol

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createTreeNode<T>(value, children?)` | `value: T`<br>`children?: readonly TreeNode<T>[]` | `children = []` | `TreeNode<T>` | Crea un nodo congelado (`Object.freeze`) con una copia congelada del arreglo `children`. |
| `walkTree<T>(root, visitor, order?)` | `root: TreeNode<T>`<br>`visitor: (node, depth, parent) => void`<br>`order?: TreeWalkOrder` | `order = "pre-order"` | `void` | Recorre el árbol desde `depth = 0` y `parent = null`. Visita el padre antes que los hijos en `"pre-order"`, o los hijos antes que el padre en `"post-order"`. |
| `mapTree<T, U>(root, transform)` | `root: TreeNode<T>`<br>`transform: (value: T, depth: number) => U` | *(obligatorio)* | `TreeNode<U>` | Transforma el valor de cada nodo preservando la jerarquía y devolviendo un nuevo árbol congelado. |
| `filterTree<T>(root, predicate)` | `root: TreeNode<T>`<br>`predicate: (value: T, depth: number) => boolean` | *(obligatorio)* | `TreeNode<T> \| null` | Filtra de abajo hacia arriba: conserva un nodo si `predicate(value, depth)` es `true` **o** si al menos un descendiente fue conservado (manteniendo conectadas las ramas válidas). Devuelve `null` si nada coincide. |
| `findTreeNode<T>(root, predicate)` | `root: TreeNode<T>`<br>`predicate: (value: T, depth: number) => boolean` | *(obligatorio)* | `TreeNode<T> \| undefined` | Devuelve el primer `TreeNode<T>` coincidente en recorrido `"pre-order"` (cortocircuita al primer acierto), o `undefined`. |
| `reduceTree<T, TAcc>(root, reducer, initial)` | `root: TreeNode<T>`<br>`reducer: (acc: TAcc, value: T, depth: number) => TAcc`<br>`initial: TAcc` | *(obligatorio)* | `TAcc` | Reduce todos los valores del árbol en recorrido `"pre-order"` partiendo de `initial`. |
| `flattenTree<T>(root, order?)` | `root: TreeNode<T>`<br>`order?: TreeWalkOrder` | `order = "pre-order"` | `T[]` | Aplana todos los valores del árbol en un arreglo ordenado en `"pre-order"` o `"post-order"`. |

### Funciones exportadas de especificación

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `spec<T>(predicate, name?)` | `predicate: SpecificationPredicate<T>`<br>`name?: string` | `name = undefined` | `Specification<T>` | Envuelve un predicado en una `Specification<T>` hoja componible. Incluye `name` solo si se proporciona. |
| `andSpec<T>(...specs)` | `...specs: readonly Specification<T>[]` | *(lista vacía permitida)* | `Specification<T>` | Combina especificaciones con AND lógico con cortocircuito (`Array.every`). Una lista vacía evalúa a `true`. |
| `orSpec<T>(...specs)` | `...specs: readonly Specification<T>[]` | *(lista vacía permitida)* | `Specification<T>` | Combina especificaciones con OR lógico con cortocircuito (`Array.some`). Una lista vacía evalúa a `false`. |
| `notSpec<T>(target)` | `target: Specification<T>` | *(obligatorio)* | `Specification<T>` | Devuelve una especificación que niega lógicamente `target.isSatisfiedBy(candidate)`. |
| `createSpecificationRegistry<TKey, TCandidate>(initial?, options?)` | `initial?: Partial<Record<TKey, Specification<TCandidate> \| SpecificationPredicate<TCandidate>>>`<br>`options?: CreateSpecificationRegistryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite = true`) | `SpecificationRegistry<TKey, TCandidate>` | Crea un registro de especificaciones con nombre. Las funciones predicado pasadas en `initial` o `.register()` se envuelven automáticamente mediante `spec(rule, key)`. |

### Métodos de `SpecificationRegistry<TKey, TCandidate>`

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register(key, rule)` | `key: TKey`<br>`rule: Specification<TCandidate> \| SpecificationPredicate<TCandidate>` | `SpecificationRegistry<TKey, TCandidate>` | Registra una regla (envolviendo predicados planos con `spec(rule, key)`). Lanza `Error('Specification "<key>" is already registered')` si `allowOverwrite` es `false` y `key` ya existe. Devuelve el registro para encadenamiento. |
| `unregister(key)` | `key: TKey` | `boolean` | Elimina `key` del registro. Devuelve `true` si existía, `false` si no. |
| `has(key)` | `key: string` | `key is TKey` | *Type guard* que devuelve `true` si `key` está registrada. |
| `keys()` | *(ninguno)* | `readonly TKey[]` | Devuelve las claves registradas en orden de inserción. |
| `resolve(key)` | `key: TKey` | `Specification<TCandidate>` | Devuelve la especificación asociada a `key`. Lanza `Error('No specification registered for key "<key>"')` si no existe. |
| `evaluate(key, candidate)` | `key: TKey`<br>`candidate: TCandidate` | `boolean` | Resuelve `key` y ejecuta `.isSatisfiedBy(candidate)`. Lanza error si `key` no está registrada. |
| `allOf(keys)` | `keys: readonly TKey[]` | `Specification<TCandidate>` | Resuelve inmediatamente todas las claves `keys` (lanzando error si falta alguna) y las combina con `andSpec`. Un arreglo vacío siempre evalúa a `true`. |
| `anyOf(keys)` | `keys: readonly TKey[]` | `Specification<TCandidate>` | Resuelve inmediatamente todas las claves `keys` (lanzando error si falta alguna) y las combina con `orSpec`. Un arreglo vacío siempre evalúa a `false`. |
| `clear()` | *(ninguno)* | `void` | Elimina todas las especificaciones registradas. |

---

## Ejemplo de uso independiente

```ts
import {
    createTreeNode,
    filterTree,
    flattenTree,
    mapTree,
    reduceTree,
    spec,
    andSpec,
} from "@co-company/utils/patterns";

// 1. Árbol Composite inmutable: Jerarquía de presupuestos departamentales
interface OrgUnit {
    readonly id: string;
    readonly label: string;
    readonly annualBudgetUsd: number;
    readonly active: boolean;
}

const orgTree = createTreeNode<OrgUnit>(
    { id: "co", label: "CO Company", annualBudgetUsd: 500_000, active: true },
    [
        createTreeNode(
            { id: "eng", label: "Engineering", annualBudgetUsd: 1_200_000, active: true },
            [
                createTreeNode({ id: "plat", label: "Platform", annualBudgetUsd: 700_000, active: true }),
                createTreeNode({ id: "legacy", label: "Legacy Ops", annualBudgetUsd: 150_000, active: false }),
            ],
        ),
        createTreeNode({ id: "sales", label: "Sales", annualBudgetUsd: 600_000, active: true }),
    ],
);

// Suma el presupuesto total de la organización en pre-order
const totalBudget = reduceTree(orgTree, (sum, unit) => sum + unit.annualBudgetUsd, 0); // 3_150_000

// Conserva solo subárboles activos manteniendo conectada la ruta hacia la raíz
const activeOnly = filterTree(orgTree, (unit) => unit.active && unit.annualBudgetUsd >= 650_000);

// Transforma cada nodo en una etiqueta indentada según su profundidad
const labeledTree = activeOnly
    ? mapTree(activeOnly, (unit, depth) => `${"  ".repeat(depth)}${unit.label}`)
    : null;

const lines = labeledTree ? flattenTree(labeledTree) : [];
// ["CO Company", "  Engineering", "    Platform"]

// 2. Composite Specification: Elegibilidad para aprobación automática de facturas
interface Invoice {
    readonly amountUsd: number;
    readonly issuedOn: Temporal.PlainDate;
    readonly customerTier: "standard" | "enterprise";
    readonly isDisputed: boolean;
}

const isWithinAutoLimit = spec<Invoice>((inv) => inv.amountUsd <= 10_000, "withinAutoLimit");
const isEnterprise = spec<Invoice>((inv) => inv.customerTier === "enterprise", "enterprise");
const isNotDisputed = spec<Invoice>((inv) => inv.isDisputed, "disputed").not();

// Composición fluida con AND / OR
const canAutoApprove = andSpec(isNotDisputed, isWithinAutoLimit.or(isEnterprise));

const eligible = canAutoApprove.isSatisfiedBy({
    amountUsd: 25_000,
    issuedOn: Temporal.PlainDate.from("2026-04-10"),
    customerTier: "enterprise",
    isDisputed: false,
}); // true
```

---

## Ejemplo de registro y acceso entre múltiples archivos

Usa `createSpecificationRegistry` en un módulo compartido para que distintos dominios aporten sus reglas de negocio y los flujos consumidores las combinen dinámicamente.

### `registry.ts`

```ts
import { createSpecificationRegistry } from "@co-company/utils/patterns";

export type LoanRuleKey =
    | "minCreditScore"
    | "verifiedIdentity"
    | "activeAccountAge"
    | "vipOverride";

export interface LoanApplication {
    readonly applicantId: string;
    readonly creditScore: number;
    readonly kycVerified: boolean;
    readonly accountCreatedAt: Temporal.Instant;
    readonly isVipPartner: boolean;
}

// Registro compartido importado tanto por proveedores de reglas como por evaluadores
export const loanRuleRegistry = createSpecificationRegistry<LoanRuleKey, LoanApplication>();
```

### `feature-a.ts`

```ts
import { spec } from "@co-company/utils/patterns";
import { loanRuleRegistry, type LoanApplication } from "./registry.js";

/** Registra las especificaciones de riesgo y cumplimiento al inicializar el módulo. */
export function registerRiskLoanRules(): void {
    const minAgeRule = spec<LoanApplication>((app) => {
        const elapsedHours = Temporal.Now.instant()
            .since(app.accountCreatedAt)
            .total({ unit: "hours" });
        return elapsedHours >= 24 * 30; // Al menos 30 días de antigüedad
    }, "activeAccountAge");

    loanRuleRegistry
        .register("minCreditScore", (app) => app.creditScore >= 680)
        .register("verifiedIdentity", (app) => app.kycVerified)
        .register("activeAccountAge", minAgeRule)
        .register("vipOverride", (app) => app.isVipPartner && app.kycVerified);
}
```

### `feature-b.ts`

```ts
import { loanRuleRegistry, type LoanApplication } from "./registry.js";

/** Evalúa políticas compuestas de suscripción sin importar feature-a directamente. */
export function evaluateLoanUnderwriting(application: LoanApplication): {
    readonly approved: boolean;
    readonly path: "standard" | "vip" | "rejected";
} {
    const standardPolicy = loanRuleRegistry.allOf([
        "verifiedIdentity",
        "minCreditScore",
        "activeAccountAge",
    ]);

    if (standardPolicy.isSatisfiedBy(application)) {
        return { approved: true, path: "standard" };
    }

    if (loanRuleRegistry.evaluate("vipOverride", application)) {
        return { approved: true, path: "vip" };
    }

    return { approved: false, path: "rejected" };
}
```

---

## Uso avanzado y variantes

### Registro estricto, recorrido post-order e integración con `createRegistry`

```ts
import {
    createRegistry,
    createSpecificationRegistry,
    createToken,
    createTreeNode,
    findTreeNode,
    flattenTree,
    walkTree,
    type SpecificationRegistry,
    type TreeNode,
} from "@co-company/utils/patterns";

// 1. Registro estricto (allowOverwrite: false) + desregistro dinámico con unregister()
type AccessRuleKey = "mfaEnabled" | "corporateIp" | "temporaryBypass";

interface SessionContext {
    readonly mfaVerified: boolean;
    readonly ipPrefix: string;
    readonly bypassExpiresAt?: Temporal.Instant;
}

const accessRules = createSpecificationRegistry<AccessRuleKey, SessionContext>(
    {
        mfaEnabled: (s) => s.mfaVerified,
        corporateIp: (s) => s.ipPrefix.startsWith("10.42."),
    },
    { allowOverwrite: false },
);

// Registra una regla temporal y la revoca después con unregister()
accessRules.register("temporaryBypass", (s) => {
    if (!s.bypassExpiresAt) return false;
    return Temporal.Instant.compare(Temporal.Now.instant(), s.bypassExpiresAt) < 0;
});

const canAccess = accessRules.anyOf(["mfaEnabled", "temporaryBypass"]);
accessRules.unregister("temporaryBypass"); // Revoca limpiamente la política temporal

// 2. Recorrido post-order y búsqueda (orden de dependencias de compilación de abajo hacia arriba)
interface BuildStep {
    readonly name: string;
    readonly durationMs: number;
}

const buildTree: TreeNode<BuildStep> = createTreeNode({ name: "app", durationMs: 120 }, [
    createTreeNode({ name: "ui", durationMs: 80 }, [
        createTreeNode({ name: "tokens", durationMs: 25 }),
    ]),
    createTreeNode({ name: "utils", durationMs: 40 }),
]);

// Post-order visita las dependencias hoja antes que los objetivos padre: ["tokens", "ui", "utils", "app"]
const buildOrder = flattenTree(buildTree, "post-order").map((step) => step.name);

// Inspección de profundidad y nodo padre durante el recorrido
const parentMap = new Map<string, string | null>();
walkTree(
    buildTree,
    (node, _depth, parent) => {
        parentMap.set(node.value.name, parent ? parent.value.name : null);
    },
    "post-order",
);

const slowStep = findTreeNode(buildTree, (step) => step.durationMs > 100); // { value: { name: "app", ... } }

// 3. Registrar un SpecificationRegistry dentro de un PatternRegistry compartido usando createToken
const AccessRulesToken = createToken<SpecificationRegistry<AccessRuleKey, SessionContext>>(
    "AccessRules",
);
const appRegistry = createRegistry();
appRegistry.register(AccessRulesToken, accessRules);

const resolvedRules = appRegistry.resolve(AccessRulesToken);
const passed = resolvedRules.allOf(["mfaEnabled", "corporateIp"]).isSatisfiedBy({
    mfaVerified: true,
    ipPrefix: "10.42.8.1",
});
```
