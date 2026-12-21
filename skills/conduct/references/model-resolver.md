# Model Resolver (Dynamic Discovery & Cache Management)

Load this reference **only** when running `/conduct` on a runtime that can list available models (e.g., `swarm{action:"models", all:true}`), and one of the following holds:
- `~/.gemini/config/swarm-conductor-models.json` is missing or lacks `"leader"`, `"coder"`, or `"seenModels"`, OR
- A cached `"leader"` or `"coder"` model is no longer present in `swarm{action:"models", all:true}` or has `quota_remaining == 0` (without AI credits), OR
- **New model detected:** `swarm{action:"models", all:true}` includes model IDs/families not present in `"seenModels"`, OR
- The user explicitly asks to switch or re-evaluate models.

> **Never hardcode model names or vendor priority lists.** Always derive choices exclusively from the live list returned by the runtime.

## Role Selection Rules (Capability-Based, Vendor-Neutral)

Inspect the full list returned by `swarm{action:"models", all:true}` (exact `name`, `displayName`, effort variants, descriptions/badges, and `quota_remaining`). Group options by role capability without assuming any specific vendor or model family:

1. **Leader (Scout, Grill/Plan, Critic, Adversarial Review):**
   - **Capability needed:** Strongest architectural reasoning, multi-step planning, and strict code-review discipline.
   - **Effort guidance:** Prefer Medium/Standard or higher reasoning variants with healthy `quota_remaining`. Avoid `Low` variants for Leader unless the user explicitly chooses one.

2. **Coder (Implementation & Gate Fixes):**
   - **Capability needed:** Fast, token-efficient, disciplined surgical editing and tool execution following `.conductor/plan.md`.
   - **Distinct-Model Constraint (Critical):** **Leader and Coder MUST NOT be the same model** (exact case-insensitive match). `scripts/guard.mjs` enforces role separation by matching `payload.modelName` against configured `leader` and `coder` in `.conductor/config.json` and will **deny** repository edits if `leader` and `coder` are identical.
   - If the runtime exposes only one usable model, warn the user explicitly that hook-based Leader/Coder separation cannot distinguish roles on a single model.

3. **Explorer (`conductor-explorer`):**
   - Always uses `inherit` (no `model:` override in `agents/conductor-explorer.md`). **Never prompt the user to select a separate model for Explorer.**

## Confirmation & Persistence

1. **Interactive (default):**
   - **First run on a new machine / missing or unavailable cached model:** Present the live available models (exact names, effort tiers, and `quota_remaining`), suggest suitable Leader and Coder candidates based on capability, and ask the user via `ask_question` to select **Leader** and **Coder** (enforcing Leader ≠ Coder) before proceeding.
   - **New model detected:** Briefly note the newly discovered model(s) from the environment and ask via `ask_question` whether to:
     - `Keep current cached models` → keep existing `"leader"`/`"coder"` and update `"seenModels"` so `/conduct` does not prompt again for this release.
     - `Switch Leader and/or Coder` → let the user pick from the live list (enforcing Leader ≠ Coder), then update `"leader"`, `"coder"`, and `"seenModels"`.
2. **Auto mode:** If a valid cached pair exists with healthy quota and Leader ≠ Coder, reuse it. Otherwise pick two distinct available models with healthy quota (strongest reasoning candidate for Leader, fast/coding candidate for Coder), update `"seenModels"`, and report the selected pair clearly in Phase 4.
3. **Save cache:** Write the confirmed selection to `~/.gemini/config/swarm-conductor-models.json` (preserving any existing optional fields such as `"gitnexus"`):
   ```json
   {
     "leader": "<exact leader model string>",
     "coder": "<exact coder model string>",
     "seenModels": ["<model-id-1>", "<model-id-2>"],
     "gitnexus": "skip"
   }
   ```
   *(Omit `"gitnexus"` unless the user explicitly chose "Don't ask again" for GitNexus.)*
   Future `/conduct` runs reuse this cache directly without loading this file until a cached model disappears, hits `0` quota, or new models appear.
