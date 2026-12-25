# User Guide

## 1. Choosing the Right Skill

| When You Want To... | Invoke | Edits Source Files? |
| :--- | :--- | :---: |
| Clarify requirements, map callers, and lock a lean plan before coding | `/grill-and-plan` | Never |
| Audit an existing diff/PR for real bugs, blast radius, and bloat | `/code-review` | Never |
| Run the full lifecycle (Scout → Grill/Plan → Critic → Implement → Gates → Review) | `/maestro` | Phase 2 only |

---

## 2. Command Modifiers (for `/maestro` and `/grill-and-plan`)

- **`auto` / `skip grill`:** Skip interactive Grill questions and the Plan approval pause when your specification is already unambiguous.
- **`high` (Antigravity Mode C):** Request High thinking effort across Leader and Coder for complex architecture or deep debugging.
- **`eco` (Antigravity Mode C):** Force Medium thinking effort everywhere to conserve quota on routine work.

---

## 3. Core Engineering Guarantees

1. **Grill-First, Never Guess:** The agent reads real files and callers first, then asks **one question at a time** with a `(Recommended)` option only for genuine open design branches.
2. **The 4-Question Collapse Test:** Every proposed file, helper, wrapper, hook, or mapper must prove domain transformation, active reuse, established repo tier, or SDK/reference isolation — otherwise it is collapsed/inlined.
3. **Component API Discipline:** Leaf display components, containers (`children`), and interactive controls stay strictly separated; visuals sync via design tokens rather than bloated multi-mode components.
4. **Fresh-Context Plan Critic & Code Reviewer:** On subagent/swarm platforms, planning and review critiques run in fresh contexts to eliminate confirmation bias. On single-agent platforms, structured adversarial rubrics enforce the same standard.
5. **Raw Verification Evidence:** No gate is reported as passing without running the exact command and recording its raw exit code (`0`).

---

## 4. State, Context Recovery & Multitasking (`.maestro/`)

During `/maestro`, runtime artifacts live in `<workspace>/.maestro/` (or `<workspace>/.maestro/tasks/<slug>/` when running concurrent tasks in a shared workspace):
- `plan.md` — The approved, collapse-tested specification.
- `progress.md` — Compact ≤ 30-line checkpoint (locked Grill decisions, phase, review rounds, next step) so you can safely run `/compact` or resume in a new session.
- `config.json` — Active hook state for Antigravity `guard.mjs` and `verify.mjs`, supporting ref-counted `activeTasks` so concurrent sessions never disable each other's hooks prematurely.

**Running 2+ `/maestro` tasks at the same time:**
- If another task is already active in the same workspace, Phase 0 prompts you to either **(Recommended) isolate the new task in a dedicated `git worktree`** via `skills/maestro/scripts/worktree.mjs` (100% isolated state, hooks, and `git diff`) or **share the workspace using `.maestro/tasks/<slug>/`** with file-claim overlap checks in `diff_audit.mjs --task <slug>`.

Standard templates are bundled inside [skills/maestro/templates/](./skills/maestro/templates/), and a full worked example is in [assets/examples/grill-plan-review.example.md](./assets/examples/grill-plan-review.example.md).
