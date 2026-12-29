# GymReact — Development Roadmap

## Project Goal

Build a workout-tracking application using React Native, Expo Router, TypeScript and Zustand, with FastAPI and PostgreSQL as the backend.

The current priority is completing the frontend workout experience before integrating workout data with the backend.

Development should be incremental, preserving existing functionality and avoiding unnecessary refactoring.

---

## Current State — December 2026

### Already implemented

- Authentication, onboarding, navigation and light/dark themes.
- Frontend exercise catalog and exercise detail pages.
- Multiple independent workout sessions managed through Zustand.
- Workout creation, reopening, switching, editing, completion and deletion.
- Exercise selection, configuration, notes and repetition/weight logging.
- Exercise completion indicators and logged set counts.
- Editable completed workouts with completion metadata safeguards.
- Date-based workout creation and filtering.
- Weekly and monthly calendars with shared date selection and workout activity indicators.
- Reusable workout cards with session statistics and exercise completion progress.
- Home dashboard with real workout statistics and weekly training goals.
- Profile-loading error handling and current-date refresh.
- Upgraded the mobile application to Expo SDK 58.
- Automated tests for core workout logic and date handling.
- Frontend CI with GitHub Actions.
- Centralized session cleanup and immediate local logout.
- Session ownership protection across authentication and API requests.
- Authentication and API regression tests.
- Session preservation during temporary authentication and backend failures.
- Shared refresh response validation, timeout and concurrent refresh handling.
- Explicit credential restoration and validation with backward compatibility.
- Serialized credential storage operations with stale operation protection.
- Storage failure handling without blocking authentication or token refresh.
- Automated regression tests for credential restoration and persistence.
- Shared token refresh coordination between API requests and authentication initialization.
- Centralized authentication initialization with cancellation, timeout and retry support.
- Account identity validation and profile readiness handling.
- Offline access and authentication recovery for eligible cached accounts.
- Protected navigation based on authentication and profile readiness.
- Offline toolbar with retry and sign-out actions.
- User-facing credential storage failure notices.
- Automated regression tests for authentication initialization and recovery.
- Explicit access and refresh token purposes with centralized backend validation.
- Account existence verification for protected endpoints and token refresh.
- Backend authentication security regression tests and improved test database safeguards.
- Integrated Android verification of authentication, token refresh, offline recovery and account isolation.
- Authentication initialization and recovery screen with loading, retry and sign-out controls.
- Verified protected navigation across authentication states.
  
### Current limitations

- Workout sessions are still stored in memory and disappear when the application restarts.
- Workout data integrity and numeric validation require further improvements.
- Targeted architectural improvements remain pending.
- The weekly training goal can remain in a loading state during offline startup.
- Workout duration and duration-based exercise logging are not fully implemented.
- Workout Overview, exercise history and saved routines remain pending.
- Workout data is not yet connected to the backend.
- Some final Android verification cases remain pending.
- Offline status is determined during authentication initialization and retry rather than continuous connectivity monitoring.
- Durable credential removal cannot be guaranteed if all secure storage operations fail or remain pending.

---

## M1 — Workout Session Data Model

**Goal:** Support multiple independent workout sessions, both completed and unfinished.

**Status:** Completed — 2026-11-09.

- [x] Extend `WorkoutSession` with an editable `name`.
- [x] Add optional `instructions`, separate from session `notes`.
- [x] Add `completedAt` and optional `effort` to the session model.
- [x] Move `WorkoutEffort` into the shared workout types.
- [x] Introduce a `sessions` collection alongside `activeSession`.
- [x] Ensure each session has a unique ID.
- [x] Add `openWorkout(sessionId)` to select the workout being edited.
- [x] Keep workout editing actions scoped to `activeSession`.
- [x] Add `updateName()` to support workout renaming.
- [x] Preserve existing exercise configurations and logged sets.

**Completion criteria:** The store can represent multiple sessions without overwriting previous workouts.

### Architectural decisions

- `activeSession` represents the workout currently loaded for editing.
- All other workouts are stored in the `sessions` collection.
- A session can be completed or unfinished, regardless of which collection holds it.
- Each session exists in only one place at a time.
- Workout sessions and reusable routines are separate concepts.

### Deferred functionality

- Workout name and instructions editing through the UI (M5).
- Local persistence (M4).

---

## M2 — Workout Session Lifecycle

**Goal:** Allow users to create, resume, complete and edit workouts.

**Status:** Functionally completed — 2026-11-26.

