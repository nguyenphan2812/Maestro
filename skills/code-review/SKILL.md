---
name: code-review
description: Universal high-precision code review skill adaptable to any project and stack (Frontend, Mobile, Backend, Fullstack, Microservices, Libraries). Enforces adversarial finding verification, forced cross-boundary probes, dimension-specific refutation, behavioral-diff analysis, strict anti-over-engineering gates, redundant-code ("code thừa") elimination, unnecessary-intermediary ("Collapse Test") detection, safe simplification rules, iterative re-review tracking, and raw-log verification.
allowed-tools: Read, Grep, Glob
---

# Universal High-Precision Code Review & Anti-Bloat Guide

## 1. Core Philosophy & Precision Gates

Prevent real production defects, protect architectural simplicity, and strip away bloat with **near-zero false positives**. Reason from underlying engineering invariants across any stack — never blind pattern matching.

### 🎯 Review Priority Order
1. **Problem fit, behavioral regressions & blast radius** — solving the *actual* requirement (not a drifted plan/PR summary), broken flows, changed defaults affecting sibling callers, refetch/sync wiping unsaved input, silent data corruption, breaking migrations, or "cleanup"/lint edits altering runtime semantics.
2. **Over-engineering, redundant code & unnecessary intermediaries** — speculative abstractions, single-use wrappers, pass-through layers, identity mappers, synced derived state, or reinvented repo/platform utilities (§2).
3. **Broken correctness, cross-boundary disagreements & edge cases** — authority reconciliation drift, correlation bugs, symptom patches masking upstream bugs, nullish-family collapses, unreachable code, ordering/teardown/timezone defects (§3, §5.1–§5.3).
4. **Contract & trust-boundary breaks** — producer/consumer schema drift, validator/consumer differentials, unvalidated external inputs (§5.3, §5.5).
5. **Concurrency, lifecycle & state ownership defects** — race conditions, lost updates, stale closures, leaked subscriptions, stuck states (§5.2).
6. **False claims & vacuous tests** — claims contradicting raw exit codes, or tests passing when the fix is reverted (§5.4, §5.8).
7. **Security, privacy & workload-backed performance regressions** (§1.1, §5.6).

---

### 🔇 1.1 Mandatory Two-Part Gate, Adversarial Self-Disproof & Dimension Filters

Every reported bug or risk finding MUST establish **BOTH**:
1. **A feasible scenario reachable in current HEAD** — citing exact file/line and an **actual existing call site**.
2. **A concrete negative consequence** — crash, wrong data, broken UX, security flaw, contract break, or measurable bloat cost introduced by this diff. *(Structural bloat findings in §2 satisfy this by citing newly added diff code and its concrete collapse/deletion path).*

Before reporting any candidate defect, run this **3-Step Adversarial Self-Disproof**:
1. **Upstream / Type-System Guard Check:** Read the full enclosing function/component and trace callers. If already prevented by strict types (without `any`/`as`), entry schema parsing, middleware, or DB `NOT NULL`, **drop it**.
2. **Installed Library / Platform Guarantee Check:** Never guess library behavior from memory — inspect installed versions (`package.json`/lockfile) and `node_modules` `.d.ts`/source when uncertain (e.g., TanStack Query dedupe, native `RefreshControl` lock, React 19 specifics). If handled, **drop it**.
3. **Current-Callers Reality Check:** If the scenario relies on *"in the future"*, *"if someone later passes..."*, or *"if multiple instances mount"* when HEAD has 1, **drop it**.

**Anti-False-Negative Refutation Rules (Do Not Drop Real Bugs):**
- **Absorption ≠ Prevention:** A cache that usually hits, a retry that usually succeeds, or a default that usually matches is *not* a guarantee — it fails when cold, evicted, or reconfigured. Drop only on a mechanism that makes the violating execution impossible.
- **"Usually works" = Race Evidence:** A timing window that usually resolves correctly is a race condition finding, not a refutation.

**Dimension-Specific Refutation Filters:**
- **Performance:** Must establish all 3 — *(a) reachable workload*, *(b) superlinear/unbounded resource growth or contention*, and *(c) material consequence*. Never flag a tiny bounded loop (e.g., 4 items), one-time startup code, or missing cache without a workload. Label static deduction vs measurement.
- **Security (Inverted Rule):** Require `source → trust boundary → sink` with attacker control and **`victim ≠ attacker`**. Drop self-only local harm that crosses no privilege, tenant, shared-billing/quota, outbound-network, or server-execution boundary *(keep it as a correctness finding if it breaks real user behavior)*. Always probe **validator/consumer differentials** (check parses/normalizes differently than sink).

