# Swarm Conductor (`swarm-conductor`)

A **generic, capability-driven software engineering skill suite** designed to work across any AI coding agent.

**Install unit:** Always install the **entire `skills/` directory** as a unit (single-skill installation is not supported). Once installed, you can invoke any of the 3 skills independently:

| Skill | Purpose | Edits Source Files? |
| :--- | :--- | :---: |
| **`/conduct`** | Full engineering pipeline: Scout → Grill & Plan → Risk-Tiered Critic → Surgical Implementation → Raw Verification Gates → Adversarial Code Review | Phase 2 only |
| **`/grill-and-plan`** | Read-only codebase scout, one-at-a-time design interview, Collapse-Tested plan, Pre-Mortem, and Plan Critic | Never |
| **`/code-review`** | High-precision adversarial diff review with 3-step self-disproof, 4-question Collapse Test, anti-bloat rules, and raw gate verification | Never |

---

## Capability-Driven Execution

Instead of hardcoding platform assumptions in the core skills, `/conduct` adapts to whatever capabilities your runtime provides:

| Capability | Behavior When Present | Fallback When Absent |
| :--- | :--- | :--- |
| **Multi-model swarm board** | Loads `skills/conduct/references/swarm-mode.md` (model pinning, board delegation, hooks) | Skips `swarm-mode.md` completely |
| **Subagent spawning** | Spawns fresh-context Explorer, Plan Critic, and Adversarial Reviewer from `skills/conduct/references/roles.md` | Explicit role switching in the main thread using the same `roles.md` contracts |
| **Filesystem + Shell** | Uses `.conductor/` state + `<CONDUCT_SKILL_DIR>/scripts/diff_audit.mjs` & `gate_runner.mjs` (`--cwd <workspace>`) | Inline Plan, Critic, diffs, and Review marked `Read code only (no shell available)` |
| **Lifecycle hooks** | Best-effort `PreToolUse` check for direct file-edit tools (`scripts/guard.mjs`, see Known Limitations) and `Stop` gate re-runs (`scripts/verify.mjs`) | Enforced via phase checklist + CLI scripts |

---

## Repository Structure

```text
swarm-conductor/
├── .claude-plugin/plugin.json         # Claude Code / Agensi plugin manifest
├── plugin.json                        # Antigravity plugin manifest
├── hooks.json                         # Antigravity PreToolUse guard + Stop gate verifier
├── scripts/
│   ├── guard.mjs                      # Antigravity PreToolUse guard for direct file-edit tools (best-effort)
│   └── verify.mjs                     # Antigravity Stop gate verifier (max 2 retries)
├── agents/                            # Thin Antigravity wrappers pointing to skills/conduct/references/roles.md
├── skills/                            # Install unit (self-contained, zero external deps)
│   ├── conduct/
│   │   ├── SKILL.md                   # Capability-driven orchestration core
│   │   ├── references/
│   │   │   ├── roles.md               # Single source of truth for neutral role contracts
│   │   │   ├── swarm-mode.md          # Antigravity-only swarm workflow
│   │   │   └── model-resolver.md      # Antigravity-only model fallback & upgrade
│   │   ├── scripts/
│   │   │   ├── diff_audit.mjs         # Universal CLI: advisory Scope Drift & AI Code Tells report (always exits 0)
│   │   │   └── gate_runner.mjs        # Universal CLI: Verification gate runner (raw exit codes)
│   │   └── templates/                 # plan, progress, critic-report, review-report, final-report
│   ├── grill-and-plan/                # Standalone Scout → Grill → Plan → Critic skill
│   └── code-review/                   # Standalone adversarial review & anti-bloat catalog
├── assets/
│   ├── examples/                      # Worked end-to-end walkthrough
│   └── benchmarks/                    # 6-task A/B benchmark suite & 12-point scorecard
├── adapters/                          # Setup guides/metadata for Claude Code, Codex, and Cursor
├── tests/
│   ├── hooks.test.mjs                 # Unit tests for guard.mjs & verify.mjs (mock JSON payloads)
│   └── scripts.test.mjs               # Unit tests for diff_audit.mjs & gate_runner.mjs
├── QUICKSTART.md
├── USER_GUIDE.md
└── LICENSE
```

---

## Quick Install

See [QUICKSTART.md](./QUICKSTART.md) for full instructions. Always install the **entire `skills/` directory** so sibling skills, bundled scripts (`skills/conduct/scripts/`), and templates (`skills/conduct/templates/`) stay together.