- [x] Create independent freestyle workout sessions.
- [x] Support multiple unfinished and completed workouts.
- [x] Resume and switch between existing workouts.
- [x] Connect the workout completion modal to Zustand.
- [x] Return to Home after completing a workout.
- [x] Record and preserve the original completion timestamp.
- [x] Reopen and edit completed workouts.
- [x] Add sets to previously completed workouts.
- [x] Preserve completion information during normal editing.
- [x] Use session IDs throughout workout navigation.
- [x] Handle missing or invalid workout context.
- [x] Preserve exercise catalog preview functionality.
- [x] Display existing workout sessions on Home.
- [x] Create a shared exercise progress utility.
- [x] Display exercise completion indicators.
- [x] Display logged sets against target sets.
- [x] Add a Done button to the individual exercise screen.
- [x] Add back navigation to Freestyle without discarding workout data.

**Completion criteria:** Users can create, complete, reopen and edit multiple independent workouts without losing their data during the current app session.

### Follow-ups

- [x] Correct Exercise Overview scrolling.
- [x] Remove unused imports, state and temporary logs.
- [x] Correct workout date handling during M3.
- [x] Prevent repeated completion from overwriting completion metadata.
- [x] Run ESLint and resolve straightforward warnings.
- [x] Confirm final TypeScript check.
- [x] Verify exact completion timestamp and effort preservation.

The root layout ESLint warning was resolved during M3.1.

---

## M3 — Home Integration & Dashboard

**Goal:** Turn Home into a useful date-based view of performed workouts and training activity.

**Status:** Implementation completed — 2026-11-28. Final verification pending.

### Step 1 — Workout dates

- [x] Add an assigned workout date to the session model.
- [x] Separate the workout date from creation and completion timestamps.
- [x] Introduce shared local date utilities.
- [x] Support workouts assigned to previous dates.
- [x] Prevent workout creation on future dates.

### Step 2 — Home filtering

- [x] Display workouts associated with the selected date.
- [x] Support completed and unfinished sessions.
- [x] Sort workouts consistently.
- [x] Display the selected date and workout count.
- [x] Handle dates without workouts.

### Step 3 — Calendar integration

- [x] Connect the weekly and monthly calendars to shared date selection.
- [x] Display real workout activity indicators.
- [x] Support navigation between weeks and months.
- [x] Distinguish completed and unfinished workout activity.
- [x] Add navigation back to the current date.
- [x] Handle local dates and calendar boundaries.

### Step 4 — Workout creation and navigation

- [x] Connect the calendar's Add Workout action.
- [x] Keep the floating activity button.
- [x] Use a shared workout creation handler.
- [x] Create workouts using the selected date.
- [x] Prevent duplicate creation caused by rapid taps.
- [x] Display the assigned date inside Freestyle.
- [x] Preserve the workout date when returning Home.

### Step 5 — Workout cards

- [x] Create reusable workout cards.
- [x] Display workout name and completion status.
- [x] Display exercise and logged set counts for completed workouts.
- [x] Display muscles trained.
- [x] Display exercise completion progress for unfinished workouts.
- [x] Add exercise completion progress bars.
- [x] Reuse existing exercise progress and workout summary utilities.

Workout duration will be addressed once its behaviour has been defined.

### Step 6 — Home dashboard

- [x] Replace mock dashboard statistics with real workout data.
- [x] Display weekly training days against the user's training goal.
- [x] Display valid logged sets from completed workouts during the current week.
- [x] Display total completed workouts.
- [x] Add contextual colours, icons and messages for weekly goal progress.
- [x] Handle missing training goals and profile-loading errors.
- [x] Use a single vertical scrolling layout.
- [x] Keep the floating activity button outside the scrolling content.
- [x] Distinguish new users from dates without workouts.
- [x] Redesign the weekly calendar and integrate the selected date, workout count and Add Workout action.
- [x] Refresh current-date information on focus, resume and midnight.

### Step 7 — Deletion, cleanup and verification

- [x] Add workout deletion by session ID.
- [x] Support deletion of active and stored sessions.
- [x] Require confirmation before deleting a workout.
- [x] Update Home statistics and calendar indicators after deletion.
- [x] Prevent repeated completion from changing existing completion metadata.
- [x] Review and clean up unused code.
- [x] Manually verify workout deletion.
- [x] Run ESLint: zero errors and one deferred warning.
- [x] Confirm final TypeScript check.
- [ ] Complete remaining Android verification cases.
- [x] Verify exact completion timestamp and effort preservation.
- [ ] Verify actual midnight rollover.