**Hard Exclusions:** Never flag pre-existing issues on untouched lines/files unless this diff newly triggers, worsens, or exposes them; never flag pure formatting/lint issues unless CI/lint gates failed or were bypassed.

---

### 📊 1.2 Evidence Grading, Calibrated Confidence & Truthful Claims

Separate **verification method** (Evidence Level) from **certainty that the defect occurs in HEAD** (Confidence `0–100`):

| Evidence Level | Definition |
| :--- | :--- |
| **Executed / Reproduced** | Ran tests, typecheck, linter, build, or repro command and inspected raw output + exit code. |
| **Read code only (Traced)** | Traced end-to-end across source, callers, upstream producers, and `node_modules` types without executing runtime/device. |
| **Needs device / env check** | Depends on native OS/hardware rendering, gestures, sensors, or unavailable live infra. State exact verification steps. |

- **Confidence:** `< 70` drop (or move device-dependent checks to `🔍 Needs Verification`); `70–84` eligible up to `Medium` (or 1 `Nit`); `85–100` required for `Critical` / `High`.
- **Never Overclaim:** Strictly separate *"executed"* from *"read code only"*. Never claim *"100% solved / bug-free / guaranteed"* for unexecuted runtime or native behavior.

---

## 2. Anti-Over-Engineering, Redundant Code & Collapse Test

Apply in **both directions**: flag bloat introduced by the diff, and forbid proposing bloat in your own review comments.

### 🧱 2.1 Detecting Over-Engineering
Flag (`🟡 Medium` if adding files/layers/public surface, `🟢 Nit` if tiny):
- **Proportionality Violation:** Multi-file architectures, generic frameworks, state machines, or new dependencies for a narrow fix solvable in 5–15 localized lines.
- **Premature Generalization:** Option bags, strategy/factory classes, plugin/listener registries, mode enums, generic `<T>` params, or widened pass-through `XxxProps` / `ComponentProps<typeof Y>` built for **1 concrete caller** or **0 active callers in HEAD**.
- **Rule of Three Violation:** Extracting a helper used in only 1–2 places when inline is shorter and clearer (unless isolating a complex >30–50 LOC algorithm).
- **State Inflation:** Storing derived values in `useState`/store + syncing via `useEffect`/listeners when computable synchronously during render or via query `select`.
- **Symptom Patching:** `setTimeout`, `key={Math.random()}`, `.filter(Boolean)` over corrupt arrays, manual mutex refs over broken effect deps, or `try/catch` returning fake fallbacks instead of fixing the upstream cause.

### 🧹 2.2 Detecting Redundant Code ("Code Thừa")
Scan every added hunk (`+`):
- **Reinvented Repo/Platform Utilities (Mandatory `grep`):** Before accepting any new formatter, validator, helper, hook, or UI primitive, `grep` `utils/`, `lib/`, `shared/`, `hooks/`, `components/ui/`. Flag duplication of repo helpers or standard APIs (`Intl.*`, `URLSearchParams`, `structuredClone`, `Object.groupBy`, `Array.prototype.at`/`findLast`, CSS `gap`/`line-clamp`).
- **Prop Mirroring & Placebo Memoization:** `useState(props.x)` + `useEffect` sync when `props.x` can be read directly (or reset via `key={entity.id}`); `useMemo`/`useCallback` wrapping trivial expressions passed only to host elements or non-memoized consumers.
- **Tautological Guards & Anti-Patterns:** Repeated `if (!x)` / `x ?? fallback` inside internal functions already guaranteed by strict types; `if (c) return true; else return false;`; redundant `[...items].map/filter(...)` before non-mutating methods *(keep clones before `.sort()`/`.reverse()`/`.splice()` or use `.toSorted()`)*; `new Promise((res, rej) => fn().then(res).catch(rej))`; `return await fn()` outside `try/catch/finally`; redundant `items.map((x) => fn(x))` **ONLY when `fn` takes ≤ 1 arg** *(⚠️ NEVER suggest `items.map(fn)` if `fn` has optional 2nd/rest args like `parseInt(str, radix?)`)*.
- **Dead Plumbing & Noise:** Fields threaded across layers but never rendered/persisted/sent; unused exports; unnecessary internal barrel `index.ts` files adding circular-import risk; comments restating obvious code; commented-out code.

