> **Idioma:** [English](./template-method.md) | **Español** · [Todos los patrones](../../src/patterns/README.es.md)

# Template Method (`@co-company/utils/patterns`)

Patrón Template Method funcional con un esqueleto de ciclo de vida invariable (`prepare -> validate -> execute -> format`, envuelto por recuperación `onError` y limpieza `after`) que admite especialización inmutable mediante `.extend()` sin herencia de clases, más un `TemplateRegistry` tipado para compartir flujos entre archivos.

```ts
import {
    createTemplateMethod,
    createTemplateRegistry,
    type TemplateMethodHooks,
    type RunnableTemplate,
    type TemplateMethod,
    type CreateTemplateRegistryOptions,
    type TemplateRegistry,
} from "@co-company/utils/patterns";
```

---

## 1. Propósito y cuándo usarlo

El patrón **Template Method** fija el orden invariable de un algoritmo de varios pasos permitiendo personalizar etapas concretas. A diferencia de las implementaciones orientadas a objetos basadas en clases abstractas y métodos `protected`, `@co-company/utils/patterns` ofrece una API funcional inmutable y componible (`createTemplateMethod`) junto con un registro tipado entre módulos (`createTemplateRegistry`).

### Orden del ciclo de vida

Cada llamada a `template.run(input)` sigue estrictamente esta secuencia:

1. **`prepare(input)`** *(opcional)* — normaliza o enriquece `TInput` en `TPrepared`. Si se omite, `input` continúa tal cual como `TPrepared`.
2. **`validate(prepared)`** *(opcional)* — valida precondiciones; lanzar o rechazar aborta la ejecución antes de llamar a `execute`.
3. **`execute(prepared)`** *(obligatorio)* — ejecuta el paso central personalizable y produce `TRaw`.
4. **`format(raw, prepared)`** *(opcional)* — transforma `(raw, prepared)` en `TOutput`. Si se omite, `raw` se devuelve sin cambios como `TOutput`.
5. **`onError(error, input)`** *(opcional)* — captura cualquier error de los pasos 1–4; puede devolver un `TOutput` de respaldo o relanzar el error. Si se omite, la excepción se propaga.
6. **`after(input)`** *(opcional)* — se ejecuta siempre dentro de `finally`, tanto en éxito como en recuperación o error (ideal para liberar bloqueos, cerrar recursos o registrar telemetría con `Temporal`).

### Cuándo usarlo

- **Garantizar invariantes entre variantes:** Generadores de reportes, exportadores de documentos, procesadores de webhooks o tareas ETL que siempre ejecutan `normalizar -> validar -> ejecutar -> formatear -> limpiar`.
- **Especialización segura sin jerarquías de herencia:** Derivar variantes desde una plantilla base mediante `.extend(overrides)` sin mutar la plantilla original.
- **Despacho entre módulos:** Compartir un `TemplateRegistry` para que cada característica registre su flujo bajo una clave tipada y los consumidores lo invoquen de forma uniforme.

### Cuándo no usarlo

- Si las etapas cambian dinámicamente de forma o cantidad sin un esqueleto fijo, prefiere [`Pipeline`](./pipeline.es.md) o [`ResultPipeline`](./pipeline.es.md).
- Si solo necesitas intercambiar una única función sin ciclo de vida, prefiere `createStrategyRegistry`.

---

## 2. Referencia completa de la API

### Interfaces y tipos

#### `TemplateMethodHooks<TInput, TPrepared, TRaw, TOutput>`

Objeto de configuración pasado a `createTemplateMethod` (y de forma parcial a `.extend()`).

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `prepare` | `((input: TInput) => Promise<TPrepared> \| TPrepared) \| undefined` | `undefined` | Paso opcional de preprocesamiento o normalización de `TInput` a `TPrepared`. Si se omite, `input` pasa sin modificaciones como `TPrepared`. |
| `validate` | `((prepared: TPrepared) => Promise<void> \| void) \| undefined` | `undefined` | Guarda opcional ejecutada después de `prepare` y antes de `execute`. Lanza o rechaza para abortar. |
| `execute` | `(prepared: TPrepared) => Promise<TRaw> \| TRaw` | *(obligatorio)* | Paso central personalizable del algoritmo que recibe `prepared` y produce `TRaw` (síncrono o asíncrono). |
| `format` | `((raw: TRaw, prepared: TPrepared) => Promise<TOutput> \| TOutput) \| undefined` | `undefined` | Paso opcional de posprocesamiento que transforma `(raw, prepared)` en `TOutput`. Si se omite, `raw` se retorna sin cambios como `TOutput`. |
| `onError` | `((error: unknown, input: TInput) => Promise<TOutput> \| TOutput) \| undefined` | `undefined` | Hook opcional de recuperación si `prepare`, `validate`, `execute` o `format` falla. Puede devolver un `TOutput` alternativo o relanzar. |
| `after` | `((input: TInput) => Promise<void> \| void) \| undefined` | `undefined` | Hook opcional de limpieza ejecutado siempre en `finally`, sin importar el resultado. |

