# Grill Protocol, Collapse Test & Component API Discipline

## 1. Grill Interview Protocol
The goal of Grilling is to eliminate **expensive mid-implementation reversals** without annoying the user with trivial questions.

### When to Ask vs. Decide Yourself
| Situation | Action |
| :--- | :--- |
| Answer exists in repo code, tests, types, or `CLAUDE.md`/`AGENTS.md` | **Read code — never ask.** |
| Unambiguous industry/repo convention (naming, formatting, standard error handling) | **Follow convention — don't ask.** |
| Scope boundary is vague (e.g., *"add filtering"* — client-side or server-side? URL-synced?) | **Ask** with a `(Recommended)` default. |
| ≥ 2 valid architectures with real trade-offs (migration vs. fallback, breaking vs. backward-compatible) | **Ask** with concise trade-offs. |
| Destructive or irreversible side effects (DB migration, auth/role change, public API break) | **Always ask.** |

### Interview Rules
1. **One question at a time:** Each answer narrows the next branch of the decision tree. Never dump a 10-question questionnaire.
2. **Always recommend:** Put `(Recommended)` on the simplest option that fits existing repo patterns, with a 1-line reason.
3. **Stop as soon as branches close:** Usually 1–4 questions total. Record locked decisions in `.conductor/progress.md` (or the plan header) so they are never re-asked.

---

## 2. Zero-Bloat & The 4-Question Collapse Test
Run this test on **every** proposed new file, helper, custom hook, service method, wrapper component, mapper, adapter, or context:

1. Does it perform real **domain transformation, validation/sanitization, error translation, or multi-source state composition**?
2. Is it genuinely **reused** right now (≥ 3 call sites for helpers, ≥ 2 features for shared modules)?
3. Does it enforce an **explicit architectural tier convention** already established in this repo (e.g., `Controller → Service → Repository`)?
4. Does it preserve **reference stability** (`latestRef`) or isolate a volatile third-party/native SDK boundary?

👉 **If ALL FOUR are NO → collapse/inline it in the plan.** Do not create:
- Pass-through wrappers or 1:1 identity DTO/ViewModel mappers
- Speculative options, flags, strategy factories, or generic `<T>` params for 1 caller
- Synced derived state (`useState` + `useEffect` mirroring props or query data)
- Unnecessary barrel `index.ts` re-export files

---

## 3. Component API Discipline (UI / Frontend / Mobile)
Before adding or extending any UI component in the plan:
1. **Strict Role Separation:** Keep **leaf display-only** (fixed props, no `children`, no `onPress`/`selected`), **container** (`children`/slots), and **interactive control** strictly separate. Never force a component to play two roles.
2. **One Way to Do One Thing:** Never support dual content APIs like `label` + `children` on the same component.
3. **Real Callers Only:** Add props only for concrete existing/planned callers in this task — never "just in case".
4. **Tokens Over Merging:** Sync visual appearance across different-nature components via shared design tokens (`theme.colors.*`, spacing tokens), not by merging unrelated components behind mode flags.
5. **No Hardcoded Parent Layout:** Never hardcode parent-layout rules (`alignSelf`, outer `margin`, `flex: 1`) inside a reusable component. If callers must override defaults to fix layout, fix the component instead.
6. **Sanity Check:** Before extending an existing component, ask: *"Am I forcing something of a different nature into it?"*
