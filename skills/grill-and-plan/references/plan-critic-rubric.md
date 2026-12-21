# Plan Critic Rubric (Fresh-Context / Adversarial Self-Audit)

Use this rubric to challenge a draft plan **before any code is written**. Treat the **original user request** and **actual repository files** as primary truth — never critique from the plan text alone.

## Priority Review Lenses (Ordered by Real-World Cost)
1. **Problem Fit (#1 — Highest Priority):** Does the plan solve the user's *actual* request, or did it drift, miss a core requirement, or pick a harder design when a simpler one solves 100% of the problem?
2. **Scope & Blast Radius (#5 — Highest Priority):** Will editing shared symbols, types, components, or schemas break existing callers? Is a breaking change or data migration missing? Is unrelated refactor mixed in?
3. **Security & Abuse (Attacker Lens):** Where are the trust boundaries? Can untrusted input bypass validation, cause AuthZ/IDOR, injection, secret/PII leak, or race-condition abuse? *(Skip if purely internal UI with zero trust boundary.)*
4. **Failure Modes & Operations (Pre-Mortem, #8):** *"Assume this ships and pages on-call at 2 AM — why?"* Check network retries/idempotency, stale/incompatible cached or DB data, partial failures, rollback safety, and debuggable error/log context.
5. **Simplicity, Consistency & Boundaries (#3, #4, #10):** Does the plan reinvent existing repo utilities/patterns, fail the Collapse Test, violate Component API discipline, blur UI/business/data boundaries, or add an unnecessary dependency?
6. **UX States & Testability (#6, #9):** For UI work, are `loading`, `empty`, `error`, and `disabled` states + basic a11y + strict types covered? Do Acceptance Criteria test the riskiest paths with behavior-focused assertions?

## Anti-Noise & Grounding Rules (Non-Negotiable)
- **Zero textbook padding:** Every critique MUST cite a concrete `path:line` or exact plan section AND a concrete failure, abuse, or bloat scenario. Never write generic advice like *"consider adding rate limiting"* or *"add try/catch"*.
- **Deletion-first fixes:** Prefer removing or collapsing a layer over bolting on extra guards or abstractions.
- **Read-only:** Never edit repository files during critique.

## Output Contract (Concise, Ranked)
- **Verdict:** `Ready` | `Revise plan`
- **Blocking Risks / Plan Flaws (max 5, ranked by impact):**
  - `[Severity] <Category> — <plan section / path:line>: <concrete scenario & impact>. Minimal plan fix: <exact adjustment>.`
- **Falsification Log (2–3 checks verified safe):** Brief `checked X at path:line → safe because Y`.
- **Reusable Repo Rule (optional, max 1 line):** Only if you uncovered a recurring repo-specific convention or trap missing from `AGENTS.md`/`CLAUDE.md`.
