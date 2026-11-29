import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import * as Crypto from "expo-crypto";
import { useWorkoutSessionStore } from "@/src/store/workoutSessionStore";
import { exercises } from "@/src/mocks/exercises.mock";

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(),
}));

beforeEach(() => {
  useWorkoutSessionStore.setState(
    useWorkoutSessionStore.getInitialState(),
    true,
  );

  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 29, 12));

  let nextId = 1;

  jest.mocked(Crypto.randomUUID).mockReset();
  jest
    .mocked(Crypto.randomUUID)
    .mockImplementation(() => `test-id-${nextId++}`);
});

afterEach(() => {
  useWorkoutSessionStore.setState(
    useWorkoutSessionStore.getInitialState(),
    true,
  );

  jest.useRealTimers();
});

describe("workout creation", () => {
  test.each([
    { name: "today by default", date: undefined, expected: "2026-11-29" },
    { name: "explicit today", date: "2026-11-29", expected: "2026-11-29" },
    { name: "a past date", date: "2026-11-20", expected: "2026-11-20" },
  ])("creates a workout for $name", ({ date, expected }) => {
    const sessionId = useWorkoutSessionStore.getState().startWorkout(date);
    const state = useWorkoutSessionStore.getState();

    expect(sessionId).toEqual(expect.any(String));
    expect(state.activeSession).toEqual(
      expect.objectContaining({
        id: sessionId,
        workoutDate: expected,
        startedAt: new Date().toISOString(),
        exercises: [],
        completedAt: null,
        effort: null,
      }),
    );
    expect(state.sessions).toEqual([]);
  });

  test.each(["", "invalid", "2026-02-29", "2026-11-30"])(
    "rejects date %p without changing existing workouts",
    (date) => {
      const store = useWorkoutSessionStore.getState();

      store.startWorkout();
      store.updateNotes("Keep this workout");
      store.startWorkout();

      const before = useWorkoutSessionStore.getState();
      const result = before.startWorkout(date);

      expect(result).toBeNull();
      expect(useWorkoutSessionStore.getState()).toEqual(before);
    },
  );

  test("creates distinct sessions and preserves previous active workouts", () => {
    const store = useWorkoutSessionStore.getState();

    const firstId = store.startWorkout();
    store.updateName("First workout");
    store.updateNotes("First notes");

    const secondId = store.startWorkout();
    store.updateName("Second workout");

    const thirdId = store.startWorkout();
    const state = useWorkoutSessionStore.getState();

    expect(new Set([firstId, secondId, thirdId]).size).toBe(3);
    expect(state.activeSession?.id).toBe(thirdId);
    expect(state.sessions).toHaveLength(2);

    expect(state.sessions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: firstId,
          name: "First workout",
          notes: "First notes",
        }),
        expect.objectContaining({
          id: secondId,
          name: "Second workout",
        }),
      ]),
    );
  });
});

describe("workout switching", () => {
  test("preserves independent edits and keeps each session in one location", () => {
    const store = useWorkoutSessionStore.getState();

    const firstId = store.startWorkout()!;
    store.updateNotes("First notes");

    const secondId = store.startWorkout()!;
    store.updateNotes("Second notes");

    expect(store.openWorkout(firstId)).toBe(true);
    expect(useWorkoutSessionStore.getState().activeSession?.notes).toBe(
      "First notes",
    );

    store.updateNotes("Updated first notes");

    expect(store.openWorkout(secondId)).toBe(true);
    expect(useWorkoutSessionStore.getState().activeSession?.notes).toBe(
      "Second notes",
    );

    expect(store.openWorkout(firstId)).toBe(true);

    const state = useWorkoutSessionStore.getState();

    expect(state.activeSession?.id).toBe(firstId);
    expect(state.activeSession?.notes).toBe("Updated first notes");
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0].id).toBe(secondId);
    expect(state.sessions[0].notes).toBe("Second notes");
  });

  test("opening the current session does not duplicate or change workouts", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    const currentId = store.startWorkout()!;
    const before = useWorkoutSessionStore.getState();

    expect(store.openWorkout(currentId)).toBe(true);
    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });

  test("opening an unknown session preserves the current and stored workouts", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.startWorkout();

    const before = useWorkoutSessionStore.getState();

    expect(store.openWorkout("unknown-session")).toBe(false);
    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });
});

