# Dev Log

## 2026-12-29

### Batch 7 — Integrated authentication verification

- Completed integrated authentication testing on the Android emulator.
- Verified login, session restoration and automatic token refresh.
- Temporarily reduced token lifetimes to test expired access and refresh tokens without modifying `.env`.
- Verified session cleanup when an expired refresh token is rejected.
- Tested offline access, retry behaviour and recovery after restoring backend connectivity.
- Verified that existing workouts and recorded sets are preserved during successful authentication recovery.
- Tested online and offline logout, account switching and account isolation.
- Verified registration, onboarding and protected navigation.
- Used React Native DevTools to reproduce an interrupted authentication initialization and verify session recovery.
- Restored the original backend token lifetimes.
- Improved the authentication loading and recovery screen.
- Created a reusable `AuthInitializationScreen` component with theme support, a loading indicator and custom retry and sign-out buttons.
- Simplified the root index route by separating presentation from authentication logic.

#### Verification

- Jest: 499 passing tests across 12 test suites.
- TypeScript: no errors.
- ESLint: no errors and two existing calendar warnings.
- Previous backend verification: 47 passing tests, including 22 authentication tests.

#### Remaining findings

- The weekly training goal can remain in a loading state during offline startup.
- Workout notes preservation during authentication recovery still requires explicit verification.
- Legacy JWT rejection is covered by automated tests, although the origin of the old emulator credentials could not be confirmed manually.

### M3.1 — Phase 1 completed

Completed the seven authentication reliability batches.

Reviewed the remaining architectural improvements and workout data integrity requirements before introducing local persistence.

Reorganized the remaining M3.1 work into four phases:

- Workout integrity and validation.
- Targeted refactoring and architectural improvements.
- Persistence architecture preparation.
- Final milestone verification.

**Next step:** Phase 2 — Workout integrity and validation.


### Batch 6 — Backend token security

- Reviewed the existing backend authentication implementation.
- Improved test database safeguards and removed database connection logs from the test configuration.
- Added authentication security regression tests before updating the production code.
- Replaced timing-dependent tests with deterministic token expiration tests.
- Centralized JWT generation and validation.
- Introduced explicit access and refresh token purposes to prevent interchangeable usage.
- Improved token expiration, subject and account identifier validation.
- Added account existence verification during authentication and token refresh.
- Updated the authentication dependency to return the validated User instance.
- Updated the protected user and profile endpoints accordingly.
- Improved refresh request validation and authentication error handling.
- Preserved existing frontend API contracts and temporary backend failure recovery behaviour.
- Fixed implementation errors identified during regression testing.
- All 47 backend tests passed, including 22 authentication tests.
- Completed the final code review with no blockers identified.
- Identified future improvements related to SQLAlchemy logging and test JWT secret isolation.

### Batch 5 — Authentication initialization and recovery