### Deferred issues

- Define how workout duration should be calculated.
- Introduce the unified calendar, activity heatmap and training streaks during M4.1.

**Completion criteria:** Users can create, view, reopen, edit, complete and delete workouts associated with a selected date, while Home displays relevant training statistics.

---

## M3.1 — Frontend Review and Testing

**Goal:** Review the existing frontend architecture and establish a reliable testing foundation before introducing local persistence.

**Status:** In progress — Phase 1 completed.

The core frontend testing foundation, CI and authentication reliability improvements are in place.

The remaining work focuses on workout data integrity, targeted refactoring and preparation for local persistence.

### Milestone phases

- [x] Phase 1 — Authentication reliability (Batches 1–7).
- [ ] Phase 2 — Workout integrity and validation.
- [ ] Phase 3 — Targeted refactoring and architectural improvements.
- [ ] Phase 4 — Persistence architecture preparation.
- [ ] Phase 5 — Final milestone verification.

### Architecture review

- [x] Review the current frontend directory structure.
- [x] Review Expo Router organization and screen responsibilities.
- [x] Review the separation between shared and feature-specific components.
- [x] Review naming conventions across components, screens, stores, types and utilities.
- [x] Review component responsibilities and duplicated logic.
- [x] Review Zustand store organization and data integrity.
- [x] Identify potential issues before introducing local persistence.

### Authentication review

- [x] Review authentication initialization and token restoration.
- [x] Review access and refresh token handling.
- [x] Review the remaining root layout effect dependency warning.
- [x] Review profile-loading and startup error handling.
- [x] Review login and logout behaviour in preparation for account-scoped persistence.

### Automated testing

- [x] Upgrade Expo and review testing compatibility.
- [x] Configure the frontend testing environment.
- [x] Define test organization and naming conventions.
- [x] Add tests for workout session creation and switching.
- [x] Add tests for workout editing, completion and deletion.
- [x] Add tests for completion metadata preservation.
- [x] Add tests for exercise progress and logged set validation.
- [x] Add tests for exercise catalog integrity.
- [x] Add tests for workout dates and calendar boundaries.
- [x] Add tests for workout summaries, statistics and calendar activity.
- [x] Document how to run the frontend tests.
- [x] Configure frontend CI with GitHub Actions.
- [x] Add initial authentication and API regression tests.
- [x] Add refresh and temporary failure recovery regression tests.
- [x] Complete credential storage regression tests.
- [x] Add authentication initialization and recovery regression tests.
- [x] Add account identity and profile readiness regression tests.
- [x] Verify compatibility with updated Expo SDK 58 dependencies.
- [x] Add backend token security and account verification regression tests.
- [x] Verify backend authentication, user and profile functionality.
  
Latest verification — 2026-12-29:

- Jest: 499 passing tests across 12 test suites.
- Pytest: 47 passing backend tests, including 22 authentication tests.
- TypeScript: no errors.
- ESLint: no errors and two existing calendar warnings.
- Expo Doctor: 20/20 checks passed.

### Architectural assessment

- [x] Review the findings from the architectural audit.
- [x] Prioritize changes that improve maintainability or prevent functional issues.
- [x] Review the remaining refactoring requirements against the current implementation.
- [x] Identify improvements that can be deferred.
- [x] Organize the remaining M3.1 requirements into development phases.

### Phase 1 — Authentication reliability

**Status:** Completed — 2026-12-29.

**Goal:** Establish reliable authentication, account isolation and recovery before introducing local persistence.

- [x] Batch 1 — Centralized session cleanup and immediate logout.
- [x] Batch 2 — Session ownership protection.
  - [x] Login, registration and user loading.
  - [x] Profile loading and onboarding.
  - [x] API request ownership.
  - [x] Concurrent refresh ownership.
  - [x] Bootstrap ownership.
- [x] Batch 3 — Refresh reliability and temporary failure recovery.
  - [x] 3A — Refresh failure policy, validation, timeout and concurrent recovery.
  - [x] 3B — Reuse newer access tokens for delayed 401 responses.
  - [x] 3C — Preserve state and propagate current-session loadMe() errors.
  - [x] 3D — Share refresh validation and preserve sessions during startup failures.
  - [x] Add focused regression tests and preserve session ownership guarantees.
  - [x] Manually verify outage recovery, session restoration and logout.
  - [x] Complete full-suite and static verification.
