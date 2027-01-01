export type Observer<T> = (value: T) => void;
export type Unsubscribe = () => void;

export interface ReadonlyObservable<T> {
    subscribe(observer: Observer<T>): Unsubscribe;
    map<U>(project: (value: T) => U): ReadonlyObservable<U>;
    filter(predicate: (value: T) => boolean): ReadonlyObservable<T>;
    readonly subscriberCount: number;
}

export interface Subject<T> extends ReadonlyObservable<T> {
    next(value: T): void;
    complete(): void;
    readonly completed: boolean;
}

const completionHooks = new WeakMap<
    ReadonlyObservable<unknown>,
    (onComplete: () => void) => Unsubscribe
>();

function subscribeDerived<T, U>(
    source: ReadonlyObservable<T>,
    handler: (value: T, emit: (nextValue: U) => void) => void,
): ReadonlyObservable<U> {
    const observers = new Set<Observer<U>>();
    const completeListeners = new Set<() => void>();
    let isCompleted = false;
    let unsubValue: Unsubscribe | null = null;
    let unsubComplete: Unsubscribe | null = null;

    const detachUpstream = (): void => {
        if (unsubValue) {
            unsubValue();
            unsubValue = null;
        }
        if (unsubComplete) {
            unsubComplete();
            unsubComplete = null;
        }
    };

    const completeDerived = (): void => {
        if (isCompleted) return;
        isCompleted = true;
        detachUpstream();
        observers.clear();
        for (const listener of Array.from(completeListeners)) {
            listener();
        }
        completeListeners.clear();
    };

    const emit = (nextValue: U): void => {
        if (isCompleted) return;
        for (const observer of Array.from(observers)) {
            observer(nextValue);
        }
    };

    const ensureUpstream = (): void => {
        if (isCompleted || unsubValue) return;
        const registerComplete = completionHooks.get(source as ReadonlyObservable<unknown>);
        if (registerComplete) {
            unsubComplete = registerComplete(completeDerived);
        }
        unsubValue = source.subscribe((value) => handler(value, emit));
    };

    const derived: ReadonlyObservable<U> = {
        get subscriberCount(): number {
            return observers.size;
        },
        subscribe(observer: Observer<U>): Unsubscribe {
            if (isCompleted) {
                return () => undefined;
            }
            const wasEmpty = observers.size === 0;
            observers.add(observer);
            if (wasEmpty) {
                ensureUpstream();
            }
            return () => {
                observers.delete(observer);
                if (observers.size === 0 && completeListeners.size === 0) {
                    detachUpstream();
                }
            };
        },
        map<R>(project: (value: U) => R): ReadonlyObservable<R> {
            return subscribeDerived<U, R>(derived, (value, next) => next(project(value)));
        },
        filter(predicate: (value: U) => boolean): ReadonlyObservable<U> {
            return subscribeDerived<U, U>(derived, (value, next) => {
                if (predicate(value)) {
                    next(value);
                }
            });
        },
    };

    completionHooks.set(derived as ReadonlyObservable<unknown>, (listener) => {
        if (isCompleted) {
            listener();
            return () => undefined;
        }
        const wasIdle = observers.size === 0 && completeListeners.size === 0;
        completeListeners.add(listener);
        if (wasIdle) {
            ensureUpstream();
        }
        return () => {
            completeListeners.delete(listener);
            if (observers.size === 0 && completeListeners.size === 0) {
                detachUpstream();
            }
        };
    });

    return derived;
}

/**
 * Creates a lightweight functional Observer / Subject with lazy `map`, `filter`, and completion propagation.
 */
