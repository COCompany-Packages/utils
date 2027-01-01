# Prototipo (`prototype.ts`)

> **Idioma:** [English](./prototype.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Registro de Prototipos fuertemente tipado (`createPrototypeRegistry`) que almacena plantillas reutilizables indexadas por clave y produce **clones profundos aislados** con sobrescrituras parciales opcionales, clonador personalizable, consulta sin clonación (`peek`) y protección contra sobrescrituras.

```ts
import {
    createPrototypeRegistry,
    type PrototypeCloner,
    type CreatePrototypeRegistryOptions,
    type PrototypeRegistry,
} from "@co-company/utils/patterns";
```

---

## Propósito y Cuándo Usarlo

Cuando necesitas instanciar configuraciones profundamente anidadas, plantillas de documentos, planos de flujos de trabajo o entidades con estructuras base complejas, reconstruirlas desde cero repite lógica — mientras que copiar referencias superficiales introduce errores sutiles de mutación compartida.

Usa `prototype.ts` cuando necesites:

- **Clonación de plantillas segura contra mutaciones** — tanto `register(key, prototype)` como `clone(key, overrides?)` pasan por el clonador configurado (`structuredClone` por defecto), evitando que mutar el objeto origen o un clon corrompa la plantilla almacenada o a otros clones.
- **Personalización por clon** — `clone(key, overrides)` combina sobrescrituras superficiales `Partial<T>` sobre la copia recién clonada mediante `Object.assign(copy, overrides)`.
- **Clonadores personalizados para objetos no planos** — provee `options.clone` (`PrototypeCloner<T>`) cuando los prototipos contienen objetos `Temporal` (p. ej. `Temporal.Instant`, `Temporal.PlainDate`), instancias de clases con métodos o funciones que `structuredClone` no puede clonar o cuyos prototipos eliminaría.

> **Prototype vs Builder vs Factory:**
> - Usa `prototype.ts` cuando quieras **clonar grafos de objetos preensamblados** y aplicar sobrescrituras ligeras.
> - Usa [`builder.ts`](./builder.es.md) cuando necesites **construcción fluida paso a paso con validación** y resultado congelado.
> - Usa [`factory.ts`](./factory.es.md) cuando la instanciación requiera **ejecutar lógica de construcción arbitraria** a partir de parámetros.

---

## Referencia Completa de la API

### Función Exportada

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createPrototypeRegistry<TKey, T>(initial?, options?)` | `initial?: Partial<Record<TKey, T>>`<br>`options?: CreatePrototypeRegistryOptions<T>`<br>*(con `TKey extends string`, `T extends object`)* | `initial = {}`<br>`options = {}` (`clone: structuredClone`, `allowOverwrite: true`) | `PrototypeRegistry<TKey, T>` | Crea un registro tipado de prototipos. Cada entrada definida en `initial` se clona inmediatamente mediante el clonador configurado para que mutaciones externas no alteren las plantillas almacenadas. |

### Tipos e Interfaces Exportados

| Símbolo | Definición / Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `PrototypeCloner<T>` | `(prototype: Readonly<T>) => T` | `structuredClone` | Función clonadora personalizada invocada tanto al almacenar prototipos (`initial` / `register`) como al producir clones (`clone`). |
| `CreatePrototypeRegistryOptions<T>` | `readonly clone?: PrototypeCloner<T> \| undefined`<br>`readonly allowOverwrite?: boolean \| undefined` | `clone: structuredClone`<br>`allowOverwrite: true` | Configura la estrategia de clonación y la política de sobrescritura. Si `allowOverwrite` es `false`, registrar una clave existente lanza `Error('Prototype "<key>" is already registered')`. |

### Métodos de `PrototypeRegistry<TKey, T>`

| Método | Parámetros | Por defecto | Retorno | Comportamiento y Errores |
| :--- | :--- | :--- | :--- | :--- |
| `register(key, prototype)` | `key: TKey`, `prototype: T` | *(obligatorio)* | `PrototypeRegistry<TKey, T>` | Clona `prototype` usando el clonador configurado y guarda la copia aislada bajo `key`. Lanza `Error('Prototype "<key>" is already registered')` si `allowOverwrite` es `false` y la clave ya existe. Devuelve `this` para encadenamiento. |
| `unregister(key)` | `key: TKey` | *(obligatorio)* | `boolean` | Elimina el prototipo almacenado para `key`. Devuelve `true` si se eliminó, `false` si no existía. |
| `has(key)` | `key: string` | *(obligatorio)* | `key is TKey` | *Type guard* que verifica si existe un prototipo registrado para `key`, estrechando `string` a `TKey`. |
| `keys()` | *(ninguno)* | — | `readonly TKey[]` | Devuelve un arreglo con todas las claves de prototipos registradas actualmente. |
| `peek(key)` | `key: TKey` | *(obligatorio)* | `Readonly<T> \| undefined` | Devuelve una referencia de solo lectura al prototipo almacenado **sin clonar**, o `undefined` si no existe. Trata el objeto devuelto estrictamente como solo lectura. |
| `clone(key, overrides?)` | `key: TKey`, `overrides?: Partial<T>` | `overrides = undefined` | `T` | Produce un clon profundo aislado mediante el clonador configurado y, si se provee `overrides`, aplica `Object.assign(copy, overrides)`. Lanza `Error('No prototype registered for key "<key>"')` si la clave no está registrada. |
| `clear()` | *(ninguno)* | — | `void` | Elimina todos los prototipos almacenados del registro. |

---

## Ejemplo de Uso Independiente

```ts
import { createPrototypeRegistry } from "@co-company/utils/patterns";

type DocumentTemplateKey = "invoice" | "quote";

interface DocumentBlueprint {
    title: string;
    currency: "USD" | "EUR";
    sections: string[];
    metadata: {
        readonly department: string;
        tags: string[];
    };
    createdAtIso: string;
}

const sourceInvoice: DocumentBlueprint = {
    title: "Factura Estándar",
    currency: "USD",
    sections: ["header", "line-items", "tax-summary"],
    metadata: { department: "billing", tags: ["finance"] },
    createdAtIso: Temporal.Now.instant().toString(),
};

const templates = createPrototypeRegistry<DocumentTemplateKey, DocumentBlueprint>({
    invoice: sourceInvoice,
});

// Mutar el objeto original NO afecta al prototipo almacenado
sourceInvoice.sections.push("mutated-outside");
console.log(templates.peek("invoice")?.sections); // ["header", "line-items", "tax-summary"]

// Clonar con sobrescrituras parciales y mutar arreglos anidados con seguridad
const euInvoice = templates.clone("invoice", {
    title: "Factura IVA UE",
    currency: "EUR",
    createdAtIso: Temporal.Now.instant().toString(),
});
euInvoice.metadata.tags.push("eu-vat");

// El prototipo almacenado permanece completamente aislado
console.log(templates.peek("invoice")?.metadata.tags); // ["finance"]
console.log(euInvoice.metadata.tags); // ["finance", "eu-vat"]
```

---

## Ejemplo Multi-Archivo (Registro y Acceso)

Expón un `PrototypeRegistry` compartido en `registry.ts`, registra las plantillas base en `feature-a.ts` y clona instancias personalizadas desde `feature-b.ts` entre distintos módulos.

### `registry.ts` (Registro de Prototipos y Token Compartidos)

```ts
import {
    createPrototypeRegistry,
    createRegistry,
    createToken,
    type PrototypeRegistry,
} from "@co-company/utils/patterns";

export type WorkflowBlueprintKey = "onboarding" | "offboarding";

export interface WorkflowBlueprint {
    id: string;
    name: string;
    steps: Array<{ readonly code: string; required: boolean }>;
    notifyChannels: string[];
    updatedAtIso: string;
}

export type WorkflowPrototypeRegistry = PrototypeRegistry<WorkflowBlueprintKey, WorkflowBlueprint>;

export const WorkflowPrototypesToken = createToken<WorkflowPrototypeRegistry>(
    "workflows.prototypeRegistry",
);

export const appRegistry = createRegistry({ allowOverwrite: false });
appRegistry.register(
    WorkflowPrototypesToken,
    createPrototypeRegistry<WorkflowBlueprintKey, WorkflowBlueprint>({}, { allowOverwrite: false }),
);
```

### `feature-a.ts` (Registro de Prototipos)

```ts
import { appRegistry, WorkflowPrototypesToken } from "./registry.js";

export function registerWorkflowBlueprints(): void {
    const prototypes = appRegistry.resolve(WorkflowPrototypesToken);
    const nowIso = Temporal.Now.instant().toString();

    prototypes
        .register("onboarding", {
            id: "tpl-onboarding",
            name: "Incorporación de Empleado",
            steps: [
                { code: "provision-sso", required: true },
                { code: "assign-hardware", required: true },
            ],
            notifyChannels: ["#people-ops"],
            updatedAtIso: nowIso,
        })
        .register("offboarding", {
            id: "tpl-offboarding",
            name: "Desvinculación de Empleado",
            steps: [
                { code: "revoke-tokens", required: true },
                { code: "archive-mailbox", required: false },
            ],
            notifyChannels: ["#security-ops"],
            updatedAtIso: nowIso,
        });
}
```

### `feature-b.ts` (Clonación de Prototipos desde Otro Archivo)

```ts
import { appRegistry, WorkflowPrototypesToken, type WorkflowBlueprint } from "./registry.js";

export function instantiateWorkflow(
    templateKey: string,
    instanceId: string,
    extraChannel?: string,
): WorkflowBlueprint {
    const prototypes = appRegistry.resolve(WorkflowPrototypesToken);

    // Estrecha con seguridad cadenas externas mediante `has`
    if (!prototypes.has(templateKey)) {
        throw new Error(
            `Plantilla desconocida "${templateKey}". Disponibles: ${prototypes.keys().join(", ")}`,
        );
    }

    const instance = prototypes.clone(templateKey, {
        id: instanceId,
        updatedAtIso: Temporal.Now.instant().toString(),
    });

    if (extraChannel) {
        instance.notifyChannels.push(extraChannel);
    }

    return instance;
}
```

---

## Variantes y Uso Avanzado

### Clonador Personalizado (`PrototypeCloner<T>`) para Objetos `Temporal` y Funciones, `allowOverwrite: false`, `peek` y `unregister`

Dado que `structuredClone` no puede clonar funciones y puede no preservar prototipos de clase especializados ni objetos `Temporal`, suministrar una función `clone` personalizada ofrece control total sobre la copia profunda.

```ts
import {
    createPrototypeRegistry,
    type PrototypeCloner,
} from "@co-company/utils/patterns";

type PolicyKey = "standard" | "enterprise" | "trial";

interface RetentionPolicy {
    readonly tier: PolicyKey;
    effectiveFrom: Temporal.PlainDate;
    createdAt: Temporal.Instant;
    allowedRegions: string[];
    describe: () => string;
}

// Clonador personalizado que conserva objetos Temporal, clona arreglos mutables y mantiene funciones
const clonePolicy: PrototypeCloner<RetentionPolicy> = (proto) => ({
    tier: proto.tier,
    effectiveFrom: Temporal.PlainDate.from(proto.effectiveFrom),
    createdAt: Temporal.Instant.fromEpochNanoseconds(proto.createdAt.epochNanoseconds),
    allowedRegions: [...proto.allowedRegions],
    describe: proto.describe,
});

const policies = createPrototypeRegistry<PolicyKey, RetentionPolicy>(
    {
        standard: {
            tier: "standard",
            effectiveFrom: Temporal.PlainDate.from("2026-01-01"),
            createdAt: Temporal.Now.instant(),
            allowedRegions: ["us-east-1"],
            describe: () => "Retención de 30 días",
        },
    },
    {
        clone: clonePolicy,
        allowOverwrite: false,
    },
);

// Intentar sobrescribir "standard" lanza:
// Error: Prototype "standard" is already registered

policies.register("trial", {
    tier: "trial",
    effectiveFrom: Temporal.Now.plainDateISO(),
    createdAt: Temporal.Now.instant(),
    allowedRegions: ["us-east-1"],
    describe: () => "Retención de prueba de 7 días",
});

// Inspeccionar sin asignar un clon en memoria
const inspected = policies.peek("standard");
console.log(inspected?.effectiveFrom.toString()); // "2026-01-01"

// Clonar y ampliar regiones sin mutar la plantilla almacenada
const tenantPolicy = policies.clone("standard", {
    createdAt: Temporal.Now.instant(),
});
tenantPolicy.allowedRegions.push("eu-central-1");
console.log(tenantPolicy.describe()); // "Retención de 30 días"
console.log(policies.peek("standard")?.allowedRegions); // ["us-east-1"]

// Eliminar un prototipo obsoleto y limpiar el registro
policies.unregister("trial"); // true
policies.has("trial"); // false
policies.clear();
```