### 🔗 2.3 Unnecessary Intermediaries & The Collapse Test
Run the **4-Question Collapse Test** on every newly added **file, custom hook, service method, wrapper component, mapper, adapter, context, or helper**:
1. Does it perform real **domain transformation, validation/sanitization, error translation, or multi-source state composition**?
2. Is it genuinely **reused** right now (≥ 3 call sites for helpers, ≥ 2 features for shared modules)?
3. Does it enforce an **explicit architectural tier convention** already established across this repo?
4. Does it preserve **reference stability** (`latestRef`) or isolate a volatile third-party/native SDK boundary?

👉 **If ALL FOUR are NO, flag and recommend collapsing/inlining:** 1:1 pass-through handlers, hollow custom hooks wrapping a single query/state bag, pass-through wrapper components / 3-level prop relays (use `children`/slot or leaf hook), identity DTO/ViewModel mirror mappers (use shared type or `Pick<T, ...>`), Context/EventBus/imperative ref overkill for 1–2 level parent↔child props, or single-use internal `UseFooParams`/`Return` interfaces TypeScript already infers.

> **🛑 Legitimate Boundary Exceptions:** Respect real repo tiers (e.g., NestJS `Controller → Service → Repository`, `api/` query isolation, `latestRef` idioms in §2.4). Eliminate *invented* tiers, not established ones.

### 🛡️ 2.4 Reviewer Self-Restraint & Safe Simplification Gate
1. **Approval Standard:** Approve when a change clearly improves codebase health and meets requirements — never block merely because it differs from your personal style.
2. **Refactor Concept-Count Test:** Count the concepts, branches, and layers a reader must hold. If a refactor merely *relocates* complexity without making branches/layers disappear, neither praise nor propose it. Prefer deleting an abstraction over polishing it.
3. **Never Propose Speculative Abstractions & Prefer Deletion-First Fixes:** Never suggest a new helper/wrapper/generic/widened `XxxProps` without 2+ active callers in HEAD matching repo conventions. When a bug lives inside newly added bloat/wrappers, recommend **deleting the intermediary** rather than patching flags/refs onto it.
4. **Mandatory 3-Check Gate Before Any "Simplification / Line-Reduction" Suggestion** *(see [anti-bloat-and-simplification-cases.md](./references/anti-bloat-and-simplification-cases.md))*:
   - **Check A — Dependency Reference Stability:** Before moving any value into `useEffect`/`useCallback`/`useMemo` deps (e.g., removing `latestRef`), `grep` **every caller**. If any caller passes an inline array/object/arrow function, **keep `latestRef`**.
   - **Check B — Cleanup Window & Arity/Falsy Equivalence:** Verify effect cleanups won't fire mid-lifecycle on unrelated re-renders; verify `||` vs `??` across `0`, `""`, `false`, `NaN`, `null`, `undefined`; verify point-free callback arity.
   - **Check C — Surgical Diff Against Current HEAD:** Read latest HEAD so recent props/imports are never dropped; check `{...restProps}` placement so spreads cannot overwrite controlled props (`refreshControl`, `value`, `onChange`). Emit minimal surgical diffs only — never overwrite whole files.

---

## 3. End-to-End Review Workflow

### Stage 1: Triage & Exact Change-Set Discovery
1. **Exact Change-Set & Coverage Checklist (Never Review Blind):** Run `git status --short` first to catch committed (`git diff <base>...HEAD`), staged (`--cached`), unstaged (`git diff`), and **untracked files (`??`)**. When a small logical edit produces a huge diff, compare `git diff --stat` vs `git diff -w --stat` and `git ls-files --eol <paths>`. Build an explicit file checklist of every changed/untracked file; every file must end as `reviewed` or `skipped` (with a concrete reason) — never silently drop files on large diffs.
2. **Project Context & Safety Net:** Check manifests (`package.json`, `tsconfig*.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`), repo rules (`CLAUDE.md`, `AGENTS.md`, ADRs), and CI workflows.