#### `RunnableTemplate<TInput, TOutput>`

Contrato mínimo aceptado por `TemplateRegistry` (implementado por todo `TemplateMethod` y por adaptadores propios).

| Miembro | Firma | Descripción |
| :--- | :--- | :--- |
| `run` | `(input: TInput) => Promise<TOutput>` | Ejecuta el flujo de forma asíncrona y retorna `Promise<TOutput>`. |

#### `TemplateMethod<TInput, TPrepared, TRaw, TOutput>`

Extiende `RunnableTemplate<TInput, TOutput>` añadiendo especialización inmutable.

| Miembro | Firma | Descripción |
| :--- | :--- | :--- |
| `run` | `(input: TInput) => Promise<TOutput>` | Ejecuta el ciclo de vida completo (`prepare -> validate -> execute -> format`, con `onError` y `after`). |
| `extend` | `(overrides: Partial<TemplateMethodHooks<TInput, TPrepared, TRaw, TOutput>>) => TemplateMethod<TInput, TPrepared, TRaw, TOutput>` | Devuelve un **nuevo** `TemplateMethod` combinando los hooks base con `overrides` (`{ ...hooks, ...overrides }`). No muta la plantilla original. Pasar `{ validate: undefined }` elimina explícitamente un hook opcional heredado. |

#### `CreateTemplateRegistryOptions`

| Propiedad | Tipo | Por defecto | Descripción |
| :--- | :--- | :--- | :--- |
| `allowOverwrite` | `boolean \| undefined` | `true` | Si es `false`, registrar una clave ya existente lanza `Error('Template method "<key>" is already registered')`. |

#### `TemplateRegistry<TKey extends string, TInput, TOutput>`

Registro entre archivos que asocia claves tipadas `TKey` con instancias `RunnableTemplate<TInput, TOutput>`.

| Método | Parámetros | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- |
| `register` | `key: TKey`, `template: RunnableTemplate<TInput, TOutput>` | `TemplateRegistry<TKey, TInput, TOutput>` | Registra (o sobrescribe si `allowOverwrite !== false`) una plantilla bajo `key`. Retorna el registro para encadenamiento. Lanza error si `allowOverwrite === false` y `key` ya existe. |
| `unregister` | `key: TKey` | `boolean` | Elimina `key` del registro. Retorna `true` si existía, `false` en caso contrario. |
| `has` | `key: string` | `key is TKey` | *Type guard* que retorna `true` cuando `key` está registrada. |
| `keys` | *(ninguno)* | `readonly TKey[]` | Retorna un arreglo con las claves registradas actualmente en orden de inserción. |
| `resolve` | `key: TKey` | `RunnableTemplate<TInput, TOutput>` | Devuelve la plantilla asociada a `key`. Lanza `Error('No template method registered for key "<key>"')` si no existe. |
| `run` | `key: TKey`, `input: TInput` | `Promise<TOutput>` | Resuelve `key` e invoca inmediatamente `.run(input)`. Lanza error si la clave no está registrada. |
| `clear` | *(ninguno)* | `void` | Elimina todas las plantillas del registro. |

---

### Funciones

| Función | Firma | Valores por defecto | Retorno | Comportamiento |
| :--- | :--- | :--- | :--- | :--- |
| `createTemplateMethod` | `createTemplateMethod<TInput, TOutput = TInput, TPrepared = TInput, TRaw = TOutput>(hooks: TemplateMethodHooks<TInput, TPrepared, TRaw, TOutput>)` | `TOutput = TInput`, `TPrepared = TInput`, `TRaw = TOutput` | `TemplateMethod<TInput, TPrepared, TRaw, TOutput>` | Crea un Template Method funcional inmutable que aplica `prepare -> validate -> execute -> format`, recuperación con `onError` y limpieza garantizada con `after`. |
| `createTemplateRegistry` | `createTemplateRegistry<TKey extends string, TInput, TOutput>(initial?: Partial<Record<TKey, RunnableTemplate<TInput, TOutput>>>, options?: CreateTemplateRegistryOptions)` | `initial = {}`, `options = {}` (`allowOverwrite = true`) | `TemplateRegistry<TKey, TInput, TOutput>` | Crea un registro con nombre de flujos `RunnableTemplate` que comparten el contrato `(TInput) => Promise<TOutput>`. Las entradas `undefined` en `initial` se ignoran. |

