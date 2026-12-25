# Adversarial Code Review — Round <N>

- **Verdict:** `Approve` | `Request changes`
- **Change-Set Inspected:** `git status --short` (`<N>` modified, `<M>` untracked)
- **Coverage:** `<reviewed>/<total>` files reviewed (`<skipped>` skipped — list file + reason if > 0)

## Material Behavior Changes *(Omit if none)*
- `<caller / workflow>`: `<before>` → `<now>` (`<path:line>`).

## Findings (Ranked by Severity)
*(Must be empty of `Critical`, `High`, and `Medium` to output `Approve`.)*

1. **[Severity] `<path:line>` — `<Short title>`**
   - **Evidence:** `Executed` | `Read code only (Traced)` | `Needs device check` | **Confidence:** `<0–100>`
   - **Scenario & Impact:** <Reachable scenario in HEAD + concrete negative consequence>
   - **Fix (Deletion-First):** <Minimal surgical fix or intermediary to collapse>

## Falsification Log (2–3 Hypotheses Verified Safe)
- Checked `<hypothesis>` at `<path:line>` → safe because `<evidence>`.
- Checked `<hypothesis>` at `<path:line>` → safe because `<evidence>`.

## Verification Gates (Raw Exit Codes)
| Command | Exit Code | Notes |
| :--- | :---: | :--- |
| `<cmd1>` | `0` | Passed |
| `<cmd2>` | `0` | Passed |

## Evidence-Backed Acceptance Criteria
| AC | Status | Evidence |
| :--- | :---: | :--- |
| AC1 | Pass | `Executed: <test>` / `Traced: path:line` |
| AC2 | Pass | `Executed: <test>` / `Traced: path:line` |
