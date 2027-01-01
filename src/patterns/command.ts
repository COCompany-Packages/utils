export interface Command<TResult = void> {
    readonly name?: string | undefined;
    execute(): Promise<TResult> | TResult;
    undo?(): Promise<void> | void;
}

export interface CommandInvoker {
    execute<TResult>(command: Command<TResult>): Promise<TResult>;
    undo(): Promise<boolean>;
    redo(): Promise<boolean>;
    readonly canUndo: boolean;
    readonly canRedo: boolean;
    readonly historySize: number;
    clear(): void;
}

export interface CreateCommandInvokerOptions {
    /** Maximum undoable commands kept in history (default: 100). */
    readonly maxHistory?: number;
}

/**
 * Functional Command Invoker with bounded undo/redo stacks.
 */
export function createCommandInvoker(
    options: CreateCommandInvokerOptions = {},
): CommandInvoker {
    const maxHistory = Math.max(1, options.maxHistory ?? 100);
    const undoStack: Command<unknown>[] = [];
    const redoStack: Command<unknown>[] = [];

    return {
        async execute<TResult>(command: Command<TResult>): Promise<TResult> {
            const result = await command.execute();
            if (typeof command.undo === "function") {
                undoStack.push(command as Command<unknown>);
                if (undoStack.length > maxHistory) {
                    undoStack.shift();
                }
                redoStack.length = 0;
            }
            return result;
        },
        async undo(): Promise<boolean> {
            const cmd = undoStack[undoStack.length - 1];
            if (!cmd || typeof cmd.undo !== "function") {
                return false;
            }
            await cmd.undo();
            if (undoStack[undoStack.length - 1] === cmd) {
                undoStack.pop();
                redoStack.push(cmd);
            }
            return true;
        },
        async redo(): Promise<boolean> {
            const cmd = redoStack[redoStack.length - 1];
            if (!cmd) {
                return false;
            }
            await cmd.execute();
            if (redoStack[redoStack.length - 1] === cmd) {
                redoStack.pop();
                undoStack.push(cmd);
                if (undoStack.length > maxHistory) {
                    undoStack.shift();
                }
            }
            return true;
        },
        get canUndo(): boolean {
            return undoStack.length > 0;
        },
        get canRedo(): boolean {
            return redoStack.length > 0;
        },
        get historySize(): number {
            return undoStack.length;
        },
        clear(): void {
            undoStack.length = 0;
            redoStack.length = 0;
        },
    };
}

export interface CommandSpec<TPayload = void, TResult = void> {
    readonly payload: TPayload;
    readonly result: TResult;
}

export type CommandMap<T> = {
    readonly [K in keyof T]: CommandSpec;
};

export type CommandFactory<TPayload, TResult> = (payload: TPayload) => Command<TResult>;

export interface CreateCommandRegistryOptions {
    readonly allowOverwrite?: boolean | undefined;
    /** Optional default `CommandInvoker` used when calling `execute()` without an explicit invoker. */
    readonly invoker?: CommandInvoker | undefined;
}

export interface CommandRegistry<TCommands extends CommandMap<TCommands>> {
    register<K extends keyof TCommands & string>(
        name: K,
        factory: CommandFactory<TCommands[K]["payload"], TCommands[K]["result"]>,
    ): CommandRegistry<TCommands>;
    unregister<K extends keyof TCommands & string>(name: K): boolean;
    has<K extends keyof TCommands & string>(name: K): boolean;
    keys(): readonly (keyof TCommands & string)[];
    create<K extends keyof TCommands & string>(
        name: K,
        payload: TCommands[K]["payload"],
    ): Command<TCommands[K]["result"]>;
    execute<K extends keyof TCommands & string>(
        name: K,
        payload: TCommands[K]["payload"],
        invoker?: CommandInvoker,
    ): Promise<TCommands[K]["result"]>;
    clear(): void;
}

/**
 * Cross-file Command registry mapping typed command names to `Command` factories
 * that can execute directly or through a shared `CommandInvoker` for undo/redo.
 */
export function createCommandRegistry<TCommands extends CommandMap<TCommands>>(
    options: CreateCommandRegistryOptions = {},
): CommandRegistry<TCommands> {
    const allowOverwrite = options.allowOverwrite ?? true;
    const factories = new Map<string, CommandFactory<unknown, unknown>>();

    const registry: CommandRegistry<TCommands> = {
        register<K extends keyof TCommands & string>(
            name: K,
            factory: CommandFactory<TCommands[K]["payload"], TCommands[K]["result"]>,
        ) {
            if (!allowOverwrite && factories.has(name)) {
                throw new Error(`Command "${name}" is already registered`);
            }
            factories.set(name, factory as CommandFactory<unknown, unknown>);
            return registry;
        },
        unregister<K extends keyof TCommands & string>(name: K): boolean {
            return factories.delete(name);
        },
        has<K extends keyof TCommands & string>(name: K): boolean {
            return factories.has(name);
        },
        keys(): readonly (keyof TCommands & string)[] {
            return Array.from(factories.keys()) as Array<keyof TCommands & string>;
        },
        create<K extends keyof TCommands & string>(
            name: K,
            payload: TCommands[K]["payload"],
        ): Command<TCommands[K]["result"]> {
            const factory = factories.get(name);
            if (!factory) {
                throw new Error(`No command registered for name "${name}"`);
            }
            const cmd = factory(payload) as Command<TCommands[K]["result"]>;
            return cmd.name === undefined ? { ...cmd, name } : cmd;
        },
        async execute<K extends keyof TCommands & string>(
            name: K,
            payload: TCommands[K]["payload"],
            invoker?: CommandInvoker,
        ): Promise<TCommands[K]["result"]> {
            const cmd = registry.create(name, payload);
            const activeInvoker = invoker ?? options.invoker;
            if (activeInvoker) {
                return activeInvoker.execute(cmd);
            }
            return await cmd.execute();
        },
        clear(): void {
            factories.clear();
        },
    };

    return registry;
}
