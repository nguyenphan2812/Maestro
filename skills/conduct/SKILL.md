---
name: conduct
description: >-
  Generic multi-phase engineering orchestration skill (Scout → Grill & Plan →
  Risk-Tiered Plan Critic → Surgical Implementation → Raw Verification Gates →
  Adversarial Code Review). Adapts automatically to available runtime
  capabilities (multi-model swarm, subagents, shell/filesystem, lifecycle hooks,
  or chat-only fallback). Install unit is the full skills/ directory.
disable-model-invocation: true
---

# Swarm Conductor (`/conduct`)

Run a disciplined, anti-bloat engineering pipeline using whatever capabilities your agent runtime provides.

## Resolving `<CONDUCT_SKILL_DIR>` & Capabilities (Phase 0)
1. **Resolve `<CONDUCT_SKILL_DIR>`:** Set `<CONDUCT_SKILL_DIR>` to the **parent directory of the exact path from which you loaded this `SKILL.md` file** (for example, if you read `/path/to/skills/conduct/SKILL.md`, then `<CONDUCT_SKILL_DIR>` is `/path/to/skills/conduct`).
   - All bundled scripts live at `<CONDUCT_SKILL_DIR>/scripts/` and templates at `<CONDUCT_SKILL_DIR>/templates/` — **never** run `node scripts/...` relative to the user's repo `cwd`.
   - If your runtime provides this skill's text without exposing a local filesystem path (or Node/shell is unavailable), skip the helper scripts and fall back to direct commands or inline output.
2. **Detect Runtime Capabilities** — never invoke tools that do not exist in your environment:

| Capability | When Present | Fallback When Absent |
| :--- | :--- | :--- |
| **Multi-model swarm board** | Read [references/swarm-mode.md](./references/swarm-mode.md) for model pinning, board delegation, and cleanup. | Skip `swarm-mode.md` completely; orchestrate directly. |
| **Subagent spawning** | Spawn fresh-context subagents for Explorer, Plan Critic, and Adversarial Reviewer using [references/roles.md](./references/roles.md). | Switch roles explicitly in the main thread (`[ROLE: PLAN CRITIC]`, `[ROLE: ADVERSARIAL REVIEWER]`) and enforce the same contracts in [references/roles.md](./references/roles.md). |
| **Filesystem + Shell** | Write `.conductor/plan.md` & `.conductor/progress.md` (see `./templates/`); run `<CONDUCT_SKILL_DIR>/scripts/diff_audit.mjs` & `gate_runner.mjs` with `--cwd <workspace>`. | Output Plan, Critic, diffs, and Review inline in chat; mark verification as `Read code only (no shell available)`. |
| **Lifecycle hooks** | Rely on active read-only / stop-gate hooks as an extra guardrail. | Enforce strict phase separation and run verification gates + `diff_audit.mjs` explicitly. |

---

## Core Rules (Non-Negotiable)
1. **Strict Phase Separation:** Never edit repository source files before Phase 1 (Plan + Approval) completes.
2. **Zero-Bloat, Collapse Test & Component API:** Reuse existing repo symbols; forbid speculative abstractions, pass-through wrappers, 1:1 identity mappers, and synced derived state. For UI components: separate **leaf display-only**, **container (`children`)**, and **interactive control**; one way to do one thing (no dual `label` + `children`); add props only for real callers; sync visuals via shared tokens; never hardcode parent-layout styles (`alignSelf`/`margin`/`flex`). Follow repo `CLAUDE.md`/`AGENTS.md`.
3. **Language:** Reply in the user's language while keeping file paths, symbols, and commands exact.
4. **Small-Task Bypass:** If the task touches ≤ ~3 local files with zero architectural, contract, or security impact and no design ambiguity, skip heavy ceremony and implement directly (still run verification gates when shell is available).
5. **Context Hygiene:** When filesystem access exists, maintain `<workspace>/.conductor/progress.md` (≤ 30 lines, see `./templates/progress.template.md`) so work survives compaction or session resets.

---

## Phase 0 — Resume & Capability Check
1. If filesystem access exists, check `<workspace>/.conductor/progress.md` (if unfinished work exists, read `.conductor/plan.md` + `progress.md` and resume from the recorded step).
2. If **multi-model swarm board** capability is present, follow [references/swarm-mode.md](./references/swarm-mode.md) §1–§2 before Phase 1.

