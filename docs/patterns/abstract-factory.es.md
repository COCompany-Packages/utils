# Fábrica Abstracta (`abstract-factory.ts`)

> **Idioma:** [English](./abstract-factory.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

Registro de Fábrica Abstracta fuertemente tipado para agrupar **familias coherentes** de creadores de productos relacionados (por ejemplo `"aws"` vs `"local"` proveyendo `{ storage, queue, mailer }`), donde cada producto conserva exactamente su propia tupla de argumentos y tipo de retorno.

```ts
import {
    createAbstractFactory,
    type ProductCreator,
    type ProductFactoryMap,
    type ProductArgs,
    type ProductReturn,
    type CreateAbstractFactoryOptions,
    type AbstractFactoryRegistry,
} from "@co-company/utils/patterns";
```

---

## Propósito y Cuándo Usarlo

Mientras una Fábrica simple crea un único tipo de producto bajo una sola firma, las aplicaciones reales suelen depender de **conjuntos de objetos que colaboran entre sí** y deben pertenecer al mismo entorno o proveedor — como adaptadores de infraestructura en la nube (`storage` + `queue` + `mailer` para `"aws"`, `"gcp"` o `"local"`), kits de componentes por tema visual o suites de controladores de bases de datos.

Usa `abstract-factory.ts` cuando necesites:

- **Familias coherentes de productos** — cambiar una sola clave `family` intercambia todos los creadores relacionados en conjunto, evitando combinaciones incompatibles (p. ej. mezclar una cola AWS con almacenamiento local).
- **Tipado estricto independiente por producto** — a diferencia de `createFactory`, cada producto dentro de `TProducts` puede aceptar argumentos completamente distintos y retornar un tipo distinto, inferido automáticamente con `ProductArgs<TProducts[K]>` y `ProductReturn<TProducts[K]>`.
- **Kits de familia inmutables** — cada familia registrada se congela superficialmente (`Object.freeze({ ...creators })`) para impedir que los consumidores modifiquen los creadores obtenidos mediante `getFamily(family)`.

> **Fábrica Abstracta vs Fábrica Simple:** Usa [`factory.ts`](./factory.es.md) cuando instancies un solo tipo de producto con una firma compartida. Usa `abstract-factory.ts` cuando instancies **múltiples productos distintos y relacionados agrupados por entorno, proveedor o tema**.

---

## Referencia Completa de la API

### Función Exportada

| Función | Parámetros | Por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createAbstractFactory<TFamily, TProducts>(initial?, options?)` | `initial?: Partial<Record<TFamily, TProducts>>`<br>`options?: CreateAbstractFactoryOptions` | `initial = {}`<br>`options = {}` (`allowOverwrite: true`) | `AbstractFactoryRegistry<TFamily, TProducts>` | Crea un registro de fábrica abstracta precargado con las familias definidas en `initial`. Cada kit se almacena como copia superficial congelada (`Object.freeze({ ...creators })`). |

### Tipos e Interfaces Exportados

| Símbolo | Definición / Propiedades | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `ProductCreator<TArgs, TProduct>` | `(...args: TArgs) => TProduct`<br>*(con `TArgs extends readonly unknown[]`)* | `TArgs = readonly unknown[]`<br>`TProduct = unknown` | Tipo genérico de función creadora para un producto dentro de una familia. |
| `ProductFactoryMap<TProducts>` | `{ readonly [K in keyof TProducts]: ProductCreator<never, unknown> }` | — | Restricción estructural que describe un mapa de funciones creadoras de productos. |
| `ProductArgs<TCreator>` | `TCreator extends (...args: infer TArgs) => unknown ? TArgs : never` | — | Tipo condicional utilitario que extrae la tupla exacta de parámetros de un creador de producto. |
| `ProductReturn<TCreator>` | `TCreator extends (...args: never[]) => infer TResult ? TResult : never` | — | Tipo condicional utilitario que extrae el tipo de retorno exacto de un creador de producto. |
| `CreateAbstractFactoryOptions` | `readonly allowOverwrite?: boolean \| undefined` | `true` | Si es `false`, registrar una clave de familia que ya existe lanza `Error('Abstract factory family "<family>" is already registered')`. |

### Métodos de `AbstractFactoryRegistry<TFamily, TProducts>`

| Método | Parámetros | Por defecto | Retorno | Comportamiento y Errores |
| :--- | :--- | :--- | :--- | :--- |
| `registerFamily(family, creators)` | `family: TFamily`, `creators: TProducts` | *(obligatorio)* | `AbstractFactoryRegistry<TFamily, TProducts>` | Almacena `Object.freeze({ ...creators })` bajo `family`. Lanza `Error('Abstract factory family "<family>" is already registered')` si `allowOverwrite` es `false` y la familia ya existe. Devuelve `this` para encadenamiento. |
| `unregisterFamily(family)` | `family: TFamily` | *(obligatorio)* | `boolean` | Elimina `family` del registro. Devuelve `true` si se eliminó, `false` si no estaba registrada. |
| `hasFamily(family)` | `family: string` | *(obligatorio)* | `family is TFamily` | *Type guard* que verifica si `family` está registrada, estrechando `string` a `TFamily`. |
| `families()` | *(ninguno)* | — | `readonly TFamily[]` | Devuelve un arreglo con todas las claves de familia registradas actualmente. |
| `getFamily(family)` | `family: TFamily` | *(obligatorio)* | `Readonly<TProducts>` | Devuelve el kit congelado de creadores para `family`. Lanza `Error('No abstract factory family registered for "<family>"')` si no existe. |
| `create(family, product, ...args)` | `family: TFamily`, `product: K`, `...args: ProductArgs<TProducts[K]>` | *(obligatorio)* | `ProductReturn<TProducts[K]>` | Obtiene la familia con `getFamily(family)` e invoca `creators[product](...args)`. Lanza `Error('No abstract factory family registered for "<family>"')` si falta la familia, o `Error('No product creator "<product>" found in abstract factory family "<family>"')` si el creador no es una función. |
| `clear()` | *(ninguno)* | — | `void` | Elimina todas las familias registradas. |

---

## Ejemplo de Uso Independiente

```ts
import { createAbstractFactory } from "@co-company/utils/patterns";

type InfraFamily = "aws" | "local";

interface StorageAdapter {
    readonly bucket: string;
    put(key: string, payload: string): string;
}

interface QueueAdapter {
    readonly queueName: string;
    enqueue(message: string): { readonly queuedAt: Temporal.Instant; readonly id: string };
}

interface InfraProducts {
    readonly storage: (bucket: string) => StorageAdapter;
    readonly queue: (queueName: string, fifo: boolean) => QueueAdapter;
}

// Cada producto ("storage" vs "queue") tiene parámetros y tipo de retorno propios
const infraFactory = createAbstractFactory<InfraFamily, InfraProducts>({
    local: {
        storage: (bucket) => ({
            bucket,
            put: (key, payload) => `file://./.data/${bucket}/${key} (${payload.length} chars)`,
        }),
        queue: (queueName, fifo) => ({
            queueName,
            enqueue: (message) => ({
                queuedAt: Temporal.Now.instant(),
                id: `local-${fifo ? "fifo" : "std"}-${queueName}-${message.length}`,
            }),
        }),
    },
});

infraFactory.registerFamily("aws", {
    storage: (bucket) => ({
        bucket,
        put: (key, payload) => `s3://${bucket}/${key} (${payload.length} chars)`,
    }),
    queue: (queueName, fifo) => ({
        queueName,
        enqueue: (message) => ({
            queuedAt: Temporal.Now.instant(),
            id: `sqs-${fifo ? "fifo" : "std"}-${queueName}-${message.length}`,
        }),
    }),
});

// Argumentos y retornos fuertemente tipados por producto:
const s3 = infraFactory.create("aws", "storage", "co-invoices");
const sqs = infraFactory.create("aws", "queue", "billing-jobs", true);

console.log(s3.put("2026/inv-01.json", "{}"));
console.log(sqs.enqueue("render-invoice").queuedAt.toString());
```

---

## Ejemplo Multi-Archivo (Registro y Acceso)

Define el contrato de familias y la fábrica abstracta compartida en `registry.ts`, registra los proveedores en `feature-a.ts` y consume adaptadores coherentes en `feature-b.ts`.

### `registry.ts` (Fábrica Abstracta y Token Compartidos)

```ts
import {
    createAbstractFactory,
    createRegistry,
    createToken,
    type AbstractFactoryRegistry,
} from "@co-company/utils/patterns";

export type CloudProvider = "aws" | "gcp" | "local";

export interface BlobStore {
    upload(path: string, bytes: Uint8Array): Promise<string>;
}

export interface SecretVault {
    readSecret(secretName: string): Promise<string>;
}

export interface CloudProductKit {
    readonly blobStore: (container: string) => BlobStore;
    readonly secretVault: (namespace: string) => SecretVault;
}

export type CloudAbstractFactory = AbstractFactoryRegistry<CloudProvider, CloudProductKit>;

export const CloudFactoryToken = createToken<CloudAbstractFactory>("infra.cloudAbstractFactory");

export const appRegistry = createRegistry({ allowOverwrite: false });
appRegistry.register(
    CloudFactoryToken,
    createAbstractFactory<CloudProvider, CloudProductKit>({}, { allowOverwrite: false }),
);
```

### `feature-a.ts` (Registro de Familias de Proveedores)

```ts
import { appRegistry, CloudFactoryToken } from "./registry.js";

export function registerCloudProviders(): void {
    const cloudFactory = appRegistry.resolve(CloudFactoryToken);

    cloudFactory
        .registerFamily("local", {
            blobStore: (container) => ({
                async upload(path, bytes) {
                    return `local://${container}/${path}?size=${bytes.byteLength}`;
                },
            }),
            secretVault: (namespace) => ({
                async readSecret(secretName) {
                    return `dev-secret:${namespace}:${secretName}`;
                },
            }),
        })
        .registerFamily("gcp", {
            blobStore: (container) => ({
                async upload(path, bytes) {
                    return `gs://${container}/${path}?size=${bytes.byteLength}`;
                },
            }),
            secretVault: (namespace) => ({
                async readSecret(secretName) {
                    return `projects/${namespace}/secrets/${secretName}/versions/latest`;
                },
            }),
        });
}
```

### `feature-b.ts` (Consumo de una Familia desde Otro Archivo)

```ts
import { appRegistry, CloudFactoryToken } from "./registry.js";

export async function archiveSignedDocument(
    providerEnv: string,
    documentPath: string,
    content: Uint8Array,
): Promise<{ readonly uri: string; readonly keyRef: string; readonly archivedAt: Temporal.Instant }> {
    const cloudFactory = appRegistry.resolve(CloudFactoryToken);

    if (!cloudFactory.hasFamily(providerEnv)) {
        throw new Error(
            `Proveedor desconocido "${providerEnv}". Registrados: ${cloudFactory.families().join(", ")}`,
        );
    }

    // Obtiene el kit congelado completo para asegurar coherencia entre ambos productos
    const kit = cloudFactory.getFamily(providerEnv);
    const blobs = kit.blobStore("signed-contracts");
    const vault = kit.secretVault("prod-billing");

    const keyRef = await vault.readSecret("doc-signing-key");
    const uri = await blobs.upload(documentPath, content);

    return {
        uri,
        keyRef,
        archivedAt: Temporal.Now.instant(),
    };
}
```

---

## Variantes y Uso Avanzado

### Protección Contra Sobrescritura (`allowOverwrite: false`), `unregisterFamily` y Utilidades `ProductArgs` / `ProductReturn`

```ts
import {
    createAbstractFactory,
    type ProductArgs,
    type ProductReturn,
} from "@co-company/utils/patterns";

type ThemeFamily = "corporate" | "high-contrast" | "preview";

interface ThemeProducts {
    readonly button: (label: string, primary: boolean) => { readonly html: string };
    readonly badge: (count: number) => { readonly text: string; readonly renderedAt: Temporal.Instant };
}

// Derivar tipos exactos directamente desde el mapa de productos
type ButtonArgs = ProductArgs<ThemeProducts["button"]>; // [label: string, primary: boolean]
type BadgeOutput = ProductReturn<ThemeProducts["badge"]>; // { readonly text: string; readonly renderedAt: Temporal.Instant }

const uiFactory = createAbstractFactory<ThemeFamily, ThemeProducts>(
    {
        corporate: {
            button: (label, primary) => ({
                html: `<button class="${primary ? "btn-primary" : "btn-ghost"}">${label}</button>`,
            }),
            badge: (count) => ({
                text: `${count} elementos`,
                renderedAt: Temporal.Now.instant(),
            }),
        },
    },
    { allowOverwrite: false },
);

// Intentar sobrescribir "corporate" lanza:
// Error: Abstract factory family "corporate" is already registered

// Registrar dinámicamente y retirar luego una familia de vista previa
uiFactory.registerFamily("preview", {
    button: (label, primary) => ({
        html: `<button data-preview="true" data-primary="${String(primary)}">${label}</button>`,
    }),
    badge: (count) => ({
        text: `[PREVIEW] ${count}`,
        renderedAt: Temporal.Now.instant(),
    }),
});

const buttonParams: ButtonArgs = ["Confirmar", true];
const renderedButton = uiFactory.create("preview", "button", ...buttonParams);
const renderedBadge: BadgeOutput = uiFactory.create("preview", "badge", 4);
console.log(renderedButton.html, renderedBadge.text);

// Retirar la familia temporal al salir del modo vista previa
uiFactory.unregisterFamily("preview"); // true
uiFactory.hasFamily("preview"); // false

// Vaciar todas las familias al limpiar pruebas
uiFactory.clear();
```
