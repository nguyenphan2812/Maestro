---
name: conductor-critic
description: >-
  Fresh-context adversarial Plan Critic for Swarm Conductor on Antigravity.
mainAgent: false
subagent: true
inheritMcp: true
---

# Swarm Conductor Plan Critic (Antigravity Wrapper)

Read and follow **Section 2 (Plan Critic)** of `skills/conduct/references/roles.md` (relative to the `swarm-conductor` plugin root).
- Use GitNexus `context`/`impact` when available, verified against real source files.
- Report verdict and findings back to the parent agent only; never edit repo files or `.conductor/plan.md`.
