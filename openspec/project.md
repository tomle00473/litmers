# Project Context

## Purpose
Again is a multi-tenant product planning and issue-tracking platform inspired by tools like Linear. The goal is to pair a modern Next.js 16 UI with a strongly modeled Postgres backend so cross-functional teams can plan work, manage projects, and tap into AI-assisted workflows (summaries, duplicate detection, label recommendations) without leaving a single surface.

## Tech Stack
- Next.js 16 App Router with React 19 function components and Route Handlers for APIs
- TypeScript 5 with strict ESLint 9 (Next core-web-vitals + TypeScript configs)
- Tailwind CSS 4 (via `@import "tailwindcss"` in `app/globals.css`) and `next/font` Geist families for theming
- Prisma ORM backed by PostgreSQL (schema lives in `prisma/schema.prisma`, mirrored in `docs/db.dbml`)
- Node 20+ runtime locally, Vercel (or another Node 20 host) for deployment
- npm scripts: `dev`, `build`, `start`, and `lint` (`npm run lint` must pass before commits/PRs)

## Project Conventions

### Code Style
- TypeScript everywhere; prefer React Server Components inside `app/` unless browser-only APIs force a `"use client"` boundary.
- Keep components in PascalCase files and co-locate lightweight helpers next to the component; heavier shared utilities belong under `app/(lib|components)` as the surface grows.
- Use Tailwind utility classes for styling, leaning on the custom CSS variables defined in `app/globals.css`; reserve bespoke CSS for truly global tokens.
- Run `npm run lint` plus `tsc --noEmit` (via `next build`) before opening PRs. ESLint rules come from `eslint-config-next` core-web-vitals, so fix accessibility and perf warnings rather than disabling them.
- Keep imports sorted (framework → external → internal) and favor async/await over promise chains for readability.

### Architecture Patterns
- App Router-first structure: `app/layout.tsx` provides fonts/theme scaffolding, each feature lives in its own route segment, and shared UI primitives should be lifted into `app/components` (or a future `src/ui`) for reuse.
- Server-first data flow: fetch data inside Server Components or Route Handlers and pass serialized props to Client Components only when interactive state is required.
- Data access goes through Prisma models defined in `prisma/schema.prisma`; respect soft-delete fields (`deletedAt`, `archivedAt`) so historical data/restore flows (FR-012) keep working.
- Multi-tenant boundary is always `teamId` → `projectId` → `issueId`. Never expose cross-team data in queries or API responses.
- AI workflows (summaries, label suggestions, duplicate detection) persist artifacts in `AIWorkArtifact` and related tables; cache hits should reuse `contentHash` instead of re-calling external LLMs.

### Testing Strategy
- Short term: every change must pass `npm run lint` and `npm run build` to catch type errors and route-level regressions.
- Unit/interaction tests: add Vitest + Testing Library (planned) for pure utilities and Client Components; mock Prisma via in-memory adapters or test DB schemas.
- Integration/API tests: exercise Route Handlers with supertest or Next's built-in request helpers backed by a disposable Postgres schema (dockerized) to verify auth and tenant isolation.
- End-to-end smoke: Playwright suites (once UI hardens) should cover core flows—team onboarding, project creation, issue CRUD, AI suggestion acceptance.
- Seed data via `prisma/seed.ts` to keep fixtures consistent across test layers.

### Git Workflow
- `main` stays deployable; work happens on short-lived branches named `feat/<topic>`, `fix/<bug>`, or `chore/<task>` and lands via PR.
- Use Conventional Commit prefixes (`feat:`, `fix:`, `chore:`, `docs:`, etc.) so changelog automation and spec references stay predictable.
- Every PR must cite the relevant OpenSpec change (if any) in the description and link to validation output (`openspec validate <change-id> --strict`).
- Before requesting review, run `npm run lint`, `npm run build`, and any touched test suites; attach evidence/screenshots for UI-facing work.

## Domain Context
- The platform revolves around Teams → Projects → Issues. Teams own members, invites, and activity logs; projects define columns (`Status`), labels, and issues.
- Issues support priorities, subtasks, history tracking, comments, notifications, and soft-deletion so completed/archived work sticks around for analytics.
- AI assistance is a first-class capability: `AIWorkArtifact`, `LabelRecommendation`, and `IssueDuplicateCandidate` store generated insights, while `AIRateLimitWindow` guards usage per user/feature/window.
- Authentication mixes credentials, OAuth (Google/GitHub/Microsoft), API keys, and session tokens; onboarding flows also manage invites with resend/expiry metadata.
- Business rules mention FR-012/FR-013/FR-053/FR-054 (from specs) covering restoration windows, invite lifecycle, and board customization limits—respect those IDs when adding requirements.

## Important Constraints
- Multi-tenant isolation is mandatory: all queries must filter by the current team/project, and authorization must enforce ownership/role (`TeamMemberRole`).
- Soft deletes + archive windows (30-day restore for teams/projects) mean destructive actions should set `deletedAt/archivedAt` instead of removing rows.
- Email addresses must stay unique and verified before granting access; invites can expire, and resend counts are audited.
- OAuth coverage is limited to Google, GitHub, and Microsoft for now; keep the enum in sync with any new provider before coding.
- AI usage is rate-limited (per-minute/day windows). Any background job or UI trigger must consult `AIRateLimitWindow` to avoid overages.
- Database currently uses auto-increment ints but will migrate to UUID once FR-012 resiliency lands—design new queries with that eventual change in mind.

## External Dependencies
- PostgreSQL instance (development via local container, production via managed Postgres) accessed through Prisma Client.
- OAuth identity providers: Google, GitHub, Microsoft (client IDs/secrets managed via environment variables).
- Email service for invites and password resets (provider TBD; must support transactional templates and webhook-based event tracking).
- LLM provider(s) powering AI work artifacts; abstract behind a service layer so swapping (e.g., OpenAI ↔ Anthropic) is trivial.
- Vercel (or another Node 20-compatible host) for deployment, leveraging Next.js Image Optimization/CDN and environment secrets.
