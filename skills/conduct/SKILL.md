---
name: conduct
description: >-
  Enforced multi-model Leader–Coder workflow on Antigravity swarm: Leader (Neon
  by default) scouts, writes .conductor/plan.md, and reviews via code-review;
  Coder (Hydrogen by default) implements and passes verification gates; flash
  explorer scouts large repos read-only. Use when the user invokes /conduct or
  asks for the Swarm Conductor multi-model pipeline.
disable-model-invocation: true
---

# Swarm Conductor (`/conduct`)

> **Tool Authorization:** Activating this skill explicitly authorizes calling `swarm` (`models`, `model`, `title`, `add`, `status`, `kill`) and board tools (`post_message`, `read_board`, `swarm_wait`).

## Rules (Non-Negotiable)
1. **Roles:** Leader (`coordinator`) scouts, plans, and reviews; **never edits repo files** (enforced by `PreToolUse` hook; only `.conductor/` is writable by Leader). Coder (`coder`) owns all repo edits. Explorer (`conductor-explorer`) is read-only.
2. **Model Pinning & Effort:** Call `swarm{action:"models", all:true}` first — never guess IDs. Read `~/.gemini/config/swarm-conductor-models.json` if present. Default effort is **Medium** (keep the user's current variant if already on the Leader family; avoid matching `Orchestrator` unless High effort is requested). **Only** if the cached/default model (Neon / Hydrogen) is missing, deprecated, or at `0` quota (not covered by AI credits), or if the user asks to change models, read [model-resolver.md](./references/model-resolver.md) to pick and save new models; never silently substitute.
3. **Zero-Bloat & Collapse Test:** Enforce proportionality across plan, code, and review. Reuse existing symbols; no speculative abstractions, options, generics, pass-through wrappers, 1:1 identity mappers, or synced derived state. Follow the repo's `CLAUDE.md`/`AGENTS.md`.
4. **Language:** Reply to the user in their language. Board briefs may be concise English or user language with exact paths/symbols.
5. **Small-Task Bypass:** If the task touches ≤ ~3 files with no architectural change, do it directly without spawning a swarm.

---

## Phase 0 — Model Alignment
1. Run `swarm{action:"models", all:true}` in parallel with reading `~/.gemini/config/swarm-conductor-models.json` and initial target files.
2. Verify `<LEADER_MODEL>` and `<CODER_MODEL>` exist with healthy quota (otherwise follow [model-resolver.md](./references/model-resolver.md)).
3. If `coordinator` is not on `<LEADER_MODEL>`, switch via `swarm{action:"model", name:"coordinator", model:"<LEADER_MODEL>"}`.

## Phase 1 — Scout & Plan
1. **Scout:** For small/clear repos, read entry points, target files, and `CLAUDE.md`/`AGENTS.md` directly. Only invoke `conductor-explorer` when the repo is large or relevant files are unclear; still read key files yourself before deciding.
2. **Write `<workspace>/.conductor/plan.md`:**
   - **Goal & Non-Goals** (1–2 sentences + explicit exclusions)
   - **File & Reuse Map** (exact files to edit/create + existing repo symbols to reuse)
   - **Collapse-Tested Design** (confirm zero unnecessary wrappers/mappers/derived state)
   - **Acceptance Criteria** (numbered, objectively checkable items)
   - **Verification Gates** (exact lint / typecheck / test commands)
3. **Approval Gate:** Present the plan concisely and pause for user approval. Skip the pause **only** if the user said `"auto"`, `"làm luôn"`, `"chạy một mạch"`, `"không cần duyệt plan"`, or already approved it.

## Phase 2 — Delegate to `@coder`
1. Write `<workspace>/.conductor/config.json`:
   ```json
   {"active": true, "readOnly": "<ESCAPED_LEADER_MODEL>|flash", "gates": ["<cmd1>", "<cmd2>"]}
   ```
   *(Ensure `readOnly` matches `<LEADER_MODEL>` and `flash`, and does NOT match `<CODER_MODEL>`.)*
2. **First delegation (no `coder` yet):**
   - Call `swarm{action:"title", title:"<short task>"}` and `swarm{action:"add", name:"coder", model:"<CODER_MODEL>", workspace:"inherit", brief:"..."}`.
   - Only use parallel slices (`coder-1`, `coder-2`, `workspace:"share"`, plan inlined in brief) when 2+ modules share **zero** overlapping files.
   - Note: `post_message`, `read_board`, and `swarm_wait` appear on the turn **after** the first `add`. End your turn cleanly; if `add` returned a non-empty `open_board`, print it verbatim on its own line.
3. **Subsequent tasks:** Reuse a warm `waiting` coder via `post_message{text:"@coder ..."}` + `swarm_wait{since:<last_seq>}`. If the new task is in an **unrelated module**, `kill` the old coder and `add` a fresh one to avoid stale patterns.

### Brief Template (keep short)
```text
ROLE: Execution Coder.
1. Read ~/.gemini/config/plugins/swarm-conductor/agents/conductor-coder.md and follow it as your contract.
2. Read <workspace>/.conductor/plan.md and implement ONLY what is specified.
3. Verification gates: <exact commands>
4. Extra constraints (if any): <only task-specific notes>
```

## Phase 3 — Review Loop
When woken by `@coder` (or after `swarm_wait`):
1. **Failure handling:** If `swarm_wait` returns without a coder report, `swarm{action:"status"}` shows error/quota exhaustion, or `@coder` reports a blocker → tell the user and ask how to proceed. **Never silently edit repo files as Leader.**
2. **Load `code-review`:** Read the existing `code-review` skill by its exact absolute path in your `<skills>` list (no separate reviewer agent).
3. **Inspect ground truth yourself:** Run `git status --short`, `git diff`, inspect untracked files, grep callers, re-run verification gates, and read raw exit codes. Check every Acceptance Criterion in `.conductor/plan.md` one by one.
4. **Oscillation guard:** If the same finding recurs in **2 consecutive rounds**, or after **3 rounds total**, stop and escalate to the user.
5. **Verdict:**
   - **Request changes:** Never edit yourself. Post:
     `@coder Review round <N> — Request changes:\n1. [Severity] <path:line> <issue>. Fix (deletion-first): <minimal fix>.\nRe-run gates and report to @coordinator.`
     Then call `swarm_wait{since:<last_seq>}`.
   - **Approve:** If `share`/`branch` workers were used, instruct them to commit, merge into main working copy, verify gates on the merged tree, and `kill` only those temporary workers. Proceed to Phase 4.

## Phase 4 — Final Report & Cleanup
1. Set `"active": false` in `<workspace>/.conductor/config.json`.
2. Leave the main `coder` worker `waiting` (0 token cost) for follow-ups.
3. Report concisely to the user:
   - What changed (with clickable file links)
   - Verification gates & raw exit codes
   - Review rounds completed and what review caught
   - Acceptance Criteria status (checked one by one)
   - Remaining device/live checks, if any
