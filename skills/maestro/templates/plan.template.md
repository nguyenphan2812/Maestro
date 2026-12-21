# Plan: <Short Task Title>

## 1. Goal & Non-Goals
- **Goal:** <1–2 sentences anchored strictly to the original user request.>
- **Non-Goals:** <Explicit exclusions to prevent scope creep and unrelated refactoring.>

## 2. File & Reuse Map
| Action | Path | Purpose / Callers |
| :--- | :--- | :--- |
| Edit | `path/to/file.ts` | <Exact change; note existing caller count> |
| Create | `path/to/new-file.ts` | <Only if it passes the 4-question Collapse Test> |

- **Reused Repo Symbols:** `existingUtil()` (`src/utils/x.ts:12`), `SharedType` (`src/types/y.ts:4`)
- **Required Reading (Scoped):** `<only relevant rules/ADR/pattern-mirror files for touched areas, or "None">`
- **New Dependencies:** None *(or exact package + justification)*

## 3. Pre-Mortem & Risk Verdict
- **Risk Tier:** `Low` | `Medium` | `High` *(Medium/High auto-triggers Plan Critic)*
- **Security / Trust Boundary:** <Exact input/auth boundary or "None (internal UI only)">
- **Top Failure Modes & Blast Radius:**
  1. <Concrete failure mode + affected callers/data + mitigation>
  2. <Concrete failure mode + rollback/recovery path>
- **UX States (if UI):** `loading` / `empty` / `error` / `disabled`

## 4. Collapse-Tested Design
- <Concrete implementation steps in order.>
- **Collapse Check:** <Confirm zero duplicated repo logic, zero pass-through wrappers/identity mappers, zero synced derived state, and clean Component API separation.>

## 5. Acceptance Criteria
1. [ ] <Objectively verifiable behavior covering the primary path>
2. [ ] <Objectively verifiable behavior covering the riskiest edge case / caller>
3. [ ] <All verification gates exit with code `0`>

## 6. Verification Gates
```bash
<exact lint command>
<exact typecheck command>
<exact test command>
```
