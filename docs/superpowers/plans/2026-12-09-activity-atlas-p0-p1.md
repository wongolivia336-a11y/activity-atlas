# Activity Atlas P0–P1 Implementation Plan

> **For agentic workers:** Implement the tasks in order. Keep the V0.2 baseline immutable and run each named check before marking its task complete.

**Goal:** Deliver an offline, modular V0.3 front end with a traceable multiscale Behavior Microscope and independently detected, reviewable Gap candidates.

**Architecture:** Keep the V0.2 single-file prototype and fixtures as a tagged baseline. Build a dependency-free browser app from classic JavaScript files that also export CommonJS APIs for Node checks. Separate schema/migration, simulation adaptation, selectors/state, gap detection, and rendering; the SVG world renderer consumes simulation state and never creates behavior data.

**Tech Stack:** Native HTML, CSS, JavaScript (JSDoc contracts), SVG, Node.js built-in test runner. No network dependency or build step.

**Spec:** `HANDOFF-PROMPT.md`; supporting constraints in `docs/02-current-implementation.md`, `docs/03-data-contract.md`, and `docs/04-roadmap-tests.md`.

## Global Constraints

- Preserve `prototype/index.html`, `fixtures/default-run.json`, `fixtures/default-metrics.json`, and every reference image as the V0.2 baseline.
- Keep the Windows 95 palette, teal desktop, navy title bars, raised gray buttons, pixel SVG icons, menus, and taskbar.
- Keep Human Studio, World Builder, Simulation, Gap Explorer, and Service Lab available.
- Label all generated events and Gap candidates as synthetic; generated cognitive triggers are hypotheses.
- Keep time in elapsed seconds from 18:00, retain raw duration, and never sum overlapping display lanes into visit time.
- Keep simulation logic independent from SVG/DOM rendering; use no remote assets, API keys, or required network calls.
- Every Gap candidate must cite event IDs, rule/version, supporting and counter evidence, affected agents, and researcher review state.
- Draft parameter changes affect a run only after Apply & Run; exports and comparisons use the run snapshot.

## Review Focus

- Before entry and after exit: the selected person must have an explicit state and no stale event shown as active.
- Event at a shared boundary: start is inclusive and end is exclusive so there is one synchronized selected event.
- Zero/invalid population and malformed V0.2 records: validation must reject them without crashing the UI.
- Long waits and exploratory/social actions: a wait may trigger a candidate by an explicit threshold; social/exploratory activity is not automatically a burden.
- Review storage unavailable or stale: UI remains usable, and review notes are scoped to the run and candidate.
- Filtered/exported data: filtering must not change source events, and JSON/CSV must use the same immutable run snapshot.

---

### Task 1: Schema, migration, and offline app shell

**Files:**
- Create: `src/schema.js`
- Create: `tests/schema.test.cjs`
- Create: `index.html`, `styles.css`
- Modify: `README.md` only after the app shell is runnable

**Interfaces:**
- Produces `AtlasSchema.validateRun(run)`, `AtlasSchema.validateEvent(event)`, and `AtlasSchema.mapV02Outcome(result)`.
- Consumes the V0.3 event contract from `docs/03-data-contract.md`.

**Steps:**
- Write schema tests for required fields, valid time/space/provenance, invalid records, and V0.2 outcome mapping; run `node --test tests/schema.test.cjs` and observe the missing-module failure.
- Implement JSDoc types and validation without third-party dependencies.
- Add an offline app shell and Windows 95 stylesheet linked to modular scripts; do not alter the baseline HTML.
- Run `node --test tests/schema.test.cjs` and `node --check src/schema.js`.

**Expected:** schema tests pass, malformed records return actionable validation errors, and the new `index.html` opens without an asset/network requirement.

### Task 2: Simulation adapter, run snapshots, and multiscale selectors

**Files:**
- Create: `src/legacy-engine.js` (frozen rules extracted from V0.2)
- Create: `src/engine.js`
- Create: `src/selectors.js`
- Create: `src/state.js`
- Create: `tests/engine.test.cjs`
- Create: `tests/selectors.test.cjs`

