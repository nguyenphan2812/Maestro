---
name: maestro
description: >-
  Generic multi-phase engineering orchestration skill (Scout → Grill & Plan →
  Risk-Tiered Plan Critic → Surgical Implementation → Raw Verification Gates →
  Adversarial Code Review). Adapts automatically to available runtime
  capabilities (multi-model swarm, subagents, shell/filesystem, lifecycle hooks,
  or chat-only fallback). Install unit is the full skills/ directory.
disable-model-invocation: true
---

# Maestro (`/maestro`)

Run a disciplined, anti-bloat engineering pipeline using whatever capabilities your agent runtime provides.

## Resolving `<MAESTRO_SKILL_DIR>` & Capabilities (Phase 0)
1. **Resolve `<MAESTRO_SKILL_DIR>`:** Set `<MAESTRO_SKILL_DIR>` to the **parent directory of the exact path from which you loaded this `SKILL.md` file** (for example, if you read `/path/to/skills/maestro/SKILL.md`, then `<MAESTRO_SKILL_DIR>` is `/path/to/skills/maestro`).
   - All bundled scripts live at `<MAESTRO_SKILL_DIR>/scripts/` and templates at `<MAESTRO_SKILL_DIR>/templates/` — **never** run `node scripts/...` relative to the user's repo `cwd`.
   - If your runtime provides this skill's text without exposing a local filesystem path (or Node/shell is unavailable), skip the helper scripts and fall back to direct commands or inline output.
2. **Detect Runtime Capabilities** — never invoke tools that do not exist in your environment:

| Capability | When Present | Fallback When Absent |
| :--- | :--- | :--- |
| **Multi-model swarm board** | Read [references/swarm-mode.md](./references/swarm-mode.md) for model pinning, board delegation, and cleanup. | Skip `swarm-mode.md` completely; orchestrate directly. |
| **Subagent spawning** | Spawn fresh-context subagents for Explorer, Plan Critic, and Adversarial Reviewer using [references/roles.md](./references/roles.md). | Switch roles explicitly in the main thread (`[ROLE: PLAN CRITIC]`, `[ROLE: ADVERSARIAL REVIEWER]`) and enforce the same contracts in [references/roles.md](./references/roles.md). |
| **Filesystem + Shell** | Write `.maestro/plan.md` & `.maestro/progress.md` (see `./templates/`); run `<MAESTRO_SKILL_DIR>/scripts/diff_audit.mjs` & `gate_runner.mjs` with `--cwd <workspace>`. | Output Plan, Critic, diffs, and Review inline in chat; mark verification as `Read code only (no shell available)`. |
| **Lifecycle hooks** | Rely on active read-only / stop-gate hooks as an extra guardrail. | Enforce strict phase separation and run verification gates + `diff_audit.mjs` explicitly. |

---

## Core Rules (Non-Negotiable)
1. **Strict Phase Separation:** Never edit repository source files before Phase 1 (Plan + Approval) completes.
2. **Zero-Bloat, Collapse Test & Component API:** Reuse existing repo symbols; forbid speculative abstractions, pass-through wrappers, 1:1 identity mappers, and synced derived state. For UI components: separate **leaf display-only**, **container (`children`)**, and **interactive control**; one way to do one thing (no dual `label` + `children`); add props only for real callers; sync visuals via shared tokens; never hardcode parent-layout styles (`alignSelf`/`margin`/`flex`). Follow repo `CLAUDE.md`/`AGENTS.md`.
3. **Language:** Reply in the user's language while keeping file paths, symbols, and commands exact.
4. **Small-Task Bypass:** If the task touches ≤ ~3 local files with zero architectural, contract, or security impact and no design ambiguity, skip heavy ceremony and implement directly (still run verification gates when shell is available).
5. **Context Hygiene & Multi-Task Isolation:** When filesystem access exists, maintain per-task state under `<workspace>/.maestro/tasks/<slug>/` (`plan.md`, `progress.md` ≤ 30 lines, `review.md`) when running concurrent tasks — or `<workspace>/.maestro/` for single-task sessions. The first time you create/write inside `<workspace>/.maestro/` in a git repo (while `config.json` is not active), automatically add `.maestro/` to the repo's local git exclude file (`git rev-parse --git-path info/exclude`, typically `.git/info/exclude`) if not already ignored (`git check-ignore -q .maestro/`) — never dirty tracked `.gitignore`.

