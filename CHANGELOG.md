# Changelog — `@co-company/utils`

> **Language:** **English** | [Español](./CHANGELOG.es.md)

All automated npm releases and changes for `@co-company/utils` are recorded in this file.

<!-- releases -->

## [v1.3.0] - 2027-01-01

- **npm package:** [`@co-company/utils@1.3.0`](https://www.npmjs.com/package/@co-company/utils/v/1.3.0)
- **Published at (UTC):** `2027-01-01T01:20:04.301096924Z`
- **Release type:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `5dffef1`

### Features
- feat: docs and contents all (`5dffef1`)

## [v1.2.2] - 2026-12-27

- **npm package:** [`@co-company/utils@1.2.2`](https://www.npmjs.com/package/@co-company/utils/v/1.2.2)
- **Published at (UTC):** `2026-12-27T23:30:41.441458984Z`
- **Release type:** `patch` | **Pipeline:** GitHub Actions | **Commit:** `54108d8`

### Fixes
- fix: bugs (`b2fbe7e`)

### Maintenance & Other Changes
- Merge branch 'main' of https://github.com/COCompany-Packages/utils (`54108d8`)

## [v1.2.1] - 2026-12-24

- **npm package:** [`@co-company/utils@1.2.1`](https://www.npmjs.com/package/@co-company/utils/v/1.2.1)
- **Published at (UTC):** `2026-12-24T20:31:28.717302002Z`
- **Release type:** `patch` | **Pipeline:** GitHub Actions | **Commit:** `e8c1da8`

### Maintenance & Other Changes
- docs: documentation for any functions (`e8c1da8`)

## [v1.2.0] - 2026-12-23

- **npm package:** [`@co-company/utils@1.2.0`](https://www.npmjs.com/package/@co-company/utils/v/1.2.0)
- **Published at (UTC):** `2026-12-23T19:29:18.848245117Z`
- **Release type:** `minor` | **Pipeline:** GitHub Actions | **Commit:** `bd3ddc8`

### Features
- feat: integration (`bd3ddc8`)
- feat: integration (`f4025b21`)

## [Unreleased]

### Package Architecture

- Unified tree-shakeable design patterns module at `@co-company/utils/patterns` covering 13 functional patterns (`Result`, `Pipeline`, `Observer`, `Pub/Sub`, `Strategy`, `Factory`, `Builder`, `Singleton`, `Command`, `StateMachine`, `ChainOfResponsibility`, `Decorator`, `Retry`) with per-pattern usage docs (`src/patterns/README.md`).
- Cursor pagination (`encodeCursor`, `decodeCursor`, `paginateWithCursor`), origin helpers (`toOrigin`, `isLocalOrExampleHost`, `deriveAllowedOrigins`), HMAC-SHA256 webhooks (`@co-company/utils/webhooks`), and OIDC JWKS verifier (`@co-company/utils/oidc`).
- Optional peer compatibility declared for `@co-company/logger: "latest"` and `@angular/core: ">=22.0.0 <24.0.0"`.
- Quality gates: Vitest test suite, ESLint (`no-console: "error"`), and TypeDoc API documentation (`npm run docs:api`).
