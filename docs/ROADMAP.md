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
- Automatic exercise completion indicators.
- Logged and target set counts.
- Workout and exercise navigation controls.
- Assigned workout dates, independent of creation and completion timestamps.
- Home workout list filtered by the selected date.
- Shared date selection between the weekly and monthly calendars.
- Navigation between previous and future weeks and months.
- Calendar indicators based on actual workout sessions.

### Current limitations

- Workout sessions are stored in memory.
- Creating workouts for a selected date is not connected to the UI yet.
- Freestyle still displays today's date instead of the assigned workout date.
- Workout cards and summary statistics are pending.
- Hero statistics still use mock data.
- Workout deletion is not implemented.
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

- [x] Correct Exercise Overview scrolling.
- [x] Remove unused imports, state and temporary logs.
- [ ] Run final TypeScript and lint checks.
- [ ] Verify exact completion metadata preservation.
- [ ] Prevent accidental changes to completion metadata when calling `completeWorkout()` on an already completed session.

The remaining checks will be reviewed before completing M3.
Local persistence remains part of M4.

---

## M3 — Home Integration & Dashboard

**Goal:** Turn Home into a date-based view of performed workouts and useful training statistics.

**Status:** In progress — 3 of 7 steps completed.

### Already implemented during M2

- [x] Display completed and unfinished workouts.
- [x] Open workout sessions from Home.
- [x] Support multiple workout sessions.
- [x] Provide a basic empty state.
- [x] Keep the floating Add Workout button.

### Step 1 — Workout dates

- [x] Add `workoutDate` to the workout session model.
- [x] Keep the workout date separate from `startedAt` and `completedAt`.
- [x] Create shared local-date utilities.
- [x] Validate workout dates.
- [x] Prevent the creation of workouts with future dates at store level.
- [x] Return the new session ID from `startWorkout()`.

### Step 2 — Home filtering

- [x] Filter workouts by the selected calendar date.
- [x] Display the selected date and number of workouts.
- [x] Sort workouts consistently.
- [x] Add an empty state for dates without workouts.
- [x] Include both completed and unfinished sessions.

### Step 3 — Calendar integration

- [x] Improve navigation between weeks.
- [x] Remove the original three-week navigation limitation.
- [x] Preserve the selected date when navigating.
- [x] Connect the weekly and monthly calendars to the same date store.
- [x] Replace mock calendar data with actual workout sessions.
- [x] Create a shared utility for workout activity by date.
- [x] Display indicators for completed and unfinished workouts.
- [x] Keep today and the selected date visually distinct.
- [x] Add a Today action to both calendars.
- [x] Manually test calendar navigation and date selection.

### Step 4 — Workout creation

- [ ] Connect the calendar's Add Workout button to Freestyle.
- [ ] Connect the floating activity menu to the selected date.
- [ ] Display the selected date in the activity menu.
- [ ] Allow users to log workouts for previous dates.
- [ ] Disable workout creation for future dates.
- [ ] Prevent accidental duplicate creation from rapid taps.
- [ ] Use the session ID returned by `startWorkout()`.
- [ ] Display the assigned workout date in Freestyle.
- [ ] Return to the workout's assigned date when leaving Freestyle.

### Step 5 — Workout cards

- [ ] Create a reusable workout card component.
- [ ] Create shared utilities for workout summary statistics.
- [ ] Display workout name, status, icon and navigation chevron.
- [ ] Display the number of exercises and fully logged sets.
- [ ] Display the muscle groups trained.
- [ ] Display exercise completion progress for unfinished workouts.
- [ ] Handle empty workouts and missing exercise catalog entries.
- [ ] Preserve the existing theme and visual style.

Workout duration will be added later, once there is a reliable way to record it.

### Step 6 — Dashboard and Home layout

- [ ] Replace the mock Hero statistics with actual workout data.
- [ ] Display the weekly training goal using the onboarding profile.
- [ ] Display the number of training days completed this week.
- [ ] Display completed workouts this week.
- [ ] Display total completed workouts.
- [ ] Improve the empty state for new users.
- [ ] Improve the empty state for dates without workouts.
- [ ] Handle unavailable profile data without displaying misleading statistics.
- [ ] Make Home use one vertical scrolling list.
- [ ] Keep the floating activity button accessible.

### Step 7 — Cleanup and verification

- [ ] Add workout deletion with confirmation.
- [ ] Handle deleting both completed and unfinished workouts.
- [ ] Review the remaining M2 follow-ups.
- [ ] Remove unused imports, state and temporary debugging code.
- [ ] Verify calendar navigation across month and year boundaries.
- [ ] Verify workout creation, editing, completion and deletion.
- [ ] Verify light and dark themes.
- [ ] Run TypeScript and lint checks.
- [ ] Manually test the complete flow on Android.

### Technical decisions

- Use `workoutDate` when grouping workouts by calendar date.
- Keep `startedAt` and `completedAt` as timestamps.
- Reuse `exerciseProgress.ts` for exercise completion and logged set calculations.
- Calculate statistics from existing workout data rather than storing them separately.
- Only count fully logged sets in workout statistics.
- Muscle groups trained are derived from exercises with at least one logged set.
- Weekly training goals count distinct days with at least one completed workout.
- Multiple workouts on the same day count as one training day.
- Training weeks run from Monday to Sunday.
- Do not use the time between creation and completion as the actual workout duration.
- Keep the existing calendar components until M4.1.

**Completion criteria:** Users can browse dates, create and manage workouts, view useful workout summaries and see basic training statistics directly from Home.

---

## M4 — Local Persistence

**Goal:** Prevent workout data from disappearing when the application closes.

- [ ] Choose a suitable local persistence solution.
- [ ] Persist `activeSession` and the workout session collection.
- [ ] Restore sessions when the app restarts.
- [ ] Preserve unfinished workouts.
- [ ] Preserve completed workouts and subsequent edits.
- [ ] Associate locally stored workouts with the correct user.
- [ ] Prevent workout data from being shared between different accounts.
- [ ] Handle logout and login without losing stored workouts.
- [ ] Handle storage initialization and possible errors.
- [ ] Wait for stored data to load before displaying empty states and statistics.
- [ ] Consider how to handle future changes to the stored data model.
- [ ] Test persistence on the Android emulator.

**Completion criteria:** Workout data survives application restarts, remains associated with the correct user and can be accessed without requiring the workout backend.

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

**M3 — Home Integration & Dashboard**

Steps 1–3 are completed. Workout dates, Home filtering and calendar integration are working.

Continue with:

1. Selected-date workout creation and navigation.
2. Reusable workout cards and summary statistics.
3. Real Hero statistics and Home layout improvements.
4. Workout deletion, cleanup and final verification.

After completing M3, continue with:

- M4 — Local Persistence.
- M4.1 — Training Activity & Consistency.
- M5 — Workout Overview.

Local persistence remains the priority before introducing advanced statistics, saved routines or workout backend integration.