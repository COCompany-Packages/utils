# Composite Pattern (`composite.ts`)

> **Language:** **English** | [Español](./composite.es.md) · [All Patterns](../../src/patterns/README.md)

Immutable hierarchical trees (`createTreeNode`, `walkTree`, `mapTree`, `filterTree`, `findTreeNode`, `reduceTree`, `flattenTree`) and composable **Composite Specification** business rules (`spec`, `andSpec`, `orSpec`, `notSpec`, `createSpecificationRegistry`) for treating individual elements and nested compositions uniformly.

---

## Purpose & When to Use

The Composite pattern lets client code treat leaf items and nested compositions through the exact same interface. `composite.ts` provides two complementary functional implementations:

1. **Immutable Composite Trees (`TreeNode<T>`)** — Frozen tree nodes with pure traversal, mapping, path-preserving filtering, searching, folding, and flattening operations. Ideal for organization charts, navigation menus, folder hierarchies, category taxonomies, and permission trees.
2. **Composite Specifications (`Specification<T>` + `SpecificationRegistry`)** — Composable boolean business rules supporting `.and()`, `.or()`, `.not()`, variadic combinators (`andSpec`, `orSpec`, `notSpec`), and dynamic cross-file rule composition via `.allOf(keys)` and `.anyOf(keys)`. Ideal for eligibility checks, feature gating, underwriting rules, and query filters.

**Use this pattern when:**
- Your domain models recursive part-whole hierarchies where leaf and branch nodes share uniform operations.
- Business validation or authorization policies are built from small, reusable boolean rules combined dynamically across modules.

**Avoid or combine with alternatives when:**
- Operations across heterogeneous node types need double dispatch per node variant — consider the Visitor pattern (`visitor.ts`).
- Rules must short-circuit and return a transformed output value instead of a boolean — consider [`Chain of Responsibility`](./chain-of-responsibility.md).

---

## Import

