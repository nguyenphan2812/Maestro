---
name: grill-and-plan
description: >-
  Universal, capability-driven design interview and collapse-tested engineering
  planning skill. Scouts the real codebase first, grills open design decisions
  one question at a time, enforces zero-bloat and Component API discipline,
  writes a concise pre-mortem plan with checkable Acceptance Criteria, and runs
  a risk-tiered Plan Critic before any code is written.
---

# Grill & Plan (`/grill-and-plan`)

Turn ambiguous feature, refactor, or bug-fix requests into a **lean, verified, collapse-tested engineering plan** before writing a single line of code. Works on **any AI coding agent** (single-agent, subagent-capable, or multi-model swarm).

## Core Rules
1. **Read-Only Planning Phase:** Never edit repository source files while running `/grill-and-plan`. Only write planning artifacts (`.maestro/plan.md` and `.maestro/progress.md`) when the workspace uses `.maestro/`, or output the plan directly in chat if the user prefers inline output. When creating `.maestro/` in a git repo, automatically add `.maestro/` to the local git exclude file (`git rev-parse --git-path info/exclude`, typically `.git/info/exclude`) if not already ignored (`git check-ignore -q .maestro/`) — never dirty tracked `.gitignore`.
2. **Verify Code Before Asking:** Never ask the user a question the codebase already answers. Read actual files, callers, types, and repo rules (`CLAUDE.md`, `AGENTS.md`) first.
3. **Zero-Bloat & Collapse Test:** Reuse existing repo symbols. Forbid speculative abstractions, pass-through wrappers, 1:1 identity mappers, synced derived state, and mixed-responsibility UI components. See [references/grill-and-collapse.md](./references/grill-and-collapse.md).
4. **Language:** Reply in the user's language while keeping file paths, symbol names, and commands exact.
5. **Small-Task Bypass:** If the task touches ≤ 3 local files with zero architectural, contract, or security impact and no open design ambiguity, output a 5-line micro-plan and proceed (or confirm) instead of a heavy ceremony.

---

## Workflow (5 Steps)

### Step 1 — Fact Scout (Read-Only)
Gather verified facts from the codebase — **no design opinions yet**:
- **Entry points:** exact `path:line` of target files and symbols.
- **Callers & Blast Radius:** `grep` (or code-graph tools such as GitNexus `context`/`impact` if available) for every shared symbol, type, hook, schema, or component likely to be modified.
- **Reusable Symbols:** existing helpers, hooks, services, types, or UI primitives in the repo.
- **Conventions & Gates:** rules from `CLAUDE.md`/`AGENTS.md` and exact lint, typecheck, and test commands.
- **Sensitive Touchpoints:** auth/permissions, payments, migrations/schemas, shared state, or existing tests.

> **Capability Adapter:** If your runtime supports read-only subagents, delegate scouting to keep main context clean — then read the key flagged files yourself before grilling. Without subagents, run read-only search/read calls directly. Without filesystem/shell access, scout only the code provided by the user and note unverified areas explicitly.

### Step 2 — Grill (Design Interview)
Check for unresolved branches in **scope, UX/behavior, edge cases, API/schema contracts, or trade-offs between ≥ 2 valid approaches**.
- Interview the user **one question at a time**, resolving dependencies down the decision tree, and always include a **`(Recommended)`** option with brief rationale.
- Keep it focused on plan-shaping decisions (typically 1–4 questions).
- **Skip Grill only if:** the user's request already closes every design branch, OR the user explicitly passed `"auto"`, `"skip grill"`, `"làm luôn"`, or `"chạy một mạch"`.
- See [references/grill-and-collapse.md](./references/grill-and-collapse.md) for the full interview protocol.

### Step 3 — Self-Challenge & Draft Plan
Before writing the final plan, run 3 mandatory challenges against your draft:
1. **Duplicate-Logic Check:** Did you verify via `grep` that no existing repo utility, hook, or component already solves this?
2. **Deletion Challenge:** What layer, file, prop, or wrapper can be *removed* while still satisfying 100% of the user's request?
3. **Pre-Mortem Risk Check:** *"Assume this ships and breaks in production — what are the top 2–3 failure modes, trust boundaries, or blast-radius regressions?"*

Write the plan (to `.maestro/plan.md` or inline) with these exact 6 sections:
1. **Goal & Non-Goals** (1–2 sentences anchored to the exact user request + explicit exclusions)
2. **File & Reuse Map** (exact files to edit/create + existing repo symbols to reuse + new dependencies if any)
3. **Pre-Mortem & Risk Verdict** (5–8 lines max: security/abuse surface, top failure modes & blast radius, UX states `loading/empty/error/disabled` & rollback plan if applicable)
4. **Collapse-Tested Design** (exact design + why every new file/abstraction passes the Collapse Test)
5. **Acceptance Criteria** (numbered, objectively checkable items covering the riskiest paths)
6. **Verification Gates** (exact lint, typecheck, build, and test commands)

*(If using `.maestro/`, also update `.maestro/progress.md` ≤ 30 lines with locked Grill decisions and current status so work survives context compaction.)*

### Step 4 — Risk-Tiered Plan Critic
Trigger **automatically** for **Medium / High risk** tasks:
- Auth/permission/security rules, payments, API/DB schema or migration, shared symbol/component with multiple callers, concurrency/offline/sync, new dependency, or ≥ 4–5 modified files.
- Skip for Low-risk local UI/copy/small edits.

Follow [references/plan-critic-rubric.md](./references/plan-critic-rubric.md):
- **With subagent spawning:** Spawn a **fresh-context** read-only critic passing the **exact original user request** and the draft plan.
- **Without subagent spawning:** Run an explicit adversarial **Self-Critic Pass** anchored to the original user request and real source files (citing `path:line`).
- If Critic returns `Revise plan`: fix blocking flaws in the plan (max 1 revision pass; surface genuine trade-offs to the user).

### Step 5 — Approval Gate
Present a concise summary of:
- Locked Grill decisions
- Scope & File Map
- Key Critic catches (if any)
- Acceptance Criteria & Verification Gates

Pause for user approval before implementation begins (skip pause only if user passed `"auto"` or `"skip approval"`).