export function createObservable<T>(): Subject<T> {
    const observers = new Set<Observer<T>>();
    const completeListeners = new Set<() => void>();
    let isCompleted = false;

    const subject: Subject<T> = {
        get subscriberCount(): number {
            return observers.size;
        },
        get completed(): boolean {
            return isCompleted;
        },
        subscribe(observer: Observer<T>): Unsubscribe {
            if (isCompleted) {
                return () => undefined;
            }
            observers.add(observer);
            return () => {
                observers.delete(observer);
            };
        },
        next(value: T): void {
            if (isCompleted) {
                return;
            }
            for (const observer of Array.from(observers)) {
                observer(value);
            }
        },
        complete(): void {
            if (isCompleted) {
                return;
            }
            isCompleted = true;
            observers.clear();
            for (const listener of Array.from(completeListeners)) {
                listener();
            }
            completeListeners.clear();
        },
        map<U>(project: (value: T) => U): ReadonlyObservable<U> {
            return subscribeDerived<T, U>(subject, (value, emit) => emit(project(value)));
        },
        filter(predicate: (value: T) => boolean): ReadonlyObservable<T> {
            return subscribeDerived<T, T>(subject, (value, emit) => {
                if (predicate(value)) {
                    emit(value);
                }
            });
        },
    };

    completionHooks.set(subject as ReadonlyObservable<unknown>, (listener) => {
        if (isCompleted) {
            listener();
            return () => undefined;
        }
        completeListeners.add(listener);
        return () => {
            completeListeners.delete(listener);
        };
    });

    return subject;
}

export type ObservableChannelMap<T> = {
    readonly [K in keyof T]: unknown;
};

export interface ObservableRegistry<TChannels extends ObservableChannelMap<TChannels>> {
    register<K extends keyof TChannels & string>(
        key: K,
        subject?: Subject<TChannels[K]>,
    ): Subject<TChannels[K]>;
    get<K extends keyof TChannels & string>(key: K): Subject<TChannels[K]>;
    subscribe<K extends keyof TChannels & string>(
        key: K,
        observer: Observer<TChannels[K]>,
    ): Unsubscribe;
    next<K extends keyof TChannels & string>(key: K, value: TChannels[K]): void;
    has<K extends keyof TChannels & string>(key: K): boolean;
    keys(): readonly (keyof TChannels & string)[];
    unregister<K extends keyof TChannels & string>(key: K): boolean;
    completeAll(): void;
    clear(): void;
}

/**
 * Cross-file registry of named `Subject` channels allowing decoupled files to
 * subscribe to and emit on shared reactive streams.
 */
export function createObservableRegistry<
    TChannels extends ObservableChannelMap<TChannels>,
>(): ObservableRegistry<TChannels> {
    const channels = new Map<string, Subject<unknown>>();

    const getOrCreate = <K extends keyof TChannels & string>(key: K): Subject<TChannels[K]> => {
        let existing = channels.get(key);
        if (!existing) {
            existing = createObservable<unknown>();
            channels.set(key, existing);
        }
        return existing as Subject<TChannels[K]>;
    };

    return {
        register<K extends keyof TChannels & string>(
            key: K,
            subject?: Subject<TChannels[K]>,
        ): Subject<TChannels[K]> {
            const instance = subject ?? createObservable<TChannels[K]>();
            channels.set(key, instance as Subject<unknown>);
            return instance;
        },
        get: getOrCreate,
        subscribe<K extends keyof TChannels & string>(
            key: K,
            observer: Observer<TChannels[K]>,
        ): Unsubscribe {
            return getOrCreate(key).subscribe(observer);
        },
        next<K extends keyof TChannels & string>(key: K, value: TChannels[K]): void {
            getOrCreate(key).next(value);
        },
        has<K extends keyof TChannels & string>(key: K): boolean {
            return channels.has(key);
        },
        keys(): readonly (keyof TChannels & string)[] {
            return Array.from(channels.keys()) as Array<keyof TChannels & string>;
        },
        unregister<K extends keyof TChannels & string>(key: K): boolean {
            const existing = channels.get(key);
            if (!existing) return false;
            existing.complete();
            return channels.delete(key);
        },
        completeAll(): void {
            for (const subject of channels.values()) {
                subject.complete();
            }
        },
        clear(): void {
            for (const subject of channels.values()) {
                subject.complete();
            }
            channels.clear();
        },
    };
}
