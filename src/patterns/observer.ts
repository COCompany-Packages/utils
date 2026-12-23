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

/**
 * Creates a lightweight functional Observer / Subject with `map`, `filter`, and completion semantics.
 */
export function createObservable<T>(): Subject<T> {
    const observers = new Set<Observer<T>>();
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
            isCompleted = true;
            observers.clear();
        },
        map<U>(project: (value: T) => U): ReadonlyObservable<U> {
            const derived = createObservable<U>();
            subject.subscribe((value) => derived.next(project(value)));
            return derived;
        },
        filter(predicate: (value: T) => boolean): ReadonlyObservable<T> {
            const derived = createObservable<T>();
            subject.subscribe((value) => {
                if (predicate(value)) {
                    derived.next(value);
                }
            });
            return derived;
        },
    };

    return subject;
}