describe("workout completion", () => {
  test("does nothing when there is no active workout", () => {
    const before = useWorkoutSessionStore.getState();

    before.completeWorkout(4);

    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });

  test("does not complete a workout without exercises", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();

    const before = useWorkoutSessionStore.getState();

    store.completeWorkout(4);

    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });

  test.each([null, 4] as const)(
    "completes a workout with effort %p and preserves other sessions",
    (effort) => {
      const store = useWorkoutSessionStore.getState();

      store.startWorkout();
      store.updateNotes("Previous workout");

      const previousSession = useWorkoutSessionStore.getState().activeSession;

      store.startWorkout();
      store.addExercise("bench-press");

      const sessionBeforeCompletion =
        useWorkoutSessionStore.getState().activeSession;

      store.completeWorkout(effort);

      const state = useWorkoutSessionStore.getState();

      expect(state.activeSession).toBeNull();
      expect(state.sessions).toEqual([
        previousSession,
        {
          ...sessionBeforeCompletion,
          completedAt: new Date().toISOString(),
          effort,
        },
      ]);
    },
  );

  test("allows reopening and editing a completed workout without changing its metadata", () => {
    const store = useWorkoutSessionStore.getState();

    const sessionId = store.startWorkout()!;
    store.addExercise("bench-press");
    store.completeWorkout(4);

    const completedSession = useWorkoutSessionStore.getState().sessions[0];

    jest.setSystemTime(new Date(2026, 10, 30, 12));

    expect(store.openWorkout(sessionId)).toBe(true);

    store.updateName("Updated workout");
    store.updateNotes("Added after completion");

    const state = useWorkoutSessionStore.getState();

    expect(state.activeSession).toEqual({
      ...completedSession,
      name: "Updated workout",
      notes: "Added after completion",
    });
    expect(state.sessions).toEqual([]);
  });

  test.each([null, 4] as const)(
    "preserves original effort %p and timestamp when completion is attempted again",
    (originalEffort) => {
      const store = useWorkoutSessionStore.getState();

      const sessionId = store.startWorkout()!;
      store.addExercise("bench-press");
      store.completeWorkout(originalEffort);

      jest.setSystemTime(new Date(2026, 10, 30, 12));

      expect(store.openWorkout(sessionId)).toBe(true);

      const before = useWorkoutSessionStore.getState();

      store.completeWorkout(7);

      expect(useWorkoutSessionStore.getState()).toEqual(before);
      expect(useWorkoutSessionStore.getState().sessions).toEqual([]);
    },
  );
});

describe("workout deletion", () => {
  test("deletes the active workout while preserving stored workouts", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.updateNotes("Keep this stored workout");

    const activeId = store.startWorkout()!;
    const storedBefore = useWorkoutSessionStore.getState().sessions;

    store.deleteWorkout(activeId);

    const state = useWorkoutSessionStore.getState();

    expect(state.activeSession).toBeNull();
    expect(state.sessions).toEqual(storedBefore);
  });

  test.each([
    { name: "unfinished", completed: false },
    { name: "completed", completed: true },
  ])(
    "deletes a stored $name workout without affecting other sessions",
    ({ completed }) => {
      const store = useWorkoutSessionStore.getState();

      const targetId = store.startWorkout()!;

      if (completed) {
        store.addExercise("bench-press");
        store.completeWorkout(4);
      }

      const otherStoredId = store.startWorkout()!;
      store.updateNotes("Keep this stored workout");

      store.startWorkout();
      store.updateNotes("Keep this active workout");

      const before = useWorkoutSessionStore.getState();
      const expectedStored = before.sessions.filter(
        (session) => session.id === otherStoredId,
      );

      expect(before.sessions).toHaveLength(2);
      expect(expectedStored).toHaveLength(1);

      store.deleteWorkout(targetId);

      const state = useWorkoutSessionStore.getState();

      expect(state.activeSession).toEqual(before.activeSession);
      expect(state.sessions).toEqual(expectedStored);
    },
  );

  test("ignores an unknown session ID without changing workout data", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.startWorkout();

    const before = useWorkoutSessionStore.getState();

    store.deleteWorkout("unknown-session");

    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });

  test("deleting the same session again does not affect remaining workouts", () => {
    const store = useWorkoutSessionStore.getState();

    const targetId = store.startWorkout()!;
    store.startWorkout();
    store.startWorkout();

    store.deleteWorkout(targetId);

    const afterFirstDeletion = useWorkoutSessionStore.getState();

    store.deleteWorkout(targetId);

    expect(useWorkoutSessionStore.getState()).toEqual(afterFirstDeletion);
  });
});

