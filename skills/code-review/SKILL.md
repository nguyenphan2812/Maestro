---
name: code-review
description: Universal high-precision code review skill adaptable to any project and stack (Frontend, Mobile, Backend, Fullstack, Microservices, Libraries). Enforces adversarial finding verification, context-expanded root-cause tracing, behavioral-diff analysis, strict anti-over-engineering gates, redundant-code ("code thừa") elimination, unnecessary-intermediary ("Collapse Test") detection, safe simplification rules, iterative re-review tracking, and raw-log verification.
allowed-tools: Read, Edit, Grep, Glob, Bash
---

# Universal High-Precision Code Review & Anti-Bloat Guide

## 1. Core Philosophy & Precision Gates

Code review exists to prevent real production defects, protect architectural simplicity, and keep codebases lean. A great review has **near-zero false positives**, catches **real behavioral regressions**, and **actively strips away over-engineering, redundant code, and unnecessary intermediaries** rather than adding to them.

This skill is **Universal and Plug-and-Play** across Web, Mobile, Backend, Microservices, SDKs, and CLI tools in any language. Reason from underlying engineering invariants, never blind pattern matching.

### 🎯 Review Priority Order (Where Review Effort Goes)
1. **Problem fit, behavioral regressions & blast radius** — solving the *actual* user/ticket requirement (not just a drifted plan/PR summary), broken flows, lost existing behavior, changed defaults affecting sibling callers, refetch/sync wiping unsaved user input, silent data corruption, breaking changes/migrations, or type/lint/"cleanup" edits that alter runtime semantics.
2. **Over-engineering, redundant code & unnecessary intermediaries** — speculative abstractions, single-use wrappers, pass-through hooks/components/services, identity mappers, derived state stored in `useEffect`, or duplicating existing repo/platform utilities (§2).
3. **Broken correctness, root-cause bypasses & edge cases** — symptom patches hiding upstream bugs, null/empty/terminal states, ordering/teardown bugs, temporal/timezone errors (§5.1, §5.3).
4. **Contract & boundary breaks** — client/server schemas, error codes, cross-platform behavior, unvalidated trust-boundary inputs (§5.3, §5.5).
5. **Concurrency, lifecycle & state ownership defects** — race conditions, lost updates, stale closures, leaked subscriptions, stuck states (§5.2).
6. **False claims & vacuous tests** — PR/doc/agent summaries contradicting raw exit codes, or tests that stay green when the fix is reverted (§5.4, §5.8).
7. **Security, privacy & severe performance regressions** (§5.6).

---

### 🔇 1.1 Mandatory Two-Part Gate & Adversarial Self-Disproof (Zero Noise, Zero Hallucination)

Every reported bug or risk finding MUST establish **BOTH**:
1. **A concrete scenario reachable in current HEAD** — citing the exact file, line range, and an **actual existing call site** in the repository.
2. **A concrete negative consequence** — crash, wrong data, broken UX, security flaw, contract break, or measurable maintenance/bloat cost introduced by this diff.

*(Note: Structural bloat findings — over-engineering, redundant code, unnecessary intermediaries added by the PR — satisfy this gate by pointing to the newly added code in the diff and showing the concrete collapse/deletion path via §2).*

Before reporting **any** candidate defect, run this **3-Step Adversarial Self-Disproof** to try to prove yourself wrong:
1. **Upstream / Type-System Guard Check:** Read the full enclosing function/component and trace callers. Is the "missing check" already guaranteed upstream by strict types (`strictNullChecks` without `any`/`as`), schema parsing at entry, middleware, or DB `NOT NULL` constraints? If impossible to reach without bypassing types, **drop it**.
2. **Installed Library / Platform Guarantee Check:** Does the framework, query library, or native control already prevent this? **Never guess library behavior from memory** — check the installed version in `package.json` / lockfile and read its `.d.ts` or implementation in `node_modules` when uncertain (e.g., TanStack Query deduplicates identical in-flight queries; native `RefreshControl` locks pull gestures while `refreshing` is true; React 19 / compiler / router specifics). If already handled, **drop it**.
3. **Current-Callers Reality Check:** Does your scenario rely on *"in the future"*, *"if someone later passes..."*, *"for better extensibility"*, or *"if multiple instances mount"* when every screen currently mounts 1? If yes, **drop it completely**.

**Hard Exclusions (Never Flag):**
- Pre-existing issues on untouched lines/files unless this diff newly triggers, worsens, or exposes them.
- Pure formatting/lint issues already caught by automated CI/linters — unless those gates failed or were bypassed.
- Speculative future requirements.

---

### 📊 1.2 Evidence Grading, Calibrated Confidence & Truthful Claims

Separate **how you verified** (Evidence Level) from **how certain the defect occurs in HEAD** (Confidence `0–100`):

