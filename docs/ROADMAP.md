# GymReact — Development Roadmap

## Project Goal

Build a workout-tracking application using React Native, Expo Router, TypeScript and Zustand, with FastAPI and PostgreSQL as the backend.

The current priority is completing the frontend workout experience before integrating workout data with the backend.

Development should be incremental, preserving existing functionality and avoiding unnecessary refactoring.

---

## Current State — November 2026

### Already implemented

- Authentication, onboarding and navigation.
- Light and dark themes.
- Frontend exercise catalog and exercise detail screens.
- Multiple independent workout sessions.
- Creating, reopening, switching and editing workouts.
- Exercise selection, configuration and notes.
- Repetition and weight logging.
- Workout completion with timestamp and optional effort rating.
- Editing completed workouts while preserving completion information.
- Basic Home workout list.
- Automatic exercise completion indicators.
- Logged and target set counts.
- Workout and exercise navigation controls.

### Current limitations

- Workout sessions are stored in memory.
- Home does not yet filter workouts by date.
- Workout cards and summary statistics are pending.
- Freestyle displays today's date instead of the session date.
- Exercise Overview scrolling needs correction.
- Duration-based logging is not implemented.
- Workout renaming is not available through the UI.
- Workout Overview, exercise history and saved routines are pending.
- Final static checks are pending.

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

- [ ] Correct Exercise Overview scrolling.
- [ ] Remove unused imports, state and temporary logs.
- [ ] Run final TypeScript and lint checks.
- [ ] Verify exact completion metadata preservation.

Session date handling will be addressed during M3. Local persistence remains part of M4.

---

## M3 — Home Integration

**Goal:** Turn Home into a date-based view of performed workouts.

### Already implemented during M2

- [x] Display completed and unfinished workouts.
- [x] Open workout sessions from Home.
- [x] Support multiple workout sessions.
- [x] Provide a basic empty state.
- [x] Keep the floating Add Workout button.

### Remaining tasks

- [ ] Filter workouts by the selected calendar date.
- [ ] Display the selected date and number of workouts.
- [ ] Add an empty state for dates without workouts.
- [ ] Sort workouts consistently.
- [ ] Create reusable workout cards.
- [ ] Connect the calendar's Add Workout action.
- [ ] Display the correct session date when reopening a workout.
- [ ] Verify light and dark themes.

### Workout card design

All workout cards should include:

- Workout name.
- Dumbbell icon.
- Workout status.
- Navigation chevron.
- Rounded corners and consistent spacing.
- Existing theme colours.

Completed workout cards should also display:

- Number of exercises.
- Number of logged sets.
- Workout duration.
- Muscle groups trained.

Unfinished workout cards should also display:

- Number of completed exercises.
- Total number of exercises.
- Exercise completion progress bar.

### Technical considerations

- Reuse exerciseProgress.ts for exercise completion and logged set calculations.
- Define how workout duration should be calculated.
- Handle empty workouts and unavailable exercise catalog entries.
- Avoid storing statistics that can be calculated from existing workout data.

**Completion criteria:** Users can select a date, view their workouts and relevant statistics, and open any workout directly from Home.

---

## M4 — Local Persistence

**Goal:** Prevent workout data from disappearing when the application closes.

- [ ] Choose a suitable local persistence solution.
- [ ] Persist the workout session collection.
- [ ] Restore sessions when the app restarts.
- [ ] Preserve unfinished workouts.
- [ ] Preserve completed workouts and subsequent edits.
- [ ] Handle storage initialization and possible errors.
- [ ] Test persistence on the Android emulator.

**Completion criteria:** Workout data survives application restarts without requiring the backend.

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

**Goal:** Review the frontend before backend integration.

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
- Validate the frontend before backend integration.
- Keep `docs/DEVLOG.md` updated with completed work and important decisions.
- Update this roadmap as milestones are completed or priorities change.

---

## Immediate Priority

**M3 — Home Integration**

Build on the basic workout list implemented during M2.

Start by connecting the workout list to the selected calendar date, then introduce reusable workout cards with statistics and exercise completion progress.

Keep the existing Home design and theme.

After completing M3, continue with M4 — Local Persistence.