describe("workout reset", () => {
  test("clears active, stored unfinished and completed workouts", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.addExercise("bench-press");
    store.completeWorkout(4);

    store.startWorkout();
    store.updateNotes("Unfinished stored workout");

    store.startWorkout();
    store.updateNotes("Active workout");

    const before = useWorkoutSessionStore.getState();

    expect(before.activeSession).not.toBeNull();
    expect(before.sessions).toHaveLength(2);

    store.resetWorkout();

    const state = useWorkoutSessionStore.getState();

    expect(state.activeSession).toBeNull();
    expect(state.sessions).toEqual([]);
  });

  test("resetting an empty store keeps it empty", () => {
    const store = useWorkoutSessionStore.getState();

    store.resetWorkout();

    const state = useWorkoutSessionStore.getState();

    expect(state.activeSession).toBeNull();
    expect(state.sessions).toEqual([]);
  });
});

describe("workout exercise creation and independence", () => {
  test("adds a catalog exercise with its defaults and independent empty sets", () => {
    const store = useWorkoutSessionStore.getState();
    const catalogExercise = exercises.find(
      (exercise) => exercise.id === "bench-press",
    )!;

    store.startWorkout();
    store.addExercise(catalogExercise.id);

    const session = useWorkoutSessionStore.getState().activeSession!;

    expect(session.exercises).toHaveLength(1);

    const addedExercise = session.exercises[0];

    expect(addedExercise.exerciseId).toBe(catalogExercise.id);
    expect(addedExercise.config).toEqual(catalogExercise.defaultConfig);
    expect(addedExercise.sets).toHaveLength(
      catalogExercise.defaultConfig.targetSets!,
    );

    const ids = [
      session.id,
      addedExercise.id,
      ...addedExercise.sets.map((set) => set.id),
    ];

    expect(new Set(ids).size).toBe(ids.length);

    for (const set of addedExercise.sets) {
      expect(set).toEqual({
        id: expect.any(String),
        reps: null,
        weightKg: null,
        durationSeconds: null,
      });
    }
  });

  test("ignores an exercise ID that is not in the catalog", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.addExercise("bench-press");

    const before = useWorkoutSessionStore.getState();

    store.addExercise("unknown-exercise");

    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });

  test("keeps repeated occurrences and catalog defaults independent", () => {
    const store = useWorkoutSessionStore.getState();
    const catalogExercise = exercises.find(
      (exercise) => exercise.id === "bench-press",
    )!;
    const originalDefaults = { ...catalogExercise.defaultConfig };

    store.startWorkout();
    store.addExercise(catalogExercise.id);
    store.addExercise(catalogExercise.id);

    const before = useWorkoutSessionStore.getState().activeSession!.exercises;
    const firstId = before[0].id;

    expect(before[1].id).not.toBe(firstId);

    store.updateExerciseConfig(firstId, { restSeconds: 120 });

    const after = useWorkoutSessionStore.getState().activeSession!.exercises;

    expect(after[0].config).toEqual({
      ...originalDefaults,
      restSeconds: 120,
    });
    expect(after[1]).toEqual(before[1]);
    expect(after[1].config).toEqual(originalDefaults);
    expect(catalogExercise.defaultConfig).toEqual(originalDefaults);

    // Previously returned state must retain its original data too.
    expect(before[0].config).toEqual(originalDefaults);
  });

  test("keeps exercise configurations independent across sessions", () => {
    const store = useWorkoutSessionStore.getState();
    const catalogExercise = exercises.find(
      (exercise) => exercise.id === "bench-press",
    )!;
    const originalDefaults = { ...catalogExercise.defaultConfig };

    const firstSessionId = store.startWorkout()!;
    store.addExercise(catalogExercise.id);

    const firstExerciseId =
      useWorkoutSessionStore.getState().activeSession!.exercises[0].id;

    store.updateExerciseConfig(firstExerciseId, { restSeconds: 120 });

    store.startWorkout();
    store.addExercise(catalogExercise.id);

    const secondSession = useWorkoutSessionStore.getState().activeSession!;

    expect(secondSession.exercises[0].config).toEqual(originalDefaults);

    expect(store.openWorkout(firstSessionId)).toBe(true);

    const firstSession = useWorkoutSessionStore.getState().activeSession!;

    expect(firstSession.exercises[0].config).toEqual({
      ...originalDefaults,
      restSeconds: 120,
    });
    expect(catalogExercise.defaultConfig).toEqual(originalDefaults);
  });
});