| Evidence Level | Definition |
| :--- | :--- |
| **Executed / Reproduced** | Ran tests, typecheck, linter, build, or reproduction command and inspected raw output + exit code. |
| **Read code only (Traced)** | Traced end-to-end across source, callers, upstream producers, and `node_modules` types, **without** executing runtime/device. |
| **Needs device / env check** | Behavior depends on native OS/hardware rendering, gestures, sensors, or unavailable live infra. State exact verification steps. |

- **Confidence (`0–100`)** measures the probability that the issue manifests in **current code** (reading code alone does *not* make a speculative guess `95`).
  - `< 70`: Do not report as a finding (drop, or if device-dependent, list under `🔍 Needs Verification`).
  - `70–84`: Eligible up to `Medium` (or single `Nit` if minor).
  - `85–100`: Required for `Critical` / `High` (must have traced exact call path or reproduced via execution).
- **Never Overclaim Verification:** Strictly separate *"executed"* from *"read code only"*. Never write *"100% solved / giải quyết triệt để / guaranteed"* for unexecuted runtime or native behavior; state *"Logic matches expected flow by code trace; requires device/runtime verification."*

---

## 2. Anti-Over-Engineering, Redundant Code & Anti-Intermediary Engine

Apply this section in **both directions**: (A) actively flag bloat introduced by the PR author, and (B) strictly forbid proposing bloat in your own review comments.

### 🧱 2.1 Detecting Over-Engineering in PR Code
Flag (`🟡 Medium` when it adds files/layers/public surface, `🟢 Nit` when tiny) any newly introduced complexity disproportionate to the problem:
- **Proportionality Violation:** A narrow bug fix or small UI/API addition that introduces multi-file architectures, generic frameworks, state machines, or new dependencies when a localized 5–15 line change at the responsible layer solves it cleanly.
- **Premature Generalization & Speculative Surface Area:**
  - Config option bags, strategy/factory classes, plugin/listener registries (`Set<Callback>`), mode enums, or generic type parameters (`<T extends ...>`) built for **1 concrete caller**.
  - Extra props, parameters, union branches, or feature flags added *"for future screens/endpoints"* with **0 active callers in HEAD**.
  - Widening focused component props to full pass-through `XxxProps` / `ComponentProps<typeof Y>` when current callers only need 1–2 explicit props.
- **Rule of Three Violation:** Extracting a helper/utility/abstraction used in only **1–2 places** when keeping it inline is shorter and clearer (unless isolating a complex >30–50 LOC algorithm with a single clear responsibility).
- **State Inflation (Derived State Stored as Synced State):** Storing values in `useState` / global store + syncing via `useEffect` / listeners when the value can be computed synchronously during render (`const total = ...`) or via query `select`. Synced derived state causes extra renders, initial-frame UI glitches, and stale-state bugs.
- **Symptom Patching Over Root-Cause Fix:** Adding `setTimeout`, `key={Math.random()}`, `.filter(Boolean)` over corrupt arrays, manual mutex `ref`s over broken effect deps, or `try/catch` returning fake fallbacks instead of fixing why upstream logic produced invalid state.

---

### 🧹 2.2 Detecting Redundant Code ("Code Thừa")
Scan every added hunk (`+`) for code that does zero useful work or duplicates existing capabilities:
- **Reinventing Repo or Standard Runtime Utilities (Mandatory `grep`):** Whenever a PR adds a formatter, validator, array/object helper, hook, or UI primitive, `grep` `utils/`, `lib/`, `shared/`, `hooks/`, `components/ui/` first. Flag custom code that duplicates existing repo helpers or built-in language/platform APIs (`Intl.DateTimeFormat` / `NumberFormat`, `URLSearchParams`, `structuredClone`, `Object.groupBy`, `Array.prototype.at` / `findLast`, native CSS `gap` / `line-clamp`).
- **Prop Mirroring & No-Op Effects:** `const [x, setX] = useState(props.x)` paired with `useEffect(() => setX(props.x), [props.x])` when `props.x` can be read directly (or reset via `key={entity.id}` when starting a fresh edit session).
- **Placebo Memoization:** `useMemo` / `useCallback` wrapping cheap primitives or trivial expressions (`a + b`, `!isOpen`, string concatenation) passed only to host elements (`<div>`, `<View>`) or non-memoized functions where reference identity is unused.
- **Tautological Guards & Unreachable Fallbacks:**
  - Repeated `if (!x)` or `x ?? fallback` deep inside internal functions where strict TypeScript types and entry validation already guarantee `x` is defined (creates dead branches impossible to test).
  - `if (cond) return true; else return false;` (use `return Boolean(cond)` or `return cond`), `Boolean(alreadyBoolean)`.
  - Redundant defensive clones (`[...items].map(...)`, `[...items].filter(...)`) right before non-mutating methods. *(Keep clones before mutating `.sort()` / `.reverse()` / `.splice()`, or use `.toSorted()` / `.toReversed()` where supported).*
  - Promise anti-patterns: `new Promise((res, rej) => fn().then(res).catch(rej))`, or `return await fn()` outside `try/catch/finally`.
  - Redundant wrapper closures `items.map((x) => fn(x))` **ONLY when `fn` accepts ≤ 1 argument** *(⚠️ Precision trap: NEVER suggest `items.map(fn)` if `fn` has optional 2nd/rest args like `parseInt(str, radix?)` or `format(val, opts?)`, because `.map` passes `(item, index, array)`!)*.
