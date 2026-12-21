# Quickstart Guide

Get **Maestro** running in under 60 seconds.

> **Install unit:** Always install the **entire `skills/` directory** as a unit (single-skill installation is not supported). Bundled helper scripts (`skills/maestro/scripts/`) and templates (`skills/maestro/templates/`) travel inside `skills/` automatically.

---

## 1. Antigravity (App, CLI, IDE) — Full Swarm + Hooks Mode

**Via CLI:**
```bash
agy plugin install https://github.com/nguyenphan2812/Maestro
agy plugin list
```

**Or via Git Clone:**
- **Windows (PowerShell):**
  ```powershell
  git clone https://github.com/nguyenphan2812/Maestro.git "$env:USERPROFILE\.gemini\config\plugins\maestro"
  ```
- **macOS / Linux:**
  ```bash
  git clone https://github.com/nguyenphan2812/Maestro.git ~/.gemini/config/plugins/maestro
  ```

---

## 2. Claude Code — Subagent Mode

```bash
git clone https://github.com/nguyenphan2812/Maestro.git /tmp/maestro
mkdir -p ~/.claude/skills
cp -R /tmp/maestro/skills/* ~/.claude/skills/
```
See [adapters/claude-code/README.md](./adapters/claude-code/README.md) for project-scoped installation.

---

## 3. OpenAI Codex / OpenCode / AgentSkills CLI

```bash
npx skills add https://github.com/nguyenphan2812/Maestro
```
Or copy `skills/*` into `~/.codex/skills/` (or `.agents/skills/`). Metadata is provided in [adapters/codex/openai.yaml](./adapters/codex/openai.yaml).

---

## 4. Cursor / Windsurf — Single-Agent Mode

1. Copy `skills/` into your workspace (e.g., `.agents/skills/`).
2. Copy [adapters/cursor/maestro.mdc](./adapters/cursor/maestro.mdc) into `.cursor/rules/maestro.mdc`.

---

## Recommended First Prompts

- **Full pipeline:** `/maestro Add status filtering to the Orders table following repo conventions`
- **Design & plan only (no code edits):** `/grill-and-plan Refactor the authentication token refresh flow`
- **Review current diff before PR:** `/code-review`
- **Unattended fast mode:** `/maestro auto Fix the failing unit tests in src/billing`

> **Git Hygiene:** Add `.maestro/` to `.git/info/exclude` (or `.gitignore`) so runtime planning files are never committed:
> ```bash
> echo ".maestro/" >> .git/info/exclude
> ```
