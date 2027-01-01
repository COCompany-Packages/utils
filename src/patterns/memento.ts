import { toFinitePositiveInt } from "../internal/index.js";

export interface MementoSnapshot<TState> {
    readonly state: Readonly<TState>;
    readonly label?: string | undefined;
    readonly timestamp: Temporal.Instant;
}

export interface CreateMementoOptions<TState> {
    /** Maximum snapshots kept in history (default: 50). */
    readonly maxHistory?: number | undefined;
    /** Custom deep-clone function (defaults to `structuredClone`). */
    readonly clone?: ((state: TState) => TState) | undefined;
}

export interface MementoCaretaker<TState> {
    save(state: TState, label?: string): MementoSnapshot<TState>;
    undo(): TState | undefined;
    redo(): TState | undefined;
    restore(index: number): TState | undefined;
    readonly current: TState | undefined;
    readonly currentIndex: number;
    readonly history: readonly MementoSnapshot<TState>[];
    readonly canUndo: boolean;
    readonly canRedo: boolean;
    clear(): void;
}

function defaultCloneState<T>(value: T): T {
    return structuredClone(value);
}

/**
 * Functional Memento Caretaker preserving immutable state snapshots with TC39
 * `Temporal.Instant` timestamps, bounded history, undo/redo, and index restore.
 */
export function createMementoCaretaker<TState>(
    initialState?: TState,
    options: CreateMementoOptions<TState> = {},
): MementoCaretaker<TState> {
    const maxHistory = toFinitePositiveInt(options.maxHistory, 50);
    const clone = options.clone ?? defaultCloneState;
    const snapshots: MementoSnapshot<TState>[] = [];
    let pointer = -1;

    const snapshotOf = (state: TState, label?: string): MementoSnapshot<TState> => {
        const cloned = clone(state);
        if (cloned !== null && typeof cloned === "object") {
            Object.freeze(cloned);
        }
        return Object.freeze({
            state: cloned as Readonly<TState>,
            ...(label !== undefined ? { label } : {}),
            timestamp: Temporal.Now.instant(),
        });
    };

    const caretaker: MementoCaretaker<TState> = {
        save(state: TState, label?: string): MementoSnapshot<TState> {
            // Discard redo branch after saving a new snapshot
            if (pointer < snapshots.length - 1) {
                snapshots.splice(pointer + 1);
            }
            const snap = snapshotOf(state, label);
            snapshots.push(snap);
            if (snapshots.length > maxHistory) {
                snapshots.shift();
            }
            pointer = snapshots.length - 1;
            return snap;
        },
        undo(): TState | undefined {
            if (pointer <= 0) {
                return undefined;
            }
            pointer -= 1;
            return clone(snapshots[pointer]!.state as TState);
        },
        redo(): TState | undefined {
            if (pointer < 0 || pointer >= snapshots.length - 1) {
                return undefined;
            }
            pointer += 1;
            return clone(snapshots[pointer]!.state as TState);
        },
        restore(index: number): TState | undefined {
            if (!Number.isInteger(index) || index < 0 || index >= snapshots.length) {
                return undefined;
            }
            pointer = index;
            return clone(snapshots[pointer]!.state as TState);
        },
        get current(): TState | undefined {
            if (pointer < 0 || pointer >= snapshots.length) {
                return undefined;
            }
            return clone(snapshots[pointer]!.state as TState);
        },
        get currentIndex(): number {
            return pointer;
        },
        get history(): readonly MementoSnapshot<TState>[] {
            return snapshots;
        },
        get canUndo(): boolean {
            return pointer > 0;
        },
        get canRedo(): boolean {
            return pointer >= 0 && pointer < snapshots.length - 1;
        },
        clear(): void {
            snapshots.length = 0;
            pointer = -1;
        },
    };

    if (initialState !== undefined) {
        caretaker.save(initialState, "initial");
    }

    return caretaker;
}

export interface MementoRegistry<TState> {
    getOrCreate(
        key: string,
        initialState?: TState,
        options?: CreateMementoOptions<TState>,
    ): MementoCaretaker<TState>;
    get(key: string): MementoCaretaker<TState> | undefined;
    has(key: string): boolean;
    keys(): readonly string[];
    unregister(key: string): boolean;
    clear(): void;
}

/**
 * Cross-file registry of named Memento caretakers (e.g. one history stack per document or form ID).
 */
export function createMementoRegistry<TState>(
    defaultOptions: CreateMementoOptions<TState> = {},
): MementoRegistry<TState> {
    const map = new Map<string, MementoCaretaker<TState>>();

    return {
        getOrCreate(key, initialState, options) {
            let existing = map.get(key);
            if (!existing) {
                existing = createMementoCaretaker<TState>(initialState, {
                    ...defaultOptions,
                    ...options,
                });
                map.set(key, existing);
            }
            return existing;
        },
        get(key) {
            return map.get(key);
        },
        has(key) {
            return map.has(key);
        },
        keys() {
            return Array.from(map.keys());
        },
        unregister(key) {
            const existing = map.get(key);
            if (!existing) return false;
            existing.clear();
            return map.delete(key);
        },
        clear() {
            for (const caretaker of map.values()) {
                caretaker.clear();
            }
            map.clear();
        },
    };
}