- **Dead Plumbing & Noise:** Fields added to types/queries/props and threaded across layers but never rendered/persisted (or never sent by the backend source); unused exports; newly created internal feature-folder barrel `index.ts` files that add circular-import risk without external package value; comments restating obvious code; commented-out code.

---

### 🔗 2.3 Detecting Unnecessary Intermediaries ("Trung Gian Không Cần Thiết") & The Collapse Test

AI-generated and over-layered PRs frequently insert hollow middlemen between caller and target. Run the **4-Question Collapse Test** on every newly added **file, custom hook, service method, wrapper component, mapper, adapter, context, or helper**:

> **The Collapse Test:**
> 1. Does it perform real **domain transformation, validation/sanitization, error translation, or multi-source state composition**?
> 2. Is it genuinely **reused** right now (≥ 3 call sites for helpers, ≥ 2 features for shared modules)?
> 3. Does it enforce an **explicit architectural tier convention** already established across this repository?
> 4. Does it preserve **reference stability** (`latestRef`) or isolate a genuinely volatile third-party/native SDK boundary?

👉 **If ALL FOUR answers are NO, it is an Unnecessary Intermediary — flag it and recommend collapsing/inlining it directly:**
- **1:1 Pass-Through Functions & Handlers:** `const handleSave = (x: T) => onSave(x)` or helper functions that forward arguments untouched to another function.
- **Hollow Custom Hooks:** `useProfileScreenData()` that wraps a single `useQuery` or returns 10 state/setter pairs 1:1 to a single short component without reusable logic or meaningful complexity reduction.
- **Pass-Through Wrapper Components & Prop-Drilling Relays:** `<FeatureContainer>` forwarding 90–100% of props to `<FeatureView>`, or intermediate components threading props across 3+ levels when `children`/slot composition or calling the query/store hook at the leaf removes all middlemen.
- **Identity DTOs & Mirror Mappers:** Creating `ApiItem` → `DomainItem` → `ItemViewModel` + `mapToViewModel()` inside one app when fields are identical (`{ id: x.id, name: x.name }`) and shared types or `Pick<ApiItem, 'id' | 'name'>` require zero runtime mapping and zero extra files.
- **Indirection Overkill (Context / Event Bus / Imperative Refs):** Introducing a `React.Context` + `Provider`, custom pub/sub emitter, or `useImperativeHandle` bridge for simple 1–2 level parent↔child communication where plain props/callbacks work directly.
- **Single-Use Type Ceremony:** Exporting `UseFooParams` / `UseFooReturn` interfaces for internal single-caller functions whose types TypeScript already infers accurately (unless mandated by repo lint rules or public package exports).

> **🛑 Legitimate Boundary Exceptions (Do NOT Collapse These):**
> Never tell an author to inline raw SQL/ORM calls into a NestJS Controller if the repo enforces `Controller → Service → Repository`, nor inline raw `fetch` into JSX if the repo isolates queries in `api/`, nor delete a `latestRef` idiom protecting `useEffect` from unstable inline caller arrays (§2.4). Respect **real** repo boundaries; eliminate **invented** extra tiers.

---

### 🛡️ 2.4 Reviewer Self-Restraint & Safe Simplification Gate

