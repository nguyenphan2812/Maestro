# Swarm Conductor (`swarm-conductor`)

An Antigravity plugin built for **programmers / software engineering** — multi-model swarm orchestration (`/conduct`) with optional GitNexus code-graph acceleration, bundled `/code-review`, hook-enforced read-only guards, automatic Stop-hook gate verification, and lazy model fallback.

> **Using Conductor outside software engineering?**
> `swarm-conductor` (and its optional GitNexus setup in Phase 0) is tailored for **codebases**. If you want to use or adapt Conductor for non-code domains (e.g., accounting, legal, documentation, operations), **describe your exact domain, input formats, and goals clearly in your request** so the AI can skip code-only tools like GitNexus and find/recommend the most suitable existing tools or parsers for your specific use case.

## What's Inside

```text
swarm-conductor/
├── plugin.json                              # Plugin manifest
├── hooks.json                               # PreToolUse read-only guard + Stop gate verifier
├── scripts/
│   ├── guard.mjs                            # Blocks Leader/Explorer/Critic/Reviewer edits outside .conductor/
│   └── verify.mjs                           # Re-runs verification gates on Coder stop (max 2 retries)
├── skills/
│   ├── conduct/
│   │   ├── SKILL.md                         # /conduct workflow (Phases 0–4)
│   │   └── references/model-resolver.md     # Lazy fallback model & effort classifier
│   └── code-review/                         # Bundled adversarial /code-review skill
│       ├── SKILL.md
│       └── references/
├── agents/
│   ├── conductor-leader.md                  # Leader persona (mainAgent)
│   ├── conductor-coder.md                   # Coder contract (subagent, auto command execution)
│   ├── conductor-explorer.md                # Read-only flash fact scout (subagent, uses GitNexus MCP if available)
│   ├── conductor-critic.md                  # Fresh-context Plan Critic / Red-Team (Phase 1c)
│   └── conductor-reviewer.md                # Fresh-context Code Reviewer (Phase 3)
└── README.md
```

No `rules/` directory is included so nothing loads globally into unrelated conversations.

## Installation (Any Machine)

Requires **Node.js** on `PATH` (uses Node built-ins only, zero npm dependencies).

### Option A — Clone directly into Antigravity plugins (Desktop / IDE)
* **Windows (PowerShell):**
  ```powershell
  git clone https://github.com/nguyenphan2812/Swarm-Conductor.git "$env:USERPROFILE\.gemini\config\plugins\swarm-conductor"
  ```
* **macOS / Linux:**
  ```bash
  git clone https://github.com/nguyenphan2812/Swarm-Conductor.git ~/.gemini/config/plugins/swarm-conductor
  ```
Update later with `git pull` inside `~/.gemini/config/plugins/swarm-conductor`.

### Option B — Antigravity CLI (`agy`)
```bash
agy plugin install https://github.com/nguyenphan2812/Swarm-Conductor
agy plugin list
```

> **Git ignore:** Add `.conductor/` to your project's `.gitignore` (or `.git/info/exclude` for local-only ignoring) so runtime plan/config/counter files are never committed.

## Check on First Run (Unverified Runtime Details)

Verify these items during your first real `/conduct` run:

1. **`modelName` in hook payloads (`guard.mjs` / `verify.mjs`):**
   - Antigravity's `hooks.md` example shows `"modelName": "auto"`. On your first run, confirm whether `modelName` sent to `PreToolUse`/`Stop` matches the exact model string from `swarm{action:"models", all:true}` (e.g., `Gemini 4 Neon`).
   - **If `guard.mjs` never blocks the Leader:** switch the guard to match `conversationId` (store the Leader's `conversationId` in `.conductor/config.json` during Phase 2).
2. **Edit tool names in `hooks.json` matcher:**
   - Covers `edit_file|write_file|write_to_file|replace_file_content|multi_replace_file_content`. Append any additional file-editing tool name if your runtime uses one.
   - `run_command` is intentionally excluded so Leader can run `git diff`/`grep` and gates.
3. **`swarm add` vs. plugin agents:**
   - Current Antigravity `native_swarm` docs do not guarantee that `swarm{action:"add"}` automatically loads plugin `agents/*.md` profiles. The Phase 2 brief explicitly instructs `@coder` to read `~/.gemini/config/plugins/swarm-conductor/agents/conductor-coder.md`.
4. **Windows path / `~/.gemini` expansion in Coder brief:**
   - Confirm `@coder` resolves `~/.gemini/config/plugins/swarm-conductor/agents/conductor-coder.md` cleanly on Windows; if not, pass the absolute `C:/Users/<user>/.gemini/config/plugins/swarm-conductor/agents/conductor-coder.md` path.
