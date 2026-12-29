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
  
### Current limitations

- Workout sessions are still stored in memory and disappear when the application restarts.
- Architectural improvements identified during the frontend review remain pending.
- Final integrated authentication verification remains pending.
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

**Status:** In progress — core workout and date tests completed.
Authentication reliability Batches 1–6 completed and verified.
Integrated authentication verification and essential architectural improvements remain pending.

### Architecture review

- [x] Review the current frontend directory structure.
- [x] Review Expo Router organization and screen responsibilities.
- [x] Review the separation between shared and feature-specific components.
- [x] Review naming conventions across components, screens, stores, types and utilities.
- [x] Review component responsibilities and duplicated logic.
- [x] Review Zustand store organization and data integrity.
- [x] Identify potential issues before introducing local persistence.
- [ ] Define consistent architectural conventions for future development.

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
  
### Targeted improvements

### Targeted improvements

- [x] Review the findings from the architectural audit.
- [x] Prioritize changes that improve maintainability or prevent functional issues.
- [ ] Reorganize files and components where justified.
- [ ] Improve inconsistent naming where necessary.
- [ ] Complete integrated authentication verification before persistence.
- [ ] Improve workout data integrity and numeric input validation.
- [ ] Define exercise catalog compatibility with historical workouts.
- [ ] Define account ownership and isolation requirements for persistence.
- [ ] Define persistence boundaries and data validation requirements.
- [ ] Run automated tests after structural changes.
- [ ] Run TypeScript and ESLint checks.
- [ ] Verify that existing functionality remains unchanged.

### Authentication reliability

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
- [ ] Batch 7 — Integrated authentication verification.

Pending manual verification:

- Verify that an expired refresh token ends the session when refresh is attempted.

Deferred improvements:

- Remove the circular dependency between the authentication store and initialization service when justified.
- Consider preserving the original deep-link destination through authentication.
- Consider continuous backend availability monitoring.
- Review remaining npm dependency security warnings separately.
- Resolve the two existing WeekDays warnings during M4.1.
- Review SQLAlchemy logging and disable sensitive SQL parameter output.
- Isolate backend test JWT signing credentials from development credentials.
  
### Development approach

- Review the existing architecture before making structural changes.
- Introduce automated tests before substantial refactoring.
- Avoid reorganizing files purely for stylistic reasons.
- Keep the current UI and working functionality.
- Prioritize improvements that will benefit upcoming milestones.
- Leave advanced component and end-to-end testing for later.

**Completion criteria:** The frontend has a consistent architecture, a working automated test suite for its core business logic and a reliable foundation for local persistence.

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

The core workout functionality, automated tests and frontend CI are in place.
Authentication Batches 1–6 are complete and verified.

The next priority is Batch 7 — Integrated authentication verification.

Before introducing local persistence, complete the remaining essential
architectural and workout data integrity improvements without unnecessary refactoring.

### Development order

1. Complete integrated authentication verification (Batch 7).
2. Address essential workout data integrity and validation improvements.
3. Define account ownership and historical exercise catalog compatibility.
4. Review persistence requirements and complete final M3.1 verification.
5. M4 — Local Persistence.
6. M4.1 — Training Activity and Consistency.
7. M5 — Workout Overview.