# Registro de Cambios — `@co-company/utils`

> **Idioma:** [English](./CHANGELOG.md) | **Español**

Todas las publicaciones automáticas en npm y cambios de `@co-company/utils` se registran en este archivo.

<!-- releases -->

## [v1.3.0] - 2027-01-01

- **Paquete npm:** [`@co-company/utils@1.3.0`](https://www.npmjs.com/package/@co-company/utils/v/1.3.0)
- **Publicado en (UTC):** `2027-01-01T01:20:04.301096924Z`
- **Tipo de versión:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `5dffef1`

### Nuevas funcionalidades
- feat: docs and contents all (`5dffef1`)

## [v1.2.2] - 2026-12-27

- **Paquete npm:** [`@co-company/utils@1.2.2`](https://www.npmjs.com/package/@co-company/utils/v/1.2.2)
- **Publicado en (UTC):** `2026-12-27T23:30:41.441458984Z`
- **Tipo de versión:** `patch` | **Pipeline:** GitHub Actions | **Commit:** `54108d8`

### Correcciones
- fix: bugs (`b2fbe7e`)

### Mantenimiento y otros cambios
- Merge branch 'main' of https://github.com/COCompany-Packages/utils (`54108d8`)

## [v1.2.1] - 2026-12-24

- **Paquete npm:** [`@co-company/utils@1.2.1`](https://www.npmjs.com/package/@co-company/utils/v/1.2.1)
- **Publicado en (UTC):** `2026-12-24T20:31:28.717302002Z`
- **Tipo de versión:** `patch` | **Pipeline:** GitHub Actions | **Commit:** `e8c1da8`

### Mantenimiento y otros cambios
- docs: documentation for any functions (`e8c1da8`)

## [v1.2.0] - 2026-12-23

- **Paquete npm:** [`@co-company/utils@1.2.0`](https://www.npmjs.com/package/@co-company/utils/v/1.2.0)
- **Publicado en (UTC):** `2026-12-23T19:29:18.848245117Z`
- **Tipo de versión:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `bd3ddc8`

### Nuevas funcionalidades
- feat: integration (`bd3ddc8`)
- feat: integration (`f4025b21`)

## [Sin publicar]

### Arquitectura del paquete

- Módulo unificado de patrones de diseño en `@co-company/utils/patterns` compatible con _tree-shaking_ con 13 patrones funcionales (`Result`, `Pipeline`, `Observer`, `Pub/Sub`, `Strategy`, `Factory`, `Builder`, `Singleton`, `Command`, `StateMachine`, `ChainOfResponsibility`, `Decorator`, `Retry`) y documentación con ejemplos (`src/patterns/README.es.md`).
- Paginación por cursor (`encodeCursor`, `decodeCursor`, `paginateWithCursor`), utilidades de orígenes (`toOrigin`, `isLocalOrExampleHost`, `deriveAllowedOrigins`), webhooks HMAC-SHA256 (`@co-company/utils/webhooks`) y verificador OIDC JWKS (`@co-company/utils/oidc`).
- Compatibilidad opcional declarada con `@co-company/logger: "latest"` y `@angular/core: ">=22.0.0 <24.0.0"`.
- Controles de calidad: pruebas con Vitest, ESLint (`no-console: "error"`) y documentación API con TypeDoc (`npm run docs:api`).
