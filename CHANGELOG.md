# Changelog — `@co-company/utils`

> **Language:** **English** | [Español](./CHANGELOG.es.md)

All automated npm releases and changes for `@co-company/utils` are recorded in this file.

<!-- releases -->

## [Unreleased]

### Package Architecture

- Unified tree-shakeable design patterns module at `@co-company/utils/patterns` covering 13 functional patterns (`Result`, `Pipeline`, `Observer`, `Pub/Sub`, `Strategy`, `Factory`, `Builder`, `Singleton`, `Command`, `StateMachine`, `ChainOfResponsibility`, `Decorator`, `Retry`) with per-pattern usage docs (`src/patterns/README.md`).
- Cursor pagination (`encodeCursor`, `decodeCursor`, `paginateWithCursor`), origin helpers (`toOrigin`, `isLocalOrExampleHost`, `deriveAllowedOrigins`), HMAC-SHA256 webhooks (`@co-company/utils/webhooks`), and OIDC JWKS verifier (`@co-company/utils/oidc`).
- Optional peer compatibility declared for `@co-company/logger: "latest"` and `@angular/core: ">=22.0.0 <24.0.0"`.
- Quality gates: Vitest test suite, ESLint (`no-console: "error"`), and TypeDoc API documentation (`npm run docs:api`).