```ts
import {
    // Composite Tree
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

## API Reference

### Exported Types & Interfaces

| Symbol | Definition / Properties | Default | Description |
| :--- | :--- | :--- | :--- |
| `TreeNode<T>` | `{ readonly value: T; readonly children: readonly TreeNode<T>[] }` | — | Immutable node holding a value and ordered child nodes. |
| `TreeWalkOrder` | `"pre-order" \| "post-order"` | `"pre-order"` | Traversal order for `walkTree` and `flattenTree`. |
| `SpecificationPredicate<T>` | `(candidate: T) => boolean` | — | Raw predicate function evaluating whether `candidate` satisfies a rule. |
| `Specification<T>` | `{ readonly name?: string \| undefined; isSatisfiedBy(candidate: T): boolean; and(other): Specification<T>; or(other): Specification<T>; not(): Specification<T> }` | — | Composable boolean rule supporting fluent `.and()`, `.or()`, and `.not()` composition. |
| `CreateSpecificationRegistryOptions` | `{ readonly allowOverwrite?: boolean \| undefined }` | `{}` (`allowOverwrite = true`) | Registry configuration controlling duplicate key registration behavior. |
| `SpecificationRegistry<TKey, TCandidate>` | Cross-file registry of named `Specification<TCandidate>` rules | — | Stores, resolves, evaluates, and dynamically composes named rules via `.allOf()` and `.anyOf()`. |

### Exported Tree Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `createTreeNode<T>(value, children?)` | `value: T`<br>`children?: readonly TreeNode<T>[]` | `children = []` | `TreeNode<T>` | Creates a frozen (`Object.freeze`) node with a cloned, frozen `children` array. |
| `walkTree<T>(root, visitor, order?)` | `root: TreeNode<T>`<br>`visitor: (node, depth, parent) => void`<br>`order?: TreeWalkOrder` | `order = "pre-order"` | `void` | Traverses the tree starting at `depth = 0`, `parent = null`. Visits parent before children in `"pre-order"`, or children before parent in `"post-order"`. |
| `mapTree<T, U>(root, transform)` | `root: TreeNode<T>`<br>`transform: (value: T, depth: number) => U` | *(required)* | `TreeNode<U>` | Transforms every node's value while preserving hierarchy, returning a new frozen tree. |
| `filterTree<T>(root, predicate)` | `root: TreeNode<T>`<br>`predicate: (value: T, depth: number) => boolean` | *(required)* | `TreeNode<T> \| null` | Filters bottom-up: retains a node if `predicate(value, depth)` is `true` **or** if at least one descendant is retained (keeping ancestor branches connected). Returns `null` if nothing matches. |
| `findTreeNode<T>(root, predicate)` | `root: TreeNode<T>`<br>`predicate: (value: T, depth: number) => boolean` | *(required)* | `TreeNode<T> \| undefined` | Returns the first matching `TreeNode<T>` in `"pre-order"` traversal (short-circuits on first match), or `undefined`. |
| `reduceTree<T, TAcc>(root, reducer, initial)` | `root: TreeNode<T>`<br>`reducer: (acc: TAcc, value: T, depth: number) => TAcc`<br>`initial: TAcc` | *(required)* | `TAcc` | Folds all node values into a single accumulator in `"pre-order"` traversal. |
| `flattenTree<T>(root, order?)` | `root: TreeNode<T>`<br>`order?: TreeWalkOrder` | `order = "pre-order"` | `T[]` | Collects all node values into a flat array in `"pre-order"` or `"post-order"`. |

### Exported Specification Functions

| Function | Parameters | Defaults | Return Type | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `spec<T>(predicate, name?)` | `predicate: SpecificationPredicate<T>`<br>`name?: string` | `name = undefined` | `Specification<T>` | Wraps a predicate into a composable leaf `Specification<T>`. Attaches `name` only when provided. |
| `andSpec<T>(...specs)` | `...specs: readonly Specification<T>[]` | *(empty allowed)* | `Specification<T>` | Combines specifications with short-circuiting logical AND (`Array.every`). An empty list evaluates to `true`. |
| `orSpec<T>(...specs)` | `...specs: readonly Specification<T>[]` | *(empty allowed)* | `Specification<T>` | Combines specifications with short-circuiting logical OR (`Array.some`). An empty list evaluates to `false`. |
| `notSpec<T>(target)` | `target: Specification<T>` | *(required)* | `Specification<T>` | Returns a specification that logically negates `target.isSatisfiedBy(candidate)`. |
| `createSpecificationRegistry<TKey, TCandidate>(initial?, options?)` | `initial?: Partial<Record<TKey, Specification<TCandidate> \| SpecificationPredicate<TCandidate>>>`<br>`options?: CreateSpecificationRegistryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite = true`) | `SpecificationRegistry<TKey, TCandidate>` | Creates a named specification registry. Plain predicate functions in `initial` or `.register()` are automatically wrapped via `spec(rule, key)`. |

### `SpecificationRegistry<TKey, TCandidate>` Methods

| Method | Parameters | Return Type | Behavior |
| :--- | :--- | :--- | :--- |
| `register(key, rule)` | `key: TKey`<br>`rule: Specification<TCandidate> \| SpecificationPredicate<TCandidate>` | `SpecificationRegistry<TKey, TCandidate>` | Registers a rule (auto-wrapping raw predicates with `spec(rule, key)`). Throws `Error('Specification "<key>" is already registered')` if `allowOverwrite` is `false` and `key` exists. Returns the registry for chaining. |
| `unregister(key)` | `key: TKey` | `boolean` | Removes `key` from the registry. Returns `true` if removed, `false` if absent. |
| `has(key)` | `key: string` | `key is TKey` | Type guard returning `true` when `key` is registered. |
| `keys()` | *(none)* | `readonly TKey[]` | Returns registered keys in insertion order. |
| `resolve(key)` | `key: TKey` | `Specification<TCandidate>` | Returns the specification for `key`. Throws `Error('No specification registered for key "<key>"')` if missing. |
| `evaluate(key, candidate)` | `key: TKey`<br>`candidate: TCandidate` | `boolean` | Resolves `key` and invokes `.isSatisfiedBy(candidate)`. Throws if `key` is unregistered. |
| `allOf(keys)` | `keys: readonly TKey[]` | `Specification<TCandidate>` | Eagerly resolves all `keys` (throwing if any is missing) and combines them with `andSpec`. Empty array always returns `true`. |
| `anyOf(keys)` | `keys: readonly TKey[]` | `Specification<TCandidate>` | Eagerly resolves all `keys` (throwing if any is missing) and combines them with `orSpec`. Empty array always returns `false`. |
| `clear()` | *(none)* | `void` | Removes all registered specifications. |

---

## Standalone Usage Example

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

// 1. Immutable Composite Tree: Department budget hierarchy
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

// Sum the entire organization's budget in pre-order
const totalBudget = reduceTree(orgTree, (sum, unit) => sum + unit.annualBudgetUsd, 0); // 3_150_000

// Keep only active subtrees while preserving parent paths
const activeOnly = filterTree(orgTree, (unit) => unit.active && unit.annualBudgetUsd >= 650_000);

// Transform node values into indented labels
const labeledTree = activeOnly
    ? mapTree(activeOnly, (unit, depth) => `${"  ".repeat(depth)}${unit.label}`)
    : null;

const lines = labeledTree ? flattenTree(labeledTree) : [];
// ["CO Company", "  Engineering", "    Platform"]

// 2. Composite Specification: Invoice approval eligibility
interface Invoice {
    readonly amountUsd: number;
    readonly issuedOn: Temporal.PlainDate;
    readonly customerTier: "standard" | "enterprise";
    readonly isDisputed: boolean;
}

const isWithinAutoLimit = spec<Invoice>((inv) => inv.amountUsd <= 10_000, "withinAutoLimit");
const isEnterprise = spec<Invoice>((inv) => inv.customerTier === "enterprise", "enterprise");
const isNotDisputed = spec<Invoice>((inv) => inv.isDisputed, "disputed").not();

// Fluent AND / OR composition
const canAutoApprove = andSpec(isNotDisputed, isWithinAutoLimit.or(isEnterprise));

const eligible = canAutoApprove.isSatisfiedBy({
    amountUsd: 25_000,
    issuedOn: Temporal.PlainDate.from("2026-04-10"),
    customerTier: "enterprise",
    isDisputed: false,
}); // true
```