Reviewers frequently cause bugs or bloat through careless suggestions. Enforce strict self-discipline:
1. **Never Propose Speculative Abstractions:** Never suggest a new hook, wrapper, helper, generic, `Set` registry, or widened `XxxProps` unless **2+ active callers in HEAD** need it right now **AND** `grep` confirms that pattern matches repo conventions.
2. **Deletion-First Fix Direction:** When a bug lives inside an over-engineered custom wrapper, state sync effect, or unnecessary intermediary introduced by the PR, recommend **deleting the intermediary and calling the underlying primitive directly** — never suggest adding extra flags, refs, or guards onto the bloat!
3. **Mandatory 3-Check Gate Before Any "Simplification / Line-Reduction" Suggestion:**
   Shorter code is **not** automatically better; "cleanup" edits routinely break runtime behavior. All 3 checks MUST pass before suggesting any simplification (see [anti-bloat-and-simplification-cases.md](./references/anti-bloat-and-simplification-cases.md)):
   - **Check A — Dependency Reference Stability Across ALL Callers:** Before moving any value into `useEffect` / `useCallback` / `useMemo` dependency arrays (e.g., proposing to delete a `latestRef.current = value` ref), `grep` **every call site**. If even one caller passes an inline array (`[q1, q2]`), inline object, or inline arrow function, the reference changes every render and causes effect cleanup/re-run churn on every render. **Keep `latestRef`!**
   - **Check B — Cleanup Window & Arity Equivalence:** Verify effect cleanups (`ref.current = null`, `unsubscribe()`) will not fire mid-lifecycle on unrelated re-renders, operator changes (`||` vs `??`, optional chaining) preserve behavior across `0`, `""`, `false`, `NaN`, `null`, `undefined`, and callback point-free reductions (`fn` vs `(x) => fn(x)`) match exact parameter arity.
   - **Check C — Surgical Diff Against Current File HEAD (Never Overwrite Whole Files):** Always read the **latest version** of the file before writing a snippet so recently added props/imports/fixes are never dropped. Check `{...restProps}` placement so spread props cannot overwrite critical controlled props (`refreshControl`, `value`, `onChange`). **Never propose replacing an entire file** — emit minimal surgical diffs only. When evaluating bundled cleanup proposals, split them into independent atomic edits and judge each separately.

---

## 3. End-to-End Review Workflow

```
[Stage 1: Triage & Exact Change-Set Discovery]
                     │
[Stage 2: Context Expansion, Removed (-) Lines & Scope/Hygiene Audit]
                     │
[Stage 3: Deep Trace — Behavioral Diff + Source-to-UI + Collapse Test + Checklists]
                     │
[Stage 4: Validation Checkpoint — 3-Step Disproof, Fix Self-Review, Revert Test & Raw Logs]
                     │
[Stage 5: Structured Report (Consistent Verdict → Verified / Findings / Needs Verification)]
```

### Stage 1: Triage & Exact Change-Set Discovery
1. **Early Exit Check:** Skip deep review if PR is closed, untouched since your last review on the same SHA, or a trivial green lockfile patch bump with zero breaking surface.
2. **Exact Change-Set Discovery (Never Review Blind):**
   - Inspect `git status --short` first! Identify whether the target is a committed branch/PR (`git diff <base>...HEAD`), staged changes (`git diff --cached`), unstaged working-tree edits (`git diff`), or **untracked new files** (`??` in `git status` — `git diff` alone misses untracked files!).
   - Compare `git diff --stat` vs `git diff -w --stat` and `git ls-files --eol <paths>` whenever a small logical edit produces a huge diff (formatting churn or CRLF/LF flip). Never guess whitespace/EOL causes without running these commands.
