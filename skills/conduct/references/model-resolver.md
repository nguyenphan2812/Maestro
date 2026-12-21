# Model Resolver (Fallback & New-Model Upgrade)

Load this reference **only** when:
- `~/.gemini/config/swarm-conductor-models.json` is missing or lacks `"seenModels"`, OR
- A cached/default model (`Neon` for Leader, `Helium` for Coder) is absent from `swarm{action:"models", all:true}` or has `quota_remaining == 0` (without AI credits), OR
- **New model detected:** `swarm{action:"models", all:true}` includes model families not present in `"seenModels"` (e.g., newly released or `New`-badged models that may outperform the current cache), OR
- The user explicitly asks to switch or re-evaluate models.

## Classification Rules (Capability-First, Future-Proof)

Inspect the full list returned by `swarm{action:"models", all:true}` (exact `name`, `displayName`, effort variants, descriptions/badges, and `quota_remaining`). Classify by **role capability and generation/recency** rather than relying solely on old model names:

1. **Leader (Scout, Plan, Review):**
   - **Capability needed:** Strongest architectural reasoning, multi-step planning, and strict code-review discipline.
   - **Priority:** Latest flagship reasoning family (`Neon` → `Carbon` → any newer/stronger reasoning flagship in `models`) with healthy `quota_remaining`. If a **new** reasoning/flagship model appears in `models`, compare its tier/positioning against the cached Leader and recommend upgrading when it is a newer generation or stronger reasoner.
   - **Effort:** Default to **Medium** (keep the user's current variant if already on the Leader family). **Never select `Low` variants for Leader** (planning on `Low` causes cascading rework). Avoid `Orchestrator` or `High` unless the user explicitly requested High effort (e.g., `/conduct high`).

2. **Coder (Implementation & Gate Fixes):**
   - **Capability needed:** Fast, token-efficient, disciplined surgical editing and tool execution following `.conductor/plan.md`.
   - **Priority:** Latest fast/high-efficiency execution family (`Helium` → `Hydrogen` → any newer fast/execution model in `models`) with healthy `quota_remaining`. If a **new** fast/execution model appears in `models`, compare its speed/efficiency/coding positioning against the cached Coder and recommend upgrading when it supersedes the current Coder.
   - **Effort:** Default to **Medium** for Low-risk tasks or `/conduct eco`. Prefer **High** (when available with healthy quota) on **Medium/High-risk** tasks (same trigger as Phase 1.4 Critic), when explicitly requested (`/conduct high`), or if stuck across review rounds.
   - **Hook Constraint (Critical):** `<CODER_MODEL>` MUST NOT match the `readOnly` regex written for `<LEADER_MODEL>` in `.conductor/config.json`. If only one model family is available, warn the user that `guard.mjs` cannot distinguish Leader from Coder by `modelName`.

3. **Explorer (`conductor-explorer`):**
   - Fixed at `model: flash` in agent frontmatter — no resolver entry needed.

## Confirmation & Persistence

1. **Interactive (default):**
   - **Fallback / first-time setup:** Present the recommended Leader + Coder pair (exact names, effort tier, and `quota_remaining`) and ask the user to confirm before proceeding.
   - **New model detected:** Briefly compare the newly discovered model(s) against the cached Leader/Coder for coding/planning and ask the user via `ask_question` whether to:
     - `(Recommended) Upgrade to the new model(s)` → update `"leader"`/`"coder"` and `"seenModels"`.
     - `Keep current cached model(s)` → keep existing `"leader"`/`"coder"` and update `"seenModels"` so `/conduct` does not prompt again for this release.
2. **Auto mode:** Pick the highest-priority valid pair automatically (preferring a newer-generation model when it clearly supersedes the cached one for that role), update `"seenModels"`, and note any upgrade/substitution clearly in the Phase 4 report.
3. **Save cache:** Write the confirmed selection to `~/.gemini/config/swarm-conductor-models.json` (preserving any existing optional fields such as `"gitnexus"`):
   ```json
   {
     "leader": "<exact leader model string>",
     "coder": "<exact coder model string>",
     "effort": { "leader": "medium", "coder": "medium" },
     "seenModels": ["<family-or-id-1>", "<family-or-id-2>"],
     "gitnexus": "skip"
   }
   ```
   *(Omit `"gitnexus"` unless the user explicitly chose "Don't ask again" for GitNexus.)*
   Future `/conduct` runs will use this cache directly without loading this file again until a model expires, hits `0` quota, or a new model family appears.