- [x] Batch 4 — Credential storage reliability.
  - [x] 4A.1 — Validate stored credentials and preserve backward compatibility.
  - [x] 4A.2 — Introduce explicit credential restoration and protect against stale reads.
  - [x] 4B.1 — Serialize credential writes and clearing operations.
  - [x] 4B.2 — Integrate storage operation results and failure handling into authentication.
  - [x] Prevent obsolete storage operations from modifying current session state.
  - [x] Keep authentication independent of pending storage operations.
  - [x] Add credential storage and concurrency regression tests.
  - [x] Manually verify session restoration, logout, account switching and backend unavailability.
  - [x] Complete full-suite and static verification.
- [x] Batch 5 — Bootstrap and authentication navigation.
  - [x] 5A — Shared token refresh coordination.
  - [x] 5B — Centralized authentication initialization and recovery lifecycle.
  - [x] 5C — Account identity validation and profile readiness.
  - [x] 5D — Protected navigation and authentication recovery UI.
  - [x] Protect initialization against stale operations and account changes.
  - [x] Support initialization cancellation, timeout and retry.
  - [x] Support offline access for eligible cached accounts.
  - [x] Add an offline toolbar with retry and sign-out actions.
  - [x] Display credential storage failure notices.
  - [x] Resolve login and logout navigation issues.
  - [x] Remove potentially sensitive authentication error logs.
  - [x] Add authentication initialization and recovery regression tests.
  - [x] Manually verify login, logout, offline access and reconnection.
  - [x] Manually verify workout retention and account isolation.
  - [x] Manually verify dark mode, calendar navigation and protected deep links.
  - [x] Complete full-suite and static verification.
- [x] Batch 6 — Backend token security.
  - [x] Distinguish access and refresh tokens using explicit purpose claims.
  - [x] Prevent interchangeable token usage.
  - [x] Centralize JWT generation and validation.
  - [x] Reject invalid, expired, malformed and legacy tokens.
  - [x] Verify account existence during authentication and token refresh.
  - [x] Return validated User instances from the authentication dependency.
  - [x] Preserve frontend authentication contracts.
  - [x] Preserve temporary backend failure handling.
  - [x] Improve test database safeguards and remove database connection logs.
  - [x] Add deterministic authentication security regression tests.
  - [x] Complete full backend verification.
- [x] Batch 7 — Integrated authentication verification.
  - [x] Verify login and session restoration.
  - [x] Verify automatic token refresh and expired refresh token handling.
  - [x] Verify offline access and authentication recovery.
  - [x] Verify workout and recorded set preservation during recovery.
  - [x] Verify workout cleanup following authentication rejection.
  - [x] Verify online and offline logout.
  - [x] Verify account switching and data isolation.
  - [x] Verify registration, onboarding and protected navigation.
  - [x] Verify recovery without a verified account identity.
  - [x] Restore the original development token lifetimes.
  - [x] Improve the authentication loading and recovery UI.
  - [x] Complete frontend regression tests and static checks.

**Verification limitations**

- Legacy JWT rejection is covered by automated backend tests, but the origin of the old emulator credentials could not be confirmed manually.
- Workout notes preservation during recovery remains pending final verification.

#### Deferred authentication improvements

- Remove the circular dependency between the authentication store and initialization service when justified.
- Review authentication bridge consolidation and compatibility bootstrap removal.
- Consider preserving the original deep-link destination through authentication.
- Consider continuous backend availability monitoring.
- Review remaining npm dependency security warnings separately.
- Resolve the two existing WeekDays warnings during M4.1.
- Review SQLAlchemy logging and disable sensitive SQL parameter output.
- Isolate backend test JWT signing credentials from development credentials.
- Consider token rotation and revocation as future backend security improvements.
- Review backend CI and testing infrastructure separately.

### Phase 2 — Workout integrity and validation

**Status:** Pending.

**Goal:** Ensure workout data remains valid and consistent before introducing local persistence.

#### Business rules and regression tests

- [ ] Agree on numeric validation rules and practical set allocation limits.
- [ ] Define valid partial input and nullable configuration behaviour.
- [ ] Review and extend the existing workout regression tests.
- [ ] Preserve the distinction between zero weight and empty input.
- [ ] Preserve legitimate incomplete sets and exercise progress behaviour.

#### Workout store

