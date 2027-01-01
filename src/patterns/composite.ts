export interface TreeNode<T> {
    readonly value: T;
    readonly children: readonly TreeNode<T>[];
}

export type TreeWalkOrder = "pre-order" | "post-order";

/** Creates an immutable Composite tree node. */
export function createTreeNode<T>(
    value: T,
    children: readonly TreeNode<T>[] = [],
): TreeNode<T> {
    return Object.freeze({
        value,
        children: Object.freeze([...children]),
    });
}

/** Traverses a Composite tree in pre-order (default) or post-order, passing node, depth, and parent. */
export function walkTree<T>(
    root: TreeNode<T>,
    visitor: (node: TreeNode<T>, depth: number, parent: TreeNode<T> | null) => void,
    order: TreeWalkOrder = "pre-order",
): void {
    const visit = (node: TreeNode<T>, depth: number, parent: TreeNode<T> | null): void => {
        if (order === "pre-order") {
            visitor(node, depth, parent);
        }
        for (const child of node.children) {
            visit(child, depth + 1, node);
        }
        if (order === "post-order") {
            visitor(node, depth, parent);
        }
    };
    visit(root, 0, null);
}

/** Maps every node's value in a Composite tree while preserving hierarchy. */
export function mapTree<T, U>(
    root: TreeNode<T>,
    transform: (value: T, depth: number) => U,
): TreeNode<U> {
    const visit = (node: TreeNode<T>, depth: number): TreeNode<U> =>
        createTreeNode(
            transform(node.value, depth),
            node.children.map((child) => visit(child, depth + 1)),
        );
    return visit(root, 0);
}

/**
 * Filters a Composite tree bottom-up, retaining a node if it matches `predicate`
 * or if at least one of its descendants matches (so valid branches remain connected).
 */
export function filterTree<T>(
    root: TreeNode<T>,
    predicate: (value: T, depth: number) => boolean,
): TreeNode<T> | null {
    const visit = (node: TreeNode<T>, depth: number): TreeNode<T> | null => {
        const keptChildren: TreeNode<T>[] = [];
        for (const child of node.children) {
            const kept = visit(child, depth + 1);
            if (kept !== null) {
                keptChildren.push(kept);
            }
        }
        if (predicate(node.value, depth) || keptChildren.length > 0) {
            return createTreeNode(node.value, keptChildren);
        }
        return null;
    };
    return visit(root, 0);
}

/** Finds the first node matching `predicate` in pre-order traversal. */
export function findTreeNode<T>(
    root: TreeNode<T>,
    predicate: (value: T, depth: number) => boolean,
): TreeNode<T> | undefined {
    const visit = (node: TreeNode<T>, depth: number): TreeNode<T> | undefined => {
        if (predicate(node.value, depth)) {
            return node;
        }
        for (const child of node.children) {
            const found = visit(child, depth + 1);
            if (found) {
                return found;
            }
        }
        return undefined;
    };
    return visit(root, 0);
}

/** Reduces all values in a Composite tree in pre-order traversal. */
export function reduceTree<T, TAcc>(
    root: TreeNode<T>,
    reducer: (acc: TAcc, value: T, depth: number) => TAcc,
    initial: TAcc,
): TAcc {
    let acc = initial;
    walkTree(root, (node, depth) => {
        acc = reducer(acc, node.value, depth);
    });
    return acc;
}

/** Flattens all values of a Composite tree into an ordered array. */
export function flattenTree<T>(root: TreeNode<T>, order: TreeWalkOrder = "pre-order"): T[] {
    const out: T[] = [];
    walkTree(
        root,
        (node) => {
            out.push(node.value);
        },
        order,
    );
    return out;
}

// ─── Composite Specification (Composable Business Rules) ─────────────

export type SpecificationPredicate<T> = (candidate: T) => boolean;

export interface Specification<T> {
    readonly name?: string | undefined;
    isSatisfiedBy(candidate: T): boolean;
    and(other: Specification<T>): Specification<T>;
    or(other: Specification<T>): Specification<T>;
    not(): Specification<T>;
}