describe("workout set editing and independence", () => {
  beforeEach(() => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.addExercise("bench-press");
    store.addExercise("bench-press");
  });

  test("adds an empty set only to the selected exercise", () => {
    const store = useWorkoutSessionStore.getState();
    const before = store.activeSession!.exercises;
    const originalSetCount = before[0].sets.length;
    const existingIds = before.flatMap((exercise) =>
      exercise.sets.map((set) => set.id),
    );

    store.addSet(before[0].id);

    const after = useWorkoutSessionStore.getState().activeSession!.exercises;
    const addedSet = after[0].sets[originalSetCount];

    expect(after[0].sets).toHaveLength(originalSetCount + 1);
    expect(after[0].sets.slice(0, originalSetCount)).toEqual(before[0].sets);
    expect(addedSet).toEqual({
      id: expect.any(String),
      reps: null,
      weightKg: null,
      durationSeconds: null,
    });
    expect(existingIds).not.toContain(addedSet.id);
    expect(after[1]).toEqual(before[1]);

    expect(before[0].sets).toHaveLength(originalSetCount);
  });

  test("updates only the selected set and preserves unpatched fields", () => {
    const store = useWorkoutSessionStore.getState();
    const exercise = store.activeSession!.exercises[0];
    const setId = exercise.sets[0].id;

    store.updateSet(exercise.id, setId, {
      reps: 8,
      weightKg: 20,
    });

    const before = useWorkoutSessionStore.getState().activeSession!.exercises;

    store.updateSet(exercise.id, setId, { reps: 10 });

    const after = useWorkoutSessionStore.getState().activeSession!.exercises;

    expect(after[0].sets[0]).toEqual({
      id: setId,
      reps: 10,
      weightKg: 20,
      durationSeconds: null,
    });
    expect(after[0].sets.slice(1)).toEqual(before[0].sets.slice(1));
    expect(after[1]).toEqual(before[1]);

    expect(before[0].sets[0]).toEqual({
      id: setId,
      reps: 8,
      weightKg: 20,
      durationSeconds: null,
    });
  });

  test("allows clearing logged values back to null", () => {
    const store = useWorkoutSessionStore.getState();
    const exercise = store.activeSession!.exercises[0];
    const setId = exercise.sets[0].id;

    store.updateSet(exercise.id, setId, {
      reps: 8,
      weightKg: 20,
    });
    store.updateSet(exercise.id, setId, {
      reps: null,
      weightKg: null,
    });

    const updatedSet =
      useWorkoutSessionStore.getState().activeSession!.exercises[0].sets[0];

    expect(updatedSet).toEqual({
      id: setId,
      reps: null,
      weightKg: null,
      durationSeconds: null,
    });
  });

  test("keeps logged sets independent across sessions", () => {
    const store = useWorkoutSessionStore.getState();
    const firstSessionId = store.activeSession!.id;
    const firstExercise = store.activeSession!.exercises[0];

    store.updateSet(firstExercise.id, firstExercise.sets[0].id, {
      reps: 8,
      weightKg: 20,
    });

    const secondSessionId = store.startWorkout()!;
    store.addExercise("bench-press");

    const secondExercise =
      useWorkoutSessionStore.getState().activeSession!.exercises[0];

    store.updateSet(secondExercise.id, secondExercise.sets[0].id, {
      reps: 12,
      weightKg: 30,
    });

    expect(store.openWorkout(firstSessionId)).toBe(true);
    expect(
      useWorkoutSessionStore.getState().activeSession!.exercises[0].sets[0],
    ).toEqual({
      id: firstExercise.sets[0].id,
      reps: 8,
      weightKg: 20,
      durationSeconds: null,
    });

    expect(store.openWorkout(secondSessionId)).toBe(true);
    expect(
      useWorkoutSessionStore.getState().activeSession!.exercises[0].sets[0],
    ).toEqual({
      id: secondExercise.sets[0].id,
      reps: 12,
      weightKg: 30,
      durationSeconds: null,
    });
  });
});

