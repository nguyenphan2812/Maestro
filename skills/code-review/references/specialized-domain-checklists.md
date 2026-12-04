# Specialized Domain & Deep Inspection Checklists

Read the relevant section(s) of this reference whenever the diff under review touches **durable queues/sync engines**, **ML/vision/sensor/binary pipelines**, **legal/privacy/licensing surfaces**, or **large-scale documentation & localization changes**.

---

## 1. Durable Queues, Background Sync & Retry State Machines

- [ ] **Single Writer / Single Owner:** A persisted store or background process (queue, sync engine, cache) must have exactly one active owner/worker. Two independent instances over one storage key cause lost updates and duplicate sends; share one store at module/app-root scope.
- [ ] **Lifecycle Scope of Background Work:** Work promised to continue "in the background" must be owned by a lifecycle that outlives the screen (app root / foreground service / worker) and must resume on **app start, network reconnect, and foregrounding** — not only while a specific screen stays mounted.
- [ ] **Single-Flight Guards:** An in-flight dedupe guard must (a) be assigned synchronously before any code path can clear or await it, and (b) re-check for items that arrived *during* the flight before releasing; otherwise newly enqueued items stall until an unrelated trigger.
- [ ] **Consume-Before-Commit Safety:** If a step irreversibly consumes an item (removes from candidate pool, decrements quota, marks processed) before the outcome is durably committed, every abort path (dismiss, cancel, missing target, crash/error) must restore or persist it so items never become permanently unprocessable.
- [ ] **Retry Preserves Completed Work:** Retry re-executes only the failed step (e.g., re-upload an already computed artifact), never forcing the user through the whole expensive capture/computation flow again.
- [ ] **Blast Radius & Poison Messages:** One malformed or permanently invalid item must not block an entire batch/queue indefinitely; isolate, dead-letter, or finalize invalid items individually.
- [ ] **Pause Producers While Awaiting User Decisions:** While a modal/picker/confirmation is awaiting user input, pause upstream producers generating new items and hold the pending item explicitly.
- [ ] **Strict Error Classification & Backoff Discipline:**
  - **Permanent** (4xx validation, local schema/parse failure, payload-building error) → finalize immediately as rejected with a specific user-visible reason; **never retry forever**.
  - **Auth** (`401`) → pause queue until re-authentication; do not burn retry attempts or permanently reject user work.
  - **Transient** (network offline, `5xx`, `429`) → exponential backoff honoring `Retry-After` headers before custom body fields; retry limits must match spec.
  - **Timer Cap Rescheduling:** If platform timers cap delay below the computed backoff horizon, reschedule incremental wakeups rather than firing early or stalling forever.
  - **No Backoff Bypass:** Backoff must not be reset or bypassed by item regrouping, sentinel `"now"` timestamps, or effect loops (`effect → flush → state update → effect`). Items missing a server response entry in batch replies must back off too.
- [ ] **Suspension & Resumption:** When OS backgrounding discards ephemeral session memory, transition explicitly to a `"Paused"` state with an actionable `"Resume"` that resets one-shot latches and refetches needed state.

---

## 2. ML, Computer Vision, Sensors, Hardware & Binary Data

- [ ] **Data Representation & Reference Frames:** When combining data from two producers (camera, ML model, overlay canvas, server), verify they share the exact same space:
  - Coordinate frame (raw sensor orientation vs upright/display-rotated), mirroring (front vs back camera), aspect ratio / field-of-view cropping (`cover` vs `contain`), resolution, units (normalized `0..1` vs pixels vs dp), channel order (`RGB` vs `BGR`/`BGRA`/`YUV`), endianness, and capture timestamp.
  - Scaling `x` and `y` independently does **not** convert between 90°/270° rotated frames.
  - Verify **per platform** (iOS vs Android native SDKs frequently differ in buffer orientation and mirroring; confirm against native SDK source/docs).
