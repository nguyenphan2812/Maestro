# Plan Critic Verdict

- **Verdict:** `Ready` | `Revise plan`

## Blocking Risks / Plan Flaws (Max 5, Ranked by Impact)
1. **[High] Scope & Blast Radius — `path/to/file.ts:42`:** <Concrete scenario & impact>. **Minimal plan fix:** <Exact deletion-first adjustment>.

## Falsification Log (Verified Safe)
- Checked `<symbol/caller>` at `path/to/caller.ts:18` → safe because `<concrete mechanism>`.
- Checked `<trust boundary / state>` at `path/to/handler.ts:55` → safe because `<concrete mechanism>`.

## Reusable Repo Rule (Optional, Max 1 Line)
- <Omit for one-off flaws; include only if a recurring repo convention is missing from `AGENTS.md`/`CLAUDE.md`.>
