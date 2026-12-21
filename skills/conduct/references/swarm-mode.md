# Antigravity Multi-Model Swarm Mode (Mode C)

Load this reference **only** when running inside **Antigravity** with `swarm` tools available. Other platforms (Claude Code, Codex, Cursor, Windsurf, ChatGPT) must skip this file completely.

> **Tool Authorization:** Activating `/conduct` explicitly authorizes calling `swarm` (`models`, `model`, `title`, `add`, `status`, `kill`) and board tools (`post_message`, `read_board`, `swarm_wait`).

## 1. Model Pinning, Effort & New-Model Upgrade (Phase 0)
1. Run in parallel:
   - `swarm{action:"models", all:true}` — never guess model IDs.
   - Read `~/.gemini/config/swarm-conductor-models.json` if present.
   - Check `<workspace>/.conductor/progress.md` for unfinished work to resume.
2. **Default Models & Effort:**
   - Leader: `Neon` family (`Medium` default; keep user's current variant if already on Leader family; never fall back Leader to `Low`; avoid `Orchestrator` unless High effort is requested).
   - Coder: `Helium` family (`Medium` default; prefer `High` on Medium/High-risk tasks unless `/conduct eco` is passed).
   - Modifiers: `/conduct high` → High effort; `/conduct eco` → force Medium everywhere.
3. **Resolver Trigger:** Only if a cached/default model is missing, deprecated, or at `0` quota (not covered by AI credits), if `swarm{action:"models", all:true}` reveals new model families missing from `"seenModels"`, or if the user asks to change models, read [model-resolver.md](./model-resolver.md). Never silently substitute.
4. If `coordinator` is not on `<LEADER_MODEL>`, switch via `swarm{action:"model", name:"coordinator", model:"<LEADER_MODEL>"}`.

## 2. Optional GitNexus Code-Graph Acceleration (Code Projects Only)
- If GitNexus MCP tools (`query`, `context`, `impact`, `trace`, `detect_changes`) are already available: use them directly during scouting, impact analysis, and review.
- Otherwise, if `gitnexus !== "skip"` in `~/.gemini/config/swarm-conductor-models.json`, the task is a **code task**, and the user did **not** invoke `"auto"` / `"làm luôn"` / `"chạy một mạch"`: ask **once** via `ask_question`:
  - `(Recommended) Install & index GitNexus (npx -y gitnexus setup && npx -y gitnexus analyze --index-only)` → run in `<workspace>` and add `.gitnexus/` to `.git/info/exclude`.
  - `Skip this time (use direct grep/file reads)`
  - `Don't ask again (always skip GitNexus)` → preserve existing fields in `~/.gemini/config/swarm-conductor-models.json` and save `"gitnexus": "skip"`.
- Never block `/conduct` if GitNexus is skipped or fails.

## 3. Hook-Enforced Read-Only Guard & Delegation (Phase 2)
1. **Leader never edits repo files** (enforced by `PreToolUse` hook `scripts/guard.mjs`; only `.conductor/` is writable by Leader).
2. Write `<workspace>/.conductor/config.json`:
   ```json
   {"active": true, "readOnly": "<ESCAPED_LEADER_MODEL>|flash", "gates": ["<cmd1>", "<cmd2>"]}
   ```
   *(Ensure `readOnly` matches `<LEADER_MODEL>` and `flash`, and does NOT match `<CODER_MODEL>`.)*
3. **First delegation (no `coder` yet):**
   - If Phase 1.4 Critic triggered (Medium/High risk) and the user did not pass `eco`, prefer the Coder family's **High** variant (when available with healthy quota); otherwise use `<CODER_MODEL>` (Medium).
   - Call `swarm{action:"title", title:"<short task>"}` and `swarm{action:"add", name:"coder", model:"<CODER_MODEL>", workspace:"inherit", brief:"..."}`.
   - Use parallel slices (`coder-1`, `coder-2`, `workspace:"share"`, plan inlined in brief) **only** when 2+ modules share **zero** overlapping files.
   - End your turn cleanly; if `add` returned a non-empty `open_board`, print it verbatim on its own line.
4. **Subsequent tasks:** Reuse a warm `waiting` coder via `post_message{text:"@coder ..."}` + `swarm_wait{since:<last_seq>}`. If the new task is in an **unrelated module** or the worker handled **≥ 3–4 consecutive tasks**, `kill` it and `add` a fresh one.

### Coder Brief Template
```text
ROLE: Execution Coder.
1. Read ~/.gemini/config/plugins/swarm-conductor/agents/conductor-coder.md and follow it as your contract.
2. Read <workspace>/.conductor/plan.md and implement ONLY what is specified.
3. Verification gates: <exact commands>
4. Extra constraints (if any): <only task-specific notes>
```

## 4. Swarm Review & Cleanup (Phases 3–4)
- **Failure handling:** If `swarm_wait` returns without a coder report, `swarm{action:"status"}` shows error/quota exhaustion, or `@coder` reports a blocker → tell the user and ask how to proceed. **Never silently edit repo files as Leader.**
- **Subagents:** Invoke `conductor-explorer` (Phase 1.1), `conductor-critic` (`Model: "inherit"`, Phase 1.4), and `conductor-reviewer` (`Model: "inherit"`, Phase 3). If a subagent type is not registered, fall back to `research` (for Critic) or `self` (for Reviewer) reading the corresponding section in `skills/conduct/references/roles.md`.
- **Request changes:** Post ranked deletion-first fixes to `@coder` via `post_message` and wait via `swarm_wait{since:<last_seq>}`.
- **Cleanup (Phase 4):** Set `"active": false` in `<workspace>/.conductor/config.json`, merge & `kill` any temporary `share`/`branch` workers, and leave the main `coder` worker `waiting` (0 token cost).
