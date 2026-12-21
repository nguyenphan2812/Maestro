# End-to-End Example: Ambiguous Feature Request → Clean, Verified PR

This walkthrough demonstrates how **Swarm Conductor** (`/conduct` or `/grill-and-plan` + `/code-review`) turns a vague prompt into a minimal, regression-free implementation without speculative abstractions.

---

## Original User Request
> "Add status filtering to the Orders table so users can filter by Pending, Paid, or Failed."

---

## Phase 1.1 — Fact Scout (Read-Only)
- **Entry points:** `src/pages/OrdersPage.tsx:18`, `src/api/orders.ts:9`
- **Callers:** `useOrdersQuery()` (`src/api/orders.ts:9`) is called in **2 places**: `OrdersPage.tsx:24` and `DashboardSummary.tsx:15`.
- **Reusable symbols:** `FilterChips` (`src/components/ui/FilterChips.tsx:1`), `OrderStatus` union (`src/types/order.ts:3`).
- **Gates:** `npm run lint`, `npm run typecheck`, `npm test`.

## Phase 1.2 — Grill (2 Focused Questions, One at a Time)
- **Q1:** Should the status filter query the backend (`GET /orders?status=...`) or filter already-loaded rows on the client?
  - `(Recommended) Backend query param (GET /orders?status=...)` — `OrdersPage` is paginated (25/page), so client-side filtering would miss orders on other pages.
  - `Client-side only`
  - **User picked:** Backend query param.
- **Q2:** Should the selected status persist in the URL query string (`?status=paid`) so refreshing or sharing the link preserves the filter?
  - `(Recommended) Yes, sync with URL searchParams` — matches existing `search` param in `OrdersPage.tsx:21`.
  - `Local component state only`
  - **User picked:** Yes, sync with URL searchParams.

## Phase 1.3 — Collapse-Tested Plan (`.conductor/plan.md`)
- **Goal:** Add `status` URL-synced filter chips (`All | Pending | Paid | Failed`) to `OrdersPage` backed by `GET /orders?status=...`.
- **Non-Goals:** No new filter context, no changes to `DashboardSummary`, no redesign of `FilterChips`.
- **File & Reuse Map:**
  - Edit `src/api/orders.ts` — add optional `status?: OrderStatus` param to `useOrdersQuery(params)` (default `undefined` preserves `DashboardSummary.tsx:15`).
  - Edit `src/pages/OrdersPage.tsx` — read/write `status` via existing `useSearchParams()`, render existing `FilterChips`, reset `page=1` on status change.
  - Edit `src/pages/OrdersPage.test.tsx` — add tests for URL sync, pagination reset, and invalid query param fallback.
- **Collapse Check:** Zero new files, zero wrapper hooks, zero synced `useState` mirroring `searchParams`.

## Phase 1.4 — Fresh-Context Plan Critic Catch
- **Verdict:** `Revise plan`
- **[High] Edge Case — `src/pages/OrdersPage.tsx:21`:** URL `searchParams.get('status')` can hold arbitrary strings (`?status=deleted`). Passing an unvalidated string to `GET /orders?status=...` triggers a `400` API error loop.
  - **Minimal plan fix:** Validate `status` against `ORDER_STATUSES` (`src/types/order.ts:3`) and fall back to `undefined` (`All`) before passing to `useOrdersQuery`.
- Plan revised (1 pass) → User approved.

## Phase 2 & 3 — Implementation + Adversarial Review
- **Diff:** 3 files modified (`+38 / -6` lines). Zero new files or dependencies.
- **Verification Gates:**
  - `npm run lint` → exit `0`
  - `npm run typecheck` → exit `0`
  - `npm test` → exit `0` (42 passed)
- **Code Review Round 1:** `Approve` (0 Critical/High/Medium findings; verified `DashboardSummary.tsx:15` caller unaffected and invalid `?status=foo` safely falls back to `All`).
