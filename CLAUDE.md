# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
cp .env.example .env && npm install
npm run dev          # Next.js dev server on :3000; proxies /api/* to API_INTERNAL_URL
npm run build        # production build; also the type check (no separate tsc script)
npm run lint         # biome check
npm run format       # biome format --write
npm run api:types    # regenerate the Orval client from api/openapi.json
npm run api:update   # fetch spec from a running backend (API_SPEC_URL, default http://localhost:5294/openapi/v1.json), then api:types
```

There is no test suite. CI (`.github/workflows/ci.yml`) runs lint, checks that `npm run api:types` produces no diff in `src/lib/api/gen` and `src/lib/api/model`, runs `npm run build`, and runs Semgrep (any finding fails; suppress false positives with `// nosemgrep: <rule-id>` plus the reason).

## Architecture

Next.js 16 App Router (`cacheComponents`, standalone output), React 19, TanStack Query, react-hook-form + zod, Radix Themes + Tailwind v4, Biome.

- **Routes are thin.** `src/app/**/page.tsx` just renders one component from `src/features/<feature>/components/`. Feature folders hold `api.ts` (Query hooks wrapping the generated client), `schemas.ts` (zod schemas/enums), `types.ts`, `utils.ts`, `components/`.
- **Generated API client.** `api/openapi.json` (committed) → Orval (`orval.config.ts`, spec preprocessed by `scripts/normalize-spec.mjs`) → hooks in `src/lib/api/gen/<tag>/` and types in `src/lib/api/model/`. Never hand-edit generated files; regenerate and commit them. Import types from `@/lib/api`, functions/hooks from `@/lib/api/gen/...`. All requests go through `apiFetch` in `src/lib/api/fetcher.ts`, which attaches the bearer token and converts failures into `ApiError` (400 responses carry camelCased `fieldErrors`).
- **API origin.** The browser always calls same-origin `/api` (prod: reverse proxy; dev: rewrite in `next.config.ts`). Server-side code uses `API_INTERNAL_URL`. Nothing host-specific is baked into the build.
- **Runtime config.** Browser-facing settings (Keycloak URL/realm/client, `PUBLIC_DOCTORS`) are served by `src/app/runtime-config/route.ts` from env at request time (`src/lib/runtime-config.ts`), not `NEXT_PUBLIC_*` vars.
- **Cache invalidation.** Mutations declare `meta: { invalidates: Resource[], success?, error? }`. The global `MutationCache` in `src/lib/query-client.ts` shows toasts and invalidates only queries whose key contains those resource names. New resources must be added to the `Resource` union; reuse grouped lists like `APPOINTMENT_CHANGES`/`PROVIDER_CHANGES`.
- **Auth.** Keycloak via `oidc-client-ts` (Auth Code + PKCE, tokens in localStorage), in `src/lib/auth/` and `src/features/auth/`. Roles: `admin`, `doctor`, `patient`, `clinicadmin`. Route access and nav are driven by `ROUTE_ROLES` / `NAV_ITEMS` in `src/features/auth/permissions.ts`; update it when adding routes. PKCE needs a secure context (HTTPS or localhost).
- **Forms.** `FormDialog` + a zod schema, using the inputs in `src/components/form.tsx`; server field errors are mapped onto matching inputs.
- **Dates.** Clinic times are wall-clock in the clinic time zone (`CLINIC_TIME_ZONE`), not the browser's. Convert instants ↔ days/times only via `src/lib/datetime.ts`.

## Code style (enforced by Biome)

- Function declarations, not arrow functions assigned to consts (`useConsistentFunctionStyle`).
- Explicit return types on functions (`useExplicitReturnType`).
- `type` aliases, not `interface`; no TS `enum`; no non-null assertions; `export type` for type-only exports.
- No floating/misused promises.
