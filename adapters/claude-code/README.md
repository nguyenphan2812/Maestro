# Claude Code Adapter

Swarm Conductor's 3 skills (`conduct`, `grill-and-plan`, `code-review`) run natively in **Claude Code** in **Mode B (Subagent Mode)**.

## 1. Install the Full `skills/` Directory

**Install unit:** Always copy the **entire `skills/` directory** (single-skill installation is not supported). All helper scripts (`skills/conduct/scripts/`) and templates (`skills/conduct/templates/`) travel inside `skills/conduct/` automatically.

```bash
# User-wide (all projects)
mkdir -p ~/.claude/skills
cp -R skills/* ~/.claude/skills/

# Or project-only
mkdir -p .claude/skills
cp -R skills/* .claude/skills/
```

You can now invoke any skill independently:
- `/conduct <task>` — Full pipeline (Scout → Grill/Plan → Critic → Implement → Gates → Fresh-Context Review)
- `/grill-and-plan <task>` — Read-only design interview, collapse-tested plan, and plan critic
- `/code-review` — Adversarial diff review with Collapse Test & falsification log

## 2. Optional: Fresh-Context Subagents

Claude Code supports subagent delegation out of the box. When running `/conduct` or `/grill-and-plan`, Claude Code will automatically spawn read-only subagents for:
- **Explorer** (read-only codebase fact scout)
- **Plan Critic** (fresh-context audit using `skills/grill-and-plan/references/plan-critic-rubric.md`)
- **Code Reviewer** (fresh-context audit using `skills/code-review/SKILL.md`)

## 3. Optional: Project Hygiene
Add `.conductor/` to your project's `.git/info/exclude` (or `.gitignore`) so runtime planning state is never committed:
```bash
echo ".conductor/" >> .git/info/exclude
```