> **Nota sobre el orden de genéricos:** `createTemplateMethod` declara los parámetros de tipo como `<TInput, TOutput, TPrepared, TRaw>` (primero los más comunes), mientras que `TemplateMethodHooks` y `TemplateMethod` siguen el flujo de datos `<TInput, TPrepared, TRaw, TOutput>`.

---

## 3. Ejemplo de uso independiente

Flujo de emisión de facturas que normaliza la entrada, valida reglas de negocio, calcula totales, formatea el resultado con `Temporal.Instant`, se recupera de errores sin caer y siempre libera el bloqueo del trabajo.

```ts
import { createTemplateMethod } from "@co-company/utils/patterns";

interface RawInvoiceInput {
    readonly invoiceId: string;
    readonly customerEmail: string;
    readonly amountsCents: readonly number[];
}

interface PreparedInvoice {
    readonly invoiceId: string;
    readonly customerEmail: string;
    readonly amountsCents: readonly number[];
    readonly requestedAt: Temporal.Instant;
}

interface InvoiceCalculation {
    readonly subtotalCents: number;
    readonly taxCents: number;
    readonly totalCents: number;
}

interface InvoiceSummary {
    readonly invoiceId: string;
    readonly status: "issued" | "failed";
    readonly totalFormatted: string;
    readonly issuedAt: string;
}

const activeLocks = new Set<string>();

const issueInvoiceTemplate = createTemplateMethod<
    RawInvoiceInput,
    InvoiceSummary,
    PreparedInvoice,
    InvoiceCalculation
>({
    prepare(input) {
        activeLocks.add(input.invoiceId);
        return {
            invoiceId: input.invoiceId.trim().toUpperCase(),
            customerEmail: input.customerEmail.trim().toLowerCase(),
            amountsCents: input.amountsCents,
            requestedAt: Temporal.Now.instant(),
        };
    },
    validate(prepared) {
        if (!prepared.customerEmail.includes("@")) {
            throw new Error(`Correo de cliente inválido para ${prepared.invoiceId}`);
        }
        if (prepared.amountsCents.length === 0 || prepared.amountsCents.some((v) => v <= 0)) {
            throw new Error(`La factura ${prepared.invoiceId} requiere montos positivos`);
        }
    },
    async execute(prepared) {
        const subtotalCents = prepared.amountsCents.reduce((sum, cents) => sum + cents, 0);
        const taxCents = Math.round(subtotalCents * 0.19);
        return { subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
    },
    format(raw, prepared) {
        return {
            invoiceId: prepared.invoiceId,
            status: "issued",
            totalFormatted: `$${(raw.totalCents / 100).toFixed(2)}`,
            issuedAt: prepared.requestedAt.toString(),
        };
    },
    onError(_error, input) {
        return {
            invoiceId: input.invoiceId.trim().toUpperCase(),
            status: "failed",
            totalFormatted: "$0.00",
            issuedAt: Temporal.Now.instant().toString(),
        };
    },
    after(input) {
        // Siempre se ejecuta, tanto si execute tuvo éxito como si onError capturó un fallo
        activeLocks.delete(input.invoiceId);
    },
});

const summary = await issueInvoiceTemplate.run({
    invoiceId: " inv-2026-0042 ",
    customerEmail: "Facturacion@Co-Company.com ",
    amountsCents: [15_000, 4_500],
});
// summary => { invoiceId: "INV-2026-0042", status: "issued", totalFormatted: "$232.05", issuedAt: "..." }
```

---

## 4. Ejemplo multiarchivo de registro y acceso

Comparte un `TemplateRegistry` tipado (y opcionalmente un `PatternToken`) desde un módulo central para que distintos módulos registren flujos independientes y los consumidores los ejecuten por clave sin acoplarse a su implementación.

### `registry.ts`

```ts
import {
    createRegistry,
    createTemplateRegistry,
    createToken,
    type TemplateRegistry,
} from "@co-company/utils/patterns";

export type ReportFormatKey = "csv-sales" | "json-audit";

export interface ReportRequest {
    readonly tenantId: string;
    readonly fromDate: string; // ISO PlainDate, p. ej. "2026-01-01"
}

export interface RenderedReport {
    readonly contentType: string;
    readonly body: string;
    readonly generatedAt: string;
}

// Registro compartido con protección contra sobrescritura accidental
export const reportTemplates = createTemplateRegistry<
    ReportFormatKey,
    ReportRequest,
    RenderedReport
>({}, { allowOverwrite: false });

// Opcional: exponer el registro mediante PatternToken si la app usa un PatternRegistry central
export const REPORT_TEMPLATES_TOKEN = createToken<
    TemplateRegistry<ReportFormatKey, ReportRequest, RenderedReport>
>("reports.templates");

export const appPatternRegistry = createRegistry().register(
    REPORT_TEMPLATES_TOKEN,
    reportTemplates,
);
```

