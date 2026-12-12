# Lazy Model Resolver (Fallback Only)

Load this reference **only** when:
- `~/.gemini/config/swarm-conductor-models.json` is missing, OR
- A cached/default model (`Neon` for Leader, `Hydrogen` for Coder) is absent from `swarm{action:"models", all:true}` or has `quota_remaining == 0` (without AI credits), OR
- The user explicitly asks to switch or re-evaluate models.

## Classification Rules

Inspect the full list returned by `swarm{action:"models", all:true}` (exact `name`, `displayName`, effort variants, and `quota_remaining`):

1. **Leader (Scout, Plan, Review):**
   - Needs strong architectural reasoning and strict code review discipline.
   - Priority: `Neon` family → next strongest reasoning/flagship family (e.g., `Carbon` or top Pro/reasoning tier) with healthy `quota_remaining`.
   - **Effort:** Default to **Medium** (keep the user's current variant if already on the Leader family). **Never select `Low` variants for Leader** (planning on `Low` causes cascading rework). Avoid `Orchestrator` or `High` unless the user explicitly requested High effort (e.g., `/conduct high`).

2. **Coder (Implementation & Gate Fixes):**
   - Needs fast, accurate surgical editing following `.conductor/plan.md`.
   - Priority: `Hydrogen` family → next best coding/execution model with healthy `quota_remaining`.
   - **Effort:** Default to **Medium** for Low-risk tasks or `/conduct eco`. Prefer **High** (when available with healthy quota) on **Medium/High-risk** tasks (same trigger as Phase 1.4 Critic), when explicitly requested (`/conduct high`), or if stuck across review rounds.
   - **Hook Constraint (Critical):** `<CODER_MODEL>` MUST NOT match the `readOnly` regex written for `<LEADER_MODEL>` in `.conductor/config.json`. If only one model family is available, warn the user that `guard.mjs` cannot distinguish Leader from Coder by `modelName`.

3. **Explorer (`conductor-explorer`):**
   - Fixed at `model: flash` in agent frontmatter — no resolver entry needed.

## Confirmation & Persistence

1. **Interactive (default):** Present the recommended Leader + Coder pair (exact names, effort tier, and `quota_remaining`) and ask the user to confirm before proceeding.
2. **Auto mode:** Pick the highest-priority valid pair automatically and note the substitution clearly in the Phase 4 report.
3. **Save cache:** Write the confirmed selection to `~/.gemini/config/swarm-conductor-models.json` (preserving any existing optional fields such as `"graphify"`):
   ```json
   {
     "leader": "<exact leader model string>",
     "coder": "<exact coder model string>",
     "effort": { "leader": "medium", "coder": "medium" },
     "graphify": "skip"
   }
   ```
   *(Omit `"graphify"` unless the user explicitly chose "Don't ask again" for Graphify.)*
   Future `/conduct` runs will use this cache directly without loading this file again.