3. **Project Context & Safety-Net Discovery:**
   - Check manifests (`package.json`, `tsconfig*.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`), repo rules (`CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, ADRs), linter/bundler configs, and CI workflows. If CI lacks tests or typecheck, local verification becomes critical.

### Stage 2: Context Expansion, Removed (`-`) Lines & Scope Gate
1. **1–2 Sentence Scope Anchor:** State the exact problem this change solves before judging implementation details.
2. **Read Removed (`-`) Lines First:** Check whether the original code already handled part of the requirement, held a subtle bug-fix guard (`latestRef`, platform check, `keyboardShouldPersistTaps`), or is being needlessly rewritten instead of surgically extended.
3. **Mandatory Context Expansion (Defeat Hunk-Tunnel Vision):**
   - For every modified file, read the **entire enclosing function, hook, or component** — never judge +/-3 diff lines in isolation.
   - `grep` all **callers** and read **callee/type definitions** of any modified signature, shared component, hook, helper, API endpoint, or schema.
4. **Hunk-by-Hunk Scope & Hygiene Gate:** Flag hunks that do not serve the 1–2 sentence scope (unrelated refactors, unrequested sibling redesigns, stale files rolling back merged fixes, incomplete reverts leaving dead callers, mixed formatting + behavioral commits).

### Stage 3: Deep Review Execution
1. **Behavioral Diff Analysis (Every Existing Caller):**
   - **Newly Enabled / Disabled Behavior:** What changed compared to `-` lines for callers that **omit** new optional props/handlers? (e.g., enabling a pull-to-refresh spinner on a shared layout even when a screen provides no refresh handler).
   - **Changed Defaults & Blast Radius:** How do changed default parameters, return shapes, or CSS/layout rules impact every existing caller found via `grep`?
   - **User Input & Local State Preservation:** Can a newly added refetch, polling, prop sync, or effect overwrite in-progress user edits (e.g., refetching query data on an Edit screen where `form.reset(data)` or `values` sync wipes unsaved fields)?
2. **End-to-End Source-to-UI & Symptom-to-Cause Trace:**
   - **Forward Trace (`DB/API/Sensor → Transport → Service/Hook → UI`):** Verify the upstream producer actually populates and sends the field/error code the consumer reads. Reject dead middle-tier code written *"in case the backend sends this later"*.
   - **Backward Root-Cause Trace:** When the diff adds a defensive guard, fallback, retry, or filter, trace backward to ask: *"Why did corrupt/null/duplicate data appear here? Is this masking an upstream bug?"*
3. **Run Anti-Bloat & Collapse Test (§2):** Check every new file, hook, component, mapper, helper, state variable, and effect against §2.1–§2.3.
4. **Run Core Checklists (§5, §6) & Conditional Domain References:**
   - If the diff touches queues/sync/retries, ML/vision/sensors/TypedArrays, legal/privacy/licensing, or heavy docs/i18n, read the matching section in [specialized-domain-checklists.md](./references/specialized-domain-checklists.md).

### Stage 4: Validation Checkpoint
Pass every candidate finding and fix snippet through all 5 gates:
1. **Two-Part Gate + 3-Step Adversarial Disproof (§1.1):** Reachable in current HEAD? Not already guarded by types, upstream parsers, or library/native controls (`node_modules` verified)?
2. **Anti-Bloat & Simplification Self-Check (§2.4):** Does your `Fix Direction` prefer deletion over adding layers? Are hook deps reference-stable across **all** callers? Is it a minimal surgical diff against current HEAD with safe prop-spread ordering?
3. **Raw Log & Exit-Code Verification:** Run available gates (`lint`, `typecheck`, `test`, `build` — when permitted by review mode) and check actual exit codes (`0` vs non-zero). Separate pre-existing failures on untouched files (`git diff <base>...HEAD -- <file>` empty) from PR regressions. Never trust agent/author "all green" claims without checking raw output.
4. **The Revert Test:** Ask *"If the core production fix were reverted right now, would any test fail?"* If not, flag missing/vacuous regression proof (§5.8).
5. **Impact Ranking & Zero-Padding Calibration:**
   - **Clean code gets `0` findings (`Approve`).** Never invent or pad mediocre comments to look thorough.
   - Aim for **at most 3 high-signal findings** ranked by real-world impact so authors focus on what matters — **never hide a reproducible `Critical` or `High` defect** (report all verified `Critical`/`High` bugs even if > 3, while trimming lower-severity items). Cap `Low / Nit` at **max 1** (and `0` when `Critical`/`High` issues exist).

### 3.1 Iterative Re-Review Protocol (Rounds 2+)
1. **Previous-Findings Status Table:** Mark every prior item `✅ Fixed`, `⚠️ Partly fixed`, `❌ Still open`, or `🆕 Fix-induced regression` with `file:line` proof.
2. **Audit Fix-Induced Surface Area:** Every new guard, fallback, branch, or extracted helper added during the fix can create new regressions (over-broad loading guards trapping teardown, client fallbacks undoing server `null`, sibling handler forgotten).
3. **Own Prior Reviewer Mistakes:** If an earlier review comment was wrong or caused an issue, state it transparently and give the clean correction.
4. **Re-Run Gates Fresh:** Never reuse exit codes from previous commits.

### 3.2 Pre-Output Reviewer Self-Check
- [ ] Did I read the full function/component + `grep` all callers + check `node_modules` types before claiming a bug?
- [ ] Does every bug finding cite a **current HEAD call site** + concrete negative outcome (zero *"in the future"* speculation)?
- [ ] Did I run the **Collapse Test (§2.3)** and **Redundant Code scan (§2.2)** on every new file, hook, wrapper, mapper, state, and effect?
- [ ] Did my own `Fix Direction` avoid adding speculative abstractions, destabilizing hook deps (`latestRef` preserved), or overwriting full files?
- [ ] Is my `Verdict` strictly consistent with my findings, with honest *"Executed"* vs *"Read code only"* labeling?

---

## 4. Standard Review Report Structure

Respond in the **same language as the user's prompt** (e.g., Vietnamese if asked in Vietnamese, English if asked in English) unless repository PR conventions require otherwise. In read-only reviews, modify no tracked files and post no remote comments unless explicitly instructed.

### 4.1 Verdict Consistency Rules
- **`Approve`:** **Zero** `Critical`, `High`, or `Medium` findings. At most **1 `Low / Nit`** plus optional `🔍 Needs Verification` runtime/device checks.
- **`Request changes`:** Mandatory whenever **any** `Critical`, `High`, or `Medium` finding exists (never pair plain `Approve` with `Medium+`).
- **`Comment`:** Non-blocking architectural answers, partial WIP feedback, or environment-blocked reviews.

### 4.2 Report Template

````markdown
### 🎯 Verdict: `Approve` | `Request changes` | `Comment`
- **Summary:** 1–2 crisp sentences on merge readiness, top blocker(s) if any, and required runtime/device checks.
- **Target & Scope:** `<branch / commit / working-tree>` (`git diff --stat`) — 1-sentence stated goal.

### ✅ Verified & What Works
- **Executed checks:** exact commands run + exit codes + pass/fail counts (note pre-existing untouched failures separately). Write `None executed (read-only code trace)` if no commands were run.
- **Checked by reading code only:** traced flows that look sound in source but were not executed on runtime/device.
- **Strengths:** concise acknowledgment of clean scope, good reuse, or solid edge-case handling.

<!-- Include §Previous Findings table ONLY on Round 2+ re-reviews -->

### 🚨 Findings (Ranked by Impact)

#### [🔴 Critical | 🔴 High | 🟡 Medium | 🟢 Nit] Short, specific title
- **Location:** `path/to/file.ts#L45-L52` (Caller: `path/to/caller.tsx#L20`)
- **Evidence & Confidence:** `Executed` | `Read code only` · Confidence: `XX/100`
- **Scenario & Impact:** Exact current call path/input that triggers the defect (or exact over-engineering / redundant / pass-through bloat added by this diff) and its concrete consequence.
- **Fix Direction (surgical, deletion-first):** Minimal change against current HEAD.

```ts
// ❌ Current:
...
// ✅ Recommended:
...
```

### 🔍 Needs Verification & Targeted Manual Checks
- Step-by-step runtime/device checks tied directly to this diff (e.g., native gesture behavior, Edit form unsaved-input preservation on refetch, sibling caller without optional prop).
````

### 4.3 Severity Calibration Matrix

| Severity | Eligibility Criteria (All Require Current-HEAD Proof) | Action |
| :--- | :--- | :--- |
| 🔴 **Critical** | Breaks build/startup/bundle, crashes primary flows, corrupts/exposes production data, security hole, silently rolls back merged fixes, ships fake placeholder output as real. | Block merge (`Request changes`). |
| 🔴 **High** | Reproducible logic bug, lost updates, wipes unsaved user input, breaks existing caller behavior, API/schema contract break, unhandled stuck state, false completion/compliance claim, vacuous test hiding broken fix, broken lockfile. | Block merge (`Request changes`). |
| 🟡 **Medium** | Newly enabled unintended UI/behavior on sibling callers, **over-engineered abstractions / unnecessary intermediary files-hooks-mappers / derived-state `useEffect` bloat**, duplicated repo utilities, dead middle-tier plumbing, out-of-scope hunks, doc–code contract drift, missing test on new risky branch. *(Never assign Medium to hypothetical future scenarios).* | Fix before merge (`Request changes`). |
| 🟢 **Low / Nit** | **Max 1 per review** (omit if `Critical`/`High` exist): minor local redundant expression, leftover dead variable, minor naming/comment/EOL cleanup. | Non-blocking. |
| 🔍 **Needs Verification** | Plausible runtime/native/hardware interaction that cannot be proven by static code reading alone. | Verify via stated steps before release. |

*Escalators:* Raise severity one level for **silent failures** (wrong data persisted with green tests and no error), **production/release-only bugs**, **security/privacy/legal misstatements**, or **repos without CI**.

---

## 5. High-Signal Universal Checklist

### 5.1 Correctness, Behavioral Diff & Edge Cases
- [ ] **Scope & Proportionality:** Every hunk serves the stated goal via the narrowest responsible layer; zero unrequested redesigns or speculative scaffolding.
- [ ] **Existing Callers & Omitted Optional Props:** Grepped all callers of modified components/hooks/functions; callers omitting new optional props preserve exact prior behavior (no fake spinners, shifted layouts, or broken defaults).
- [ ] **User Input Preservation:** Background refetches, pull-to-refresh, or prop updates cannot reset open forms or wipe unsaved user edits.
- [ ] **Boundary & Terminal States:** Safe handling of `null`/`undefined`/`[]`/`0`/`""`/`NaN` at real boundaries; inputs arriving already expired/completed/deleted short-circuit cleanly before allocating work and emit a single terminal outcome.
- [ ] **Teardown & Consume-Before-Commit Ordering:** Persist/snapshot summaries before wiping state; if an item is removed/decremented before commit, abort/cancel/error paths restore it.
- [ ] **Actionable Errors, Observability & Rollback:** No silent `catch {}`; distinct handling for offline vs `401` vs `4xx` vs `429` (`Retry-After`) vs `5xx`; navigation exits (back/close) remain reachable in loading/error states; production errors/logs carry enough context to debug without leaking secrets/PII; high-risk or breaking changes have a safe rollback or feature-flag path.

### 5.2 Async, Concurrency, State Ownership & Lifecycle
- [ ] **Lost Updates & Stale Closures:** No `snapshot → await → overwrite` erasing concurrent state updates (use functional state updates / ID merge against live state); callbacks/listeners do not capture stale state across renders unless guarded (`latestRef` where appropriate).
- [ ] **Race Conditions & Cancellation:** Out-of-order responses from earlier requests/tabs/filters cannot overwrite newer state (`AbortController`, request ID, or query key scoping).
- [ ] **Resource Cleanup & Identity Isolation:** Timers, listeners, subscriptions, handles, and streams cleaned up symmetrically on unmount/error; logout or account/tenant switch clears in-memory + cached identity state before loading the next user.
- [ ] **Narrow Render Guards:** Initial `isLoading` guards do not swallow post-teardown summary dialogs, error modals, or paused/resume states.

### 5.3 Contract Parity & Temporal Correctness
- [ ] **End-to-End Producer ↔ Consumer Match:** Upstream DB/API actually emits the exact field names, casing, nullability, HTTP statuses, and error code strings the consumer branches on; shared schemas updated first without `as` casts hiding removed fields.
- [ ] **Single Source of Business Rules:** Validation, status derivation, and math are shared rather than re-implemented with subtle drift across tiers; existing field semantics are never silently overloaded with conflicting meanings.
- [ ] **Temporal & Timezone Accuracy:** Event validity judged by event/capture time vs processing time consistently with server; never slice UTC ISO strings for local calendar dates; normalize tenant/user timezones on day boundaries; `N months/working days` ≠ fixed `24h * N` math; bound historical queries to current lifecycle/session start.

### 5.4 Fail-Closed Truthfulness, Claims & Doc Sync
- [ ] **Fail Closed (No Fake Readiness):** Stubs, missing dependencies, or unimplemented paths fail loudly or disable entry points — never return plausible dummy outputs or show `"Active / Ready"` indicators over disconnected pipelines; never copy dev stubs inline to bypass build blocklists.
- [ ] **User Copy & Fallback Honesty:** UI text matches every state flag combination rendering it; `a ?? defaultVal` does not fabricate missing authoritative figures or undo intentional server `null`s.
- [ ] **Claims & Docs Match HEAD:** PR/status/test-count claims match raw command outputs and physical files; renamed/changed contracts, paths, env vars, or defaults are swept across `README`, `CLAUDE.md`/`AGENTS.md`, ADRs, and docs.

### 5.5 Type Safety, Silent Behavior Changes & Trust Boundaries
- [ ] **Compiler/Linter Fix Regressions:** Edits appeasing TypeScript/ESLint (`||` → `??`, truthiness narrowing, condition reordering, dependency edits) verified across `0`, `""`, `false`, `null`, `undefined`, `[]`, `NaN`.
- [ ] **Trust Boundaries vs Internal Types:** Validate untrusted external inputs (HTTP responses, URL/route params, `JSON.parse`, storage, native bridges, webhooks) with runtime schemas/guards; inside validated internal boundaries, avoid both unsafe `any`/`as unknown as T` casts **and** redundant paranoid re-checks.
- [ ] **Flow-Narrowing & Static-Analysis Safety:** Re-check mutable state after `await` or state-mutating method calls; keep i18n keys, routes, and asset references statically analyzable (typed `Record<Union, string>` maps instead of dynamic string concatenation).

### 5.6 Security, Privacy & Performance
- [ ] **Security & Tenant Isolation:** Zero hardcoded secrets/tokens; AuthN/AuthZ and tenant IDs derived strictly from verified server session context (never client body/query); parameterized queries/sanitized HTML/safe paths; minimized response fields (no cross-user data leaks or raw stack traces).
- [ ] **Algorithmic & Query Efficiency:** No N+1 queries, sequential independent awaits (`Promise.all` when independent), or unbounded list queries missing `LIMIT` + index; bounded work inside hot/per-item loops; transient caches/maps have eviction/pruning and mutation invalidation.

### 5.7 Dependencies, Lockfiles & Build Isolation
- [ ] **Manifest & Lockfile Hygiene:** `package.json` (or equivalent) and lockfile updated together with zero speculative/unused packages and no accidental peer/transitive downgrades; explicit direct dependencies (no phantom hoisting reliance).
- [ ] **Dev/Test Isolation & File-Move Guards:** Mocks/test utilities excluded from production bundles (dedicated test entrypoints, not runtime `if (__DEV__)` alone); bundler blocklists, lint paths, and `CODEOWNERS` updated when files move; static asset imports resolve at bundle time.

### 5.8 Testing Integrity & Falsifiability
- [ ] **The Revert Test, Risk Coverage & Refactor Resilience:** Reverting the production fix causes at least one test to fail; the riskiest branches are covered by behavior-focused tests (not brittle tests coupled to internal implementation details or coverage-padding scaffolding).
- [ ] **Non-Vacuous Assertions & Honest Mocks:** Negative assertions (`not.toContain`) and mocks actually honor filter/operator/i18n semantics (global mocks returning raw keys or ignoring query args do not mask real bugs); realistic boundary fixtures used; refactored test suites do not silently drop test cases; `typecheck` run to cover untested files.

### 5.9 Conventions, Growth Governance & Localization
- [ ] **Repo Precedents & File Size Discipline:** Match established naming and folder tiers (keep single-feature helpers local; hoist to `shared/` only with 2+ features). Respect repo file/function size limits (default ~300 LOC file / ~60 LOC function) via genuine responsibility splits — never game line limits by cramming lines or deleting type safety/assertions.
- [ ] **Localization:** User-facing copy goes through i18n catalogs (never raw enum `.toUpperCase()` or hardcoded service strings), with keys/plurals/placeholders present across locales.

---

## 6. Technology Stack Quick-Reference Gates

- **Frontend & Mobile (React, React Native, Next/Vue/Svelte, Flutter):**
  - Prefer *existing component > variant/prop > composition (`children`) > new component*; no nested component declarations inside render; decompose components exceeding ~200 LOC or >7 unrelated props only when cohesive responsibilities split cleanly.
  - No derived state in `useState` + `useEffect` (§2.1); preserve `latestRef` idioms when callers pass inline arrays/closures (§2.4); use `RefObject<T>` (React 19).
  - Verify data-fetching library guarantees (TanStack Query dedupe, cache invalidation, `select`) and form-reset interactions on refetch (`react-hook-form`).
  - Verify all 4 UI states where applicable (**`loading`**, **`empty`**, **`error`**, **`disabled`**), basic accessibility (`label`, `focus`, keyboard navigation), and strict TypeScript types matching real upstream data (no `any` papering over contract mismatches).
  - Verify **iOS vs Android vs Web** independently for native gestures (`RefreshControl`), keyboard avoidance (`keyboardShouldPersistTaps`), safe areas, permissions, text overflow, and accessibility labels.
- **SSR / Next.js / Edge:** Keep `'use client'` pushed to interactive leaves; never import server-only secrets/DB modules into client-reachable barrels; verify cache tags/revalidation on mutations and narrow middleware matchers.
- **Backend APIs & Microservices:** Thin transport handlers (parse/validate → call domain/service → map status/error code); constructor DI without hidden magic fallbacks for required configs; tenant-scoped, bounded queries; idempotent mutation/webhook handling where retries occur.
- **Databases & Migrations:** Backward-compatible expand-and-contract migrations (safe with currently running app version; defaults/batched backfills for `NOT NULL`; avoid long table locks); indexes match `WHERE`/`JOIN`/`ORDER BY` selectivity; multi-row invariants wrapped in transactions; soft-delete filters consistent across queries and unique indexes.
- **Monorepos & Shared Packages:** Rebuild/refresh shared package declarations (`dist/`) before running consumer `typecheck` so stale build artifacts do not hide or invent type errors; keep package test configs and mocks self-contained; delete obsolete re-export shims.

---

## 7. Automated Verification & Reference Index

When permitted to execute commands, verify on the exact current state and inspect **raw exit codes**:

```bash
# 1. Change-set completeness, whitespace noise, and EOL audit
git status --short
git diff --stat <base>...HEAD
git diff -w --stat <base>...HEAD
git ls-files --eol <changed-files>

# 2. Stack gates (run matching repo scripts; refresh shared workspace builds first if monorepo)
pnpm lint && pnpm typecheck && pnpm test          # Node / TS (or npm / yarn / bun equivalent)
ruff check . && mypy . && pytest                  # Python
golangci-lint run && go test ./...                # Go
cargo clippy --all-targets && cargo test          # Rust
```

### 📚 Progressive Disclosure References (Load On-Demand)
- **[anti-bloat-and-simplification-cases.md](./references/anti-bloat-and-simplification-cases.md)** — Read when evaluating complex refactors, "line-reduction / cleanup" proposals, pass-through hooks/mappers/wrappers, derived-state `useEffect` patterns, or hook dependency/`latestRef` changes.
- **[specialized-domain-checklists.md](./references/specialized-domain-checklists.md)** — Read the relevant section when the diff touches:
  1. **Durable Queues, Background Sync & Retry State Machines**
  2. **ML, Computer Vision, Sensors, Hardware & Binary Data (`TypedArray`, Coordinate Frames)**
  3. **Legal, Privacy Manifests, Licensing & Regulatory Compliance**
  4. **Deep Documentation Sweeps & Multi-Locale i18n Audits**