/** Creates a composable Specification leaf rule. */
export function spec<T>(
    predicate: SpecificationPredicate<T>,
    name?: string,
): Specification<T> {
    const self: Specification<T> = {
        ...(name !== undefined ? { name } : {}),
        isSatisfiedBy: predicate,
        and(other) {
            return andSpec(self, other);
        },
        or(other) {
            return orSpec(self, other);
        },
        not() {
            return notSpec(self);
        },
    };
    return self;
}

/** Combines multiple specifications with logical AND (empty list evaluates to `true`). */
export function andSpec<T>(...specs: readonly Specification<T>[]): Specification<T> {
    return spec<T>((candidate) => specs.every((item) => item.isSatisfiedBy(candidate)));
}

/** Combines multiple specifications with logical OR (empty list evaluates to `false`). */
export function orSpec<T>(...specs: readonly Specification<T>[]): Specification<T> {
    return spec<T>((candidate) => specs.some((item) => item.isSatisfiedBy(candidate)));
}

/** Negates a specification. */
export function notSpec<T>(target: Specification<T>): Specification<T> {
    return spec<T>((candidate) => !target.isSatisfiedBy(candidate));
}

export interface CreateSpecificationRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
}

export interface SpecificationRegistry<TKey extends string, TCandidate> {
    register(
        key: TKey,
        rule: Specification<TCandidate> | SpecificationPredicate<TCandidate>,
    ): SpecificationRegistry<TKey, TCandidate>;
    unregister(key: TKey): boolean;
    has(key: string): key is TKey;
    keys(): readonly TKey[];
    resolve(key: TKey): Specification<TCandidate>;
    evaluate(key: TKey, candidate: TCandidate): boolean;
    allOf(keys: readonly TKey[]): Specification<TCandidate>;
    anyOf(keys: readonly TKey[]): Specification<TCandidate>;
    clear(): void;
}

/**
 * Cross-file registry of named Composite Specifications that can be combined dynamically
 * via `.allOf(keys)` and `.anyOf(keys)`.
 */
export function createSpecificationRegistry<TKey extends string, TCandidate>(
    initial: Partial<Record<TKey, Specification<TCandidate> | SpecificationPredicate<TCandidate>>> = {},
    options: CreateSpecificationRegistryOptions = {},
): SpecificationRegistry<TKey, TCandidate> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const rules = new Map<TKey, Specification<TCandidate>>();

    const normalize = (
        key: TKey,
        rule: Specification<TCandidate> | SpecificationPredicate<TCandidate>,
    ): Specification<TCandidate> =>
        typeof rule === "function" ? spec(rule, key) : rule;

    for (const [k, v] of Object.entries(initial) as Array<
        [TKey, Specification<TCandidate> | SpecificationPredicate<TCandidate> | undefined]
    >) {
        if (v !== undefined) {
            rules.set(k, normalize(k, v));
        }
    }

    const registry: SpecificationRegistry<TKey, TCandidate> = {
        register(key, rule) {
            if (!allowOverwrite && rules.has(key)) {
                throw new Error(`Specification "${key}" is already registered`);
            }
            rules.set(key, normalize(key, rule));
            return registry;
        },
        unregister(key) {
            return rules.delete(key);
        },
        has(key): key is TKey {
            return rules.has(key as TKey);
        },
        keys() {
            return Array.from(rules.keys());
        },
        resolve(key) {
            const found = rules.get(key);
            if (!found) {
                throw new Error(`No specification registered for key "${key}"`);
            }
            return found;
        },
        evaluate(key, candidate) {
            return registry.resolve(key).isSatisfiedBy(candidate);
        },
        allOf(keys) {
            return andSpec(...keys.map((k) => registry.resolve(k)));
        },
        anyOf(keys) {
            return orSpec(...keys.map((k) => registry.resolve(k)));
        },
        clear() {
            rules.clear();
        },
    };

    return registry;
}
