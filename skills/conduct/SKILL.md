---
name: conduct
description: >-
  Enforced multi-model Leader–Coder workflow on Antigravity swarm: Leader (Neon
  by default) scouts (with optional GitNexus code-graph acceleration), grills open
  design decisions, writes .conductor/plan.md, runs Fresh-Context Plan Critic on
  medium/high-risk tasks, delegates implementation to Coder (Hydrogen by
  default), and reviews via Fresh-Context Reviewer + code-review. Use when the
  user invokes /conduct or asks for the Swarm Conductor multi-model pipeline.
disable-model-invocation: true
---

# Swarm Conductor (`/conduct`)

> **Tool Authorization:** Activating this skill explicitly authorizes calling `swarm` (`models`, `model`, `title`, `add`, `status`, `kill`) and board tools (`post_message`, `read_board`, `swarm_wait`).

## Rules (Non-Negotiable)
1. **Roles:** Leader (`coordinator`) scouts, plans, and orchestrates review; **never edits repo files** (enforced by `PreToolUse` hook; only `.conductor/` is writable by Leader). Coder (`coder`) owns all repo edits. Explorer (`conductor-explorer`) is read-only facts only. Critic (`conductor-critic`) and Reviewer (`conductor-reviewer`) run in **fresh contexts** (`Model: "inherit"`) to eliminate confirmation bias.
2. **Model Pinning & Effort:** Call `swarm{action:"models", all:true}` first — never guess IDs. Read `~/.gemini/config/swarm-conductor-models.json` if present. Default effort is **Medium** (keep the user's current variant if already on the Leader family; never fall back Leader to `Low`; avoid matching `Orchestrator` unless High effort is requested). Honor explicit user modifiers (`/conduct high` → High effort; `/conduct eco` → force Medium everywhere). **Only** if the cached/default model (Neon / Hydrogen) is missing, deprecated, or at `0` quota (not covered by AI credits), or if the user asks to change models, read [model-resolver.md](./references/model-resolver.md) to pick and save new models; never silently substitute.
3. **Zero-Bloat, Collapse Test & Component API:** Enforce proportionality across plan, code, and review. Reuse existing symbols; no speculative abstractions, options, generics, pass-through wrappers, 1:1 identity mappers, or synced derived state. Follow the repo's `CLAUDE.md`/`AGENTS.md`.
   - **Component API:** Strictly separate **leaf display-only** (fixed props, no `children`, no `onPress`/`selected`), **container** (`children`), and **interactive control** — never mix them. One way to do one thing (no dual `label` + `children`). Add props only for real existing callers (never "just in case"). Sync visuals via shared tokens (`theme.colors.*`), not by merging different-nature components. Never hardcode parent-layout styles (`alignSelf`/`margin`/`flex`) inside a component; if callers must override defaults to fix layout, fix the component instead. Before extending a component, ask: *"Am I forcing something of a different nature into it?"*
4. **Language:** Reply to the user in their language. Board briefs may be concise English or user language with exact paths/symbols.
5. **Small-Task Bypass:** If the task touches ≤ ~3 files with no architectural/contract/security impact, do it directly without spawning a swarm.
6. **Context Hygiene & External State:** Maintain a concise `<workspace>/.conductor/progress.md` (≤ 30 lines: locked Grill decisions, current phase/AC status, review rounds, next step) so work survives `/compact` or session resets. Read large files in line slices (`StartLine`/`EndLine`); on long multi-task sessions, update `.conductor/progress.md` and recommend `/compact` to the user.

---

## Phase 0 — Model Alignment, Resume Check & Optional GitNexus (Code Only)
1. Run in parallel:
   - `swarm{action:"models", all:true}`
   - Read `~/.gemini/config/swarm-conductor-models.json`
   - Check `<workspace>/.conductor/progress.md` (if unfinished work exists from a prior session or `/compact`, read `.conductor/plan.md` + `progress.md` and resume from the recorded step)
2. **GitNexus Option (For Code Projects Only):**
   - If GitNexus MCP tools (`query`, `context`, `impact`, `trace`, `detect_changes`) are already available: use them directly during scouting, impact analysis, and review.
   - Otherwise, if `gitnexus !== "skip"` in `~/.gemini/config/swarm-conductor-models.json`, the task is a **code task**, and the user did **not** invoke `"auto"` / `"làm luôn"` / `"chạy một mạch"`: ask **once** via `ask_question`:
     - `(Recommended) Install & index GitNexus for code analysis (npx gitnexus setup && npx gitnexus analyze --index-only) — code projects only; MCP tools may require a new session` → run `npx -y gitnexus setup` and `npx -y gitnexus analyze --index-only` in `<workspace>`, and ensure `.gitnexus/` is in `<workspace>/.git/info/exclude`.
     - `Skip this time (use direct grep/file reads)`
     - `Don't ask again (always skip GitNexus)` → preserve existing fields in `~/.gemini/config/swarm-conductor-models.json` and save `"gitnexus": "skip"`.
   - Never block `/conduct` if GitNexus is skipped or fails to install — fall back smoothly to direct file reads/grep.
3. Verify `<LEADER_MODEL>` and `<CODER_MODEL>` exist with healthy quota (otherwise follow [model-resolver.md](./references/model-resolver.md)).
4. If `coordinator` is not on `<LEADER_MODEL>`, switch via `swarm{action:"model", name:"coordinator", model:"<LEADER_MODEL>"}`.

## Phase 1 — Scout, Grill, Plan & Fresh-Context Critic
1. **Scout (`conductor-explorer` by default — Facts Only):** Invoke `conductor-explorer` to gather verified facts: entry points, caller counts/locations (blast radius), reusable symbols, conventions/gates, and sensitive touchpoints/tests. Explorer uses GitNexus MCP tools (`query`, `context`, `impact`, `trace`) when available and verifies on real files; it **never** evaluates risks.
   - Skip `conductor-explorer` **only** if: (a) the user named exact self-contained target files with no cross-module impact, or (b) this is a follow-up in the same module Leader already read in this session.
   - Always read the key files flagged by `conductor-explorer` yourself before grilling or drafting the plan — never plan from a summary alone.
2. **Grill (Design Interview — bias toward asking, never guess):** Before writing the plan, check for any unresolved decisions in **scope, UX/behavior, edge cases, schema/API, domain tooling/parsers (when adapting outside code), or trade-offs between ≥ 2 valid approaches**.
   - Never ask what the codebase already answers — verify in code first.
   - If any design branch is open, interview the user via `ask_question` **one question at a time**, resolving dependencies along the decision tree, with a `(Recommended)` option for each question. Keep it focused on plan-shaping decisions (typically 1–4 questions).
   - Skip **only** if the user's spec already closes every design branch, or the user said `"auto"`, `"làm luôn"`, `"chạy một mạch"`, or `"skip grill"`.
3. **Self-Challenge & Draft `<workspace>/.conductor/plan.md`:**
   Before finalizing the draft, challenge it on 3 points (`Duplicate-Logic Check`, `Deletion Challenge`, `Surface Trade-offs`) and evaluate Senior risk lenses (**#1 Problem fit**, **#3 Consistency/reuse**, **#4 Module boundaries**, **#5 Scope & blast radius**, **#8 Observability/rollback**, **#9 UX states `loading/empty/error/disabled`**, **#10 Dependencies**, **Security**).
   Include in `.conductor/plan.md`:
   - **Goal & Non-Goals** (1–2 sentences anchored to original user request + explicit exclusions)
   - **File & Reuse Map** (exact files to edit/create + existing repo symbols to reuse + new dependencies if any)
   - **Pre-Mortem & Risk Verdict** (5–8 lines max: Security/abuse surface, Top 2–3 failure modes & blast radius, UX states / rollback plan if applicable)
   - **Collapse-Tested Design** (self-challenge verdict: zero duplicated repo logic, zero unnecessary wrappers/mappers/derived state, why not simpler?)
   - **Acceptance Criteria** (numbered, objectively checkable items covering riskiest paths)
   - **Verification Gates** (exact lint / typecheck / test commands)
   Also write/update `<workspace>/.conductor/progress.md` with locked Grill decisions and current status.
4. **Fresh-Context Plan Critic (Risk-Tiered Gate):**
   - **Trigger automatically** for **Medium / High risk** tasks: touching auth/permission/rules, payment, API/DB schema or migration, shared symbol/component with multiple callers (or high-impact hub in GitNexus), concurrency/offline/sync, new dependency, or ≥ 4–5 files. Skip for Low-risk local UI/copy/small edits.
   - Invoke `conductor-critic` (`Model: "inherit"`, fresh context; if the subagent type is not registered, invoke `research` instructing it to read `~/.gemini/config/plugins/swarm-conductor/agents/conductor-critic.md`). Pass the **exact original user request** and `<workspace>/.conductor/plan.md`.
   - If Critic returns `Revise plan`: fix blocking flaws in `.conductor/plan.md` (max 1 revision pass; if a genuine trade-off remains, surface it to the user).
5. **Approval Gate:** Present the plan concisely (including key Critic catches if any) and pause for user approval. Skip the pause **only** if the user said `"auto"`, `"làm luôn"`, `"chạy một mạch"`, `"không cần duyệt plan"`, or already approved it.

## Phase 2 — Delegate to `@coder`
1. Write `<workspace>/.conductor/config.json`:
   ```json
   {"active": true, "readOnly": "<ESCAPED_LEADER_MODEL>|flash", "gates": ["<cmd1>", "<cmd2>"]}
   ```
   *(Ensure `readOnly` matches `<LEADER_MODEL>` and `flash`, and does NOT match `<CODER_MODEL>`.)*
2. **First delegation (no `coder` yet):**
   - **Risk-tiered Coder effort:** If the task triggered Phase 1.4 Critic (Medium/High risk) and the user did not pass `eco`, prefer the Coder family's **High** variant (when available with healthy quota) to reduce multi-round rework; otherwise use `<CODER_MODEL>` (Medium).
   - Call `swarm{action:"title", title:"<short task>"}` and `swarm{action:"add", name:"coder", model:"<CODER_MODEL>", workspace:"inherit", brief:"..."}`.
   - Only use parallel slices (`coder-1`, `coder-2`, `workspace:"share"`, plan inlined in brief) when 2+ modules share **zero** overlapping files.
   - Note: `post_message`, `read_board`, and `swarm_wait` appear on the turn **after** the first `add`. End your turn cleanly; if `add` returned a non-empty `open_board`, print it verbatim on its own line.
3. **Subsequent tasks:** Reuse a warm `waiting` coder via `post_message{text:"@coder ..."}` + `swarm_wait{since:<last_seq>}`. If the new task is in an **unrelated module** or the same worker has handled **≥ 3–4 consecutive tasks**, `kill` the old coder and `add` a fresh one to prevent stale context.

### Brief Template (keep short)
```text
ROLE: Execution Coder.
1. Read ~/.gemini/config/plugins/swarm-conductor/agents/conductor-coder.md and follow it as your contract.
2. Read <workspace>/.conductor/plan.md and implement ONLY what is specified.
3. Verification gates: <exact commands>
4. Extra constraints (if any): <only task-specific notes>
```

## Phase 3 — Fresh-Context Review Loop
When woken by `@coder` (or after `swarm_wait`):
1. **Failure handling:** If `swarm_wait` returns without a coder report, `swarm{action:"status"}` shows error/quota exhaustion, or `@coder` reports a blocker → tell the user and ask how to proceed. **Never silently edit repo files as Leader.**
2. **Fresh-Context Review (`conductor-reviewer`):**
   - Invoke `conductor-reviewer` (`Model: "inherit"`, fresh context; if the subagent type is not registered, invoke `self` instructing it to read `~/.gemini/config/plugins/swarm-conductor/agents/conductor-reviewer.md`) with:
     - The **exact original user request**
     - `<workspace>/.conductor/plan.md`
     - Exact absolute path to `code-review/SKILL.md` from your `<skills>` list
     - Previous round findings (on Round 2+)
   - Reviewer audits `git status --short`, `git diff`, untracked files, callers, and raw gate exit codes independently of Leader's Phase 1 context, returning ranked findings + Falsification Log + evidence-backed AC table.
   - If Reviewer exposes duplication, drift from the user's request, or unnecessary layers in `.conductor/plan.md` itself, update `.conductor/plan.md` first and request a deletion-first fix from `@coder`. Update `.conductor/progress.md` after each round.
3. **Oscillation guard:** If the same finding recurs in **2 consecutive rounds**, or after **3 rounds total**, stop and escalate to the user.
4. **Verdict:**
   - **Request changes:** Never edit yourself. Post:
     `@coder Review round <N> — Request changes:\n1. [Severity] <path:line> <issue>. Fix (deletion-first): <minimal fix>.\nRe-run gates and report to @coordinator.`
     Then call `swarm_wait{since:<last_seq>}`.
   - **Approve:** Verify Reviewer's report includes zero `Critical`/`High`/`Medium` findings, raw gate exit codes (`0`), Falsification Log, and all ACs backed by evidence. If `share`/`branch` workers were used, instruct them to commit, merge into main working copy, verify gates on the merged tree, and `kill` only those temporary workers. Proceed to Phase 4.

## Phase 4 — Final Report & Cleanup
1. Set `"active": false` in `<workspace>/.conductor/config.json` and mark the task done in `<workspace>/.conductor/progress.md`.
2. Leave the main `coder` worker `waiting` (0 token cost) for follow-ups.
3. Report concisely to the user:
   - What changed (with clickable file links)
   - Verification gates & raw exit codes
   - Review rounds completed and what Critic / Reviewer caught
   - Acceptance Criteria status (checked one by one with evidence)
   - Remaining device/live checks, if any
   - **Optional Learn Gate (only if applicable):** If Critic, Reviewer, or verified implementation friction surfaced a genuinely reusable repo-specific convention/trap (discard one-off task noise), draft a 1–2 line generalized rule and ask the user whether to: (a) append it to repo `AGENTS.md`/`CLAUDE.md` (only after `"active": false` and explicit user confirmation), (b) save it cross-repo via `/learn`, or (c) skip. Never edit instruction files without approval.