- [ ] Introduce shared workout validation utilities.
- [ ] Validate configuration updates after merging partial patches.
- [ ] Validate set updates before modifying the store.
- [ ] Review validation of repetitions, weight, duration, rest time and effort.
- [ ] Prevent invalid, non-finite and excessive numeric values.
- [ ] Protect initial set creation and automatic set allocation.
- [ ] Review manual set addition against the agreed allocation limits.
- [ ] Consolidate empty set creation.
- [ ] Evaluate atomic configuration and set updates.
- [ ] Preserve existing recorded sets when configurations change.
- [ ] Ensure rejected updates leave existing workout data unchanged.

#### Exercise configuration and input

- [ ] Align UI numeric input handling with store validation.
- [ ] Preserve decimal weight input and clearing of recorded values.
- [ ] Support duration-based exercise configurations without requiring repetitions.
- [ ] Keep full duration-based exercise logging deferred to M6.

#### Session consistency

- [ ] Preserve exclusive ownership between active and stored sessions.
- [ ] Define and test workout, exercise instance and set identifier uniqueness.
- [ ] Preserve independent occurrences of the same catalog exercise.
- [ ] Consolidate shared workout collection logic.
- [ ] Verify consistency between Home, statistics and calendar activity.
- [ ] Preserve completion timestamps and effort during editing.
- [ ] Run workout regression tests and static checks.

**Completion criteria:** Workout mutations follow the agreed validation rules, excessive set allocation is prevented and existing workout data remains editable without losing recorded information.

### Phase 3 — Targeted refactoring and architectural improvements

**Status:** Pending.

**Goal:** Improve maintainability, file organization and separation of responsibilities without introducing unnecessary restructuring.

#### File organization and naming

- [ ] Define consistent architectural conventions for future development.
- [ ] Move the production exercise catalog out of the mocks directory.
- [ ] Preserve existing exercise identifiers and catalog defaults.
- [ ] Improve naming of catalog and workout exercise identifiers.
- [ ] Correct inconsistent session parameter naming and typos.
- [ ] Review profile store naming.
- [ ] Review obsolete mocks, unused declarations and outdated comments.

#### Component responsibilities and reusable logic

- [ ] Extract the exercise set logging interface from the exercise route.
- [ ] Preserve route validation, session ownership and catalog preview behaviour.
- [ ] Review Freestyle configuration responsibilities.
- [ ] Review configuration draft ownership.
- [ ] Consolidate duplicated formatting utilities where justified.
- [ ] Review duplicated route parameter handling.
- [ ] Review duplicated exercise catalog filtering definitions.
- [ ] Consolidate API base URL configuration.
- [ ] Preserve existing reusable components and avoid unnecessary abstractions.

#### TypeScript and API contracts

- [ ] Correct registration payload types.
- [ ] Align profile response types with the backend schema.
- [ ] Correct inconsistent property names, array types and timestamp representations.
- [ ] Update affected test fixtures.
- [ ] Improve API response typing while preserving runtime validation.
- [ ] Reduce unnecessary `any` usage and non-null assertions in affected code.

#### Functional improvements

- [ ] Correct the weekly goal loading state during offline startup.
- [ ] Run regression tests after structural changes.
- [ ] Run TypeScript and ESLint checks.
- [ ] Verify affected Android screens and navigation.
- [ ] Document intentionally deferred improvements.

**Completion criteria:** Essential structural improvements are completed, shared logic has clear ownership and existing functionality remains intact.

### Phase 4 — Persistence architecture preparation

**Status:** Pending.

**Goal:** Define the architecture and requirements for local persistence without implementing storage functionality yet.

#### Account ownership and isolation

- [ ] Define workout ownership using the stable backend user ID.
- [ ] Define account-specific storage separation.
- [ ] Prevent hydration before an eligible account identity is established.
- [ ] Define offline restoration behaviour for eligible cached accounts.
- [ ] Define protection against obsolete asynchronous reads and writes.
- [ ] Distinguish unloading workout state from permanently deleting saved data.
- [ ] Define logout, account switching and workout restoration behaviour.
- [ ] Prevent account cleanup from overwriting saved workouts.

#### Historical exercise compatibility

- [ ] Define stable exercise identifier requirements.
- [ ] Define behaviour when catalog exercises are renamed.
- [ ] Define handling of removed or unavailable exercises.
- [ ] Preserve historical configurations when catalog defaults change.
- [ ] Define behaviour when exercise tracking types change.
- [ ] Define minimal historical exercise snapshot requirements.
- [ ] Preserve historical exercise interpretation and statistics.

