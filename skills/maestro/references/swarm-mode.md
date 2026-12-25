# Antigravity Multi-Model Swarm Mode (Mode C)

Load this reference **only** when running `/maestro` inside **Antigravity** with `swarm` tools available. Other platforms (Claude Code, Codex, Cursor, Windsurf, ChatGPT) and standalone skills (`/grill-and-plan`, `/code-review`) must skip this file completely.

> **Tool Authorization:** Activating `/maestro` explicitly authorizes calling `swarm` (`models`, `model`, `title`, `add`, `status`, `kill`) and board tools (`post_message`, `read_board`, `swarm_wait`).

## 1. Dynamic Model Discovery & Pinning (Phase 0)
1. Run in parallel:
   - `swarm{action:"models", all:true}` — always inspect live models from the current environment; never guess or hardcode model IDs.
   - Read `~/.gemini/config/maestro-models.json` if present.
   - Check `<workspace>/.maestro/progress.md` for unfinished work to resume.
2. **Resolver Trigger:** Read [model-resolver.md](./model-resolver.md) whenever:
   - `~/.gemini/config/maestro-models.json` is missing or lacks valid `"leader"` / `"coder"` (first run on a new machine), OR
   - Either cached model is no longer listed in `swarm{action:"models", all:true}` or has `quota_remaining == 0` (not covered by AI credits), OR
   - `leader` and `coder` are identical (case-insensitive), OR
   - `swarm{action:"models", all:true}` reveals new models missing from `"seenModels"`, OR
   - The user explicitly asks to change models.
   Never silently substitute an unavailable cached model — ask the user to pick from the live list (Leader ≠ Coder). Never ask to pick a model for Explorer (Explorer uses `inherit`).
3. If `coordinator` is not on `<LEADER_MODEL>`, switch via `swarm{action:"model", name:"coordinator", model:"<LEADER_MODEL>"}`.

## 2. Optional GitNexus Code-Graph Acceleration (Code Projects Only)
- If GitNexus MCP tools (`query`, `context`, `impact`, `trace`, `detect_changes`) are already available: use them directly during scouting, impact analysis, and review.
- Otherwise, if `gitnexus !== "skip"` in `~/.gemini/config/maestro-models.json`, the task is a **code task**, and the user did **not** invoke `"auto"` / `"làm luôn"` / `"chạy một mạch"`: ask **once** via `ask_question`:
  - `(Recommended) Install & index GitNexus (npx -y gitnexus setup && npx -y gitnexus analyze --index-only)` → run in `<workspace>` and add `.gitnexus/` to `.git/info/exclude`.
  - `Skip this time (use direct grep/file reads)`
  - `Don't ask again (always skip GitNexus)` → preserve existing fields in `~/.gemini/config/maestro-models.json` and save `"gitnexus": "skip"`.
- Never block `/maestro` if GitNexus is skipped or fails.

## 3. Hook-Enforced Read-Only Guard & Delegation (Phase 2)
1. **Leader never edits repo files** (enforced by `PreToolUse` hook `scripts/guard.mjs`; only `.maestro/` is writable by Leader).
2. Update `<workspace>/.maestro/config.json` (preserving any other concurrent entries in `activeTasks`):
   ```json
   {
     "active": true,
     "leader": "<EXACT_LEADER_MODEL>",
     "coder": "<EXACT_CODER_MODEL>",
     "readOnly": "<REGEX_ESCAPED_LEADER_MODEL>",
     "gates": ["<cmd1>", "<cmd2>"],
     "activeTasks": {
       "<task-slug>": {
         "gates": ["<cmd1>", "<cmd2>"],
         "files": ["src/example.ts"],
         "updatedAt": "<ISO-8601>"
       }
     }
   }
   ```
   - `leader` and `coder` are matched by **exact case-insensitive trimmed string comparison** in `scripts/guard.mjs` and `scripts/verify.mjs` and **must not be identical**.
   - `activeTasks` is ref-counted by `scripts/guard.mjs` and `scripts/verify.mjs`: hooks stay active as long as `activeTasks` has ≥ 1 entry (legacy configs without `activeTasks` fall back to `active: true`).
   - `readOnly` is kept as a regex-escaped fallback pattern (escaping `. * + ? ^ $ { } ( ) | [ ] \`) for backward compatibility.
3. **First delegation (no `coder` yet):**
   - Call `swarm{action:"title", title:"<short task>"}` and `swarm{action:"add", name:"coder", model:"<CODER_MODEL>", workspace:"inherit", brief:"..."}`.
   - Use parallel slices (`coder-1`, `coder-2`, `workspace:"share"`, plan inlined in brief) **only** when 2+ modules share **zero** overlapping files (in `Mode: phase`, prefer a single `inherit` coder; if temporary `share`/`branch` workers are used, merge & `kill` them before stopping Phase 2).
   - End your turn cleanly to wait for `@coder` (**keep `"active": true`** while waiting — ending a turn to wait for `@coder` is not returning control to the user); if `add` returned a non-empty `open_board`, print it verbatim on its own line.
4. **Subsequent tasks:** Reuse a warm `waiting` coder via `post_message{text:"@coder ..."}` + `swarm_wait{since:<last_seq>}`. If the new task is in an **unrelated module** or the worker handled **≥ 3–4 consecutive tasks**, `kill` it and `add` a fresh one.

### Coder Brief Template
```text
ROLE: Execution Coder.
1. Read ~/.gemini/config/plugins/maestro/agents/maestro-coder.md and follow it as your contract.
2. Read <workspace>/.maestro/plan.md and implement ONLY what is specified.
3. Verification gates: <exact commands>
4. Extra constraints (if any): <only task-specific notes>
```

## 4. Swarm Review & Cleanup (Phases 3–4)
- **Failure handling:** If `swarm_wait` returns without a coder report, `swarm{action:"status"}` shows error/quota exhaustion, or `@coder` reports a blocker → tell the user and ask how to proceed. **Never silently edit repo files as Leader.**
- **Subagents:** Invoke `maestro-explorer` (`Model: "inherit"`, Phase 1.1), `maestro-critic` (`Model: "inherit"`, Phase 1.4), and `maestro-reviewer` (`Model: "inherit"`, Phase 3). If a subagent type is not registered, fall back to `research` (for Critic) or `self` (for Reviewer) reading the corresponding section in `skills/maestro/references/roles.md`.
- **Request changes:** Post ranked deletion-first fixes to `@coder` via `post_message` and wait via `swarm_wait{since:<last_seq>}`.
- **Cleanup (Phase 4 / Phase-Mode Stop):** After `@coder` has finished/handed back control, merge & `kill` any temporary `share`/`branch` workers, remove **only this task's `<task-slug>`** from `activeTasks` in `<workspace>/.maestro/config.json` (setting `"active": false` only when `activeTasks` becomes empty) right before returning control to the user, and leave the main `coder` worker `waiting` (0 token cost). If running in a dedicated worktree created via `worktree.mjs`, offer merge/PR and `worktree.mjs remove`.