---

## Phase Modes (Optional Cross-Platform Handoff)

When invoked **without** a phase argument (`/maestro <task>`), run the full pipeline continuously (Phase 0 → 4) as usual — **except** when `<workspace>/.maestro/progress.md` records an unfinished `Mode: phase` session, in which case do **not** auto-continue: report the current status and print the exact phase command to run next. When invoked with an explicit phase argument (`plan`, `implement`, or `review`), record `Mode: phase` in `.maestro/progress.md` (using `./templates/progress.template.md`), execute only that phase, stop cleanly at the phase boundary, and print the exact next command:

- **`/maestro plan <task>`:**
  1. Immediately on start (when filesystem access exists), overwrite `<workspace>/.maestro/progress.md` with `Mode: phase`, `Phase: Phase 1 (Plan)`, and `Approval: Plan Pending Approval`, and **delete** `<workspace>/.maestro/review.md` if present (invalidating any prior task's review).
  2. Run **Phase 1** (Scout → Grill → write `.maestro/plan.md` using `./templates/plan.template.md`, anchored to the exact original user request → Risk-Tiered Critic → Approval Gate).
  3. Only after user approval (or `auto`), update `.maestro/progress.md` to `Approval: Plan Approved` and `Phase: Phase 2 (Implement)`.
  4. Stop after Phase 1 without editing repository source files and print the next command: `/maestro implement`.
- **`/maestro implement`:**
  1. **Preconditions:** Require `<workspace>/.maestro/plan.md` to exist, `.maestro/progress.md` to record `Approval: Plan Approved`, and `Phase` **not** to be `Escalated`. If missing, `Plan Pending Approval`, or `Escalated`, stop and tell the user the exact required action (`/maestro plan <task>`, approve the plan, or resolve the escalation).
  2. **Review-state check:** Check `<workspace>/.maestro/review.md` if present:
     - If `Verdict: Approve` → **stop immediately** and report that the task is already approved/done (do not edit code).
     - If `Verdict: Request changes` → apply minimal fixes for the listed findings in `.maestro/review.md`.
     - If absent → implement `.maestro/plan.md`.
  3. Run **Phase 2** and all Verification Gates. In `Mode: phase`, prefer a single `inherit` coder; if temporary `share`/`branch` swarm workers are used, **merge & `kill` them before stopping** so the main working tree has the complete diff.
  4. **Gate outcome:**
     - **All gates exit `0`:** update `.maestro/progress.md` with `Mode: phase`, `Phase: Phase 3 (Review)`, and raw gate exit codes, stop after Phase 2 (do not run Phase 3), and print `/maestro review`.
     - **Gate failure or blocker:** keep `Phase: Phase 2 (Implement)` (never advance to `Phase 3 (Review)`), record failing exit codes and blockers in `.maestro/progress.md`, perform hook cleanup (`active: false`), stop, and print `/maestro implement` (after resolving the blocker).
- **`/maestro review`:**
  1. **Preconditions:** Require `<workspace>/.maestro/plan.md` to exist **and** `.maestro/progress.md` to record `Phase: Phase 3 (Review)`. Otherwise stop and report the current state / required command.
  2. **Cross-session Oscillation Guard:** Before overwriting `.maestro/review.md`, read any existing `.maestro/review.md` and `Review Rounds` in `.maestro/progress.md` to compare prior round findings.
  3. Run **Phase 3** (`diff_audit.mjs` + Adversarial Review) and **overwrite** `<workspace>/.maestro/review.md` using `./templates/review-report.template.md` (must include explicit `Verdict: Approve` or `Verdict: Request changes`). Record the round number and key finding titles in `.maestro/progress.md`.
  4. **Outcome:**
     - **Oscillation Guard triggered** (same finding recurs in 2 consecutive rounds, or after 3 rounds total): set `Phase: Escalated` in `.maestro/progress.md`, stop, and escalate to the user.
     - **Review reveals a flaw in `.maestro/plan.md` itself:** update `.maestro/plan.md`, set `.maestro/progress.md` to `Mode: phase`, `Phase: Phase 1 (Plan)`, and `Approval: Plan Pending Approval`, and **present the revised plan for user approval in this session**. Only after the user approves the revised plan, update `.maestro/progress.md` to `Approval: Plan Approved` and `Phase: Phase 2 (Implement)`, stop, and print `/maestro implement` (otherwise leave `Plan Pending Approval` so `/maestro implement` refuses to run).
     - **`Verdict: Request changes` (code-only fixes):** update `.maestro/progress.md` to `Mode: phase` and `Phase: Phase 2 (Implement)`, stop, and print `/maestro implement`.
     - **`Verdict: Approve`:** run **Phase 4** (Final Report and mark `Phase: Phase 4 (Done)` in `.maestro/progress.md`).
- **Hook-state cleanup (`active: false`) & `verify.mjs` ordering:**
  - Whenever any phase mode enabled `"active": true` in `<workspace>/.maestro/config.json`, Leader **must** set `"active": false` before stopping and returning control to the user — **even on gate failure, blocker, or early abort**.
  - **Strict ordering with `verify.mjs`:** Ending Leader's turn to wait for `@coder` (`swarm{action:"add"}` / `swarm_wait`) is **not** returning control to the user — keep `"active": true` until `@coder` finishes its turn (so `scripts/verify.mjs` executes on `@coder`'s `Stop` hook, including its gate retries). Only **after** `@coder` has finished/handed back control to Leader, Leader sets `"active": false` as its final cleanup write right before ending its turn to return control to the user and printing the next command.

