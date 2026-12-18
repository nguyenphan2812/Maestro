# Case Studies: Anti-Over-Engineering, Redundant Code, Unnecessary Intermediaries & Flawed Simplifications

Use these concrete patterns to calibrate both **what to flag in PR code** and **what to forbid in your own review suggestions**.

---

## Case Study 1: Unnecessary Intermediaries ("Trung Gian Không Cần Thiết") — Multi-Layer Pass-Through & Identity Mappers

### The Over-Engineered PR Pattern
A ticket asks to display a user's department badge on `ProfileHeader`. The PR adds **4 files**:
1. `types/department-badge.types.ts` — `export interface DepartmentBadgeViewModel { label: string; code: string }` (identical to `ApiUser['department']`).
2. `mappers/mapDepartmentToBadge.ts` — copies `{ label: dept.label, code: dept.code }`.
3. `hooks/useDepartmentBadge.ts` — calls `useUserQuery()` and returns `mapDepartmentToBadge(data?.department)` for **one** component.
4. `components/DepartmentBadgeContainer.tsx` — calls `useDepartmentBadge()` and forwards `{ label, code }` 1:1 to `<Badge />`.

### Why It Fails the Collapse Test
1. **Zero semantic transformation:** `DepartmentBadgeViewModel` and `mapDepartmentToBadge` allocate new objects to mirror existing fields 1:1.
2. **Single caller, zero reuse:** `useDepartmentBadge` and `DepartmentBadgeContainer` have 1 caller and encapsulate no stateful orchestration.
3. **High cognitive & file-hopping tax:** Reading 4 lines of UI behavior now requires jumping across 5 files.

### Accurate Review Action
Flag as **🟡 Medium (Unnecessary Intermediaries / Over-Engineering)** and recommend collapsing directly into `ProfileHeader.tsx` using the existing `useUserQuery()` data and `<Badge label={user.department.label} />`, deleting all 4 intermediary files.

---

## Case Study 2: Redundant Code ("Code Thừa") — Derived-State Sync & Prop Mirroring

### The Bloated PR Pattern
```tsx
function OrderSummary({ items, discountCode }: Props) {
  const [localCode, setLocalCode] = useState(discountCode);
  const [total, setTotal] = useState(0);
  const [isEmpty, setIsEmpty] = useState(true);

  useEffect(() => {
    setLocalCode(discountCode);
  }, [discountCode]);

  useEffect(() => {
    const sum = [...items].reduce((acc, item) => acc + item.price * item.qty, 0);
    setTotal(sum);
    setIsEmpty(items.length === 0);
  }, [items]);
  // ...
}
```

### Concrete Defects & Redundancies
1. **Derived state stored in `useState` + `useEffect` (`total`, `isEmpty`):** Causes an extra render with stale initial values (`total = 0`, `isEmpty = true` on first frame even when `items` is non-empty — visible UI flash!) and adds 10 lines of unnecessary synchronization code.
2. **Prop mirroring (`localCode`):** Unless the user edits `localCode` locally between parent resets, mirroring `discountCode` into state + `useEffect` is pure bloat and lags by 1 render.
3. **Redundant defensive clone (`[...items].reduce(...)`):** `.reduce()` does not mutate `items`; cloning allocates a throwaway array every run.

### Accurate Surgical Fix
```tsx
function OrderSummary({ items, discountCode }: Props) {
  const total = items.reduce((acc, item) => acc + item.price * item.qty, 0);
  const isEmpty = items.length === 0;
  // Use discountCode directly (or key-reset at parent if editable)
}
```

---

## Case Study 3: Subtle Simplification Trap — Arrow Wrapper Arity vs. Pass-Through

### When Removing `(x) => fn(x)` Is Right vs. When It Breaks Production
- **True Redundant Wrapper (Safe to Collapse):**
  ```ts
  // fn signature: (id: string) => User
  ids.map((id) => getUserById(id)); // Redundant wrapper
  ids.map(getUserById);             // Clean & identical
  ```
- **Dangerous Simplification (MUST NOT Collapse):**
  ```ts
  // parseInt signature: (string: string, radix?: number) => number
  // formatItem signature: (item: Item, indexOrOptions?: FormatOptions) => string
  rawIds.map((id) => parseInt(id));     // Passing rawIds.map(parseInt) passes (item, index, array) -> radix = index -> NaN!
  items.map((item) => formatItem(item)); // Passing items.map(formatItem) passes index as FormatOptions -> runtime bug!
  ```
**Rule:** Never suggest replacing `(x) => fn(x)` with `fn` inside `.map` / `.forEach` / `.filter` / promise chains unless you have checked `fn`'s definition and confirmed it accepts **at most 1 parameter** (no optional 2nd/rest parameters).

---

## Case Study 4: Evaluating a Flawed "Simplification" Proposal (`useLayoutRefresh` & `latestRef`)

### Context
`useLayoutRefresh(queries)` registers a refetch callback into a layout Provider `ref`. The implementation stores `latestQueries.current = queries` so the registered callback always reads the latest `queries` array without re-running the registration `useEffect` on every render.