- [ ] **TypedArray `.buffer` Trap:** Never pass `typedArray.buffer` directly to native bridges, hashes, networking, or file writers without `byteOffset` and `byteLength` (or slicing a copy) — `.buffer` exposes the entire underlying `ArrayBuffer` (which may be a pooled slab or subarray view).
- [ ] **Model / Tensor I/O Introspection:** Derive input/output `dtype` (`uint8` vs `float32`), shape, quantization scale, and byte size from runtime tensor metadata; verify documented specs match the actual committed model binary.
- [ ] **Physical Artifact Authenticity:** Verify model weights, binaries, and native assets exist, have realistic file sizes (a tiny stub file with a valid magic header is still a placeholder), match documented formats, and run checksum/integrity verification in **production code paths** (not only inside unit tests).
- [ ] **Multi-Step Asset Conversion Parity:** Converted artifacts (e.g., PyTorch → ONNX → TFLite / CoreML) must be generated, committed/published, and numerical-parity checked against the source model.
- [ ] **Placeholders Fail Closed:** Dummy zero-filled buffers, RNG "embeddings", or mock native bridges must never emit plausible scores/vectors that downstream business logic accepts as real. If the native/ML engine is missing, fail closed loudly.
- [ ] **No Clamping Away Invariant Violations:** Do not silently clamp out-of-range similarity scores, probabilities, or coordinates (e.g., `Math.min(1, Math.max(0, score))`) when out-of-range values indicate un-normalized or corrupt upstream tensors; assert/log and fail closed.
- [ ] **Per-Frame Hot-Loop Budget:** Operations running per camera frame or audio chunk must cap resolution, reuse pre-allocated buffers, avoid full-frame base64/PNG encode-decode per tick, and account for JS↔Worklet/Native serialization cost.
- [ ] **Ephemeral Biometric / Sensitive Buffers:** Public APIs must not expose raw biometric/secret buffers in ways that defeat deterministic zeroing/wiping; wipe previous buffers on reload/re-init as well as teardown.
- [ ] **Idealized Fixtures Warning:** Unit tests feeding pre-rotated, pre-normalized synthetic arrays prove nothing about real camera/sensor coordinate mapping. Require realistic raw-space fixtures or physical device visual/golden verification.
- [ ] **Empirical Thresholds:** Thresholds/constants derived from research spikes must keep `PROVISIONAL` markers until benchmark spikes actually execute on real data.

---

## 3. Legal, Privacy, Licensing & Regulatory Compliance

- [ ] **Strict Precondition Pipeline (Fail-Fast Hierarchy):** Expensive, sensitive, or quota-consuming work must execute strictly after cheaper/mandatory gates pass in order:
  1. Client/engine compatibility → 2. Legal disclosure & user consent → 3. OS permissions → 4. Workload availability → 5. Network/quota fetch → 6. Sensor/camera stream activation.
  - Never auto-fetch sensitive/quota data or open sensors on mount before consent/permission gates pass. Never flash downstream error screens (e.g., `"Permission denied"`) while an earlier gate is still resolving.
- [ ] **Authoritative Jurisdiction & Eligibility Attributes:** Never infer legal jurisdiction, age/consent rules, or retention policies from proxy signals (device timezone, UI language) when an authoritative record attribute (`country`, `tenantRegion`, `jurisdiction`) exists.
- [ ] **Nullish Fallback Semantics on Legal/Authoritative Values:** Never use `value ?? defaultDays` to substitute one jurisdiction's retention/deadline period when the authoritative value is `null`/unknown, or render `0` as `"0 days"`. Hide unknown authoritative figures or show an explicit refresh/unavailable state.
- [ ] **Legally Required Notices:** Must render under the exact authoritative condition and must not be silently skipped when a secondary config fetch fails (fail closed).
- [ ] **Compliance Claims Require Recorded Sign-Off:** Docs/PRs claiming *"GDPR/HIPAA/legally compliant"* or *"qualified"* without recorded sign-off from legal/DPO/security — or while legal checklist items remain open — are **High** severity misstatements.
- [ ] **Licensing Regressions:** Check new packages, copied algorithms, fonts, weights, and datasets for restrictive (`GPL`/`AGPL`/non-commercial/research-only) licenses conflicting with project terms; never silently reverse a prior spike decision that rejected an asset on licensing grounds.
- [ ] **Platform Privacy Declarations Parity:** iOS `PrivacyInfo.xcprivacy` (required-reason APIs), `Info.plist` usage descriptions, Android `AndroidManifest.xml` permissions, Play Store Data Safety, and user-facing privacy copy must match actual SDK & app data collection.

---

## 4. Deep Documentation & Localization Synchronization

- [ ] **Full-Repo Change Propagation Sweep:** When an API route, error code, env var, file path, schema field, default, or status changes, `grep` all `docs/`, ADRs, `README.md`, `CLAUDE.md`/`AGENTS.md`, and plan/todo trackers for stale references. Check body paragraphs, not just headings.
- [ ] **Internal & Temporal Consistency:** Docs must not contradict code or sibling docs on soft-vs-hard delete, optionality, casing, or phase status (never describe unbuilt future work in present tense; verify referenced file paths exist at HEAD).
- [ ] **Markdown Table Integrity:** Escape literal `|` inside GFM table cells (including inside backticks `\|`).
- [ ] **Localization (i18n) Completeness:**
  - Domain/backend layers emit machine error codes + structured params, never hardcoded human sentences in parallel string tables.
  - Every key exists across **all** supported locale catalogs with matching interpolation placeholders and required plural suffixes (`_one`, `_other`, etc. via base-key + `count`, never manually concatenated suffixes).
  - Avoid template-literal dynamic keys (`t(\`status.\${x}\`)`) that hide live keys from static i18n extractors; use explicit typed `Record<Status, TranslationKey>` maps instead.