> **Claude Code note:** Installing the repository root as a Claude Code plugin is **not yet supported/verified** — install by copying `skills/*` per [adapters/claude-code/README.md](./adapters/claude-code/README.md).

## Cross-Platform Handoff (`/conduct plan | implement | review`)

By default, `/conduct <task>` runs the full pipeline (Phase 0 → 4) continuously on a single platform. If you want to split phases across two tools on the **same local repository** (for example, Plan & Review in **Claude Code** and Implementation in **Antigravity** or **Codex**), use the explicit phase commands — both tools share state automatically via `<workspace>/.conductor/` (`plan.md`, `progress.md`, `review.md`) and `git diff` with zero copy-pasting:

1. **One-time setup:** Open the same repository in both tools and ignore runtime state:
   ```bash
   echo ".conductor/" >> .git/info/exclude
   ```
2. **Run phase by phase (wait for the active window to finish before switching):**

| Step | Tool (Example) | Command | What Happens |
| :--- | :--- | :--- | :--- |
| **1. Plan** | Claude Code | `/conduct plan <task>` | Resets `progress.md` (`Plan Pending Approval`), deletes stale `review.md`, runs Phase 1 (Scout → Grill → Plan → Critic → Approval), marks `Plan Approved`, stops, and prints `/conduct implement`. |
| **2. Implement** | Antigravity | `/conduct implement` | Requires `Plan Approved` (and stops immediately if already `Approve` or `Escalated`). Implements `plan.md` (or fixes `review.md` if `Verdict: Request changes`), runs gates, sets `active: false`, stops, and prints `/conduct review`. |
| **3. Review** | Claude Code | `/conduct review` | Requires `Phase 3 (Review)`. Runs `diff_audit.mjs` + Adversarial Review and overwrites `review.md`. On `Request changes`, stops and prints `/conduct implement`; on plan flaw, revises `plan.md` and asks for re-approval first; on `Approve`, finishes Phase 4. |

- **Switching mid-flow:** You can run `/conduct implement` on any tool at any time (for example, finishing a small fix directly in Claude Code).
- **Safe resume:** Invoking `/conduct` without a phase argument while a `Mode: phase` task is unfinished will report the current state and print the next phase command instead of auto-continuing.

## Running Tests

Requires **Node.js 18+** (zero npm dependencies):

```bash
node --test tests/hooks.test.mjs tests/scripts.test.mjs
```

## Known Limitations
1. **`guard.mjs` is not an absolute sandbox:**
   - **`.conductor/config.json`:** Read-only roles are denied writes outside `.conductor/`, path-traversal paths (`.conductor/../...`), multi-path payloads with any target outside `.conductor/`, and `.conductor/stop-count`, but `.conductor/config.json` remains writable so Leader can toggle `"active": false` in Phase 4 (open issue).
   - **Shell edits bypass `guard.mjs`:** `hooks.json` matches direct file-editing tools (`edit_file|write_file|...`), not shell commands (`run_command`), because read-only roles need shell access for `git diff`, `grep`, and verification gates.
   - **Interrupted sessions may leave `"active": true`:** If Antigravity crashes, is cancelled, or `@coder` stops without waking Leader while `.conductor/config.json` has `"active": true`, `guard.mjs` will keep blocking Leader edits until you manually set `"active": false` or delete `.conductor/config.json`.
2. **`diff_audit.mjs` exit code behavior:** `diff_audit.mjs` is an **advisory** pre-scan report and always exits `0` even when Scope Drift or AI Code Tells (such as `as any`, `setTimeout`, or `TODO:`) are found, so reviewers can judge false positives. Use `gate_runner.mjs` (which exits `1` on any non-zero command) for hard pass/fail gates.
3. **Live runtime verification status (chưa verify):**
   - **Antigravity live:** `guard.mjs` and `verify.mjs` are verified only via unit tests with mock hook payloads; live Antigravity runtime hook blocking, wrapper loading of `roles.md`, and model-name matching between `swarm` and hook payloads (`payload.modelName`) are **chưa verify**.
   - **Claude Code live:** Clean `skills/` copy + external-repo CLI execution (`diff_audit.mjs`, `gate_runner.mjs`) was verified via Node/shell, but live execution inside Claude Code runtime (and installing as a Claude Code plugin) is **chưa verify**.