## Phase 1 — Scout, Grill, Plan & Plan Critic
1. **Scout (Read-Only Facts Only):** Follow **Section 1 (Explorer)** of [references/roles.md](./references/roles.md). Delegate to a read-only subagent when subagent spawning is available (unless exact self-contained files were named), then read key flagged files yourself.
2. **Grill (Design Interview):** Check for unresolved decisions in scope, UX/behavior, edge cases, schema/API, or ≥ 2 valid approaches. Never ask what the codebase already answers. Ask **one question at a time** with a `(Recommended)` option (typically 1–4 questions). Skip only if spec is complete or user passed `"auto"` / `"skip grill"` / `"làm luôn"`.
3. **Self-Challenge & Draft Plan:** Challenge your draft on `Duplicate-Logic Check`, `Deletion Challenge`, and `Pre-Mortem Risk Lenses` (Problem fit, Blast radius, Security, Failure modes/rollback, UX states `loading/empty/error/disabled`, Dependencies). Write `<workspace>/.conductor/plan.md` (using `./templates/plan.template.md`, or inline if no filesystem) with 6 sections: **Goal & Non-Goals**, **File & Reuse Map**, **Pre-Mortem & Risk Verdict**, **Collapse-Tested Design**, **Acceptance Criteria**, and **Verification Gates**. Update `.conductor/progress.md`.
4. **Risk-Tiered Plan Critic:** Trigger automatically for **Medium / High risk** tasks (auth/permissions, payment, schema/migration, shared symbol with multiple callers, concurrency/offline/sync, new dependency, or ≥ 4–5 files). Follow **Section 2 (Plan Critic)** of [references/roles.md](./references/roles.md) via a fresh-context subagent (if available) or explicit Self-Critic pass. Fix blocking flaws in the plan (max 1 revision pass).
5. **Approval Gate:** Present the concise plan + key Critic catches and pause for user approval (skip pause only if user passed `"auto"` / `"làm luôn"` / `"không cần duyệt plan"`).

## Phase 2 — Surgical Implementation & Raw Verification Gates
- **With multi-model swarm board:** Delegate per [references/swarm-mode.md](./references/swarm-mode.md) §3.
- **With filesystem + shell (no swarm):** Follow **Section 3 (Execution Coder)** of [references/roles.md](./references/roles.md) directly. Run every Verification Gate — using `node "<CONDUCT_SKILL_DIR>/scripts/gate_runner.mjs" --cwd "<workspace>" --cmd "<cmd1>" ...` when `<CONDUCT_SKILL_DIR>` and Node are available, or running each gate command directly — until all gates exit with raw code `0`.
- **Without filesystem/shell:** Output exact surgical diffs/code blocks and list the exact verification commands for the user to run locally.

## Phase 3 — Adversarial Review Loop
1. **Automated Pre-Scan (when `<CONDUCT_SKILL_DIR>`, Node, and git are available):** Run `node "<CONDUCT_SKILL_DIR>/scripts/diff_audit.mjs" --cwd "<workspace>"` to flag Scope Drift against `.conductor/plan.md` and AI Code Tells. Skip gracefully if Node/git or `<CONDUCT_SKILL_DIR>` is unavailable.
2. **Adversarial Review:** Follow **Section 4 (Adversarial Reviewer)** of [references/roles.md](./references/roles.md) via a fresh-context subagent (if available) or explicit Self-Review pass.
   - Load sibling `<CONDUCT_SKILL_DIR>/../code-review/SKILL.md` when accessible; if the sibling path is not accessible, use the fallback checklist inside `./references/roles.md` §4.
   - Pass/anchor on: (a) the exact original user request, (b) `.conductor/plan.md`, and (c) previous round findings on Round 2+.
   - If review reveals a flaw in `.conductor/plan.md` itself, update `.conductor/plan.md` first and apply a deletion-first fix.
3. **Oscillation Guard:** If the same finding recurs in **2 consecutive rounds**, or after **3 rounds total**, stop and escalate to the user.
4. **Verdict:**
   - **Request changes:** Apply minimal deletion-first fixes (via swarm worker if using swarm, directly otherwise), re-run gates, and re-review.
   - **Approve:** Require zero `Critical`/`High`/`Medium` findings, raw gate exit codes (`0`) when shell is available, Falsification Log, and evidence-backed Acceptance Criteria.

## Phase 4 — Final Report & Cleanup
1. Mark the task done in `.conductor/progress.md` (and complete swarm cleanup per [references/swarm-mode.md](./references/swarm-mode.md) §4 if using swarm).
2. Report concisely (see `./templates/final-report.template.md`):
   - Changes made (with file links)
   - Verification gates & raw exit codes (plus `diff_audit.mjs` summary if run)
   - Review rounds & key Critic / Reviewer catches
   - Acceptance Criteria status (checked one by one with evidence)
   - Remaining device/live checks, if any
   - **Optional Learn Gate:** If review surfaced a genuinely reusable repo-specific convention/trap, propose a 1–2 line rule and ask before editing `AGENTS.md`/`CLAUDE.md`.
