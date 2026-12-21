# Claude Code Adapter

Maestro's 4 skills (`maestro`, `grill-and-plan`, `code-review`, `improve-codebase`) run natively in **Claude Code** in **Mode B (Subagent Mode)**.

## 1. Install the Full `skills/` Directory

**Install unit:** Always copy the **entire `skills/` directory** (single-skill installation is not supported). All helper scripts (`skills/maestro/scripts/`) and templates (`skills/maestro/templates/`) travel inside `skills/maestro/` automatically.

```bash
# User-wide (all projects)
mkdir -p ~/.claude/skills
cp -R skills/* ~/.claude/skills/

# Or project-only
mkdir -p .claude/skills
cp -R skills/* .claude/skills/
```

You can now invoke any skill independently:
- `/maestro <task>` — Full pipeline (Scout → Grill/Plan → Critic → Implement → Gates → Fresh-Context Review)
- `/grill-and-plan <task>` — Read-only design interview, collapse-tested plan, and plan critic
- `/code-review` — Adversarial diff review with Collapse Test & falsification log
- `/improve-codebase` — Architecture deepening audit (shallow modules, deletion test, HTML report & ADR/glossary grilling)

## 2. Optional: Fresh-Context Subagents

Claude Code supports subagent delegation out of the box. When running `/maestro` or `/grill-and-plan`, Claude Code will automatically spawn read-only subagents for:
- **Explorer** (read-only codebase fact scout)
- **Plan Critic** (fresh-context audit using `skills/grill-and-plan/references/plan-critic-rubric.md`)
- **Code Reviewer** (fresh-context audit using `skills/code-review/SKILL.md`)

## 3. Optional: Project Hygiene
Add `.maestro/` to your project's `.git/info/exclude` (or `.gitignore`) so runtime planning state is never committed:
```bash
echo ".maestro/" >> .git/info/exclude
```