### The Tempting (but Broken) Proposal
Delete `latestQueries` and move `queries` directly into the `useEffect` dependency array, bundled with a "full file replacement":
```tsx
useEffect(() => {
  if (!handlerRef) return;
  handlerRef.current = () => Promise.all(queries.map((q) => q.refetch()));
  return () => { handlerRef.current = null; };
}, [handlerRef, queries]);
```
*Claimed justification:* "Removes 2 redundant `useRef` lines, 30 lines shorter, preserves 100% correctness."

### Why It Fails All 3 Safe-Simplification Gates
1. **Unstable Dependency Reference at Call Sites:** Grepping callers shows `useLayoutRefresh([profileQuery, settingsQuery])` — an inline array literal creating a **brand-new reference on every render** (including whenever `isFetching` flips). Putting `queries` in deps forces cleanup (`handlerRef.current = null`) and re-registration on every render.
2. **Stale Full-File Overwrite:** The proposed full-file replacement silently dropped a newly added `keyboardShouldPersistTaps` prop, breaking TypeScript builds and form tap dismissal.
3. **False Accuracy Claim:** Claiming *"100% equivalent"* without grepping caller reference stability was unverified speculation.

### Proper Review Resolution
- Split bundled proposals into atomic changes and judge each independently:
  - **Accept:** 1-line optional-chaining cleanup `await handlerRef.current?.()` inside `handleRefresh` (truly identical runtime semantics).
  - **Reject:** Removing `latestQueries` `ref` (unstable inline array callers).
  - **Reject:** Full-file replacement (always emit minimal surgical diffs against current HEAD).

---

## Case Study 5: Reviewer-Induced Over-Engineering (What Reviewers Must NEVER Suggest)

| Bad Reviewer Suggestion (Reject) | Why It Is Over-Engineering / Noise | Right Reviewer Behavior |
| :--- | :--- | :--- |
| *"Widen `Layout` props to extend `ScrollViewProps` so future screens can customize scrolling."* | Zero current callers need extra `ScrollViewProps`; widens public surface area and risks `{...rest}` overwriting `refreshControl`. | **Drop completely.** Only expose specific props needed by current screens. |
| *"Replace `handlerRef` with a `Set<() => Promise<void>>` registry in case multiple child components register refresh handlers."* | Every screen currently mounts at most 1 refresh registration. Hypothetical future scenario. | **Drop completely** (violates 2-Part Finding Gate). |
| *"Add an `isRefreshingRef` lock so double-pulling doesn't trigger two API calls."* | Native `RefreshControl` locks gestures while `refreshing={true}`, AND TanStack Query deduplicates in-flight `refetch()` calls. | **Verify library/native guarantees first** and drop redundant guard suggestions. |
| *"This custom `SyncManager` class has a race condition; add a mutex queue and version counter."* (when `SyncManager` only wraps 1 `useMutation`) | Fixing a bug inside an unnecessary custom class by adding more complexity compounds architectural debt. | Recommend **deleting `SyncManager`** and using `useMutation` directly. |

---

## Case Study 6: Component API Discipline & Layout Ownership (`Pill` `alignSelf` Case)

### Core Component API Rules
1. **Strict category separation:** Classify every UI component as **leaf display-only** (fixed props, no `children`, no `onPress`/`selected`), **container** (`children`), or **interactive control**. Never mix categories.
2. **One way to do one thing:** Never support dual APIs (e.g., both `label` and `children`) on the same component.
3. **Real callers only:** Only add props/variants when an active caller in the codebase needs them — never "just in case".
4. **Share tokens, not components:** When two UI elements only share colors (e.g., display `Pill` vs interactive `FilterChips` vs calendar dots), share `theme.colors.*` tokens instead of forcing different-nature elements into one component.
5. **Caller owns external layout:** A component must not hardcode parent-layout assumptions (`alignSelf`, outer `margin`, parent `flex`); let the caller decide.
6. **Fix bad defaults at the source:** If callers repeatedly override styles to work around a component's default behavior, fix the component instead of making every caller remember the override.
7. **Extension gate:** Before extending a component, ask: *"Am I forcing something of a different nature into it?"*

### Concrete Example — `Pill` with Hardcoded `alignSelf: "flex-start"`
- **The flaw:** `Pill` (a display-only leaf component) hardcoded `alignSelf: "flex-start"` to avoid stretching inside vertical columns. Across 22 real call sites, **18 sat in horizontal rows** (`alignItems: "center"`) and only **4 sat in vertical columns**. Hardcoding `alignSelf: "flex-start"` overrode the parent row's `alignItems: "center"`, pinning `Pill` to the top edge next to taller titles/icons and forcing row callers to pass `style={{ alignSelf: "center" }}`.
- **The trap to reject:** Adding `onPress`/`selected`/`children` to `Pill` to also cover interactive filter chips or weekday toggles (mixes leaf display-only with interactive control).
- **The surgical fix:** Remove `alignSelf: "flex-start"` from `Pill` (and set `flexShrink: 0` on the pill container so short status labels never truncate in tight rows); let only the 4 column-parent callers pass `alignSelf: "flex-start"`. Keep interactive chips in dedicated interactive components sharing `theme.colors.card.*` tokens.