---

## Phase 0 — Resume, Multi-Task Collision & Capability Check
1. If filesystem access exists, check `<workspace>/.maestro/progress.md` (and `<workspace>/.maestro/config.json` `activeTasks`).
   - **Concurrent Task Collision Check:** If `config.json` shows another task currently active (`activeTasks` has another `<slug>`, or legacy `active: true` for a different task) and the user is starting a **new** task: ask **once** via `ask_question`:
     - `(Recommended) Isolate in a dedicated git worktree` → run `node "<MAESTRO_SKILL_DIR>/scripts/worktree.mjs" create --cwd "<workspace>" --slug "<slug>" --json` and run Phases 1–4 inside that worktree (offer `worktree.mjs remove` after merge/PR in Phase 4).
     - `Share workspace with per-task namespace (.maestro/tasks/<slug>/)` → store this task's `plan.md`, `progress.md`, and `review.md` under `.maestro/tasks/<slug>/`, register `<slug>` (with `gates` and claimed `files`) in `.maestro/config.json` `activeTasks`, and warn immediately in Phase 1 if any planned file overlaps another active task's `files`.
     - `Wait for the active task to finish` → stop cleanly.
   - If unfinished work exists for the **same** task and `Mode: phase` is set while `/maestro` was invoked without a phase argument, do **not** auto-continue — report the current status and print the exact next phase command; otherwise read its `plan.md` + `progress.md` and resume from the recorded step.
2. If **multi-model swarm board** capability is present, follow [references/swarm-mode.md](./references/swarm-mode.md) §1–§2 before Phase 1.

## Phase 1 — Scout, Grill, Plan & Plan Critic
1. **Scout (Read-Only Facts Only):** Follow **Section 1 (Explorer)** of [references/roles.md](./references/roles.md). Delegate to a read-only subagent when subagent spawning is available (unless exact self-contained files were named), then read key flagged files yourself.
2. **Grill (Design Interview):** Check for unresolved decisions in scope, UX/behavior, edge cases, schema/API, or ≥ 2 valid approaches. Never ask what the codebase already answers. Ask **one question at a time** with a `(Recommended)` option (typically 1–4 questions). Skip only if spec is complete or user passed `"auto"` / `"skip grill"` / `"làm luôn"`.
3. **Self-Challenge & Draft Plan:** Challenge your draft on `Duplicate-Logic Check`, `Deletion Challenge`, and `Pre-Mortem Risk Lenses` (Problem fit, Blast radius, Security, Failure modes/rollback, UX states `loading/empty/error/disabled`, Dependencies). Write `<workspace>/.maestro/plan.md` (using `./templates/plan.template.md`, or inline if no filesystem) with 6 sections: **Goal & Non-Goals**, **File & Reuse Map**, **Pre-Mortem & Risk Verdict**, **Collapse-Tested Design**, **Acceptance Criteria**, and **Verification Gates**. Update `.maestro/progress.md`.
4. **Risk-Tiered Plan Critic:** Trigger automatically for **Medium / High risk** tasks (auth/permissions, payment, schema/migration, shared symbol with multiple callers, concurrency/offline/sync, new dependency, or ≥ 4–5 files). Follow **Section 2 (Plan Critic)** of [references/roles.md](./references/roles.md) via a fresh-context subagent (if available) or explicit Self-Critic pass. Fix blocking flaws in the plan (max 1 revision pass).
5. **Approval Gate:** Present the concise plan + key Critic catches and pause for user approval (skip pause only if user passed `"auto"` / `"làm luôn"` / `"không cần duyệt plan"`).