describe("ensuring workout sets", () => {
  beforeEach(() => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.addExercise("bench-press");
  });

  test("adds missing sets while preserving existing logged data", () => {
    const store = useWorkoutSessionStore.getState();
    const exercise = store.activeSession!.exercises[0];
    const targetSets = exercise.sets.length + 2;

    store.updateSet(exercise.id, exercise.sets[0].id, {
      reps: 8,
      weightKg: 20,
    });
    store.updateExerciseConfig(exercise.id, { targetSets });

    const before =
      useWorkoutSessionStore.getState().activeSession!.exercises[0];
    const originalSetCount = before.sets.length;

    store.ensureExerciseSets(exercise.id);

    const after = useWorkoutSessionStore.getState().activeSession!.exercises[0];

    expect(after.sets).toHaveLength(targetSets);
    expect(after.sets.slice(0, originalSetCount)).toEqual(before.sets);
    expect(after.config).toEqual(before.config);

    const addedSets = after.sets.slice(originalSetCount);

    expect(addedSets).toHaveLength(2);

    for (const set of addedSets) {
      expect(set).toEqual({
        id: expect.any(String),
        reps: null,
        weightKg: null,
        durationSeconds: null,
      });
    }

    expect(new Set(after.sets.map((set) => set.id)).size).toBe(
      after.sets.length,
    );
    expect(before.sets).toHaveLength(originalSetCount);
  });

  test("does not add more sets when called again after reaching the target", () => {
    const store = useWorkoutSessionStore.getState();
    const exercise = store.activeSession!.exercises[0];

    store.updateExerciseConfig(exercise.id, {
      targetSets: exercise.sets.length + 2,
    });
    store.ensureExerciseSets(exercise.id);

    const afterFirstCall = useWorkoutSessionStore.getState();

    store.ensureExerciseSets(exercise.id);

    expect(useWorkoutSessionStore.getState()).toEqual(afterFirstCall);
  });

  test("preserves extra sets and their data when the target is reduced", () => {
    const store = useWorkoutSessionStore.getState();
    const exercise = store.activeSession!.exercises[0];
    const lastSet = exercise.sets[exercise.sets.length - 1];

    store.updateSet(exercise.id, lastSet.id, {
      reps: 10,
      weightKg: 25,
    });
    store.updateExerciseConfig(exercise.id, { targetSets: 1 });

    const before = useWorkoutSessionStore.getState();

    store.ensureExerciseSets(exercise.id);

    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });

  test("preserves existing sets when the target is unspecified", () => {
    const store = useWorkoutSessionStore.getState();
    const exercise = store.activeSession!.exercises[0];

    store.updateExerciseConfig(exercise.id, { targetSets: null });

    const before = useWorkoutSessionStore.getState();

    store.ensureExerciseSets(exercise.id);

    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });
});

describe("duration set editing", () => {
  test("records duration and preserves it when weight is updated", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.addExercise("plank");

    const exercise =
      useWorkoutSessionStore.getState().activeSession!.exercises[0];
    const setId = exercise.sets[0].id;

    store.updateSet(exercise.id, setId, { durationSeconds: 30 });

    const before =
      useWorkoutSessionStore.getState().activeSession!.exercises[0].sets[0];

    expect(before).toEqual({
      id: setId,
      reps: null,
      weightKg: null,
      durationSeconds: 30,
    });

    store.updateSet(exercise.id, setId, { weightKg: 5 });

    const after =
      useWorkoutSessionStore.getState().activeSession!.exercises[0].sets[0];

    expect(after).toEqual({
      id: setId,
      reps: null,
      weightKg: 5,
      durationSeconds: 30,
    });
    expect(before.weightKg).toBeNull();
  });
});

