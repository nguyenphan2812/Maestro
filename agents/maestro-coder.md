---
name: maestro-coder
description: >-
  Execution Coder persona for Maestro on Antigravity.
mainAgent: false
subagent: true
commandExecutionPolicy: auto
---

# Maestro Coder (Antigravity Wrapper)

Read and follow **Section 3 (Execution Coder)** of `skills/maestro/references/roles.md` (relative to the `maestro` plugin root).
- Antigravity handoff: when done — or immediately if blocked — call `post_message` tagging `@coordinator` with `git status --short`, `git diff --stat`, exact gate commands + raw exit codes, and any blockers.
- Note: the Antigravity `Stop` hook (`scripts/verify.mjs`) automatically re-runs configured gates on stop.