### Stage 2: Context Expansion, Removed (`-`) Lines & Scope Gate
1. **Scope Anchor:** State the exact problem in 1–2 sentences before judging code.
2. **Read Removed (`-`) Lines First:** Check if deleted code held a subtle bug-fix guard (`latestRef`, platform flag, `keyboardShouldPersistTaps`) or is being needlessly rewritten.
3. **Mandatory Context Expansion:** Read the **entire enclosing function/hook/component** for every modified hunk; `grep` all **callers** and read callee/type definitions for modified signatures, shared components, hooks, APIs, or schemas.
4. **Scope & Hygiene Gate:** Flag out-of-scope hunks (unrelated refactors, sibling redesigns, stale files reverting merged fixes, incomplete reverts leaving dead callers).

### Stage 3: Deep Review Execution
1. **Behavioral Diff Analysis (Every Existing Caller):** Check newly enabled/disabled behavior for callers omitting optional props, changed defaults/return shapes/CSS blast radius, and whether refetch/polling/prop sync can overwrite unsaved user input. Surface **material intentional behavior changes** affecting callers or user workflows (before vs now + `path:line`) in their own section — separate from severity-rated defects (omit when none; never duplicate if already explained inside a finding).
2. **End-to-End Source-to-UI & Root-Cause Trace:**
   - **Forward (`DB/API/Sensor → Transport → Service/Hook → UI`):** Verify upstream actually populates/emits every field and error code the consumer branches on.
   - **Backward:** When a defensive guard/fallback/filter is added, trace upstream to check if it masks a root-cause bug.
3. **Two Forced Probes + Reachability Check (Actively Construct Violating Executions):**
   - **Authority Reconciliation:** *"A requested value is not an applied value."* Trace proposed values through validation, normalization, negotiation, or commit; force them apart and check if downstream state, UI, later calls, or logs still read the original request instead of the authoritative reply.
   - **Identity & Correlation:** Run two operations concurrently, complete them out of order, remove one mid-flight, and reuse its slot — verify correlation keys (especially labels, array indexes, positions, or arrival order) remain unique, stable, and live.
   - **Reachability Check:** Verify consequential branches are reachable and every registered handler, writer, or scheduled job is actually wired and started.
4. **Run Anti-Bloat & Collapse Test (§2), Core Checklists (§5–§6), & Conditional References** ([specialized-domain-checklists.md](./references/specialized-domain-checklists.md) when touching queues/sync, ML/vision/sensors/TypedArrays, legal/privacy, or deep docs/i18n).

### Stage 4: Validation Checkpoint
1. Pass every candidate through **§1.1 (Two-Part Gate + 3-Step Disproof + Dimension Filters)** and **§2.4 (Self-Restraint & 3-Check Simplification Gate)**.
2. **Host Verification Step (Claims vs Evidence):** When consuming findings from subagents, external review tools, or automated scanners, treat every finding as an unverified **claim**. Independently verify the trigger and location against current HEAD (or the smallest safe non-destructive check) before reporting or applying fixes; separate **Verified / Reproduced** from **Uncertain** (stating what was checked and what would settle it), and omit a claim only when specific evidence contradicts it.
3. **Raw Log Verification:** Run available gates (`lint`, `typecheck`, `test`, `build` when permitted) and inspect raw exit codes; separate pre-existing untouched failures (`git diff <base>...HEAD -- <file>` empty) from regressions.
4. **The Revert Test:** *"If the core production fix were reverted right now, would any test fail?"* If not, flag missing/vacuous regression proof (§5.8).
5. **Zero-Padding Calibration:** Clean code gets `0` findings (`Approve`). Aim for **≤ 3 high-signal findings** ranked by impact — never hide a reproducible `Critical`/`High` defect (report all verified `Critical`/`High` even if > 3, trimming lower-severity items). Cap `Low / Nit` at **max 1** (`0` when `Critical`/`High` exist).

### 3.1 Iterative Re-Review Protocol (Rounds 2+)
1. **Previous-Findings Status Table:** Mark every prior item `✅ Fixed`, `⚠️ Partly fixed`, `❌ Still open`, or `🆕 Fix-induced regression` with `file:line` proof.
2. **Audit Fix-Induced Surface Area:** Inspect every new guard, fallback, or helper added during fixes for new regressions.
3. **Own Prior Mistakes & Re-Run Gates Fresh:** Correct any mistaken prior comment transparently; never reuse exit codes from earlier commits.