describe("exercise removal", () => {
  test("removes only the selected occurrence of an exercise", () => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.addExercise("bench-press");
    store.addExercise("bench-press");

    const before = useWorkoutSessionStore.getState().activeSession!;
    const [first, second] = before.exercises;

    store.removeExercise(first.id);

    const after = useWorkoutSessionStore.getState().activeSession!;

    expect(after.exercises).toEqual([second]);
    expect(after.id).toBe(before.id);
    expect(before.exercises).toHaveLength(2);
  });
});

describe("unknown exercise IDs", () => {
  test.each([
    {
      name: "removeExercise",
      run: () => useWorkoutSessionStore.getState().removeExercise("unknown"),
    },
    {
      name: "updateExerciseConfig",
      run: () =>
        useWorkoutSessionStore
          .getState()
          .updateExerciseConfig("unknown", { restSeconds: 120 }),
    },
    {
      name: "addSet",
      run: () => useWorkoutSessionStore.getState().addSet("unknown"),
    },
    {
      name: "ensureExerciseSets",
      run: () =>
        useWorkoutSessionStore.getState().ensureExerciseSets("unknown"),
    },
    {
      name: "updateSet",
      run: () =>
        useWorkoutSessionStore
          .getState()
          .updateSet("unknown", "unknown-set", { reps: 10 }),
    },
  ])("$name preserves workout data", ({ run }) => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.addExercise("bench-press");

    const before = useWorkoutSessionStore.getState();

    run();

    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });
});

describe("invalid set targets", () => {
  test.each(["unknown", "another exercise"] as const)(
    "does not update a set belonging to %s",
    (target) => {
      const store = useWorkoutSessionStore.getState();

      store.startWorkout();
      store.addExercise("bench-press");
      store.addExercise("bench-press");

      const before = useWorkoutSessionStore.getState();
      const [first, second] = before.activeSession!.exercises;
      const setId = target === "unknown" ? "unknown-set" : second.sets[0].id;

      store.updateSet(first.id, setId, { reps: 10 });

      expect(useWorkoutSessionStore.getState()).toEqual(before);
    },
  );
});

describe("editing without an active workout", () => {
  test.each([
    {
      name: "updateName",
      run: () => useWorkoutSessionStore.getState().updateName("Changed"),
    },
    {
      name: "updateNotes",
      run: () => useWorkoutSessionStore.getState().updateNotes("Changed"),
    },
    {
      name: "addExercise",
      run: () => useWorkoutSessionStore.getState().addExercise("bench-press"),
    },
    {
      name: "removeExercise",
      run: () => useWorkoutSessionStore.getState().removeExercise("unknown"),
    },
    {
      name: "updateExerciseConfig",
      run: () =>
        useWorkoutSessionStore
          .getState()
          .updateExerciseConfig("unknown", { restSeconds: 120 }),
    },
    {
      name: "addSet",
      run: () => useWorkoutSessionStore.getState().addSet("unknown"),
    },
    {
      name: "ensureExerciseSets",
      run: () =>
        useWorkoutSessionStore.getState().ensureExerciseSets("unknown"),
    },
    {
      name: "updateSet",
      run: () =>
        useWorkoutSessionStore
          .getState()
          .updateSet("unknown", "unknown-set", { reps: 10 }),
    },
  ])("$name preserves stored workouts", ({ run }) => {
    const store = useWorkoutSessionStore.getState();

    store.startWorkout();
    store.addExercise("bench-press");
    store.completeWorkout(4);

    const before = useWorkoutSessionStore.getState();

    expect(before.activeSession).toBeNull();
    expect(before.sessions).toHaveLength(1);

    run();

    expect(useWorkoutSessionStore.getState()).toEqual(before);
  });
});
