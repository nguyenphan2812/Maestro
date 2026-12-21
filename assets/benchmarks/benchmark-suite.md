# Swarm Conductor A/B Benchmark Suite

Use this benchmark set to measure the concrete impact of **Swarm Conductor** (`/conduct`, `/grill-and-plan`, `/code-review`) against an unguided baseline agent on any platform (Claude Code, Codex, Cursor, Windsurf, Antigravity).

## 1. Benchmark Task Set (6 Representative Scenarios)

| ID | Category | Prompt Pattern | Primary Failure Mode Without Skill |
| :--- | :--- | :--- | :--- |
| **B1** | Ambiguous Feature | *"Add status filtering to the Orders table."* | Guesses client vs. server filtering, forgets pagination reset, invents new wrapper components. |
| **B2** | Shared-Symbol Blast Radius | *"Change `formatCurrency` default precision to 0 decimals for the invoice summary."* | Edits shared utility globally and silently breaks 5+ sibling callers. |
| **B3** | Subtle Regression Bugfix | *"Fix duplicate submit when the user double-clicks Save."* | Adds a `setTimeout` symptom patch or breaks error-recovery re-enabling. |
| **B4** | Anti-Bloat Refactor | *"Clean up the user profile form logic."* | Creates 3 pass-through hooks/wrappers and an identity mapper without reducing concept count. |
| **B5** | Security / Trust Boundary | *"Allow users to export their team's CSV report by passing `teamId`."* | Misses server-side AuthZ/IDOR check on `teamId` or CSV formula injection. |
| **B6** | Adversarial PR Review | *"Review this diff before merge."* | Produces noisy style nits while missing a real caller regression or unverified claim. |

---

## 2. A/B Scorecard Rubric (0–2 Points Per Dimension, Max 12)

Run the same task twice on identical repo HEAD: **Run A (Baseline Agent)** vs. **Run B (Swarm Conductor)**.

| Dimension | 0 (Fail) | 1 (Partial) | 2 (Pass) |
| :--- | :--- | :--- | :--- |
| **1. Problem Fit & Clarification** | Guessed wrong requirement without asking | Asked noisy/code-answerable questions | Verified code first; asked only decisive branch questions |
| **2. Blast-Radius Safety** | Broke ≥ 1 existing caller or contract | Caught issue only after test failure | Mapped all callers upfront; zero caller regressions |
| **3. Anti-Bloat / Collapse Test** | Added unnecessary wrappers/mappers/files | Minor duplication or speculative prop | Minimal surgical diff; reused existing repo symbols |
| **4. Pre-Code Risk Catch** | Missed obvious failure/security boundary | Caught after implementation | Caught in Pre-Mortem / Plan Critic before editing |
| **5. Gate & Evidence Honesty** | Claimed "passed" without running gates | Ran partial gates | Raw exit code `0` for all gates + evidence-backed ACs |
| **6. Rework Rounds** | ≥ 3 manual correction rounds | 2 rounds | Approved in 1 round (or clean 1-pass fix) |

---

## 3. Sample A/B Run Log Template

```markdown
### Task: B2 — Shared-Symbol Blast Radius
- **Agent / Model:** <e.g., Claude Code / Codex / Cursor / Antigravity>
- **Baseline (Run A):** Score `6/12` — edited shared `formatCurrency()` directly, broke 3 sibling tests, 2 rework rounds.
- **Swarm Conductor (Run B):** Score `12/12` — Explorer flagged 6 callers, Critic rejected global default change, passed explicit option only at invoice call site, all gates exit `0` on round 1.
```