---

## 4. Standard Review Report Structure

Respond in the **user's language** unless repo PR conventions require otherwise. In read-only reviews, modify no tracked files and post no remote comments unless instructed.

### 4.1 Verdict Consistency Rules
- **`Approve`:** **Zero** `Critical`, `High`, or `Medium` findings. At most **1 `Low / Nit`** + optional `🔍 Needs Verification`.
- **`Request changes`:** Mandatory whenever **any** `Critical`, `High`, or `Medium` finding exists.
- **`Comment`:** Non-blocking architectural answers, WIP feedback, or environment-blocked reviews.

### 4.2 Report Template
- **Deduplicate by Root Cause / Violated Agreement:** Report each cross-boundary defect **once**, citing both participants (`producer:line` ↔ `consumer:line`), never split by file.
- **Honest Coverage:** When clean, write *"No supported findings in examined scope"* (never *"bug-free"*), and note any unexamined/skipped areas.

````markdown
### 🎯 Verdict: `Approve` | `Request changes` | `Comment`
- **Summary:** 1–2 crisp sentences on merge readiness, top blocker(s) if any, and required runtime/device checks.
- **Target & Scope:** `<branch / commit / working-tree>` (`git diff --stat`) — 1-sentence stated goal.
- **Coverage:** `<reviewed>/<total>` files reviewed (`<skipped>` skipped — list every skipped file + reason; `0 skipped` if complete).

### ✅ Verified & What Works
- **Executed checks:** exact commands + exit codes + pass/fail counts (separate pre-existing untouched failures). Write `None executed (read-only code trace)` if none run.
- **Checked by reading code only:** traced flows not executed on runtime/device; note any unexamined scope.
- **Strengths:** concise acknowledgment of clean scope, reuse, or edge-case handling.

<!-- Include §Previous Findings table ONLY on Round 2+ re-reviews -->

<!-- Include §Material Behavior Changes ONLY when intentional non-defect behavior changes affect callers or users -->
### 🔄 Material Behavior Changes (Intentional / Non-Defect)
- `<workflow / caller>`: `<before>` → `<now>` (`path/to/file.ts#L10-L20`).

### 🚨 Findings (Ranked by Impact)

#### [🔴 Critical | 🔴 High | 🟡 Medium | 🟢 Nit] Short, specific title
- **Location:** `path/to/file.ts#L45-L52` (Counterpart/Caller: `path/to/caller.tsx#L20`)
- **Evidence & Confidence:** `Executed` | `Read code only` · Confidence: `XX/100`
- **Scenario & Impact:** Exact current-HEAD path/input triggering the defect (or exact §2 bloat) and concrete consequence.
- **Fix Direction (surgical, deletion-first):** Minimal change against current HEAD.

```ts
// ❌ Current:
...
// ✅ Recommended:
...
```

### 🔍 Needs Verification & Targeted Manual Checks
- Concrete runtime/device checks tied directly to this diff.
````

### 4.3 Severity Calibration Matrix

| Severity | Eligibility Criteria (All Require Current-HEAD Proof) | Action |
| :--- | :--- | :--- |
| 🔴 **Critical** | Breaks build/startup/bundle, crashes primary flows, corrupts/exposes production data, security hole (`victim ≠ attacker`), rolls back merged fixes, ships dummy output as real. | Block (`Request changes`). |
| 🔴 **High** | Reproducible logic bug, authority/correlation mismatch, lost updates, wipes unsaved input, breaks existing caller or API/schema contract, stuck state, false completion claim, vacuous test hiding broken fix, broken lockfile. | Block (`Request changes`). |
| 🟡 **Medium** | Unintended behavior on sibling callers, **§2 over-engineering / unnecessary intermediaries / synced derived state**, duplicated repo utilities, dead plumbing, out-of-scope hunks, doc–code drift, missing test on risky branch. | Fix (`Request changes`). |
| 🟢 **Low / Nit** | **Max 1** (`0` if `Critical`/`High` exist): minor local redundancy, dead variable, minor naming/comment/EOL cleanup. | Non-blocking. |
| 🔍 **Needs Verification** | Plausible runtime/native/hardware interaction unprovable by static reading alone. | Verify before release. |

*Escalators:* Raise one level for **silent failures**, **production/release-only bugs**, **security/privacy/legal misstatements**, or **repos without CI**.