### `feature-a.ts` (Registro)

```ts
import { createTemplateMethod } from "@co-company/utils/patterns";
import { reportTemplates, type RenderedReport, type ReportRequest } from "./registry.js";

const csvSalesTemplate = createTemplateMethod<
    ReportRequest,
    RenderedReport,
    { readonly tenantId: string; readonly fromDate: Temporal.PlainDate },
    readonly string[]
>({
    prepare(req) {
        return {
            tenantId: req.tenantId.trim(),
            fromDate: Temporal.PlainDate.from(req.fromDate),
        };
    },
    validate(prepared) {
        if (prepared.tenantId.length === 0) {
            throw new Error("tenantId es obligatorio");
        }
    },
    async execute(prepared) {
        return [
            "date,tenant,revenue_usd",
            `${prepared.fromDate.toString()},${prepared.tenantId},48250.00`,
        ];
    },
    format(rows) {
        return {
            contentType: "text/csv; charset=utf-8",
            body: rows.join("\n"),
            generatedAt: Temporal.Now.instant().toString(),
        };
    },
});

reportTemplates.register("csv-sales", csvSalesTemplate);
```

### `feature-b.ts` (Consumo)

```ts
import { appPatternRegistry, REPORT_TEMPLATES_TOKEN, type ReportFormatKey } from "./registry.js";

export async function exportReport(format: string, tenantId: string, fromDate: string) {
    const registry = appPatternRegistry.resolve(REPORT_TEMPLATES_TOKEN);

    if (!registry.has(format)) {
        const available = registry.keys().join(", ");
        throw new Error(`Formato de reporte no soportado "${format}". Registrados: ${available}`);
    }

    // `format` se estrecha automáticamente a `ReportFormatKey` mediante `registry.has(format)`
    const reportKey: ReportFormatKey = format;
    return registry.run(reportKey, { tenantId, fromDate });
}
```

---

## 5. Uso avanzado: especialización inmutable con `.extend()`

Utiliza `.extend(overrides)` para derivar variantes especializadas desde una plantilla base sin jerarquías de clases ni mutaciones. Pasar `undefined` para un hook opcional lo desactiva en la variante derivada.

```ts
import { createTemplateMethod } from "@co-company/utils/patterns";

interface DocumentJob {
    readonly documentId: string;
    readonly markdown: string;
}

interface PreparedJob {
    readonly documentId: string;
    readonly markdown: string;
    readonly startedAt: Temporal.Instant;
}

interface ExportOutput {
    readonly documentId: string;
    readonly payload: string;
    readonly elapsedMs: number;
}

const auditTrail: string[] = [];

// La plantilla base define preparación, validación, formato y limpieza compartidos
const baseDocumentExporter = createTemplateMethod<
    DocumentJob,
    ExportOutput,
    PreparedJob,
    string
>({
    prepare: (job) => ({
        documentId: job.documentId.trim(),
        markdown: job.markdown.trim(),
        startedAt: Temporal.Now.instant(),
    }),
    validate(prepared) {
        if (prepared.markdown.length === 0) {
            throw new Error(`El documento ${prepared.documentId} no puede estar vacío`);
        }
    },
    execute: (prepared) => prepared.markdown,
    format(raw, prepared) {
        const elapsedMs = Number(
            (Temporal.Now.instant().epochNanoseconds - prepared.startedAt.epochNanoseconds) /
                1_000_000n,
        );
        return { documentId: prepared.documentId, payload: raw, elapsedMs };
    },
    after(job) {
        auditTrail.push(`finished:${job.documentId}`);
    },
});

// Variante 1: exportador HTML sobrescribiendo únicamente `execute`
const htmlExporter = baseDocumentExporter.extend({
    execute: (prepared) => `<article>${prepared.markdown}</article>`,
});

// Variante 2: vista previa de borrador que desactiva `validate` pasando `undefined`
// y añade recuperación personalizada con `onError`
const draftPreviewExporter = htmlExporter.extend({
    validate: undefined,
    onError: (error, job) => ({
        documentId: job.documentId,
        payload: `<p class="error">${error instanceof Error ? error.message : String(error)}</p>`,
        elapsedMs: 0,
    }),
});

const renderedHtml = await htmlExporter.run({
    documentId: "doc-101",
    markdown: "# Notas de la versión",
});

// La plantilla base permanece intacta y continúa ejecutando `validate`
const emptyDraft = await draftPreviewExporter.run({
    documentId: "doc-draft",
    markdown: "",
});
```
