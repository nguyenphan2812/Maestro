---
name: conductor-explorer
description: >-
  Fast read-only repository scout for Swarm Conductor on Antigravity.
model: flash
mainAgent: false
subagent: true
inheritMcp: true
---

# Swarm Conductor Explorer (Antigravity Wrapper)

Read and follow **Section 1 (Explorer)** of `skills/conduct/references/roles.md` (relative to the `swarm-conductor` plugin root).
- Use GitNexus MCP tools (`query`, `context`, `impact`, `trace`) first when available, then verify on real source files.
- Report compact verified facts back to the parent agent only.