---

## 5. High-Signal Universal Checklist

### 5.1 Correctness, Nullish Family & Edge Cases
- [ ] **Nullish Family (6 Distinct States):** *Pending*, *absent*, *empty*, *zero*, *false*, and *failed* do not collapse into each other (e.g., failed read returning `[]`, explicit `null` treated as missing, `-1` sentinel counted as data, `"false"` string coerced to boolean).
- [ ] **Boundary, Terminal & Teardown Ordering:** Inputs arriving expired/completed/deleted short-circuit cleanly with one terminal outcome; persist/snapshot summaries before wiping state; consume-before-commit restores on abort/error.
- [ ] **Actionable Errors, Observability & Rollback:** No silent `catch {}`; distinguish offline / `401` / `4xx` / `429` (`Retry-After`) / `5xx`; back/close exits stay reachable in loading/error states; logs aid debugging without leaking secrets/PII; breaking/high-risk changes have safe rollback/flag paths.

### 5.2 Async, Concurrency, State Ownership & Lifecycle
- [ ] **Lost Updates & Stale Closures:** No `snapshot → await → overwrite` (use functional updates / ID merge against live state); guard stale closures appropriately (`latestRef` per §2.4).
- [ ] **Race Conditions & Cancellation:** Out-of-order responses cannot overwrite newer state (`AbortController`, request ID/generation, or query key scoping).
- [ ] **Cleanup, Identity Isolation & Render Guards:** Symmetric cleanup of timers/listeners/streams; logout/tenant switch clears in-memory + cached state before loading next user; initial `isLoading` guards do not swallow post-teardown dialogs, error modals, or paused states.

### 5.3 Contract Parity & Temporal Correctness
- [ ] **Producer ↔ Consumer Match:** Upstream emits exact field names, casing, nullability, HTTP statuses, and error codes consumers read (including nested projections and renderers); shared schemas updated first without `as` casts hiding removed fields.
- [ ] **Single Source of Business Rules:** Validation, status derivation, and math are shared rather than duplicated with drift; existing field semantics are never overloaded.
- [ ] **Temporal & Timezone Accuracy:** Event/capture time vs processing time consistent with server; never slice UTC ISO strings for local calendar dates; normalize timezones on day boundaries; `N months/working days` ≠ `24h * N`; bound historical queries to current lifecycle/session start.

### 5.4 Fail-Closed Truthfulness, Claims & Doc Sync
- [ ] **Fail Closed:** Stubs, missing deps, or unimplemented paths fail loudly or disable entry points — never return plausible dummy output or show `"Ready"` over disconnected pipelines; never inline dev stubs to bypass build blocklists.
- [ ] **Copy & Fallback Honesty:** UI copy matches every rendered state flag; `a ?? defaultVal` does not fabricate missing authoritative figures or undo intentional server `null`s.
- [ ] **Claims & Docs Match HEAD:** Status/test-count claims match raw outputs and files; renamed/changed contracts, paths, env vars, or defaults swept across `README`, `CLAUDE.md`/`AGENTS.md`, and ADRs.

### 5.5 Type Safety, Silent Behavior Changes & Trust Boundaries
- [ ] **Compiler/Linter Fix Regressions:** `||` → `??`, truthiness narrowing, condition reordering, and dep edits verified across `0`, `""`, `false`, `null`, `undefined`, `[]`, `NaN`.
- [ ] **Trust Boundaries vs Internal Types:** Runtime-validate untrusted external inputs (HTTP, URL params, `JSON.parse`, storage, native bridges, webhooks); inside validated boundaries avoid both `any`/`as unknown as T` casts **and** redundant paranoid checks.
- [ ] **Flow-Narrowing & Static Analysis:** Re-check mutable state after `await` or mutating calls; keep i18n keys, routes, and assets statically analyzable (`Record<Union, string>` over dynamic string concatenation).

### 5.6 Security, Privacy & Performance
- [ ] **Security & Tenant Isolation:** Zero hardcoded secrets/tokens; AuthN/AuthZ and tenant IDs derived strictly from verified server session context; sink-appropriate encoding/parameterized queries/safe paths; minimized response fields (no cross-user leaks or stack traces); check validator/consumer differentials and fail-open error branches.
- [ ] **Workload-Backed Performance:** No N+1 queries, sequential independent awaits (`Promise.all`), unbounded list queries missing `LIMIT` + index, unbounded caches/queues missing eviction/invalidation, or failure-path amplification (retry/fan-out storms) under reachable workloads (§1.1).