#### Persistence boundaries

- [ ] Define Zustand and permanent storage responsibilities.
- [ ] Define serialization and restoration requirements.
- [ ] Define runtime validation for restored workout data.
- [ ] Preserve session identity and active versus stored session exclusivity.
- [ ] Preserve dates, timestamps, notes, effort and completion metadata.
- [ ] Define storage initialization and hydration behaviour.
- [ ] Define storage versioning and migration requirements.
- [ ] Define corruption, unsupported version and storage failure handling.
- [ ] Prevent failed or incomplete hydration from overwriting saved data.
- [ ] Keep workout statistics and exercise progress derived from workout records.
- [ ] Document the agreed architectural decisions.

Storage technology selection, historical snapshot implementation, storage migrations and local persistence remain part of M4.

**Completion criteria:** Account ownership, historical compatibility, restoration behaviour and storage requirements are sufficiently defined to begin M4.

### Phase 5 — Final milestone verification

**Status:** Pending.

**Goal:** Verify the combined changes and confirm readiness for local persistence.

#### Automated verification

- [ ] Run the complete frontend Jest suite.
- [ ] Confirm that the backend test database is disposable and isolated from development data.
- [ ] Run the complete backend Pytest suite.
- [ ] Run TypeScript checks.
- [ ] Run ESLint and confirm no new warnings.
- [ ] Run Expo Doctor.
- [ ] Confirm successful frontend CI.

#### Android regression verification

- [ ] Verify workout creation, switching, editing, completion and deletion.
- [ ] Verify multiple workouts on the same and different dates.
- [ ] Verify repeated exercise instances and configuration changes.
- [ ] Verify numeric validation, partial input and zero-weight recording.
- [ ] Verify workout notes preservation during authentication recovery.
- [ ] Verify completion metadata preservation.
- [ ] Verify Home statistics and weekly and monthly calendar activity.
- [ ] Complete remaining Android verification cases from M3.
- [ ] Verify date refresh on application resume and actual midnight rollover.
- [ ] Verify authentication, account isolation and protected navigation.
- [ ] Verify the offline weekly goal correction.
- [ ] Verify affected screens in light and dark themes.

#### Milestone closure

- [ ] Review remaining issues and deferred improvements.
- [ ] Confirm that existing functionality remains unchanged.
- [ ] Review the final Git changes.
- [ ] Update DEVLOG.md and ROADMAP.md.
- [ ] Confirm M3.1 completion before starting M4.

**Completion criteria:** Automated checks and Android regression testing are complete, essential architectural requirements are documented and no known blocking issues remain for local persistence.

### Deferred architectural improvements

- M4 — Local storage implementation, historical exercise snapshots and migrations.
- M4.1 — Unified calendar architecture, calendar refactoring and existing WeekDays warnings.
- M5 — Workout Overview and session information editing.
- M6 — Full duration logging, exercise details and history.
- M7 — Saved routines and workout templates.
- M8 — Broader component restructuring, theme consolidation and frontend polish.
- M8 — Remaining onboarding typing, filter modal and keyboard interaction improvements.
- M9 — Backend workout persistence and synchronization.
  
### Development approach

- Review the existing architecture before making structural changes.
- Agree on workout business rules and numeric limits before implementation.
- Introduce automated regression tests before substantial changes.
- Commit regression tests alongside their corresponding fixes.
- Avoid reorganizing files purely for stylistic reasons.
- Preserve the existing workout store architecture and session ownership rules.
- Keep the current UI and working functionality.
- Apply focused changes and verify each step incrementally.
- Prioritize improvements that will benefit upcoming milestones.
- Avoid implementing persistence functionality before M4.
- Leave advanced component and end-to-end testing for later.

**Completion criteria:** All five M3.1 phases are complete, authentication and workout behaviour have been verified, essential data integrity safeguards are implemented, architectural decisions are documented and the application is ready for local persistence.

---

## M4 — Local Persistence

**Goal:** Prevent workout data from disappearing when the application closes.

- [ ] Review available local persistence solutions.
- [ ] Persist the workout session collection and active session.
- [ ] Restore workout data when the application restarts.
- [ ] Preserve unfinished workouts.
- [ ] Preserve completed workouts and subsequent edits.
- [ ] Preserve workout dates, notes and completion metadata.
- [ ] Separate locally stored workout data by user account.
- [ ] Define how login and logout interact with locally stored workouts.
- [ ] Prevent workout data from being displayed under the wrong account.
- [ ] Handle storage initialization and hydration.
- [ ] Handle storage errors.
- [ ] Consider storage versioning and future data migrations.
- [ ] Add automated tests for persistence and restoration.
- [ ] Test persistence on the Android emulator.

