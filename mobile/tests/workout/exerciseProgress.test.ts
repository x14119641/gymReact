import { describe, expect, test } from "@jest/globals";
import {
  getExerciseProgress,
  isSetLogged,
} from "@/src/features/workout/utils/exerciseProgress";
import type { WorkoutExercise, WorkoutSet } from "@/src/types/workout";

function createSet(patch: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id: "set-1",
    reps: null,
    weightKg: null,
    durationSeconds: null,
    ...patch,
  };
}

describe("isSetLogged", () => {
  describe("repetition validation", () => {
    test.each([1, 8, 20])(
      "accepts %p positive integer repetitions without weight",
      (reps) => {
        expect(isSetLogged(createSet({ reps }), "reps")).toBe(true);
      },
    );

    test.each([null, 0, -1, 1.5, NaN, Infinity, -Infinity])(
      "rejects %p repetitions",
      (reps) => {
        expect(isSetLogged(createSet({ reps }), "reps")).toBe(false);
      },
    );
  });

  describe("weight validation", () => {
    test.each([null, 0, 12.5])(
      "accepts weight %p for otherwise valid reps and duration sets",
      (weightKg) => {
        const repetitionSet = createSet({ reps: 8, weightKg });
        const durationSet = createSet({ durationSeconds: 30, weightKg });

        expect(isSetLogged(repetitionSet, "reps")).toBe(true);
        expect(isSetLogged(durationSet, "duration")).toBe(true);
      },
    );

    test.each([-1, NaN, Infinity, -Infinity])(
      "rejects weight %p for both tracking types",
      (weightKg) => {
        const repetitionSet = createSet({ reps: 8, weightKg });
        const durationSet = createSet({ durationSeconds: 30, weightKg });

        expect(isSetLogged(repetitionSet, "reps")).toBe(false);
        expect(isSetLogged(durationSet, "duration")).toBe(false);
      },
    );
  });

  describe("duration validation", () => {
    test.each([0.5, 1, 60])(
      "accepts %p positive finite seconds without weight",
      (durationSeconds) => {
        expect(isSetLogged(createSet({ durationSeconds }), "duration")).toBe(
          true,
        );
      },
    );

    test.each([null, 0, -1, NaN, Infinity, -Infinity])(
      "rejects %p seconds",
      (durationSeconds) => {
        expect(isSetLogged(createSet({ durationSeconds }), "duration")).toBe(
          false,
        );
      },
    );
  });

  describe("tracking type", () => {
    test("duration alone does not log a repetition-based set", () => {
      const set = createSet({ durationSeconds: 30 });

      expect(isSetLogged(set, "reps")).toBe(false);
    });

    test("repetitions alone do not log a duration-based set", () => {
      const set = createSet({ reps: 8 });

      expect(isSetLogged(set, "duration")).toBe(false);
    });
  });
});

function createExercise(
  sets: WorkoutSet[],
  targetSets: number | null = 3,
): WorkoutExercise {
  return {
    id: "workout-exercise-1",
    exerciseId: "bench-press",
    config: {
      targetSets,
      targetRepsMin: 8,
      targetRepsMax: 12,
      restSeconds: 90,
    },
    sets,
  };
}

describe("getExerciseProgress", () => {
  test.each([
    { name: "no sets", sets: [] },
    { name: "empty sets", sets: [createSet(), createSet()] },
  ])("reports not started with $name", ({ sets }) => {
    const exercise = createExercise(sets);

    expect(getExerciseProgress(exercise, "reps")).toEqual({
      status: "not_started",
      loggedSetCount: 0,
      targetSetCount: 3,
    });
  });

  test("reports partial weight input as in progress without counting a set", () => {
    const exercise = createExercise([createSet({ weightKg: 20 })]);

    expect(getExerciseProgress(exercise, "reps")).toEqual({
      status: "in_progress",
      loggedSetCount: 0,
      targetSetCount: 3,
    });
  });

  test("reports in progress when valid sets remain below the target", () => {
    const exercise = createExercise([
      createSet({ reps: 8 }),
      createSet(),
      createSet(),
    ]);

    expect(getExerciseProgress(exercise, "reps")).toEqual({
      status: "in_progress",
      loggedSetCount: 1,
      targetSetCount: 3,
    });
  });

  test("reports completed when valid sets reach the target", () => {
    const exercise = createExercise([
      createSet({ reps: 8 }),
      createSet({ reps: 10 }),
      createSet({ reps: 12 }),
    ]);

    expect(getExerciseProgress(exercise, "reps")).toEqual({
      status: "completed",
      loggedSetCount: 3,
      targetSetCount: 3,
    });
  });

  test("counts valid sets anywhere without letting extra empty sets undo completion", () => {
    const exercise = createExercise([
      createSet(),
      createSet({ reps: 8 }),
      createSet({ reps: 10 }),
      createSet(),
      createSet({ reps: 12 }),
      createSet(),
    ]);

    expect(getExerciseProgress(exercise, "reps")).toEqual({
      status: "completed",
      loggedSetCount: 3,
      targetSetCount: 3,
    });
  });

  test("counts all valid sets when the target is exceeded", () => {
    const exercise = createExercise(
      [
        createSet({ reps: 8 }),
        createSet({ reps: 10 }),
        createSet({ reps: 12 }),
      ],
      2,
    );

    expect(getExerciseProgress(exercise, "reps")).toEqual({
      status: "completed",
      loggedSetCount: 3,
      targetSetCount: 2,
    });
  });

  test("does not require repetitions to reach the target repetition range", () => {
    const exercise = createExercise([createSet({ reps: 1 })], 1);

    expect(getExerciseProgress(exercise, "reps")).toEqual({
      status: "completed",
      loggedSetCount: 1,
      targetSetCount: 1,
    });
  });

  test.each([null, 0, -1, 1.5, NaN, Infinity, -Infinity])(
    "treats target %p as unspecified and does not report completion",
    (targetSets) => {
      const exercise = createExercise([createSet({ reps: 8 })], targetSets);

      expect(getExerciseProgress(exercise, "reps")).toEqual({
        status: "in_progress",
        loggedSetCount: 1,
        targetSetCount: null,
      });
    },
  );

  test("keeps an empty exercise with no target as not started", () => {
    const exercise = createExercise([], null);

    expect(getExerciseProgress(exercise, "reps")).toEqual({
      status: "not_started",
      loggedSetCount: 0,
      targetSetCount: null,
    });
  });

  test("excludes invalid sets from the count and completion decision", () => {
    const exercise = createExercise(
      [
        createSet({ reps: 8 }),
        createSet({ reps: 0 }),
        createSet({ reps: 8, weightKg: -1 }),
      ],
      2,
    );

    expect(getExerciseProgress(exercise, "reps")).toEqual({
      status: "in_progress",
      loggedSetCount: 1,
      targetSetCount: 2,
    });
  });

  test("calculates completion using duration for duration-based exercises", () => {
    const exercise = createExercise(
      [
        createSet({ durationSeconds: 30 }),
        createSet({ reps: 8 }),
        createSet({ durationSeconds: 45 }),
      ],
      2,
    );

    exercise.exerciseId = "plank";
    exercise.config.targetRepsMin = null;
    exercise.config.targetRepsMax = null;

    expect(getExerciseProgress(exercise, "duration")).toEqual({
      status: "completed",
      loggedSetCount: 2,
      targetSetCount: 2,
    });
  });
});