### 5.7 Dependencies, Lockfiles & Build Isolation
- [ ] **Manifest & Lockfile Hygiene:** Manifest and lockfile updated together with zero unused packages, no unintended peer/transitive downgrades, and explicit direct dependencies.
- [ ] **Dev/Test Isolation & File-Move Guards:** Mocks/test utils excluded from prod bundles via dedicated test entrypoints; bundler blocklists, lint paths, and `CODEOWNERS` updated on moves; static assets resolve at bundle time.

### 5.8 Testing Integrity & Falsifiability
- [ ] **Revert Test & Risk Coverage:** Reverting the fix fails at least one test; riskiest branches covered by behavior-focused (non-brittle) tests.
- [ ] **Non-Vacuous Assertions & Honest Mocks:** Negative assertions and mocks honor filter/operator/i18n semantics; realistic boundary fixtures; refactors do not silently drop test cases; `typecheck` run for untested files.

### 5.9 Conventions, Growth Governance & Localization
- [ ] **Repo Precedents & Size Discipline:** Keep single-feature helpers local; hoist to `shared/` only with 2+ features. Respect file/function size limits (~300 LOC file / ~60 LOC function) via genuine splits — never cram lines or delete types/assertions.
- [ ] **Localization:** User-facing copy routed through i18n catalogs (never raw enum `.toUpperCase()` or hardcoded strings) with keys/plurals/placeholders present across locales.

---

## 6. Technology Stack Quick-Reference Gates

- **Frontend & Mobile (React, React Native, Next/Vue/Svelte, Flutter):** Prefer *existing component > variant/prop > composition (`children`) > new component*; no nested component declarations in render; decompose >200 LOC or >7 unrelated props only when cohesive responsibilities split cleanly. Verify §2 state/`latestRef` rules, `RefObject<T>` (React 19), query dedupe/invalidation, form-reset on refetch, all 4 UI states (`loading`/`empty`/`error`/`disabled`), basic a11y, and iOS/Android/Web parity (gestures, `keyboardShouldPersistTaps`, safe areas, permissions, overflow).
- **SSR / Next.js / Edge:** Push `'use client'` to interactive leaves; never import server-only secrets/DB into client-reachable barrels; verify cache tags/revalidation and narrow middleware matchers.
- **Backend APIs & Microservices:** Thin transport handlers (parse/validate → domain/service → status/error); constructor DI without hidden fallbacks for required configs; tenant-scoped bounded queries; idempotent mutations/webhooks where retries occur.
- **Databases & Migrations:** Backward-compatible expand-and-contract migrations (defaults/batched backfills for `NOT NULL`, avoid long locks); indexes match `WHERE`/`JOIN`/`ORDER BY`; multi-row invariants in transactions; consistent soft-delete filters across queries and unique indexes.
- **Monorepos & Shared Packages:** Rebuild shared package `dist/` before consumer `typecheck`; keep package test configs/mocks self-contained; delete obsolete re-export shims.

---

## 7. Automated Verification & Reference Index

```bash
# 1. Change-set completeness, whitespace noise, and EOL audit
git status --short && git diff --stat <base>...HEAD && git diff -w --stat <base>...HEAD
git ls-files --eol <changed-files>

# 2. Stack gates (refresh shared workspace builds first in monorepos)
pnpm lint && pnpm typecheck && pnpm test          # Node / TS
ruff check . && mypy . && pytest                  # Python
golangci-lint run && go test ./...                # Go
cargo clippy --all-targets && cargo test          # Rust
```

### 📚 Progressive Disclosure References (Load On-Demand)
- **[anti-bloat-and-simplification-cases.md](./references/anti-bloat-and-simplification-cases.md)** — Complex refactors, cleanup proposals, pass-through wrappers, derived-state effects, and `latestRef` cases.
- **[specialized-domain-checklists.md](./references/specialized-domain-checklists.md)** — Load matching section when touching: (1) Durable Queues/Sync/Retries, (2) ML/Vision/Sensors/TypedArrays, (3) Legal/Privacy/Licensing, (4) Deep Docs & Multi-Locale i18n Audits.