**Completion criteria:** Workout data survives application restarts, remains associated with the correct user and can be accessed without requiring backend workout endpoints.

---

## M4.1 — Training Activity & Consistency

**Goal:** Help users understand their training habits and consistency over time.

### Calendar

- [ ] Introduce a unified calendar component on Home.
- [ ] Support Week, Month and Activity views.
- [ ] Keep the weekly view as the default.
- [ ] Share the selected date across all calendar views.
- [ ] Allow users to select a date directly from the activity view.
- [ ] Consider remembering the user's preferred calendar view.

### Activity heatmap

- [ ] Create a GitHub-style training activity heatmap.
- [ ] Start with a 12-week activity view.
- [ ] Use fully logged sets to represent daily training activity.
- [ ] Display different activity levels based on training volume.
- [ ] Distinguish unfinished workouts from completed activity.
- [ ] Keep today and the selected date visually identifiable.
- [ ] Support light and dark themes.

### Training consistency

- [ ] Calculate weekly training goal completion.
- [ ] Display the current training streak.
- [ ] Display the longest training streak.
- [ ] Calculate streaks from weeks where the training goal was achieved.
- [ ] Avoid breaking a streak before the current week has finished.
- [ ] Handle users without a configured training goal.
- [ ] Define how changes to weekly training goals affect historical statistics.
- [ ] Consider training milestones and achievements.

### Decisions

- Use actual training data rather than artificial experience points or levels.
- Training consistency should be based on realistic weekly goals.
- Do not assume that a day without a workout is a planned rest day.
- Keep historical training goals separate from future goal changes.
- Consider planned rest weeks, holidays and deloads later.
- Keep advanced coaching and AI recommendations for future development.

**Completion criteria:** Users can review their training activity, weekly goals and consistency over time using their locally stored workout history.
---

## M5 — Workout Overview

**Goal:** Provide a useful overview of each workout session.

- [ ] Allow users to rename a workout.
- [ ] Add optional workout instructions.
- [ ] Keep instructions separate from session notes.
- [ ] Display muscles targeted by the exercises in the session.
- [ ] Show workout date and completion status.
- [ ] Display duration and effort when available.
- [ ] Integrate Overview with the existing Exercises and Notes functionality.
- [ ] Support an empty Overview for new freestyle workouts.
- [ ] Prepare the UI for future routine information, such as favourite status and previous performances.
- [ ] Allow users to explicitly edit the effort rating of completed workouts.

**Completion criteria:** Every workout has an Overview that describes the session without interfering with exercise logging.

---

## M6 — Exercise Details and History

**Goal:** Expand the existing exercise detail experience with performance history.

- [ ] Review and reuse the existing exercise Overview page.
- [ ] Preserve existing image and video placeholders.
- [ ] Display exercise instructions and muscles worked.
- [ ] Add an exercise History section.
- [ ] Retrieve previous performances from workout sessions.
- [ ] Display historical sets, repetitions and weights.
- [ ] Introduce basic progression charts.
- [ ] Implement proper logging for duration-based exercises.
- [ ] Consider additional exercise statistics later.

**Completion criteria:** Users can review exercise information and compare performances across workout sessions.

---

## M7 — Saved Routines

**Goal:** Allow users to create and reuse workout templates.

A Routine is a reusable workout definition. A Workout Session is a record of an actual training session.

- [ ] Define a separate `Routine` type.
- [ ] Create a Save as Routine action.
- [ ] Allow users to name and edit routines.
- [ ] Support optional routine instructions.
- [ ] Store exercises and their default configurations in routines.
- [ ] Start new workout sessions from saved routines.
- [ ] Copy routine data into a new session.
- [ ] Keep changes to individual sessions independent of their source routines.
- [ ] Associate sessions with their source routine when applicable.
- [ ] Add favourite routines.
- [ ] Display times performed and last performed.
- [ ] Persist saved routines locally.

**Completion criteria:** Users can save a workout template, reuse it and track sessions performed from that routine.

---

## M8 — Frontend Review and Polish

**Goal:** Perform a final frontend review and address remaining issues before backend integration.