---

## Multi-File Registration & Access Example

Use `createSpecificationRegistry` in a shared module so independent feature domains contribute business rules that downstream workflows compose dynamically.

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

// Shared specification registry imported by rule providers and evaluators
export const loanRuleRegistry = createSpecificationRegistry<LoanRuleKey, LoanApplication>();
```

### `feature-a.ts`

```ts
import { spec } from "@co-company/utils/patterns";
import { loanRuleRegistry, type LoanApplication } from "./registry.js";

/** Registers core risk and compliance specifications during module initialization. */
export function registerRiskLoanRules(): void {
    const minAgeRule = spec<LoanApplication>((app) => {
        const elapsedHours = Temporal.Now.instant()
            .since(app.accountCreatedAt)
            .total({ unit: "hours" });
        return elapsedHours >= 24 * 30; // At least 30 days old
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

/** Evaluates composite underwriting policies without importing feature-a directly. */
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

## Advanced / Variant Usage

### Strict Registration, Post-Order Tree Aggregation & `createRegistry` Integration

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

// 1. Strict specification registry (allowOverwrite: false) + dynamic unregister()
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

// Register a temporary rule and revoke it later via unregister()
accessRules.register("temporaryBypass", (s) => {
    if (!s.bypassExpiresAt) return false;
    return Temporal.Instant.compare(Temporal.Now.instant(), s.bypassExpiresAt) < 0;
});

const canAccess = accessRules.anyOf(["mfaEnabled", "temporaryBypass"]);
accessRules.unregister("temporaryBypass"); // Revoke bypass policy cleanly

// 2. Post-order tree traversal & search (bottom-up cleanup or build dependency order)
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

// Post-order visits leaf dependencies before parent targets: ["tokens", "ui", "utils", "app"]
const buildOrder = flattenTree(buildTree, "post-order").map((step) => step.name);

// Inspect depth and parent during traversal
const parentMap = new Map<string, string | null>();
walkTree(
    buildTree,
    (node, _depth, parent) => {
        parentMap.set(node.value.name, parent ? parent.value.name : null);
    },
    "post-order",
);

const slowStep = findTreeNode(buildTree, (step) => step.durationMs > 100); // { value: { name: "app", ... } }

// 3. Registering a SpecificationRegistry inside a shared PatternRegistry via createToken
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
