# Quickstart Guide

Get **Swarm Conductor** running in under 60 seconds.

> **Install unit:** Always install the **entire `skills/` directory** as a unit (single-skill installation is not supported). Bundled helper scripts (`skills/conduct/scripts/`) and templates (`skills/conduct/templates/`) travel inside `skills/` automatically.

---

## 1. Antigravity (App, CLI, IDE) — Full Swarm + Hooks Mode

**Via CLI:**
```bash
agy plugin install https://github.com/nguyenphan2812/Swarm-Conductor
agy plugin list
```

**Or via Git Clone:**
- **Windows (PowerShell):**
  ```powershell
  git clone https://github.com/nguyenphan2812/Swarm-Conductor.git "$env:USERPROFILE\.gemini\config\plugins\swarm-conductor"
  ```
- **macOS / Linux:**
  ```bash
  git clone https://github.com/nguyenphan2812/Swarm-Conductor.git ~/.gemini/config/plugins/swarm-conductor
  ```

---

## 2. Claude Code — Subagent Mode

```bash
git clone https://github.com/nguyenphan2812/Swarm-Conductor.git /tmp/swarm-conductor
mkdir -p ~/.claude/skills
cp -R /tmp/swarm-conductor/skills/* ~/.claude/skills/
```
See [adapters/claude-code/README.md](./adapters/claude-code/README.md) for project-scoped installation.

---

## 3. OpenAI Codex / OpenCode / AgentSkills CLI

```bash
npx skills add https://github.com/nguyenphan2812/Swarm-Conductor
```
Or copy `skills/*` into `~/.codex/skills/` (or `.agents/skills/`). Metadata is provided in [adapters/codex/openai.yaml](./adapters/codex/openai.yaml).

---

## 4. Cursor / Windsurf — Single-Agent Mode

1. Copy `skills/` into your workspace (e.g., `.agents/skills/`).
2. Copy [adapters/cursor/swarm-conductor.mdc](./adapters/cursor/swarm-conductor.mdc) into `.cursor/rules/swarm-conductor.mdc`.

---

## Recommended First Prompts

- **Full pipeline:** `/conduct Add status filtering to the Orders table following repo conventions`
- **Design & plan only (no code edits):** `/grill-and-plan Refactor the authentication token refresh flow`
- **Review current diff before PR:** `/code-review`
- **Unattended fast mode:** `/conduct auto Fix the failing unit tests in src/billing`

> **Git Hygiene:** Add `.conductor/` to `.git/info/exclude` (or `.gitignore`) so runtime planning files are never committed:
> ```bash
> echo ".conductor/" >> .git/info/exclude
> ```