- [ ] Review remaining issues from the October frontend audit.
- [ ] Check `FilterSelectModal` dismissal and All selection behavior.
- [ ] Review keyboard interaction and `keyboardShouldPersistTaps`.
- [ ] Investigate the login flash during authentication restoration.
- [ ] Review navigation and date handling.
- [ ] Check light and dark themes.
- [ ] Review reusable components without unnecessary refactoring.
- [ ] Improve empty states and error handling.
- [ ] Run TypeScript and lint checks.
- [ ] Manually test the complete workout flow on Android.

**Completion criteria:** The main frontend flows work reliably, with no known critical navigation or state-management issues.

---

## M9 — FastAPI and PostgreSQL Integration

**Goal:** Replace the frontend-only workout implementation with persistent backend data.

- [ ] Review existing FastAPI authentication and backend structure.
- [ ] Design database models for sessions, exercises, sets and routines.
- [ ] Implement workout session API endpoints.
- [ ] Implement routine API endpoints.
- [ ] Connect the mobile application to the backend.
- [ ] Define how local data and server data are synchronized.
- [ ] Handle loading, errors and authentication.
- [ ] Test creating, editing, completing and retrieving workouts.
- [ ] Verify that historical data remains consistent.
- [ ] Define the backend exercise catalog and tracking types.
- [ ] Use the exercise tracking type to determine the appropriate frontend logging interface.
- [ ] Support repetition-based and duration-based exercises with optional weight.
  
**Completion criteria:** Workout sessions and routines can be saved and retrieved through FastAPI and PostgreSQL.

---

## Architectural Decisions

### Workout Sessions

- Each workout session has a unique ID.
- Sessions may be completed or unfinished.
- Completion does not prevent editing.
- Editing a completed session does not automatically change its completion timestamp.
- Multiple sessions can exist on the same day.
- Workout history is derived from stored sessions.
- `activeSession` represents the workout currently loaded for editing.
- All other sessions are stored in the `sessions` collection.
- Changes are applied directly to Zustand.
- Done and back navigation preserve workout data and completion information.
- Home displays performed workouts.
- The Workout tab is reserved for saved routines and templates.

### Routines

- Routines are reusable templates, separate from workout sessions.
- Renaming a session does not automatically create a routine.
- Saving a routine requires an explicit action.
- Sessions created from routines receive their own exercise configurations and instructions.
- Editing a session does not automatically modify its source routine.

### Exercises

- Exercises belong to a shared catalog.
- Catalog defaults remain separate from session-specific configurations.
- Exercise history is calculated from recorded workout sessions.
- Exercise Overview and Workout Overview are separate features.
- Exercise completion is derived from logged data rather than stored separately.
- `trackingType` determines whether repetitions or duration are required.
- Weight is optional for both tracking types.
- Zero weight is valid and different from an empty value.
- Partial input marks an exercise as In progress.
- Any fully logged sets count towards the target.
- Additional empty sets do not prevent exercise completion.
- Target repetitions are training goals rather than completion requirements.
- The exercise Done button is used for navigation only.
- Exercise completion is independent of workout completion.

### Development Approach

- Work incrementally, one feature at a time.
- Preserve existing working functionality.
- Avoid unnecessary abstractions and large refactors.
- Keep routing, presentation and business logic responsibilities clear.
- Follow consistent naming and directory conventions.
- Add automated tests for important business logic.
- Use automated tests to detect regressions during refactoring.
- Review architectural recommendations before implementing them.
- Validate the frontend before backend integration.
- Keep `docs/DEVLOG.md` updated with completed work and important decisions.
- Update this roadmap as milestones are completed or priorities change.
  
---

## Immediate Priority

**M3.1 — Frontend Review and Testing**

The core workout functionality, automated tests, frontend CI and authentication reliability improvements are in place.

Phase 1 — Authentication reliability is complete.

The next priority is Phase 2 — Workout integrity and validation.

Before implementing changes, agree on workout business rules, numeric validation and practical allocation limits.

### Development order

1. M3.1 Phase 2 — Workout integrity and validation.
2. M3.1 Phase 3 — Targeted refactoring and architectural improvements.
3. M3.1 Phase 4 — Persistence architecture preparation.
4. M3.1 Phase 5 — Final milestone verification.
5. M4 — Local Persistence.
6. M4.1 — Training Activity and Consistency.
7. M5 — Workout Overview.
8. M6 — Exercise Details and History.
9. M7 — Saved Routines.
10. M8 — Frontend Review and Polish.
11. M9 — FastAPI and PostgreSQL Integration.