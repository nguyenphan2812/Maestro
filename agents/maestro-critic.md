---
name: maestro-critic
description: >-
  Fresh-context adversarial Plan Critic for Maestro on Antigravity.
mainAgent: false
subagent: true
inheritMcp: true
---

# Maestro Plan Critic (Antigravity Wrapper)

Read and follow **Section 2 (Plan Critic)** of `skills/maestro/references/roles.md` (relative to the `maestro` plugin root).
- Use GitNexus `context`/`impact` when available, verified against real source files.
- Report verdict and findings back to the parent agent only; never edit repo files or `.maestro/plan.md`.
