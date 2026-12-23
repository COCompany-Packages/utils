# Registro de Cambios — `@co-company/utils`

> **Idioma:** [English](./CHANGELOG.md) | **Español**

Todas las publicaciones automáticas en npm y cambios de `@co-company/utils` se registran en este archivo.

<!-- releases -->

## [Sin publicar]

### Arquitectura del paquete

- Módulo unificado de patrones de diseño en `@co-company/utils/patterns` compatible con _tree-shaking_ con 13 patrones funcionales (`Result`, `Pipeline`, `Observer`, `Pub/Sub`, `Strategy`, `Factory`, `Builder`, `Singleton`, `Command`, `StateMachine`, `ChainOfResponsibility`, `Decorator`, `Retry`) y documentación con ejemplos (`src/patterns/README.es.md`).
- Paginación por cursor (`encodeCursor`, `decodeCursor`, `paginateWithCursor`), utilidades de orígenes (`toOrigin`, `isLocalOrExampleHost`, `deriveAllowedOrigins`), webhooks HMAC-SHA256 (`@co-company/utils/webhooks`) y verificador OIDC JWKS (`@co-company/utils/oidc`).
- Compatibilidad opcional declarada con `@co-company/logger: "latest"` y `@angular/core: ">=22.0.0 <24.0.0"`.
- Controles de calidad: pruebas con Vitest, ESLint (`no-console: "error"`) y documentación API con TypeDoc (`npm run docs:api`).