**Interfaces:**
- Produces `AtlasEngine.run(config, policy, runId)`, `AtlasSelectors.getAgentState(agent, timeSec)`, `getCurrentEvent`, `visitDurationSec`, and `buildActivityTree`.
- Consumes `AtlasSchema` from Task 1 and the V0.2 pure generator.

**Steps:**
- Write tests for deterministic runs, V0.2 fixture migration, unique hierarchical IDs, required event fields, meaningful parameter effects, pre-entry/during/post-exit states, and duration excluding entry offset; observe failures.
- Extract the V0.2 generator into a separate module, preserving its original code and fixture reproduction.
- Normalize generated records to schema 0.3 while dropping generation-time `gap` labels; add activity/task/event IDs, preconditions, triggers, state deltas, and synthetic provenance.
- Implement immutable run snapshots and population→agent→activity→task→event selectors.
- Run the two named test files plus `node fixtures/check-baseline.cjs`.

**Expected:** V0.2 fixture remains byte-for-byte reproducible through the baseline check; V0.3 events validate, contain no embedded `gap` answer, and select no event before first start or at/after last end.

### Task 3: Independent Gap detection and researcher review

**Files:**
- Create: `src/gaps.js`
- Modify: `src/state.js`
- Create: `tests/gaps.test.cjs`
- Create: `tests/state.test.cjs`

**Interfaces:**
- Produces `AtlasGaps.detect(run)` and run-scoped `AtlasState.reviewGap(runId, gapId, status, note)`.
- Consumes only normalized raw events and run parameters; never reads V0.2 `gap` labels.

**Steps:**
- Write tests for failure/recovery, long-wait threshold, app handoff, goal change, repeated/backtracking evidence, review status persistence/fallback, and candidate evidence references; observe failures.
- Implement versioned deterministic rules with support/counter-evidence and affected-agent counts.
- Implement accepted/rejected/needs-evidence reviews and notes keyed by run and candidate.
- Run `node --test tests/gaps.test.cjs tests/state.test.cjs`.

**Expected:** every candidate resolves to existing event IDs; quiet, social, and exploratory events remain unflagged without a matching rule; storage failure does not block viewing or navigation.

### Task 4: Behavior Microscope and renderer integration

**Files:**
- Create: `src/world-renderer.js`
- Create: `src/microscope.js`
- Create: `src/app.js`
- Modify: `index.html`, `styles.css`
- Create: `tests/ui-contract.test.cjs`

**Interfaces:**
- Produces synchronized population/agent/activity/task/event navigation, six timeline lanes, event filtering, map seeking, and inspector selection.
- Consumes the immutable run, selectors, Gap candidates, and draft/run state from Tasks 1–3.

**Steps:**
- Write UI contract checks for five modules, six lanes, event IDs, scale controls, and baseline link; observe failures.
- Implement a timeline whose position and width derive from event seconds, a spatial lane derived from event locations, and click-through that selects the same event in map/tree/inspector.
- Add search and track/task/outcome/Gap filters; add macro waiting fold as a view-only projection.
- Implement independently rendered SVG world and population/agent views; maintain offline assets.
- Run `node --test tests/ui-contract.test.cjs` and `node --check` on every script.

**Expected:** the UI exposes all five modules, preserves the V0.2 entry point, synchronizes event selection, and renders six aligned lanes without changing raw event times.

### Task 5: Gap Explorer, Service Lab, exports, and delivery notes

**Files:**
- Modify: `src/app.js`, `src/microscope.js`, `styles.css`
- Modify: `README.md`
- Create: `docs/V0.3-delivery.md`
- Create: `tests/export.test.cjs`

**Interfaces:**
- Produces researcher review controls, evidence-first Gap Explorer, snapshot-consistent JSON/CSV, parameter impact labels, and Service Lab comparisons against the applied run configuration.

**Steps:**
- Write tests for JSON/CSV snapshot identity and parameter-draft isolation; observe failures.
- Implement evidence review, explicit synthetic labels, export, status/visit metrics, and comparison notes.
- Document launch, baseline tag, test output, scope, and limitations.
- Run `node --test tests/*.test.cjs`, `node fixtures/check-baseline.cjs`, and syntax checks.

**Expected:** all named tests pass; README explains direct offline launch; delivery notes distinguish V0.2 metrics from V0.3 detector output and state that browser automation/human validation was not available if that remains true.
