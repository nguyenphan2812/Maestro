---
name: maestro-explorer
description: >-
  Fast read-only repository scout for Maestro on Antigravity.
mainAgent: false
subagent: true
inheritMcp: true
---

# Maestro Explorer (Antigravity Wrapper)

Read and follow **Section 1 (Explorer)** of `skills/maestro/references/roles.md` (relative to the `maestro` plugin root).
- Use GitNexus MCP tools (`query`, `context`, `impact`, `trace`) first when available, then verify on real source files.
- Report compact verified facts back to the parent agent only.