- Resumed the work started on December 3, fixed the remaining issues and completed Batch 5.
- Completed the final verification and committed the authentication changes and Expo dependency updates separately.
- See [Update — 2026-12-29](#update--2026-12-29) for implementation details and verification results.


## 2026-12-03

- Continued working on the authentication reliability improvements (Batch 5).
- Introduced shared token refresh coordination for API requests and authentication initialization.
- Improved session ownership protection across asynchronous authentication operations.
- Implemented a centralized authentication initialization lifecycle with cancellation, timeout and retry support.
- Integrated authentication initialization into the root layout.
- Implemented account identity validation, profile readiness, offline access and protected navigation.
- Added authentication and initialization regression tests.
- Identified several test failures that required further investigation before completing Batch 5.

### Update — 2026-12-29

- Resumed and completed the remaining parts of Batch 5.
- Corrected account identity validation, initialization cancellation and timeout handling.
- Resolved the remaining authentication regression test failures.
- Added an offline toolbar with retry and sign-out actions.
- Added user-facing credential storage failure notices.
- Simplified authentication navigation and resolved the logout navigation issue.
- Improved the login transition and removed redundant navigation logic.
- Removed potentially sensitive authentication error logs.
- Updated Expo SDK 58 dependencies.
- Manually verified login, logout, offline access, reconnection, workout retention, account switching, dark mode, calendar navigation and protected deep links.
- All 499 tests passed across 12 test suites.
- TypeScript and lint checks passed, with two existing calendar warnings.
- Expo Doctor passed all 20 checks.
- Next step: Batch 6 - Backend Token Security.

## 2026-12-01

- Completed Batch 4 of the authentication reliability improvements.
- Replaced automatic Zustand authentication persistence with explicit credential storage operations.
- Added validation for stored credentials while maintaining compatibility with existing sessions.
- Protected authentication state against stale storage reads and writes.
- Serialized credential writes and logout operations to prevent storage race conditions.
- Added explicit storage operation results and failure handling.
- Decoupled authentication and token refresh from persistent storage operations.
- Added 98 new tests covering credential restoration, storage failures, concurrent operations and account isolation.
- All 415 tests passed across 12 test suites.
- TypeScript and lint checks passed, with two existing calendar warnings.
- Manually verified session restoration, logout, account switching and backend unavailability.
- Next step: Batch 5 - Bootstrap and Recovery.
  
## 2026-11-30

- Made local logout immediate and centralized session cleanup.
- Added session ownership protection across authentication,
  profile loading, onboarding, API requests and bootstrap.
- Replaced the refresh queue with session-owned shared promises.
- Prevented duplicate onboarding submissions.
- Extracted authentication bootstrap from the root layout.
- Added 51 authentication and API regression tests.
- TypeScript and all 10 test suites pass (264 tests expected).
- Resolved the root layout ESLint warning. Two existing
  calendar warnings remain.
- Manually verified login, logout, session restoration and onboarding.
- Completed Batch 3 — Refresh reliability and temporary failure recovery.
  - Preserved sessions during temporary network and backend failures.
  - Added shared refresh response validation and a 15-second timeout.
  - Improved concurrent refresh recovery and delayed 401 handling.
  - Updated loadMe() and bootstrap to preserve sessions on recoverable errors.
  - Limited automatic credential-based logout to refresh credential rejection.
- Preserved session ownership and bootstrap cancellation guarantees.
- Expanded authentication and API regression coverage from 51 to 104 tests.
- Passed full frontend tests and static checks.
- Manually verified backend outages, session restoration and explicit logout.
- Confirmed that workouts remain in memory until M4.
  
Pending:
- Manual verification with an expired refresh token.
- Credential storage reliability (Batch 4).
- Automatic startup recovery and authentication navigation (Batch 5).
- Backend token security (Batch 6).
- Integrated authentication verification (Batch 7).
  
## 2026-11-29

- Started M3.1 by reviewing and testing the current application.
- Decided to upgrade Expo from SDK 54 to SDK 58 before implementing
  automated tests and local persistence.
- Created a separate Git branch for the SDK migration.
- Successfully upgraded to SDK 55 and updated the related dependencies
  and Expo configuration.
- Passed Expo Doctor and TypeScript checks. The existing ESLint warning
  in the root layout remains.
- Fixed an emulator storage issue and increased its storage to 16 GB
  and RAM to 4 GB.
- Manually tested the application after the upgrade. Everything seems
  to work as expected.
- Noticed a white strip during some navigation transitions, particularly
  when closing the monthly calendar or the exercise screen.
  We will investigate this after reaching SDK 58.
- Upgraded to SDK 57 and updated the related dependencies.
- Continued experiencing stability and connectivity issues
  with the Android emulator.
- Recreated the virtual device using Android 15, but the
  problems persisted.
- Identified crashes in Android system applications and
  connectivity services.
- Updated Android Emulator from 36.2.12 to 37.3.10 and
  Android SDK Platform-Tools from 36.0.0 to 37.0.3.
- The emulator now runs much more smoothly, and GymReact
  is working again without additional application changes.
- Passed dependency compatibility, TypeScript and all
  21 Expo Doctor checks.
- ESLint reports no errors and the same three known warnings.
- Manually tested the application on SDK 57.
  Everything seems to work as expected.
- The two previously identified navigation glitches remain.
- Upgraded to Expo SDK 58, React Native 0.88.1 and React 19.3.
- Updated Jest to version 30 and aligned the testing dependencies.
- Made minor compatibility changes to the authentication layout,
  tab navigation and exercise screen.
- Replaced the deprecated initialRouteName setting with anchor.
- Updated Axios from 1.13.1 to 1.21.1 to address security vulnerabilities.
- Passed dependency compatibility, TypeScript and all
  20 Expo Doctor checks.
- ESLint reports no errors and the same three known warnings.
- Manually tested the application on SDK 58.
  Everything tested seems to work as expected.
- Confirmed that workout sessions are lost after logout.
  This is expected until local persistence is implemented in M4.
- Reviewed the remaining dependency vulnerabilities and
  evaluated the proposed npm audit fixes.
- Applied npm audit fixes without forcing breaking dependency changes.
- Reduced the total audit findings from 44 on SDK 54 to 22 on SDK 58.
- Resolved all high and critical severity findings.
- Only three moderate findings remain when excluding dev dependencies.
- Left the remaining glob and minimatch vulnerabilities pending
  compatible upstream updates.
- Passed dependency compatibility, TypeScript and all
  20 Expo Doctor checks after the security updates.
- ESLint reports no errors and the same three known warnings.
- Manually tested the application again after the security updates.
- Investigated two navigation transition glitches in dark mode.
- Connected Expo Router's navigation theme to the custom app theme.
- Resolved the white strip when closing the exercise details screen.
- Identified an exposed root stack background during calendar
  dismissal using a temporary colour-marker test.
- Applied a dynamic theme background behind the root navigator.
- Verified that the white flashes no longer appear.
- TypeScript passes and ESLint reports no errors and the
  same three known warnings.
- Configured Jest 30 using the Expo testing preset.
- Added npm scripts for running tests and watch mode.
- Defined a feature-based test directory structure.
- Added the first unit test for exercise progress validation.
- Verified TypeScript transformation and import alias resolution.
- Extended ESLint to include the tests directory.
- Successfully passed the first automated test.
- TypeScript passes without errors.
- ESLint reports no errors. An uncached lint run revealed
  an additional Axios warning, pending further review.
- Documented the testing commands in the mobile README.
- Set up Jest and organized frontend tests by feature.
- Added unit tests for exercise progress, date handling,
  the exercise catalog and workout session management.
- Added tests for workout summaries, statistics and calendar activity.
- Verified date handling across three timezones, including DST boundaries.
- All 213 tests across 8 suites pass.
- TypeScript passes and no new lint warnings were introduced.
- Configured GitHub Actions for frontend CI using Node 26.
- Verified TypeScript, ESLint and all 213 tests on GitHub.
- First CI run passed in 53 seconds.
  
Next:
- Set up GitHub Actions for frontend CI.
- Add authentication tests and improve account lifecycle management.
- Prepare for local workout persistence.

## 2026-11-28

- Continued working on the Home screen and workout session management.
- Connected both workout creation entry points to the selected calendar date.
- Prevented workout creation on future dates and duplicate sessions caused by rapid taps.
- Updated the Freestyle screen to display the assigned workout date and preserve the selected date when returning Home.

### Home and Calendar

- Redesigned the weekly calendar with a month/year header, circular date selection and activity indicators.
- Integrated the selected date, workout count and Add Workout action into the calendar.
- Preserved weekly navigation and shared date selection with the monthly calendar.
- Created reusable workout cards showing session status, exercise counts, logged sets and muscles trained.
- Added exercise completion progress bars to unfinished workouts.
- Replaced the mock dashboard statistics with real workout data:
  - Weekly training days against the user's training goal.
  - Logged sets from completed workouts during the current week.
  - Total completed workouts.
- Added contextual colours and messages depending on weekly goal progress.
- Improved Home scrolling and empty states while keeping the floating activity button accessible.

### Workout Session Management

- Added workout deletion by session ID with a confirmation dialog.
- Supported deletion of both active and stored workout sessions.
- Prevented repeated workout completion from overwriting existing completion metadata.

### Reliability and Cleanup

- Added error handling for failed profile requests to prevent the weekly goal from remaining in a loading state.
- Added current-date refresh when the application resumes, regains focus or reaches midnight.
- Cleaned up unused variables, imports and other ESLint warnings.
- ESLint now reports zero errors and one remaining warning.
- Deferred the root layout effect dependency warning for a focused authentication review.

### Testing

- Manually tested the calendar redesign, workout cards and workout deletion.
- Reviewed the workout statistics, date handling and session lifecycle.
- Final TypeScript verification and some Android edge-case checks remain pending.
- Actual midnight rollover and exact completion metadata preservation still need explicit verification.

### Next Steps

- Perform a read-only review of the frontend architecture, naming conventions and code organization.
- Review authentication and readiness for local persistence.
- Introduce automated tests for the workout store and core utility functions.
- Apply targeted architectural improvements where necessary.
- Continue with local persistence.
  
## 2026-11-27

- Started working on M3 — Home Integration & Dashboard.
- Reviewed the Home screen and discussed how the calendar, workout cards and training statistics should work.

### Workout dates and Home

- Added `workoutDate` to the workout session model.
- Kept the workout date separate from the creation and completion timestamps.
- Created shared utilities for handling local dates.
- Home now displays workouts for the selected date.
- Added the selected date, workout count and consistent sorting.
- Added an empty state for days without workouts.

### Calendar

- Improved week navigation so users can browse previous and future weeks without the original three-week limitation.
- Fixed an issue where the selected date was being reset.
- Connected the weekly and monthly calendars to the same selected date in Zustand.
- Replaced the mock calendar data with actual workout sessions.
- Added green and warning indicators for completed and unfinished workouts.
- Added a Today action to both calendars.
- Fixed some rendering issues introduced while updating the calendar components.

### Decisions

- Users will be able to log workouts for previous dates, but not future dates.
- The calendar's Add Workout button will start a freestyle workout directly.
- The floating `+` button will remain a general activity menu.
- Home statistics will be calculated from actual workout data rather than mock values.
- Weekly training goals will use the training frequency selected during onboarding.
- The unified calendar, activity heatmap and training streaks will be implemented after local persistence.
- Workout duration will not be calculated from creation and completion timestamps, as these may not represent the actual training time.

### Testing

- Manually tested date selection, week navigation and returning to today.
- Verified that both calendars update the workout list on Home.
- Tested completed and unfinished workout indicators.
- The first three steps of M3 are now working.

### Next steps

- Connect both workout creation entry points to the selected date.
- Display the assigned workout date in Freestyle.
- Create reusable workout cards with exercise progress, logged sets and muscle groups.
- Replace the mock Hero statistics and improve the Home layout.
- Add workout deletion and complete the remaining cleanup and verification.
- Continue with M4 — Local Persistence.

Workout sessions are still stored in memory.

## 2026-11-26

- Continued working on the Freestyle Workout and finished M2 — Workout Session Lifecycle.
- Workouts can now be created, reopened and edited independently.
- Added a basic workout list to Home, showing both completed and unfinished sessions.
- Updated the navigation between Freestyle, Exercise Picker and individual exercises to work with session IDs.
- Completed workouts remain editable without changing their original completion timestamp or effort rating.
- Added a Done button for completed workouts and a back arrow to leave unfinished workouts and resume them later.

- Added exercise progress tracking:
  - Created a shared utility to calculate exercise completion.
  - Added Not started, In progress and Completed indicators.
  - The exercise table now displays logged sets against target sets.
  - Weight is optional for both repetition-based and duration-based exercises.
  - Added a Done button to the individual exercise screen.

- Manually tested workout creation, completion, reopening, editing, exercise logging and navigation.
- Reviewed the implementation and identified some minor improvements.

### Decisions

- Home will display performed workouts, while the Workout tab will be used for saved routines and templates.
- Exercise completion is calculated from the logged sets rather than stored separately.
- The exercise tracking type will determine whether the user logs repetitions or duration, with optional weight in both cases.
- Users can complete a workout even if some exercises are unfinished.

### Next steps

- M3 — Home Integration.
- Replace the current workout list with workout cards.
- Connect the workout list to the calendar.
- Display workout statistics, muscle groups and exercise completion progress.
- Correct the date displayed when reopening previous workouts.
- Implement local persistence after finishing Home integration.

Workout sessions are still stored in memory. Duration logging, exercise history and saved routines remain pending.

## 2026-11-09

- Continued working on the Freestyle Workout, focusing on how workout sessions should be stored and managed.
- Reviewed the existing implementation and organized the remaining development into milestones in `docs/ROADMAP.md`.
- Decided to move away from the original model of storing only one active and one completed workout.

### Workout architecture

- Clarified the difference between Workout Sessions, reusable Routines and Exercises.
- A Workout Session represents an actual training session, while a Routine will be a reusable template.
- Decided that completed workouts should remain editable, including the ability to add or modify sets.
- Workouts will eventually appear on Home, associated with the selected date, showing whether they are completed or still in progress.
- Completing a workout should return to Home rather than opening a separate summary screen.
- Workout Sessions will have their own Overview, with a name, optional instructions, muscles worked and other session information.
- Exercises will have their own Overview and History, building on the existing exercise detail page.
- Decided to implement local persistence before connecting workout data to FastAPI.

### M1 — Workout Session Data Model

- Extended `WorkoutSession` with a name, optional instructions, completion timestamp and effort rating.
- Moved the effort rating into the shared workout types, using a 1–7 scale.
- Updated Zustand to support multiple workout sessions without overwriting previous ones.
- Kept `activeSession` for the workout currently being edited, while storing previous sessions in a separate `sessions` collection.
- Added `openWorkout(sessionId)` to reopen an existing session and `updateName()` to rename it.
- Updated the Freestyle Workout, Exercise Picker, exercise screen and Workout Completion Modal to work with the updated session model.
- Kept the existing exercise configurations and logged sets independent for each workout.
- Continued using in-memory state for now, without permanent storage.

### Testing

- Verified that completing a workout and starting another creates a new, empty session.
- Confirmed that completed and unfinished workouts can coexist in the store.
- Checked that previous sessions retain their exercise configurations, set IDs, repetitions and weights.
- Confirmed that completing a workout no longer overwrites earlier sessions.
- `openWorkout()` and `updateName()` are implemented, but their user-facing behavior still needs testing once the corresponding controls are added.
- Switching between sessions and editing completed workouts still need further verification.

### Next — M2: Workout Session Lifecycle

- Review and test `openWorkout()`, especially when switching between unfinished and completed sessions.
- Add a way to reopen existing workouts.
- Allow users to edit completed workouts without changing their completion timestamp.
- Connect workout completion to navigation back to Home.
- Review the exercise Done button and navigation behavior.
- Test switching between multiple sessions without losing or duplicating data.
- Continue with Home integration and local persistence in the following milestones.
- Keep the remaining frontend cleanup tasks for later, before backend integration.

## 2026-10-10

- Continued working on the Freestyle Workout. Spent most of the day getting the workout session, exercise configuration and set tracking working together.

- **Workout session and Zustand**
  - Added Zustand to manage the active workout.
  - Created the types for `WorkoutSession`, `WorkoutExercise` and `WorkoutSet`.
  - Implemented starting a workout, adding exercises and removing them.
  - Connected the Exercise Picker so multiple exercises can be added to the current session.
  - Fixed an issue with `crypto.randomUUID()` on Android by using `expo-crypto`.
  - Everything is still stored in memory. No database or permanent storage yet.

- **Freestyle Workout screen**
  - Replaced the old exercise cards with a table showing Exercise, Sets, Reps and Rest.
  - Added a small image placeholder for each exercise.
  - Added a three-dot menu to remove exercises or edit their configuration.
  - Added confirmation before removing an exercise.
  - Kept the Add Exercise button below the list.
  - Added a Complete Workout button.

- **Exercise configuration**
  - Created an exercise type and added default configurations to the mock exercise catalog.
  - Exercises now have default sets, repetition ranges and rest times.
  - Added an `ExerciseConfigModal` to edit those values during a workout.
  - Connected the configuration to Zustand, so changes are reflected in the Freestyle table and exercise detail screen.
  - Kept the catalog defaults separate from the active workout configuration.
  - Made sure changing the target number of sets doesn't delete sets that have already been logged.
  - Also handled adding the same exercise more than once to a workout.

- **Logging sets**
  - Started implementing actual set tracking in the exercise detail screen.
  - Added editable repetitions and weight for individual sets.
  - Repetitions use whole numbers, while weights support decimals with either a comma or a dot.
  - Added the store actions needed to update sets and create additional ones.
  - Tested changing exercise configurations and logging values. Everything seems to stay synchronized.
  - Duration-based exercises, such as planks, will need slightly different inputs later.

- **Workout notes and completion**
  - Connected the Notes tab to Zustand. Notes are updated as you type, without needing a Save button.
  - Made the Complete Workout button appear only on the Exercises tab.
  - Created a separate `WorkoutCompletionModal` component.
  - Added an optional difficulty rating: Easy, Moderate, Hard or Maximum effort.
  - The modal also allows adding or reviewing workout notes.
  - Added Cancel, Skip and Continue actions.
  - Tested the modal and notes synchronization.
  - Completing a workout is not functional yet. The modal currently closes without saving or clearing the session.

- **Testing**
  - Tested adding and removing exercises, editing configurations and logging sets in the Android emulator.
  - Checked that changing the target sets doesn't remove previously entered values.
  - Tested the completion modal and the Notes tab.
  - So far, the main workout flow seems to be working as expected.

- **Next**
  - Implement the actual `completeWorkout()` action in Zustand.
  - Create a workout summary screen.
  - Connect the completion modal to the summary without losing the workout data.
  - Add local persistence and workout history.
  - Later, connect everything to the FastAPI backend and PostgreSQL.
  - Add proper tracking for duration-based exercises.
  - Review the remaining small UI issues and cleanup tasks.

- Continued working on the Freestyle Workout
  - Started implementing the active Workout Session
  - Added Zustand to manage the workout state
  - Created the types for `WorkoutSession`, `WorkoutExercise` and `WorkoutSet`
  - Added `startWorkout`, `addExercise` and `removeExercise`
  - For now everything is stored in memory, nothing is saved permanently

- Connected the Exercise Picker to the workout
  - Can now select multiple exercises
  - `Add exercises` adds the selected exercises to the active session
  - Going back to Freestyle shows the exercises that were added
  - Fixed an issue with `crypto.randomUUID()` on Android using `expo-crypto`

- Updated the Freestyle Workout screen
  - Replaced the previous exercise cards with a table
  - Added columns for Exercise, Sets, Reps and Rest
  - Added a small image placeholder for each exercise
  - The values are still empty since the exercise configuration is not implemented yet
  - Kept the Add Exercise button below the list
  - Added a Complete Workout button, not functional yet

- Exercise management
  - Added a three-dot button to each exercise row
  - Can remove an exercise from the active workout
  - Added a confirmation before removing it
  - Tested adding and removing exercises in the Android emulator
  - Seems to be working fine for now

- Next:
  - Make Sets, Reps and Rest editable
  - Connect the exercise configuration to Zustand
  - Start logging actual sets with weight and repetitions
  - Update the Freestyle table when the exercise configuration changes
  - Eventually implement completing and saving workouts
  - Review the small UI/cleanup issues left from the previous days
  - 
## 2026-10-07

- Continued the Exercise Picker
  - Moved the mock exercise list to `src/mocks/exercises.mock`
  - Expanded the mock library with more exercises
  - Added Muscle and Equipment data to the exercises
  - Search now filters the exercise list
  - Added Muscle and Equipment filter buttons
  - Filters can work together with search
  - Decided not to add a Type filter for now

- Created `FilterSelectModal`
  - Reusable for both Muscle and Equipment
  - Shows the available filter options
  - Selecting an option updates the exercise list
  - `All` clears the filter
  - Modal styling/dismiss behaviour still needs some work

- Exercise navigation
  - Added a generic exercise page/template
  - Exercise rows can open the exercise page
  - Decided exercises should be data, not separate React components/pages
  - Later the exercise page should receive an exercise ID and load the corresponding exercise
  - `+` will eventually add the selected exercise to the current workout instead of opening its information page

- Workout structure / ideas
  - Workout tab should eventually be a landing page for saved routines/programs, not the Exercise Library
  - A Routine is a reusable workout template
  - A Program can organize/schedule multiple routines
  - A Workout Session is the actual workout performed on a particular day
  - Freestyle creates an empty Workout Session
  - Keep the current `workout/` route structure for now

- Reviewed the current frontend structure with Codex
  - Current route/component structure is generally OK
  - Keep `ExerciseContainer` and `ExercisePickerRow` separate
  - Generic `Container` is still useful, but some usages can probably become normal `View`s
  - Possible future rename from `Container` to `SurfaceCard`
  - Found a few small UI/interaction/cleanup issues to review later
  - No large refactor needed

- Next:
  - Finish/polish `FilterSelectModal`
  - Review the small issues found in the frontend review
  - Small `Container` cleanup if it still makes sense
  - Pass exercise identity to the exercise page
  - Make `+` actually add an exercise to the Freestyle Workout
  - Decide the simplest local state for the active Workout Session
  - Start experimenting with sets/reps/weight/rest logging
  
## 2026-10-06

- Started building the Freestyle Workout page
  - Added the workout title/date
  - Created `ExerciseContainer`
  - For now it shows:
    - exercise image/placeholder
    - exercise name
    - short summary (`3×10 · 20kg · 2 min rest`)
    - options button
  - Added some mock exercises to test the layout
  - Added `+ Add Exercise`
  - Tested the design in light/dark mode
  - Using the neon/highlight color mainly for actions/accents

- Started the Exercise Picker
  - Added `exercise-picker.tsx` inside the Workout stack
  - `+ Add Exercise` opens the picker
  - Back returns to the Freestyle Workout
  - Created a smaller `ExercisePickerRow`
    - image/placeholder
    - exercise name
    - `+` button
  - Added around 10 fake exercises to see how a longer list looks
  - Tried `ScrollView`, then changed to `FlatList`
  - Removed the big `Container` around the list because it looked too heavy
  - List/header scrolling still needs some adjustment

- Some decisions/ideas
  - `ExerciseContainer` is for an exercise already in the workout
  - `ExercisePickerRow` is for choosing an exercise from the library
  - Don't build the backend/database yet
  - First figure out how exercise logging should work
  - Exercise page will probably need sets/reps/weight/rest plus previous history
  - Not every exercise will use the same data (weight/reps, bodyweight, time, assisted, etc.)
  - Would like exercise images and possibly videos/YouTube links later
  - Keep the design open for supersets, but don't implement them yet

- Next:
  - Fix the picker scrolling/header
  - Add the search bar
  - Search/filter the mock exercises
  - Make `+` actually add an exercise to the Freestyle Workout
  - Start experimenting with sets/reps logging
  
## 2026-10-05

- Refactored frontend theme architecture
  - Kept the existing ThemeProvider / useTheme architecture
  - Introduced semantic light/dark theme tokens:
    - background / surfaces
    - text / muted text
    - primary interaction colors
    - borders
    - success / warning / danger
    - highlight colors
  - Removed the unused legacy palette.ts
  - Removed the old experimental console theme after migrating its active consumers
  - Kept temporary compatibility aliases where Login/Register still depend on them

- Migrated shared UI components to semantic theme colors
  - BaseLayout
  - Container
  - Card
  - HeroStatsCard
  - SettingRow
  - WeekDays
  - Bottom tab navigation
  - Calendar
  - Profile

- Updated selected date styling
  - Removed old cyan / console-style selected states
  - WeekDays and Calendar now use the same semantic treatment:
    - surfaceSecondary fill
    - primary border
    - text foreground
  - Preserved all existing date selection and navigation behavior

- Added functional Dark Mode toggle to Profile
  - Uses the existing ThemeProvider directly
  - Switches between light and dark modes immediately
  - No additional Zustand store or context
  - No persistence yet; theme selection is session-only
  - Existing system-theme support remains available in ThemeProvider

- Updated Profile theme styling
  - Migrated remaining active Profile colors to semantic tokens
  - Restyled Logout from a large dark/red button to a neutral surface with danger-colored text/icon
  - Fixed dark-mode white borders around Profile caused by ScrollView margins exposing React Navigation's default background
  - Added a themed full-size wrapper without changing Profile layout

- Manually verified in emulator:
  - Light theme
  - Dark theme
  - Theme switching
  - Home
  - Profile
  - WeekDays
  - Bottom navigation
  - Selected dates no longer use the old cyan styling
  - Dark Profile background renders correctly

- Validation / TypeScript cleanup
  - Fixed the 5 active TypeScript errors in OnboardingReview.tsx
    - Updated stale snake_case field references to the current camelCase onboarding model
    - No onboarding types or behavior were changed
  - Excluded the archived app-example Expo starter code from TypeScript checking
    - app-example is not part of the active application
  - Active application TypeScript checks now pass
  - ESLint checks passed for migrated theme files
  - git diff --check passed

- Started Add Workout / Work Session flow
  - Added a floating `+` action to Home
  - Added an Add Work Session bottom sheet
  - Added current date to the Add Work Session sheet
  - Initial activity choices:
    - Freestyle Workout
    - Saved Routines
    - Measurements
    - Cardio
  - Freestyle Workout is the first functional activity choice
  - Other activity choices are currently UI placeholders

- Added initial Freestyle Workout navigation
  - Added a dedicated Freestyle Workout screen
  - Added a nested Stack under the existing Workout tab
  - Workout tab can now contain multiple screens while preserving the bottom tab navigation
  - Current structure:
    - workout/index.tsx remains the Workout landing area
    - workout/freestyle.tsx is the initial active-workout screen
    - workout/_layout.tsx manages navigation within the Workout section
  - Home can navigate directly to Freestyle Workout from the Add Work Session sheet
  - Kept the root authentication/navigation gate unchanged after moving the workout flow inside `(tabs)`

- Clarified initial workout domain direction
  - A freestyle workout should create a WorkoutSession rather than a reusable Routine
  - Routine represents a reusable workout definition/template
  - WorkoutSession represents an actual workout performed on a particular day
  - Starting from a Routine should eventually create a WorkoutSession initialized from that routine
  - Completed sessions must remain historical snapshots and must not depend on later Routine changes
  - A freestyle session may optionally be saved as a Routine later
  - Future exercise grouping should leave room for supersets without assuming one UI card always equals one exercise

- Workout UX direction
  - Workout tab landing page may eventually contain:
    - Saved routines
    - Programs/plans
    - Exercise library
    - Custom exercise creation
  - Home `+` remains the quick-entry action for starting/logging activity
  - Initial Freestyle Workout screen will be developed incrementally
  - Planned workout information includes:
    - Exercises
    - Workout notes
    - Completed-workout overview
    - Duration
    - Training volume
    - Performance / personal-best information
    - Per-workout difficulty/effort rating
  - Exercise picker direction:
    - Search/browse exercises
    - Muscle/exercise visual
    - Quick `+` selection
    - Exercise detail/history view
    - Support selecting multiple exercises before returning to the workout
  - Do not implement supersets, persistence, exercise history, or backend workout models yet

- Next:
  - Design the empty Freestyle Workout screen
  - Add the initial `+ Add Exercise` action
  - Build a small mocked exercise picker
  - Use the first exercise card to validate the frontend/domain model before designing backend tables or APIs
  - Keep theme and authentication foundation frozen unless a functional issue is found
    - 
## 2026-10-02
- Reviewed and stabilized auth/onboarding edge cases
  - Fixed onboarding payload mismatch between frontend camelCase fields and backend snake_case schema
  - Fixed startup refresh flow accidentally discarding the existing refresh token when the backend returns only a new access token
  - Verified refresh-token preservation

- Fixed onboarding completion metadata
 - onboarding_completed_at is now set when all required onboarding fields are completed
 - Optional injuries and sports_background can be empty without preventing onboarding completion
 - Added session_length to the completion condition
 - Existing completion timestamps are preserved
 - Added focused backend tests: 23 profile tests passing

- Manually verified:
 - Existing user without user_profiles record → Onboarding
 - New user can complete onboarding while skipping optional fields
 - Successful onboarding creates/updates profile and sets onboarding_completed_at
 - Completed user → Home
 - Token/session restoration still works

- Architecture / behavior confirmed:
 - Current routing uses profile existence (missing / ready) to decide between Onboarding and Home
 - onboarding_completed_at is not currently used as the routing gate
 - Old profiles with onboarding_completed_at = NULL may still enter Home because historical NULL values are ambiguous
 - No backfill performed for old profile records

- Known UX issue:
 - On app reload, Login may briefly render before the authenticated app
 - Confirmed as a routing/render timing issue rather than a failed refresh
 - Deferred because authentication/session restoration works correctly

- Next:
 - Freeze auth/onboarding work unless a new functional bug appears
 - Continue Profile UI / settings
 - Start Add Workout flow
 - Add workout from WeekDays
 - Display workout sessions below WeekDays
 - Support multiple sessions per day
 - Later: decide whether onboarding_completed_at / onboarding_completed should become the routing source of truth

## 2026-03-26
- Created Profile Page and added a "SettignsRow" Component where data is shown.
  - Defined clean structure for Settings
  - 
- Next:
  - Start the Add Workout flow
    - User adds a workout via the WeekDays button
    - A workout session appears under WeekDays as a card / row
    - Support multiple sessions per day (2–3 workouts)
- Polish Profile
  - Include settings and plan
  
- Known Bug
  - When opening the app, app shows login page, loading and then enters to home page due refreshToken.
  - App still loading even if refresh token did expire.


## 2026-01-29
- Calendar Modal
  - Created icon in weekdays to open Calendar
  - Created Calendar modal, works ok. Uses mock data.

- Next:
  - Start the Add Workout flow
    - User adds a workout via the WeekDays button
    - A workout session appears under WeekDays as a card / row
    - Support multiple sessions per day (2–3 workouts)
- Polish Profile
  - Include settings and plan
  - Define clean structure for both
- No back end work (fronend-only focus)
  
- Known Bug
  - When opening the app, app shows login page, loading and then enters to home page due refreshToken. 


## 2026-01-28
- NAvigation / App structure
  - Simplified bottom tav navigation to Home / Worjout / Progress / Profile
  - Removed unusued screens (about, settings, newPage) from the main tab flow
  - Created placeholder for WOrkout and Progress screens
  - Aligned Expor Router structure with intended user journey
- UX / Architecture Decisions
  - Home -> heroStats, weekdays (today selected), quick actions
  - Workout -> Session editind and history
  - PRogress -> Future analytics and trends
  - Profile -> user info, plans, settings   

- Next:
  - Think about calendar "panel" in weekdays
  - Start the Add Workout flow
    - User adds a workout via the WeekDays button
    - A workout session appears under WeekDays as a card / row
    - Support multiple sessions per day (2–3 workouts)
- Polish Profile
  - Include settings and plan
  - Define clean structure for both
- No back end work (fronend-only focus)


## 2026-01-20
- ImplementedGET /profiles/me
- Fixed critical onboarding gate bug
  - Root cause: users without profile_user record caused infinite loop
- Stabilized auth + routing integration
  - Fixed infinite loops caused by redirects in RootLayout
  - Properly declared (onboarding) route group to avoid router warnings
  - Created index files when missing
- HArdened acces /refresh token hadnling
  - Restricted refresh logic to 401 only (no refresh in 403)
  - Prevented refresh attempts on auth endpoints
- Confirmed correct behaviur for:
  - New users
  - Existing users tuwhout profile records
  - logout
  - Token refresh during active sessions

- UX LIMITATION
  - On full app reload (r, after run npx start expo) the screen goes to loading, login, and then the user (due refresh token). I will accept this for now   
  
Next:
- Not sure, perhaps some clean/refactoring.
- Start to think in home page, and some screens i will ned, for example "today", workouts and i guess polish profiles and settings.


## 2025-12-21
- ImplementedGET /profiles/me
- Fixed multiple issues with access/refresh token handling
  - Identified refresh token expiration as root cause of random logouts
  - Stabilized auth flow during reloads and edge cases
  
Next:
- Gate app entry on onboarding completion
- Fix bug where user logs but user_profiles record for that user does not exists. Causes infinitu loading loop. Need to fix asap.


## 2025-12-20
- Finished onboarding flow (mobile)
- Added user_profiles table (backend)
- Migrated User model to SQLAlchemy 2.0 style
- Finished /profile route
- Added fixtures to conftest
- Re-done tests + test_users and test_profile

Next:
- ~POST /profile/onboarding~
- Gate app entry on onboarding completion