## Phase 2 — Surgical Implementation & Raw Verification Gates
- **With multi-model swarm board:** Delegate per [references/swarm-mode.md](./references/swarm-mode.md) §3.
- **With filesystem + shell (no swarm):** Follow **Section 3 (Execution Coder)** of [references/roles.md](./references/roles.md) directly. Run every Verification Gate — using `node "<MAESTRO_SKILL_DIR>/scripts/gate_runner.mjs" --cwd "<workspace>" --cmd "<cmd1>" ...` when `<MAESTRO_SKILL_DIR>` and Node are available, or running each gate command directly — until all gates exit with raw code `0`.
- **Without filesystem/shell:** Output exact surgical diffs/code blocks and list the exact verification commands for the user to run locally.

## Phase 3 — Adversarial Review Loop
1. **Automated Pre-Scan (when `<MAESTRO_SKILL_DIR>`, Node, and git are available):** Run `node "<MAESTRO_SKILL_DIR>/scripts/diff_audit.mjs" --cwd "<workspace>"` (pass `--task "<slug>"` when using `.maestro/tasks/<slug>/` so files claimed by other active tasks are separated and file overlaps are flagged) to flag Scope Drift against `plan.md` and AI Code Tells. Skip gracefully if Node/git or `<MAESTRO_SKILL_DIR>` is unavailable.
2. **Adversarial Review:** Follow **Section 4 (Adversarial Reviewer)** of [references/roles.md](./references/roles.md) via a fresh-context subagent (if available) or explicit Self-Review pass.
   - Load sibling `<MAESTRO_SKILL_DIR>/../code-review/SKILL.md` when accessible; if the sibling path is not accessible, use the fallback checklist inside `./references/roles.md` §4.
   - Pass/anchor on: (a) the exact original user request, (b) `.maestro/plan.md`, and (c) previous round findings on Round 2+.
   - If review reveals a flaw in `.maestro/plan.md` itself, update `.maestro/plan.md` first and apply a deletion-first fix.
3. **Oscillation Guard:** If the same finding recurs in **2 consecutive rounds**, or after **3 rounds total**, stop and escalate to the user.
4. **Verdict:**
   - **Request changes:** Apply minimal deletion-first fixes (via swarm worker if using swarm, directly otherwise), re-run gates, and re-review.
   - **Approve:** Require zero `Critical`/`High`/`Medium` findings, raw gate exit codes (`0`) when shell is available, Falsification Log, and evidence-backed Acceptance Criteria.

## Phase 4 — Final Report & Cleanup
1. Mark the task done in `.maestro/progress.md` (and complete swarm cleanup per [references/swarm-mode.md](./references/swarm-mode.md) §4 if using swarm).
2. Report concisely (see `./templates/final-report.template.md`):
   - Changes made (with file links)
   - Verification gates & raw exit codes (plus `diff_audit.mjs` summary if run)
   - Review rounds & key Critic / Reviewer catches
   - Acceptance Criteria status (checked one by one with evidence)
   - Remaining device/live checks, if any
   - **Optional Learn Gate:** If review surfaced a genuinely reusable repo-specific convention/trap, propose a 1–2 line rule and ask before editing `AGENTS.md`/`CLAUDE.md`.
