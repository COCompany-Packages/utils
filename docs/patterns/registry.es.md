# Registro de Patrones (`registry.ts`)

> **Idioma:** [English](./registry.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Contenedor de Inversión de Control (IoC) y registro de patrones entre archivos fuertemente tipado y basado en *tokens*, con *singletons* perezosos, fábricas transitorias, detección de dependencias circulares, liberación determinista en orden inverso y ámbitos hijos jerárquicos (*scopes*).

```ts
import {
    createToken,
    createRegistry,
    type PatternToken,
    type PatternRegistry,
    type PatternRegistryOptions,
    type PatternValueRegistrationOptions,
    type PatternFactoryRegistrationOptions,
    type PatternFactoryFn,
} from "@co-company/utils/patterns";
```

---

## Propósito y Cuándo Usarlo

En bases de código TypeScript modulares, compartir instancias de patrones (fábricas, mediadores, estrategias, cachés o servicios de dominio) entre archivos sin crear importaciones circulares ni depender de *singletons* globales frágiles es un reto frecuente. `registry.ts` lo resuelve combinando **tokens únicos respaldados por `Symbol`** (`createToken<T>`) con un **contenedor con ámbitos** (`createRegistry`).

Usa `registry.ts` cuando necesites:

- **Cableado desacoplado entre archivos** — los módulos de funcionalidad registran implementaciones asociadas a tokens compartidos, mientras los módulos consumidores las resuelven sin importar las clases o fábricas concretas.
- **Inicialización perezosa con grafos de dependencias** — `registerFactory` difiere la instanciación hasta el primer `resolve()`, recibe el registro activo para resolver dependencias previas y detecta dependencias circulares automáticamente.
- **Aislamiento por petición o SSR** — `createScope()` crea registros hijos ligeros que heredan registros del padre, permiten sobrescribir dependencias por petición (p. ej. contexto de inquilino, logger o mediador) y se liberan al finalizar la petición.
- **Cierre determinista de recursos** — `unregister()`, `clear()` y `dispose()` ejecutan los hooks `onDispose` de las entradas inicializadas en orden inverso al registro (LIFO), asegurando que los dependientes se cierren antes que sus dependencias.

> **Cuándo elegir otro patrón:** Si solo necesitas un registro de creadores o estrategias con la misma firma indexados por cadenas literales, prefiere [`createFactory`](./factory.es.md), [`createAbstractFactory`](./abstract-factory.es.md) o [`createBuilderRegistry`](./builder.es.md). También puedes almacenar esos registros especializados dentro de un `PatternRegistry` raíz bajo sus propios tokens.

---

## Referencia Completa de la API

### Funciones Exportadas

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createToken<T>(name)` | `name: string` | *(obligatorio)* | `PatternToken<T>` | Recorta espacios de `name` (usa `"anonymous"` si queda vacío) y devuelve un token congelado (`Object.freeze`) respaldado por un nuevo `Symbol(label)`. Dos llamadas con el mismo `name` generan tokens distintos sin colisiones. |
| `createRegistry(options?)` | `options?: PatternRegistryOptions` | `{}` (`allowOverwrite: true`) | `PatternRegistry` | Crea un contenedor raíz de registro de patrones fuertemente tipado. |

### Tipos e Interfaces Exportados

| Símbolo | Definición / Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `PatternToken<T>` | `readonly id: symbol`<br>`readonly name: string`<br>*(marca fantasma de símbolo único que transporta el tipo `T`)* | — | Clave inmutable, única y tipada usada para registrar y resolver valores o fábricas de tipo `T`. |
| `PatternRegistryOptions` | `readonly allowOverwrite?: boolean \| undefined` | `true` | Controla la política de sobrescritura dentro del mismo ámbito. Si es `false`, volver a registrar un token ya existente en el mismo ámbito lanza un `Error`. Los ámbitos hijos aún pueden sombrear tokens del padre. |
| `PatternValueRegistrationOptions<T>` | `readonly onDispose?: ((value: T) => void) \| undefined` | `undefined` | Callback opcional de limpieza invocado cuando una entrada inicializada se sobrescribe en el mismo ámbito, se elimina con `unregister`, o se limpia con `clear`/`dispose`. |
| `PatternFactoryRegistrationOptions<T>` | Extiende `PatternValueRegistrationOptions<T>`<br>`readonly singleton?: boolean \| undefined` | `singleton: true`<br>`onDispose: undefined` | Controla el ciclo de vida de la fábrica. Con `true`, la fábrica se ejecuta perezosamente una vez por ámbito y guarda en caché la instancia (y `onDispose` se invoca al limpiar si ya fue inicializada). Con `false`, se crea una instancia nueva en cada `resolve()` (transitoria; no se cachea ni se ejecuta `onDispose` automáticamente). |
| `PatternFactoryFn<T>` | `(registry: PatternRegistry) => T` | — | Función fábrica que recibe el `PatternRegistry` activo para resolver sus propias dependencias. |

### Métodos de `PatternRegistry`

| Método | Parámetros | Por defecto | Retorno | Comportamiento y Errores |
| :--- | :--- | :--- | :--- | :--- |
| `register<T>(token, value, options?)` | `token: PatternToken<T>`, `value: T`, `options?: PatternValueRegistrationOptions<T>` | `options = {}` | `PatternRegistry` | Registra un valor inmediato (`initialized = true`). Si el token ya existe en este ámbito: lanza `Error('Pattern token "<name>" is already registered in this registry')` cuando `allowOverwrite` es `false`; de lo contrario, libera la entrada anterior antes de reemplazarla. Devuelve `this` para encadenamiento. |
| `registerFactory<T>(token, factory, options?)` | `token: PatternToken<T>`, `factory: PatternFactoryFn<T>`, `options?: PatternFactoryRegistrationOptions<T>` | `options = {}` (`singleton: true`) | `PatternRegistry` | Registra una fábrica *singleton* perezosa o transitoria. Respeta `allowOverwrite` en el mismo ámbito y libera cualquier entrada inicializada reemplazada. Devuelve `this` para encadenamiento. |
| `resolve<T>(token)` | `token: PatternToken<T>` | *(obligatorio)* | `T` | Busca `token` primero en el ámbito actual y luego delega en los ámbitos padre. Ejecuta fábricas de forma perezosa en la primera resolución. Lanza `Error('Circular dependency detected while resolving pattern token "<name>"')` ante ciclos de inicialización, o `Error('No pattern registered for token "<name>"')` si no existe. |
| `tryResolve<T>(token)` | `token: PatternToken<T>` | *(obligatorio)* | `T \| undefined` | Devuelve `undefined` si `has(token)` es `false`; en caso contrario delega en `resolve(token)` (los errores internos de una fábrica o ciclos siguen propagándose). |
| `has(token)` | `token: PatternToken<unknown>` | *(obligatorio)* | `boolean` | Devuelve `true` si `token` está registrado en el ámbito actual o en algún ámbito ancestro. |
| `hasOwn(token)` | `token: PatternToken<unknown>` | *(obligatorio)* | `boolean` | Devuelve `true` únicamente si `token` está registrado directamente en el ámbito actual (ignora ámbitos padre). |
| `unregister(token)` | `token: PatternToken<unknown>` | *(obligatorio)* | `boolean` | Elimina `token` únicamente del ámbito **actual**, ejecutando `onDispose` si estaba inicializado. Devuelve `true` si existía y se eliminó, `false` en caso contrario (nunca altera al padre). |
| `tokens()` | *(ninguno)* | — | `readonly PatternToken<unknown>[]` | Devuelve una lista deduplicada de todos los tokens visibles (primero los propios, seguidos por los del padre que no fueron sombreados). |
| `createScope(options?)` | `options?: PatternRegistryOptions` | `options = {}` (`allowOverwrite` hereda la configuración del padre) | `PatternRegistry` | Crea un ámbito hijo que consulta al padre como respaldo y aísla sus propios registros y su ciclo de limpieza. |
| `clear()` | *(ninguno)* | — | `void` | Libera todas las entradas inicializadas del ámbito **actual** en orden inverso al registro (LIFO) y vacía el ámbito. |
| `dispose()` | *(ninguno)* | — | `void` | Alias de `clear()` para simetría semántica en ciclos de vida de recursos. |

---

## Ejemplo de Uso Independiente

```ts
import { createRegistry, createToken } from "@co-company/utils/patterns";

interface AppConfig {
    readonly environment: "production" | "staging";
    readonly region: string;
}

interface AuditWriter {
    readonly startedAt: Temporal.Instant;
    write(action: string): void;
    close(): void;
}

// 1. Definir tokens fuertemente tipados
const ConfigToken = createToken<AppConfig>("app.config");
const AuditWriterToken = createToken<AuditWriter>("audit.writer");

// 2. Crear el registro y cablear valores + fábricas perezosas
const registry = createRegistry();

registry
    .register(ConfigToken, {
        environment: "production",
        region: "us-east-1",
    })
    .registerFactory(
        AuditWriterToken,
        (container) => {
            const config = container.resolve(ConfigToken);
            const buffer: string[] = [];

            return {
                startedAt: Temporal.Now.instant(),
                write(action: string) {
                    const entry = `[${config.environment}/${config.region}] ${action}`;
                    buffer.push(entry);
                },
                close() {
                    // Vaciar registros pendientes antes del apagado
                    buffer.length = 0;
                },
            };
        },
        {
            singleton: true, // Se instancia una sola vez en el primer resolve()
            onDispose: (writer) => writer.close(),
        },
    );

// 3. Resolver instancias tipadas
const audit = registry.resolve(AuditWriterToken);
audit.write("invoice.exported");

// Consulta segura para tokens opcionales no registrados
const OptionalFeatureToken = createToken<string>("feature.banner");
const banner = registry.tryResolve(OptionalFeatureToken); // undefined

// 4. Limpieza ordenada (ejecuta onDispose en orden LIFO)
registry.dispose();
```

---

## Ejemplo Multi-Archivo (Registro y Acceso)

Esta estructura mantiene los módulos desacoplados: `registry.ts` expone el contenedor compartido y los tokens, `feature-a.ts` registra las implementaciones concretas y `feature-b.ts` las consume únicamente mediante tokens.

### `registry.ts` (Contenedor y Tokens Compartidos)

```ts
import { createRegistry, createToken } from "@co-company/utils/patterns";

export interface TaxCalculator {
    calculate(subtotalCents: number): number;
}

export interface InvoiceMailer {
    sendReceipt(invoiceId: string, recipient: string, sentAt: Temporal.Instant): Promise<void>;
}

export const TaxCalculatorToken = createToken<TaxCalculator>("billing.taxCalculator");
export const InvoiceMailerToken = createToken<InvoiceMailer>("billing.invoiceMailer");

export const appRegistry = createRegistry({ allowOverwrite: false });
```

### `feature-a.ts` (Registro de Implementaciones)

```ts
import {
    appRegistry,
    InvoiceMailerToken,
    TaxCalculatorToken,
} from "./registry.js";

export function registerBillingServices(): void {
    appRegistry
        .register(TaxCalculatorToken, {
            calculate(subtotalCents) {
                return Math.round(subtotalCents * 0.19);
            },
        })
        .registerFactory(
            InvoiceMailerToken,
            () => {
                const sentLog: string[] = [];
                return {
                    async sendReceipt(invoiceId, recipient, sentAt) {
                        sentLog.push(`${invoiceId}:${recipient}@${sentAt.toString()}`);
                    },
                };
            },
            {
                onDispose: () => {
                    // Liberar pool SMTP o recursos de transporte al cerrar
                },
            },
        );
}
```

### `feature-b.ts` (Consumo desde Otro Archivo)

```ts
import {
    appRegistry,
    InvoiceMailerToken,
    TaxCalculatorToken,
} from "./registry.js";

export async function finalizeInvoice(
    invoiceId: string,
    subtotalCents: number,
    customerEmail: string,
): Promise<{ readonly totalCents: number; readonly finalizedAt: Temporal.Instant }> {
    const taxCalculator = appRegistry.resolve(TaxCalculatorToken);
    const mailer = appRegistry.resolve(InvoiceMailerToken);

    const taxCents = taxCalculator.calculate(subtotalCents);
    const finalizedAt = Temporal.Now.instant();

    await mailer.sendReceipt(invoiceId, customerEmail, finalizedAt);

    return {
        totalCents: subtotalCents + taxCents,
        finalizedAt,
    };
}
```

---

## Variantes y Uso Avanzado

### Protección Contra Sobrescritura, Ámbitos Hijos (SSR / Por Petición), Fábricas Transitorias y Limpieza LIFO

```ts
import { createRegistry, createToken } from "@co-company/utils/patterns";

interface TenantContext {
    readonly tenantId: string;
    readonly requestedAt: Temporal.Instant;
}

interface CorrelationStamp {
    readonly id: string;
    readonly issuedAt: Temporal.Instant;
}

const DatabasePoolToken = createToken<{ readonly name: string; close(): void }>("infra.dbPool");
const TenantContextToken = createToken<TenantContext>("request.tenantContext");
const CorrelationStampToken = createToken<CorrelationStamp>("request.correlationStamp");

// El registro raíz impide sobrescrituras accidentales en el mismo ámbito
const rootRegistry = createRegistry({ allowOverwrite: false });
const closedResources: string[] = [];

rootRegistry.register(
    DatabasePoolToken,
    {
        name: "primary-pool",
        close: () => closedResources.push("primary-pool"),
    },
    { onDispose: (pool) => pool.close() },
);

// Volver a registrar DatabasePoolToken en rootRegistry lanzará:
// Error: Pattern token "infra.dbPool" is already registered in this registry

// Fábrica transitoria: produce un objeto nuevo en cada resolve()
let sequence = 0;
rootRegistry.registerFactory(
    CorrelationStampToken,
    () => ({
        id: `corr-${++sequence}`,
        issuedAt: Temporal.Now.instant(),
    }),
    { singleton: false },
);

// Ámbito hijo que hereda del padre y aísla dependencias por petición
const requestScope = rootRegistry.createScope({ allowOverwrite: true });
requestScope.register(
    TenantContextToken,
    {
        tenantId: "tenant-acme",
        requestedAt: Temporal.Now.instant(),
    },
    { onDispose: (ctx) => closedResources.push(`tenant:${ctx.tenantId}`) },
);

// Inspección del ámbito
requestScope.has(DatabasePoolToken); // true (heredado del padre)
requestScope.hasOwn(DatabasePoolToken); // false (pertenece al padre, no al hijo)
requestScope.hasOwn(TenantContextToken); // true

// La fábrica transitoria genera sellos distintos cada vez
const firstStamp = requestScope.resolve(CorrelationStampToken);
const secondStamp = requestScope.resolve(CorrelationStampToken);
// firstStamp.id === "corr-1", secondStamp.id === "corr-2"

// unregister solo actúa sobre el ámbito actual
requestScope.unregister(DatabasePoolToken); // false (no modifica al padre)

// Liberar el ámbito hijo limpia el contexto de petición sin tocar el pool raíz
requestScope.dispose();
// closedResources === ["tenant:tenant-acme"]
// rootRegistry.has(DatabasePoolToken) === true

// Liberar el registro raíz ejecuta los hooks onDispose restantes en orden inverso
rootRegistry.dispose();
// closedResources === ["tenant:tenant-acme", "primary-pool"]
```

### Detección de Dependencias Circulares

Si una fábrica `A` llama a `registry.resolve(TokenB)` mientras `B` llama a `registry.resolve(TokenA)`, `resolve()` detecta el ciclo de inicialización de inmediato y lanza:

```text
Error: Circular dependency detected while resolving pattern token "service.a"
```
